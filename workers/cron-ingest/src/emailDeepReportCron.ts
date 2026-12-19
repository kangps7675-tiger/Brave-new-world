import { type IngestEnv } from "./env";
import { sendMail } from "./emailSub";
import {
  DEEP_REPORT_CRON,
  runWeeklyDeepReports,
  type WeeklyDeepReportResult,
} from "../../../src/lib/insight/deepReportWeekly";
import type { DispatchDb } from "../../../src/lib/insight/dailyBriefingDispatch";
import { createAnthropicNarrativeWriter } from "../../../src/lib/insight/deepReportAiNarrative";
import { d1DeepDraftStore } from "../../../src/lib/insight/deepReportDraftCache";
import { d1DeepDigestStore } from "../../../src/lib/insight/morningDeepDigest";
import { normalizeDeepCategories, type DeepReportCategoryId } from "../../../src/lib/deepReportCategories";
import { loadUkraineEventSummary, type R2BucketLike } from "../../../src/lib/ukraineEvents/store";

/**
 * 요일별 정기 심층 보고서 크론 — 워커의 D1·Resend를 `runWeeklyDeepReports`의 순서에 끼워 넣는다.
 *
 * 시각: 매일 22:30 UTC = 한국시간 07:30. 아침 브리핑(07:00)과 30분 떨어뜨려
 * 한 번에 두 통이 몰리지 않게 한다. cron 식은 wrangler.ingest.toml 의 triggers 와 같아야 한다
 * (`DEEP_REPORT_CRON`).
 *
 * 오늘 요일의 분야 하나만 보낸다(월=외교·동맹 … 일=국내정치·지도부). 고른 분야가 없는 사람,
 * 확인 전인 사람, 심층을 끈 사람에게는 가지 않는다.
 */

export { DEEP_REPORT_CRON };
export type { WeeklyDeepReportResult };

function publicBase(env: IngestEnv): string | null {
  const fromEnv = env.EMAIL_PUBLIC_BASE?.trim().replace(/\/$/, "");
  return fromEnv || null;
}

function mailConfigured(env: IngestEnv): boolean {
  return Boolean(env.RESEND_API_KEY?.trim() && env.EMAIL_FROM?.trim());
}

function deepEnabled(env: IngestEnv): boolean {
  const flag = (env.EMAIL_DEEP_REPORT_ENABLED ?? "true").trim().toLowerCase();
  return flag !== "false" && flag !== "0" && flag !== "off";
}

/** 자동 해설(모델 글) 사용 여부 — 키가 없으면 어차피 규칙 조립으로 내려간다 */
function deepAiEnabled(env: IngestEnv): boolean {
  const flag = (env.EMAIL_DEEP_REPORT_AI_ENABLED ?? "true").trim().toLowerCase();
  return flag !== "false" && flag !== "0" && flag !== "off";
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** 정기 심층 보고서 발송 — 크론과 수동 트리거가 같은 함수를 쓴다 */
export async function runDeepReportCron(
  env: IngestEnv,
  opts: {
    now?: number;
    force?: boolean;
    category?: DeepReportCategoryId;
    dryRun?: boolean;
    retryOnly?: boolean;
    /** 07:30 아침 1통 — 모닝 브리핑을 받는(active) 구독자에게 따로 보내지 않고 요약만 남긴다 */
    consolidateActive?: boolean;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<WeeklyDeepReportResult> {
  const base = publicBase(env);
  if (!base) return { skipped: true, reason: "no_public_base" };
  if (!deepEnabled(env) && !opts.dryRun) return { skipped: true, reason: "disabled" };
  const db = env.DB as unknown as DispatchDb;
  return runWeeklyDeepReports({
    db,
    publicBase: base,
    canSend: mailConfigured(env),
    feedBase: env.EMAIL_BRIEF_FEED_BASE?.trim() || undefined,
    // 첨부한 보도·문서·연구기관 인용만 넘겨 7단 줄글을 쓴다. 같은 날·분야·언어의 원고는 D1에서 다시 쓴다
    narrativeWriter: deepAiEnabled(env)
      ? createAnthropicNarrativeWriter({ apiKey: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL })
      : undefined,
    draftStore: d1DeepDraftStore(db, (message) => console.warn(`[deep-report] ${message}`)),
    // 아침 한 통(트레이더 노트)이 읽을 요약 — active 구독자는 따로 보내지 않고 이 요약으로 옮긴다
    digestStore: d1DeepDigestStore(db, (message) => console.warn(`[deep-report] ${message}`)),
    consolidateActive: opts.consolidateActive === true,
    // 전장·분쟁 분야 날에만 읽는다. 지도와 요약은 GitHub Actions가 하루 한 번 R2에 올린다
    loadUkraineEvents: () =>
      loadUkraineEventSummary({
        bucket: (env as unknown as { DATA_BUCKET?: R2BucketLike }).DATA_BUCKET,
        log: (message) => console.warn(`[deep-report] ${message}`),
      }),
    send: (mail) =>
      sendMail(env, {
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        headers: mail.headers,
        idempotencyKey: mail.idempotencyKey,
      }),
    now: opts.now,
    force: opts.force,
    category: opts.category,
    dryRun: opts.dryRun,
    retryOnly: opts.retryOnly,
    fetchImpl: opts.fetchImpl,
    log: (message) => console.warn(`[deep-report] ${message}`),
  });
}

/**
 * 수동 트리거 — `POST /email/deep-report`.
 *
 * 크론 시각을 기다리지 않고 오늘 분야를 보내 보거나(운영 확인), `dryRun`으로 대상·제목만 본다.
 * 인증은 `/email/digest`와 같은 규칙: `INGEST_CRON_SECRET` 이 없으면 거부(fail-closed),
 * 로컬에서만 `ALLOW_UNAUTHENTICATED_INGEST="true"` 로 우회한다.
 */
export async function handleDeepReportRequest(
  request: Request,
  env: IngestEnv,
  url: URL,
): Promise<Response | null> {
  if (url.pathname !== "/email/deep-report") return null;
  if (request.method !== "POST") return json({ error: "not found" }, 404);

  const secret = env.INGEST_CRON_SECRET?.trim() ?? "";
  const header = request.headers.get("authorization") || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const allowed = secret ? timingSafeEqual(bearer, secret) : env.ALLOW_UNAUTHENTICATED_INGEST === "true";
  if (!allowed) return json({ error: "unauthorized" }, 401);

  let body: { category?: unknown; force?: unknown; dryRun?: unknown; now?: unknown } = {};
  if ((request.headers.get("content-type") || "").includes("application/json")) {
    body = (await request.json().catch(() => ({}))) as typeof body;
  }
  const rawCategory = typeof body.category === "string" ? body.category : url.searchParams.get("category");
  const picked = rawCategory ? normalizeDeepCategories(rawCategory) : [];
  const category = picked[0];
  const force = body.force === true || url.searchParams.get("force") === "1";
  const dryRun = body.dryRun === true || url.searchParams.get("dryRun") === "1";
  const now = typeof body.now === "number" && Number.isFinite(body.now) ? body.now : undefined;

  try {
    const result = await runDeepReportCron(env, { force, category, dryRun, now });
    return json({ ok: true, ...result });
  } catch (error) {
    return json(
      { ok: false, error: error instanceof Error ? error.message : "deep report failed" },
      500,
    );
  }
}

/** 타이밍 세이프 문자열 비교 (Workers 런타임에서 node:crypto 없이 동작) */
function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i += 1) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}
