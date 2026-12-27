/**
 * 속보 별표 → 판정 승급 푸시.
 *
 * 유저가 별표를 단 속보가 유력이나 확인으로 올라가면, 창을 닫아 둔 유저에게 웹 푸시를 한 통 보낸다.
 * 5분 크론(`runFastAlerts`)이 `flash_star_subscriptions`를 읽고, 사이트의 `/api/news-stream`에서
 * 별표 단 속보의 판정을 받는다. 추가 유료 API 호출은 없다.
 *
 *  - 서버가 처음 읽은 판정을 기준(baseline)으로 삼고 그보다 올라갔을 때만 알린다.
 *    화면이 위성 열점 같은 센서 근거로 올린 판정은 서버 사본에 없어서, 화면 값은 믿지 않는다.
 *  - 같은 판정은 한 번만 알리고, 내려간 것은 알리지 않는다. 확인까지 오르면 구독을 끈다.
 *  - 문구는 독립 매체 수로 센 판정이라는 것만 말한다. 보도가 사실이라고 하지 않는다.
 *  - 남용 방어: 구독자당 별표 10개, 표 전체 5,000행, 한 번 평가 500행, 푸시 endpoint는 허용 호스트만.
 */
import type { IngestEnv } from "./env";
import { VERDICT_RANK } from "../../../src/lib/verdictUpgradeBurst";
import type { FlashVerdict } from "../../../src/lib/news/flashVerdict";
import { buildRetroNewsFromStream } from "./retroactiveFollowups";
import { isAllowedPushEndpoint } from "./conditionalAlerts";
import { sendPushToSubscription } from "./push";

export const STAR_MAX_PER_CLIENT = 10;
export const STAR_MAX_ROWS = 5000;
export const STAR_EVAL_LIMIT = 500;
export const STAR_TTL_MS = 72 * 60 * 60 * 1000;
export const STAR_CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

type Result = { status: number; body: Record<string, unknown> };

export type StarDecision =
  | { action: "baseline"; rank: number }
  | { action: "push"; rank: number }
  | { action: "none" };

/** 기준 판정이 없으면 지금 판정을 기준으로 잡는다. 기준과 이미 알린 순위보다 높을 때만 알린다 */
export function decideStarPush(input: {
  baseline: number | null;
  notified: number;
  current: number | null;
}): StarDecision {
  if (input.current == null) return { action: "none" };
  if (input.baseline == null) return { action: "baseline", rank: input.current };
  if (input.current > Math.max(input.baseline, input.notified)) {
    return { action: "push", rank: input.current };
  }
  return { action: "none" };
}

export function rankToVerdict(rank: number): FlashVerdict {
  if (rank >= VERDICT_RANK.confirmed) return "confirmed";
  if (rank >= VERDICT_RANK.likely) return "likely";
  if (rank >= VERDICT_RANK.solo) return "solo";
  return "nodata";
}

export function composeStarPush(input: {
  title: string;
  to: FlashVerdict;
  lang: "ko" | "en";
}): { title: string; body: string } {
  const title = input.title.length > 90 ? `${input.title.slice(0, 89)}…` : input.title;
  if (input.lang === "en") {
    const label = input.to === "confirmed" ? "Confirmed" : "Likely";
    return {
      title: `A starred flash moved up to ${label}`,
      body: `${title} · The badge counts independent outlets. It does not say the report is true.`,
    };
  }
  const label = input.to === "confirmed" ? "확인" : "유력";
  return {
    title: `별표한 속보가 ${label}으로 올라갔습니다`,
    body: `${title} · 독립 매체 수로 센 판정이며 보도가 사실이라는 뜻은 아닙니다.`,
  };
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function subscribeFlashStar(
  db: D1Database,
  input: {
    clientKey?: unknown;
    newsId?: unknown;
    title?: unknown;
    url?: unknown;
    pushEndpoint?: unknown;
    lang?: unknown;
  },
  now: number = Date.now(),
): Promise<Result> {
  const clientKey = clean(input.clientKey, 80);
  if (!STAR_CLIENT_KEY_RE.test(clientKey)) {
    return { status: 400, body: { ok: false, error: "invalid clientKey" } };
  }
  const newsId = clean(input.newsId, 200);
  const title = clean(input.title, 200);
  if (!newsId || !title) return { status: 400, body: { ok: false, error: "invalid item" } };
  const rawUrl = clean(input.url, 500);
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : null;
  const pushEndpoint = clean(input.pushEndpoint, 600);
  if (!isAllowedPushEndpoint(pushEndpoint)) {
    return { status: 400, body: { ok: false, error: "invalid pushEndpoint" } };
  }
  const pushSub = await db
    .prepare(`SELECT endpoint FROM push_subscriptions WHERE endpoint = ?`)
    .bind(pushEndpoint)
    .first<{ endpoint: string }>();
  if (!pushSub) return { status: 400, body: { ok: false, error: "push_subscription_missing" } };
  const lang = input.lang === "en" ? "en" : "ko";

  const existing = await db
    .prepare(`SELECT id FROM flash_star_subscriptions WHERE client_key = ?1 AND news_id = ?2`)
    .bind(clientKey, newsId)
    .first<{ id: string }>();
  if (!existing) {
    const mine = await db
      .prepare(`SELECT COUNT(*) AS c FROM flash_star_subscriptions WHERE client_key = ? AND enabled = 1`)
      .bind(clientKey)
      .first<{ c: number }>();
    if ((mine?.c ?? 0) >= STAR_MAX_PER_CLIENT) {
      return { status: 409, body: { ok: false, error: "limit_reached", limit: STAR_MAX_PER_CLIENT } };
    }
    const total = await db.prepare(`SELECT COUNT(*) AS c FROM flash_star_subscriptions`).first<{ c: number }>();
    if ((total?.c ?? 0) >= STAR_MAX_ROWS) return { status: 503, body: { ok: false, error: "busy" } };
  }

  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + STAR_TTL_MS).toISOString();
  const id = existing?.id ?? crypto.randomUUID();
  // 다시 켜면 기준부터 새로 잡는다 — 이미 알린 순위는 지운다
  await db
    .prepare(
      `INSERT INTO flash_star_subscriptions
         (id, client_key, news_id, title, url, push_endpoint, lang, baseline_rank, notified_rank,
          enabled, expires_at, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, -1, 1, ?8, ?9, ?9)
       ON CONFLICT(client_key, news_id) DO UPDATE SET
         title = excluded.title,
         url = excluded.url,
         push_endpoint = excluded.push_endpoint,
         lang = excluded.lang,
         baseline_rank = NULL,
         notified_rank = -1,
         enabled = 1,
         expires_at = excluded.expires_at,
         updated_at = excluded.updated_at`,
    )
    .bind(id, clientKey, newsId, title, url, pushEndpoint, lang, expiresIso, nowIso)
    .run();
  return { status: 200, body: { ok: true, id, newsId } };
}

export async function listFlashStars(db: D1Database, clientKeyRaw: unknown, now: number = Date.now()): Promise<Result> {
  const clientKey = clean(clientKeyRaw, 80);
  if (!STAR_CLIENT_KEY_RE.test(clientKey)) {
    return { status: 400, body: { ok: false, error: "invalid clientKey" } };
  }
  const res = await db
    .prepare(
      `SELECT news_id FROM flash_star_subscriptions
       WHERE client_key = ?1 AND enabled = 1 AND expires_at > ?2 ORDER BY created_at DESC LIMIT ?3`,
    )
    .bind(clientKey, new Date(now).toISOString(), STAR_MAX_PER_CLIENT)
    .all<{ news_id: string }>();
  return { status: 200, body: { ok: true, newsIds: (res.results ?? []).map((row) => row.news_id) } };
}

export async function removeFlashStar(
  db: D1Database,
  input: { clientKey?: unknown; newsId?: unknown },
  now: number = Date.now(),
): Promise<Result> {
  const clientKey = clean(input.clientKey, 80);
  if (!STAR_CLIENT_KEY_RE.test(clientKey)) {
    return { status: 400, body: { ok: false, error: "invalid clientKey" } };
  }
  const newsId = clean(input.newsId, 200);
  const nowIso = new Date(now).toISOString();
  if (newsId) {
    await db
      .prepare(`UPDATE flash_star_subscriptions SET enabled = 0, updated_at = ?3 WHERE client_key = ?1 AND news_id = ?2`)
      .bind(clientKey, newsId, nowIso)
      .run();
  } else {
    await db
      .prepare(`UPDATE flash_star_subscriptions SET enabled = 0, updated_at = ?2 WHERE client_key = ?1`)
      .bind(clientKey, nowIso)
      .run();
  }
  return { status: 200, body: { ok: true } };
}

export type StarRunResult = {
  evaluated: number;
  baselined: number;
  pushSent: number;
  pushGone: number;
  failed: number;
  expired: number;
  skipped?: string;
};

type StarRow = {
  id: string;
  news_id: string;
  title: string;
  push_endpoint: string;
  lang: string;
  baseline_rank: number | null;
  notified_rank: number;
};

async function fetchStream(fetchImpl: typeof fetch, url: string): Promise<unknown | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetchImpl(url, {
        headers: { Accept: "application/json", "User-Agent": "CrossCheckGlobe/1.0 flash stars" },
        signal: controller.signal,
      });
      return res.ok ? await res.json() : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function runStarAlerts(
  env: IngestEnv,
  opts?: { now?: number; dryRun?: boolean; fetchImpl?: typeof fetch },
): Promise<StarRunResult> {
  const now = opts?.now ?? Date.now();
  const nowIso = new Date(now).toISOString();
  const result: StarRunResult = { evaluated: 0, baselined: 0, pushSent: 0, pushGone: 0, failed: 0, expired: 0 };
  const db = env.DB;

  // 기한이 지난 별표는 끈다
  const expired = await db
    .prepare(`UPDATE flash_star_subscriptions SET enabled = 0, updated_at = ?1 WHERE enabled = 1 AND expires_at <= ?1`)
    .bind(nowIso)
    .run();
  result.expired = expired.meta?.changes ?? 0;

  const due = await db
    .prepare(
      `SELECT id, news_id, title, push_endpoint, lang, baseline_rank, notified_rank
       FROM flash_star_subscriptions WHERE enabled = 1 AND expires_at > ?1 LIMIT ?2`,
    )
    .bind(nowIso, STAR_EVAL_LIMIT)
    .all<StarRow>();
  const rows = due.results ?? [];
  if (rows.length === 0) return result;

  const base = (env.CONDITIONAL_ALERT_FEED_BASE || env.EMAIL_BRIEF_FEED_BASE || env.EMAIL_PUBLIC_BASE || "").trim();
  if (!base) {
    result.skipped = "no_feed_base";
    return result;
  }
  const stream = await fetchStream(opts?.fetchImpl ?? fetch, `${base.replace(/\/+$/, "")}/api/news-stream`);
  const verdictById = new Map<string, number>();
  for (const item of buildRetroNewsFromStream(stream)) {
    if (item.verdict) verdictById.set(item.id, VERDICT_RANK[item.verdict as FlashVerdict]);
  }
  if (verdictById.size === 0) {
    result.skipped = "no_news";
    return result;
  }

  const endpoints = [...new Set(rows.map((row) => row.push_endpoint))];
  const keys = new Map<string, { endpoint: string; p256dh: string; auth: string }>();
  for (let i = 0; i < endpoints.length; i += 40) {
    const chunk = endpoints.slice(i, i + 40);
    const placeholders = chunk.map((_, idx) => `?${idx + 1}`).join(",");
    const res = await db
      .prepare(`SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint IN (${placeholders})`)
      .bind(...chunk)
      .all<{ endpoint: string; p256dh: string; auth: string }>();
    for (const row of res.results ?? []) keys.set(row.endpoint, row);
  }

  for (const row of rows) {
    result.evaluated += 1;
    const decision = decideStarPush({
      baseline: row.baseline_rank,
      notified: row.notified_rank,
      current: verdictById.get(row.news_id) ?? null,
    });
    if (decision.action === "none") continue;
    if (opts?.dryRun) continue;
    if (decision.action === "baseline") {
      result.baselined += 1;
      await db
        .prepare(`UPDATE flash_star_subscriptions SET baseline_rank = ?2, updated_at = ?3 WHERE id = ?1`)
        .bind(row.id, decision.rank, nowIso)
        .run();
      continue;
    }

    const sub = keys.get(row.push_endpoint);
    if (!sub) {
      result.pushGone += 1;
      await db
        .prepare(`UPDATE flash_star_subscriptions SET enabled = 0, updated_at = ?2 WHERE id = ?1`)
        .bind(row.id, nowIso)
        .run();
      continue;
    }
    const to = rankToVerdict(decision.rank);
    const message = composeStarPush({ title: row.title, to, lang: row.lang === "en" ? "en" : "ko" });
    const outcome = await sendPushToSubscription(
      env,
      sub,
      { title: message.title, body: message.body, url: "/", tag: `cv-star-${row.id}`.slice(0, 64) },
      { urgency: "high" },
    );
    if (outcome === "sent") {
      result.pushSent += 1;
      const done = to === "confirmed";
      await db
        .prepare(
          `UPDATE flash_star_subscriptions SET notified_rank = ?2, enabled = ?3, updated_at = ?4 WHERE id = ?1`,
        )
        .bind(row.id, decision.rank, done ? 0 : 1, nowIso)
        .run();
    } else if (outcome === "gone") {
      result.pushGone += 1;
      await db
        .prepare(`UPDATE flash_star_subscriptions SET enabled = 0, updated_at = ?2 WHERE id = ?1`)
        .bind(row.id, nowIso)
        .run();
    } else {
      // 보내지 못했다 — 알린 순위를 올리지 않아 다음 크론에 다시 시도한다
      result.failed += 1;
    }
  }
  return result;
}
