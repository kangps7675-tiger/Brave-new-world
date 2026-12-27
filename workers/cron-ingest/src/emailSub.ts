/**
 * 이메일 구독 — 접수, 확인, 해지, 하루 한 번 발송 (Resend).
 * 키(RESEND_API_KEY)와 보내는 주소(EMAIL_FROM)가 없으면 보내지 않는다.
 *
 * 하루 한 번 가는 메일은 「매일 아침 브리핑」(한국 시사점 브리핑 본문)이다. 사이트의 읽기 API에서 화면과 같은
 * 뉴스·공식 문서를 받아 만들고, 만들지 못한 날(원천 실패·새 소식 없음)에만 해상 요약(buildDigest)으로 대신한다.
 * 같은 한국시간 날짜에는 한 번만 나간다(email_digest_runs의 날짜 키가 잠금이다).
 */
import type { IngestEnv } from "./env";
import { resolveMailFrom, warnIfTestSender } from "./mailFrom";
import {
  EMAIL_DIGEST_CRON,
  buildConfirmMail,
  emailActionUrl,
  escapeHtml,
  isValidEmail,
  normalizeEmail,
  randomToken,
  type DigestLang,
} from "../../../src/lib/emailDigest";
import {
  EMAIL_LANGS,
  LANG_NATIVE,
  detectEmailGeo,
  editionLabel,
  langOptionLabel,
  normalizeEmailLang,
  resolveBriefEdition,
  type BriefEdition,
  type EmailLang,
} from "../../../src/lib/emailGeo";
import { C, EMAIL_CSS, FONT, a, mailBand, mailShell } from "../../../src/lib/emailTheme";
import {
  DEEP_REPORT_CATEGORIES,
  normalizeDeepCategories,
  serializeDeepCategories,
  weekdayLabel,
  type DeepReportCategoryId,
} from "../../../src/lib/deepReportCategories";
import {
  runDailyBriefing,
  sendWelcomeBriefing,
  type DispatchDb,
} from "../../../src/lib/insight/dailyBriefingDispatch";
import { sendDeepReportBatch } from "../../../src/lib/insight/deepReportDispatch";
import { createAnthropicNarrativeWriter } from "../../../src/lib/insight/deepReportAiNarrative";
import { d1DeepDraftStore } from "../../../src/lib/insight/deepReportDraftCache";
import { d1TraderSummaryStore } from "../../../src/lib/insight/traderTerminalSummary";
import { verifyWorkerSecret } from "./secretThrottle";

export { EMAIL_DIGEST_CRON };

const CONFIRM_COOLDOWN_MS = 30 * 60 * 1000;
const HOURLY_CAP = 40;
const RETRY_GAP_MS = 15 * 60 * 1000;
const GIVE_UP_MS = 6 * 3_600_000;
const TOKEN_RE = /^[a-f0-9]{64}$/;


type SubRow = {
  email: string;
  lang: string;
  /** 접속 국가(ISO alpha-2). 모르는 옛 행은 빈 문자열 */
  country?: string | null;
  status: string;
  unsub_token: string;
  /** 심층 보고서(별도 신청) — 일간 브리핑과 따로 켜고 끈다 */
  deep_report?: number | null;
  deep_report_pending?: number | null;
  deep_categories?: string | null;
  deep_unsub_token?: string | null;
};

type RunRow = {
  window_date: string;
  started_at: string;
  finished_at: string | null;
};

export type DigestRunResult = {
  skipped: boolean;
  reason?: string;
  dateKey?: string;
  /** 이번 발송의 본문: 매일 아침 브리핑(brief) 또는 대체 해상 요약(maritime) */
  mode?: "brief" | "maritime";
  /** 브리핑에 실린 새 소식·공식 문서 수 */
  news?: number;
  docs?: number;
  incidents?: number;
  quotes?: number;
  /** 메일 맨 아래 「오늘의 주요 해협」 칸에 실린 새 사건 수 */
  straits?: number;
  recipients?: number;
  sent?: number;
  failed?: number;
  /** 번역해 보낸 언어별 수 — 예: { ja: 2 } */
  locales?: Record<string, number>;
  /** 브리핑 원천을 못 받았을 때의 이유(해상 요약으로 대신 나갔다는 뜻) */
  briefError?: string;
};

function digestEnabled(env: IngestEnv): boolean {
  const flag = (env.EMAIL_DIGEST_ENABLED ?? "true").trim().toLowerCase();
  return flag !== "false" && flag !== "0" && flag !== "off";
}

function mailConfigured(env: IngestEnv): boolean {
  return Boolean(env.RESEND_API_KEY?.trim() && env.EMAIL_FROM?.trim());
}

function publicBase(env: IngestEnv, request?: Request): string | null {
  const fromEnv = env.EMAIL_PUBLIC_BASE?.trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (request) return new URL(request.url).origin;
  return null;
}

/** 확인·해지 쪽지의 문구 언어 — 한국어 판만 한국어, 나머지(번역 대상 포함)는 영어 쪽지로 안내한다 */
function langOf(raw: unknown): DigestLang {
  const lang = normalizeEmailLang(raw);
  if (!lang) return "ko";
  return lang === "ko" ? "ko" : "en";
}

async function emailKey(email: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** 이메일 구독 tier — 지금은 'earlybird'(베타 얼리버드 예약) 하나만 쓴다. 모르는 문자열은 없는 것으로 본다. */
export function normalizeSubscriberTier(raw: unknown): "earlybird" | null {
  return typeof raw === "string" && raw.trim().toLowerCase() === "earlybird" ? "earlybird" : null;
}

type EarlyBirdClaim = "claimed" | "already" | "absent" | "unavailable";

/**
 * 기존 구독 행에 얼리버드 예약 표를 붙인다 — 처음 예약일 때만 changed > 0 이다.
 * 새 주소는 아직 행이 없어 "absent"로 오고, INSERT로 행이 생긴 뒤에 한 번 더 부른다.
 * 0068 이전 DB(칸 없음)에서는 "unavailable"로 돌려주고 구독 흐름은 그대로 간다.
 */
async function claimEarlyBird(env: IngestEnv, email: string, nowIso: string): Promise<EarlyBirdClaim> {
  try {
    const res = await env.DB.prepare(
      `UPDATE email_subscribers
       SET tier = 'earlybird', earlybird_reserved_at = ?1
       WHERE email = ?2
         AND (tier IS NULL OR tier != 'earlybird' OR earlybird_reserved_at IS NULL)`,
    )
      .bind(nowIso, email)
      .run();
    if ((((res.meta as { changes?: number } | undefined)?.changes) ?? 0) > 0) return "claimed";
    const row = await env.DB.prepare(`SELECT 1 AS x FROM email_subscribers WHERE email = ?1`)
      .bind(email)
      .first<{ x: number }>();
    return row ? "already" : "absent";
  } catch {
    return "unavailable";
  }
}

/**
 * 얼리버드 예약이 처음 들어왔을 때 운영자에게 한 통 보낸다.
 * 받는 주소(EARLYBIRD_NOTIFY_EMAIL)가 없거나 발송이 실패해도 예약·확인 메일 흐름은 건드리지 않는다.
 */
async function notifyEarlyBirdReservation(
  env: IngestEnv,
  info: { email: string; lang: EmailLang; country?: string | null; edition?: BriefEdition; now: number },
): Promise<"sent" | "skipped" | "failed"> {
  const to = env.EARLYBIRD_NOTIFY_EMAIL?.trim();
  if (!to) {
    console.warn("[earlybird] EARLYBIRD_NOTIFY_EMAIL is not set; operator notification skipped");
    return "skipped";
  }
  const utc = new Date(info.now).toISOString();
  const kst = `${new Date(info.now + 9 * 3_600_000).toISOString().slice(0, 19).replace("T", " ")} KST`;
  const country = info.country?.trim() || "미확인";
  const edition = info.edition ? editionLabel(info.edition, info.lang) : "미확인";
  const text = [
    "베타 얼리버드(첫 2개월 $29/월 → 이후 $49/월) 예약이 들어왔습니다.",
    "",
    `예약 주소: ${info.email}`,
    `언어: ${info.lang}`,
    `국가: ${country}`,
    `판: ${edition}`,
    `시각: ${kst} (${utc})`,
  ].join("\n");
  const html =
    `<div style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;line-height:1.6">` +
    `<p style="margin:0 0 10px"><strong>베타 얼리버드 예약</strong></p>` +
    `<table cellpadding="4" cellspacing="0" style="border-collapse:collapse">` +
    `<tr><td style="color:#6b7280">예약 주소</td><td>${escapeHtml(info.email)}</td></tr>` +
    `<tr><td style="color:#6b7280">언어</td><td>${escapeHtml(info.lang)}</td></tr>` +
    `<tr><td style="color:#6b7280">국가</td><td>${escapeHtml(country)}</td></tr>` +
    `<tr><td style="color:#6b7280">판</td><td>${escapeHtml(edition)}</td></tr>` +
    `<tr><td style="color:#6b7280">시각</td><td>${escapeHtml(kst)} (${escapeHtml(utc)})</td></tr>` +
    `</table>` +
    `<p style="margin:10px 0 0;color:#6b7280">첫 2개월 $29/월 · 이후 $49/월</p>` +
    `</div>`;
  const sent = await sendMail(env, {
    to,
    subject: `[CrossCheckGlobe] 얼리버드 예약 — ${info.email}`,
    text,
    html,
    idempotencyKey: `earlybird-notify-${await emailKey(info.email)}`,
  });
  if (!sent.ok) {
    console.warn(`[earlybird] operator notification failed: ${sent.error ?? "unknown"}`);
    return "failed";
  }
  return "sent";
}

/**
 * 확인·해지 결과를 워커 주소에서 바로 열었을 때 보여 주는 쪽지.
 * 사이트의 /email/done 과 같은 가독성 다크 레이아웃(#02040a 터미널 다크바 + #111827 다크 카드)을 쓰고, 좁은 화면과 다크 모드도 따라간다.
 * `extraHtml`은 부르는 쪽이 만든 작은 덧붙임(브리핑 판을 바꾸는 링크 등) — 이미 이스케이프된 HTML만 넘긴다.
 */
function htmlPage(
  title: string,
  body: string,
  lang: DigestLang = "ko",
  homeUrl?: string,
  extraHtml = "",
  status = 200,
): Response {
  const ko = lang === "ko";
  const home = homeUrl
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" ${a("ctaWrap")}><a href="${escapeHtml(homeUrl)}" ${a("cta")}>${ko ? "지구본 열기" : "Open the globe"} →</a></td></tr></table>`
    : "";
  const foot = ko
    ? "CrossCheckGlobe · 하루 한 번만 보냅니다. 메일 맨 아래 「수신 해지」 한 번으로 언제든 그칠 수 있습니다."
    : "CrossCheckGlobe · one email a day. One click on “Unsubscribe” in any email stops it.";
  const html =
    `<!doctype html><html lang="${ko ? "ko" : "en"}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">` +
    `<meta name="color-scheme" content="dark only"><meta name="supported-color-schemes" content="dark only"><title>${escapeHtml(title)} · CrossCheckGlobe</title>` +
    `${EMAIL_CSS}<style>body{margin:0}@media (prefers-color-scheme:dark){body{background:#0b0f17!important}}</style></head>` +
    `<body style="margin:0;background:${C.page};font-family:${FONT}">` +
    `<main style="max-width:600px;margin:0 auto;padding:20px 8px 44px">` +
    mailShell(
      mailBand("MORNING BRIEF", ko ? "매일 아침 브리핑" : "Daily briefing") +
        `<div ${a("body")}><h1 ${a("mailTitle")}>${escapeHtml(title)}</h1><p ${a("mailLead")}>${escapeHtml(body)}</p>${extraHtml}${home}</div>`,
    ) +
    `<p ${a("foot")}>${escapeHtml(foot)}</p>` +
    `</main></body></html>`;
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "referrer-policy": "no-referrer",
      "cache-control": "no-store",
    },
  });
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** Resend로 한 통 보내기 — 확인·브리핑·정기 심층 보고서가 같이 쓴다. 키나 보내는 주소가 없으면 보내지 않는다. */
export async function sendMail(
  env: IngestEnv,
  msg: {
    to: string;
    subject: string;
    text: string;
    html: string;
    headers?: Record<string, string>;
    idempotencyKey: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  const key = env.RESEND_API_KEY?.trim();
  const mailFrom = resolveMailFrom(env.EMAIL_FROM);
  const from = mailFrom.from;
  if (!key || !from) return { ok: false, error: "not_configured" };
  warnIfTestSender(mailFrom);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": msg.idempotencyKey.slice(0, 256),
      },
      body: JSON.stringify({
        from,
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
        headers: msg.headers,
      }),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 180);
      return { ok: false, error: detail || `resend ${res.status}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "send failed" };
  }
}

async function hourlyCapReached(db: D1Database, now: number): Promise<boolean> {
  const since = new Date(now - 3_600_000).toISOString();
  const row = await db
    .prepare(`SELECT COUNT(*) AS c FROM email_subscribers WHERE confirm_sent_at >= ?1`)
    .bind(since)
    .first<{ c: number }>();
  return (row?.c ?? 0) >= HOURLY_CAP;
}

/** 새 주소·해지된 주소는 확인 메일을 보낸다. 이미 구독 중이거나 30분 안이면 보내지 않는다. */
export async function subscribeEmail(
  env: IngestEnv,
  input: {
    email: string;
    lang?: unknown;
    country?: unknown;
    company?: string;
    consent?: boolean;
    deepReport?: boolean;
    /** false + deepReport: true 면 심층 보고서만 신청한다(모닝 브리핑은 켜지 않는다) */
    daily?: boolean;
    deepCategories?: unknown;
    /** "earlybird" — 베타 얼리버드 예약. 모르는 값은 없는 것으로 본다 */
    tier?: unknown;
  },
  request: Request,
): Promise<{ status: number; body: { ok: boolean; error?: string; edition?: string } }> {
  if (typeof input.company === "string" && input.company.trim() !== "") {
    return { status: 200, body: { ok: true } };
  }
  if (input.consent !== true) return { status: 400, body: { ok: false, error: "consent_required" } };
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) return { status: 400, body: { ok: false, error: "invalid email" } };
  if (!mailConfigured(env)) return { status: 503, body: { ok: false, error: "not_configured" } };
  const base = publicBase(env, request);
  if (!base) return { status: 503, body: { ok: false, error: "not_configured" } };

  // 국가·언어는 화면이 고른 값이 먼저, 없으면 이 요청의 헤더(CF-IPCountry·Accept-Language)로 감지한다.
  const geo = detectEmailGeo(request.headers, { country: input.country, lang: input.lang });

  // 심층 보고서는 분야를 하나 이상 골라야 한다 — 고른 분야의 요일에만 한 통이 간다.
  if (input.deepReport === true && serializeDeepCategories(input.deepCategories) === "") {
    return { status: 400, body: { ok: false, error: "categories_required" } };
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  if (await hourlyCapReached(env.DB, now)) return { status: 200, body: { ok: true, edition: geo.edition } };

  const deep = input.deepReport === true;
  const deepCats = serializeDeepCategories(input.deepCategories);
  const cooldown = new Date(now - CONFIRM_COOLDOWN_MS).toISOString();

  // 베타 얼리버드 예약 — 확인 메일 흐름은 그대로 두고 표(tier·earlybird_reserved_at)만 붙인다.
  // 이미 있는 주소는 첫 예약일 때 한 번만 운영자에게 알린다. 새 주소는 INSERT로 행이 생긴 뒤 같은 함수가 맡는다.
  const earlybird = normalizeSubscriberTier(input.tier) === "earlybird";
  let earlybirdClaimed = false;
  let earlybirdUnavailable = false;
  const applyEarlyBird = async (): Promise<void> => {
    if (!earlybird || earlybirdClaimed || earlybirdUnavailable) return;
    const claim = await claimEarlyBird(env, email, nowIso);
    if (claim === "unavailable") {
      earlybirdUnavailable = true;
      return;
    }
    if (claim !== "claimed") return;
    earlybirdClaimed = true;
    await notifyEarlyBirdReservation(env, {
      email,
      lang: geo.lang,
      country: geo.country,
      edition: geo.edition,
      now,
    });
  };
  await applyEarlyBird();

  // 이미 있는 주소가 심층 보고서를 신청하면(처음이든 다시든) 그 주소 주인이 맞는지 확인 메일을 한 번 더 보낸다.
  // 폼에 남의 주소를 적어 몰래 신청하거나 분야를 바꾸는 것을 막으려는 것이다.
  //
  // 심층 보고서는 모닝 브리핑과 신청·해지가 따로다. 여기서 status(모닝 브리핑 상태)는 건드리지 않고,
  // 모닝 브리핑 확인 메일의 30분 쿨다운(confirm_sent_at)도 보지 않는다. 심층 쪽은 deep_report_at으로 잰다.
  // 그래서 모닝 브리핑 확인 메일을 막 받은 사람도 곧바로 심층을 신청해 그 확인 메일을 받는다.
  if (deep) {
    const existing = await env.DB.prepare(
      `SELECT status, deep_report FROM email_subscribers WHERE email = ?1`,
    )
      .bind(email)
      .first<{ status: string; deep_report: number }>();
    if (existing) {
      const token = randomToken();
      // 이미 심층 보고서를 받는 사람이 고른 분야는 확인 전에 바꾸지 않는다. 확인 링크에 실어 보내고, 누를 때 바꾼다.
      const keepCats = existing.deep_report === 1;
      const sql =
        `UPDATE email_subscribers
         SET confirm_token = ?1, deep_report_pending = 1, deep_report_at = ?2` +
        (keepCats ? "" : ", deep_categories = ?5") +
        ` WHERE email = ?3 AND (deep_report_at IS NULL OR deep_report_at <= ?4)`;
      const args = keepCats ? [token, nowIso, email, cooldown] : [token, nowIso, email, cooldown, deepCats];
      const upd = await env.DB.prepare(sql).bind(...args).run();
      if (((upd.meta as { changes?: number } | undefined)?.changes ?? 0) === 0) {
        // 30분 안에 또 눌렀다. 방금 보낸 확인 메일이 아직 살아 있으니 한 통 더 보내지 않는다.
        return { status: 200, body: { ok: true, edition: geo.edition } };
      }
      // 확인 직후 고른 분야를 한 번씩 다시 보낼 수 있게 지난 잠금을 풀어 둔다(칸이 없는 DB면 그냥 넘어간다).
      await releaseClaim(env.DB, "deep_welcome_at", email);
      const mail = buildConfirmMail(
        {
          confirmUrl: emailActionUrl(base, "confirm", token, keepCats ? { cats: deepCats } : undefined),
          deepReport: true,
        },
        geo.lang === "ko" ? "ko" : "en",
      );
      const sentDeep = await sendMail(env, {
        to: email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        idempotencyKey: `straitdesk-confirm-${token}`,
      });
      if (!sentDeep.ok) {
        await env.DB.prepare(
          `UPDATE email_subscribers SET confirm_token = NULL, deep_report_pending = 0 WHERE email = ?1`,
        )
          .bind(email)
          .run();
        return { status: 502, body: { ok: false, error: "send_failed" } };
      }
      return { status: 200, body: { ok: true, edition: geo.edition } };
    }
  }

  const confirmToken = randomToken();
  const unsubToken = randomToken();
  // 심층 보고서만 신청한 경우(daily: false)에는 모닝 브리핑을 함께 켜지 않는다. 확인해도 status는 unsubscribed로 남는다.
  const newStatus = deep && input.daily === false ? "unsubscribed" : "pending";
  const res = await env.DB.prepare(
    `INSERT INTO email_subscribers (
       email, lang, country, status, confirm_token, unsub_token, created_at, confirm_sent_at, consent_at, deep_report_pending, deep_categories
     ) VALUES (?1, ?2, ?3, ?10, ?4, ?5, ?6, ?6, ?6, ?8, ?9)
     ON CONFLICT(email) DO UPDATE SET
       lang = excluded.lang,
       country = excluded.country,
       status = excluded.status,
       confirm_token = excluded.confirm_token,
       unsub_token = excluded.unsub_token,
       confirm_sent_at = excluded.confirm_sent_at,
       consent_at = excluded.consent_at,
       deep_report_pending = CASE WHEN email_subscribers.deep_report_pending = 1 THEN 1 ELSE excluded.deep_report_pending END,
       deep_categories = CASE WHEN excluded.deep_report_pending = 1 THEN excluded.deep_categories ELSE email_subscribers.deep_categories END,
       unsubscribed_at = NULL
     WHERE email_subscribers.status != 'active'
       AND (email_subscribers.confirm_sent_at IS NULL OR email_subscribers.confirm_sent_at <= ?7)`,
  )
    .bind(email, geo.lang, geo.country ?? "", confirmToken, unsubToken, nowIso, cooldown, deep ? 1 : 0, deep ? deepCats : "", newStatus)
    .run();
  const changed = (res.meta as { changes?: number } | undefined)?.changes ?? 0;
  if (changed === 0) return { status: 200, body: { ok: true, edition: geo.edition } };

  // 새 주소는 이제 행이 생겼다 — 얼리버드 예약이면 표를 붙이고 운영자에게 한 통 보낸다
  await applyEarlyBird();

  // 확인 메일은 두 언어로만 있다 — 한국어 판만 한국어, 나머지(번역 대상 포함)는 영어로 보낸다
  const mail = buildConfirmMail(
    { confirmUrl: emailActionUrl(base, "confirm", confirmToken), deepReport: deep },
    geo.lang === "ko" ? "ko" : "en",
  );
  const sent = await sendMail(env, {
    to: email,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    idempotencyKey: `straitdesk-confirm-${confirmToken}`,
  });
  if (!sent.ok) {
    await env.DB.prepare(
      `UPDATE email_subscribers SET confirm_sent_at = NULL WHERE email = ?1 AND confirm_token = ?2`,
    )
      .bind(email, confirmToken)
      .run();
    return { status: 502, body: { ok: false, error: "send_failed" } };
  }
  return { status: 200, body: { ok: true, edition: geo.edition } };
}

async function rowByToken(
  db: D1Database,
  column: "confirm_token" | "unsub_token" | "deep_unsub_token",
  token: string,
): Promise<SubRow | null> {
  if (!TOKEN_RE.test(token)) return null;
  return db
    .prepare(
      `SELECT email, lang, country, status, unsub_token, deep_report, deep_report_pending, deep_categories, deep_unsub_token
       FROM email_subscribers WHERE ${column} = ?1`,
    )
    .bind(token)
    .first<SubRow>();
}

export async function confirmEmail(
  db: D1Database,
  token: string,
  /** 확인 링크에 실려 온 분야 — 이미 심층 보고서를 받는 사람이 분야를 다시 골랐을 때 */
  catsFromLink?: unknown,
): Promise<{
  state: "confirmed" | "invalid";
  lang: DigestLang;
  emailLang?: EmailLang;
  unsubToken?: string;
  /** 이번 확인으로 심층 보고서 신청이 끝났을 때만 채워진다 */
  deepToken?: string;
  deepCategories?: DeepReportCategoryId[];
  /** 확인한 주소 — 확인 직후 보내는 메일의 받는 사람 */
  email?: string;
  /** 저장된 접속 국가 — 확인 직후 브리핑의 판을 가른다 */
  country?: string | null;
  /** 이번 확인으로 모닝 브리핑 구독이 처음 켜졌는가(이미 구독 중이거나 심층만 신청한 경우 false) */
  firstConfirm?: boolean;
  /** 확인 뒤 모닝 브리핑을 받는 상태인가 — 심층만 신청한 사람은 false */
  dailyActive?: boolean;
}> {
  const row = await rowByToken(db, "confirm_token", token);
  if (!row) return { state: "invalid", lang: "ko" };
  const lang = langOf(row.lang);
  const emailLang = normalizeEmailLang(row.lang) ?? "ko";
  // 아직 확인 전(pending)이던 모닝 브리핑만 이번 확인으로 켜진다.
  // 모닝 브리핑을 해지한 사람(unsubscribed)이 심층만 다시 신청한 경우에는 브리핑을 켜지 않는다.
  const firstConfirm = row.status === "pending";
  const dailyActive = row.status !== "unsubscribed";
  const promoting = row.deep_report_pending === 1;
  const picked = promoting
    ? normalizeDeepCategories(catsFromLink ?? row.deep_categories)
    : [];
  const deepCats = promoting
    ? picked.length > 0
      ? picked
      : normalizeDeepCategories(row.deep_categories)
    : [];
  const deepToken = promoting ? (row.deep_unsub_token ?? randomToken()) : undefined;
  await db
    .prepare(
      `UPDATE email_subscribers
       SET status = CASE WHEN status = 'pending' THEN 'active' ELSE status END,
           confirmed_at = ?1, confirm_token = NULL,
           deep_report = CASE WHEN deep_report_pending = 1 THEN 1 ELSE deep_report END,
           deep_report_at = CASE WHEN deep_report_pending = 1 THEN ?1 ELSE deep_report_at END,
           deep_categories = CASE WHEN deep_report_pending = 1 THEN ?3 ELSE deep_categories END,
           deep_unsub_token = CASE WHEN deep_report_pending = 1 THEN ?4 ELSE deep_unsub_token END,
           deep_report_pending = 0
       WHERE confirm_token = ?2`,
    )
    .bind(new Date().toISOString(), token, deepCats.join(","), deepToken ?? null)
    .run();
  return {
    state: "confirmed",
    lang,
    emailLang,
    unsubToken: row.unsub_token,
    deepToken,
    deepCategories: promoting ? deepCats : undefined,
    email: row.email,
    country: row.country ?? "",
    firstConfirm,
    dailyActive,
  };
}

/**
 * 메일마다 해지 열쇠가 따로 있다. 일간 브리핑 메일의 링크(unsub_token)는 일간 브리핑만,
 * 심층 보고서 메일의 링크(deep_unsub_token)는 심층 보고서만 멈춘다. 서로의 상태는 건드리지 않는다.
 */
export async function unsubscribeEmail(
  db: D1Database,
  token: string,
): Promise<{ state: "unsubscribed" | "invalid"; lang: DigestLang; kind?: "daily" | "deep" }> {
  const daily = await rowByToken(db, "unsub_token", token);
  if (daily) {
    if (daily.status !== "unsubscribed") {
      await db
        .prepare(
          `UPDATE email_subscribers
           SET status = 'unsubscribed', unsubscribed_at = ?1, confirm_token = NULL, deep_report_pending = 0
           WHERE unsub_token = ?2`,
        )
        .bind(new Date().toISOString(), token)
        .run();
    }
    return { state: "unsubscribed", lang: langOf(daily.lang), kind: "daily" };
  }
  const deep = await rowByToken(db, "deep_unsub_token", token);
  if (!deep) return { state: "invalid", lang: "ko" };
  await db
    .prepare(
      `UPDATE email_subscribers
       SET deep_report = 0, deep_report_pending = 0, deep_categories = ''
       WHERE deep_unsub_token = ?1`,
    )
    .bind(token)
    .run();
  return { state: "unsubscribed", lang: langOf(deep.lang), kind: "deep" };
}

/** 심층 보고서로 받을 분야를 바꾼다. 하나 이상 골라야 하며, 다 끄려면 해지를 쓴다. */
export async function changeDeepCategories(
  db: D1Database,
  token: string,
  categories: unknown,
): Promise<{ state: "saved" | "invalid" | "empty"; lang: DigestLang; categories?: DeepReportCategoryId[] }> {
  const row = await rowByToken(db, "deep_unsub_token", token);
  if (!row || row.deep_report !== 1) return { state: "invalid", lang: "ko" };
  const lang = langOf(row.lang);
  const next = normalizeDeepCategories(categories);
  if (next.length === 0) return { state: "empty", lang, categories: normalizeDeepCategories(row.deep_categories) };
  await db
    .prepare(`UPDATE email_subscribers SET deep_categories = ?1 WHERE deep_unsub_token = ?2`)
    .bind(next.join(","), token)
    .run();
  return { state: "saved", lang, categories: next };
}

/**
 * 브리핑 판(한국어·글로벌 영어)을 바꾼다 — 확인 뒤에도 쓸 수 있도록 해지 토큰을 열쇠로 쓴다(확인 토큰은 확인하며 사라진다).
 * 바꾸는 것은 언어뿐이다. 국가는 접수할 때 감지한 기록이라 그대로 둔다(다음 신청 때 다시 잡힌다).
 */
export async function changeEmailPrefs(
  db: D1Database,
  token: string,
  lang: unknown,
): Promise<{ state: "saved" | "invalid"; lang: DigestLang; emailLang?: EmailLang; edition?: BriefEdition }> {
  const row = await rowByToken(db, "unsub_token", token);
  if (!row) return { state: "invalid", lang: "ko" };
  const next = normalizeEmailLang(lang);
  if (!next) return { state: "invalid", lang: "ko" };
  await db.prepare(`UPDATE email_subscribers SET lang = ?1 WHERE unsub_token = ?2`).bind(next, token).run();
  return { state: "saved", lang: langOf(next), emailLang: next, edition: resolveBriefEdition(row.country ?? "", next) };
}

/**
 * 받으실 언어를 보여 주고, 지금 언어에는 표시만 한다 — 한 번 누르면 다음 메일부터 바뀐다.
 * 한국어·English는 두 줄로, 나머지 번역 언어는 칩으로 늘어놓는다(한 화면에 다 들어간다).
 */
function prefsPanel(origin: string, token: string, current: EmailLang): string {
  const href = (set: EmailLang) =>
    escapeHtml(`${origin}/email/prefs?token=${encodeURIComponent(token)}&set=${encodeURIComponent(set)}`);
  const row = (set: EmailLang) =>
    current === set
      ? `<div ${a("sumRow")}><strong>${escapeHtml(langOptionLabel(set))}</strong> · 지금 받는 언어 · current</div>`
      : `<div ${a("sumRow")}><a href="${href(set)}" ${a("sumLink")}>${escapeHtml(langOptionLabel(set))}</a></div>`;
  const chips = EMAIL_LANGS.filter((lang) => lang !== "ko" && lang !== "en")
    .map((lang) =>
      current === lang
        ? `<span ${a("chip")}><strong>${escapeHtml(LANG_NATIVE[lang])}</strong></span>`
        : `<a href="${href(lang)}" ${a("chip")}>${escapeHtml(LANG_NATIVE[lang])}</a>`,
    )
    .join("");
  return (
    `<div ${a("sumBox")}><div ${a("sumTitle")}>받으실 브리핑 언어 · Your briefing language</div>` +
    row("ko") +
    row("en") +
    `<div ${a("chips")}>${chips}</div>` +
    `<p ${a("note")}>한국어는 한국 시사점이 담긴 KR 브리핑, English는 글로벌 브리핑입니다. 그 밖의 언어는 글로벌 브리핑을 그 언어로 번역해 보냅니다.</p>` +
    `</div>`
  );
}

const COPY = {
  confirmed: {
    ko: ["구독이 확인되었습니다", "확인해 주신 주소로 고르신 메일을 한 통씩 보내 드립니다. 심층 보고서를 신청하셨다면 고른 분야의 보고서도 이어서 도착합니다. 내일 아침 7시(한국시간)부터는 정해진 일정대로 매일 브리핑이 옵니다. 언제든 메일 아래 「수신 해지」 한 번으로 그칠 수 있습니다."],
    en: ["You're subscribed", "What you picked is on its way to this address — the briefing, and one in-depth report per topic you chose. From tomorrow the daily briefing arrives at 07:00 KST (22:00 UTC). One click on “Unsubscribe” stops any of it."],
  },
  confirmedDeepOnly: {
    ko: ["심층 보고서 신청이 확인되었습니다", "확인해 주신 주소로 고르신 분야의 보고서를 한 통씩 바로 보내 드립니다. 그 뒤로는 고른 분야의 요일마다 한 통씩 갑니다. 모닝 브리핑은 신청하지 않으셨으니 가지 않습니다. 메일 맨 아래 「심층 보고서만 해지」를 누르면 심층 보고서만 그칩니다."],
    en: ["Your in-depth reports are confirmed", "One report per topic you picked is on its way to this address, and after that one on the weekday of each topic. The morning briefing was not requested, so it does not come. “Unsubscribe from in-depth reports only” at the bottom of a report stops just these."],
  },
  unsubscribed: {
    ko: ["수신을 해지했습니다", "더 이상 메일이 가지 않습니다. 다시 받으려면 같은 주소로 신청하고 확인 버튼을 누르면 됩니다."],
    en: ["Unsubscribed", "No further emails will be sent. To start again, subscribe with the same address and press the confirmation button."],
  },
  unsubscribedDeep: {
    ko: ["심층 보고서 수신을 해지했습니다", "심층 보고서는 더 이상 가지 않습니다. 매일 아침 브리핑은 따로라서 그대로 옵니다. 그것도 그치려면 브리핑 메일 맨 아래 「수신 해지」를 누르세요."],
    en: ["In-depth reports unsubscribed", "No more in-depth reports will be sent. The daily briefing is separate and keeps coming. To stop that too, use “Unsubscribe” at the bottom of a briefing email."],
  },
  deepPrefs: {
    ko: ["심층 보고서 받을 분야", "분야마다 요일이 하나씩 정해져 있어, 고른 분야는 그 요일에 한 통씩 옵니다. 하나만 고르면 일주일에 한 통, 일곱 개를 다 고르면 매일 한 통입니다."],
    en: ["In-depth report topics", "Each topic has one fixed weekday, and you get one report on the weekday of each topic you pick. Pick one for a weekly report, all seven for a daily one."],
  },
  deepPrefsSaved: {
    ko: ["받을 분야를 바꿨습니다", "고른 분야의 요일부터 적용됩니다. 분야별 보고서는 원문 링크가 확인된 소식·공식 문서만 엮어 보내고, 그날 확인된 것이 없으면 없다고 적어 보냅니다."],
    en: ["Topics saved", "Your choice applies on the weekday of each topic you picked. Each report is built only from news and documents with a link we could open; on a quiet day it says so."],
  },
  deepPrefsEmpty: {
    ko: ["분야를 하나 이상 골라 주세요", "다 끄려면 아래 「심층 보고서만 해지」를 누르세요. 설정은 바뀌지 않았습니다."],
    en: ["Pick at least one topic", "To turn everything off, use “Unsubscribe from in-depth reports only” below. Nothing was changed."],
  },
  invalid: {
    ko: ["링크가 유효하지 않습니다", "이미 확인했거나 주소가 바뀌었을 수 있습니다."],
    en: ["This link is not valid", "It may already have been used, or the address may have changed."],
  },
  // 확인 처리 중 DB 오류 — 토큰이 무효여서가 아니라서 「유효하지 않음」과 다른 쪽지를 보여 준다
  error: {
    ko: ["일시적인 서버 오류로 확인을 마치지 못했습니다", "잠시 뒤 같은 링크를 다시 열어 주세요."],
    en: ["A temporary server error stopped the confirmation", "Please open the same link again in a moment."],
  },
  prefs: {
    ko: ["받으실 브리핑 언어", "지금 받는 언어가 표시되어 있습니다. 다른 언어를 누르면 다음 메일부터 그 언어로 옵니다. 해지는 그대로 메일 맨 아래 링크로 하실 수 있습니다."],
    en: ["Your briefing language", "Your current language is marked. Press another and the next email arrives in it. Unsubscribing stays one click at the bottom of every email."],
  },
  prefsSaved: {
    ko: ["언어를 바꿨습니다", "다음 메일부터 고른 언어로 옵니다. 언제든 같은 링크에서 다시 바꿀 수 있습니다."],
    en: ["Language changed", "The next email arrives in the language you chose. You can change it again from the same link at any time."],
  },
} as const;

/** 분야 7개를 요일과 함께 체크박스로 보여 주고 저장하는 작은 폼. 해지 링크도 함께 둔다(심층 보고서만 멈춘다). */
function deepPanel(origin: string, token: string, selected: DeepReportCategoryId[], lang: DigestLang): string {
  const ko = lang === "ko";
  const action = escapeHtml(`${origin}/email/deep-prefs?token=${encodeURIComponent(token)}`);
  const rows = DEEP_REPORT_CATEGORIES.map((c) => {
    const checked = selected.includes(c.id) ? " checked" : "";
    return (
      `<label ${a("sumRow")}><input type="checkbox" name="cat" value="${c.id}"${checked}> ` +
      `<strong>${escapeHtml(weekdayLabel(c.weekday, ko ? "ko" : "en"))}</strong> · ${escapeHtml(ko ? c.ko : c.en)}</label>`
    );
  }).join("");
  const unsub = escapeHtml(`${origin}/email/unsubscribe?token=${encodeURIComponent(token)}`);
  return (
    `<form method="post" action="${action}" ${a("sumBox")}>` +
    `<div ${a("sumTitle")}>${ko ? "심층 보고서 · 받을 분야 (요일마다 한 분야)" : "In-depth reports · topics (one per weekday)"}</div>` +
    rows +
    `<p ${a("note")}>${ko ? "분야마다 요일이 하나씩 정해져 있어 그 요일에 한 통씩 갑니다. 확인 링크를 누른 직후에는 고른 분야를 한 번씩 바로 보내 드리고, 그 뒤로는 이 일정을 따릅니다." : "Each topic has one fixed weekday, and you get one report on that day. Right after you press the confirmation link, every topic you picked is sent once, then the schedule takes over."}</p>` +
    `<button type="submit" ${a("cta")}>${ko ? "저장" : "Save"}</button>` +
    `<p ${a("note")}><a href="${unsub}" ${a("sumLink")}>${ko ? "심층 보고서만 해지" : "Unsubscribe from in-depth reports only"}</a></p>` +
    `</form>`
  );
}

/** 확인 쪽지 — 심층 보고서만 신청한 사람에게는 모닝 브리핑이 온다고 적지 않는다 */
function copyKey(result: { state: keyof typeof COPY; dailyActive?: boolean }): keyof typeof COPY {
  return result.state === "confirmed" && result.dailyActive === false ? "confirmedDeepOnly" : result.state;
}

function actionResponse(
  request: Request,
  url: URL,
  result: {
    state: keyof typeof COPY;
    lang: DigestLang;
    emailLang?: EmailLang;
    unsubToken?: string;
    deepToken?: string;
    deepCategories?: DeepReportCategoryId[];
    /** 확인 뒤 모닝 브리핑을 받는 상태인가 — 심층만 신청한 사람에게는 다른 쪽지를 보여 준다 */
    dailyActive?: boolean;
  },
  env: IngestEnv,
): Response {
  const wantJson =
    url.searchParams.get("format") === "json" ||
    (request.headers.get("accept") || "").includes("application/json");
  if (wantJson || request.method === "POST") {
    const unsubscribed = result.state === "unsubscribed" || result.state === "unsubscribedDeep";
    const state = unsubscribed ? "unsubscribed" : result.state;
    // kind=deep: 해지는 심층 보고서만, 확인은 심층 보고서만 신청한 경우. 사이트가 다른 쪽지를 보여 준다
    const deep = result.state === "unsubscribedDeep" || (result.state === "confirmed" && result.dailyActive === false);
    // error 는 서버 쪽 실패다 — 상태 코드로도 갈라 둔다(사이트가 invalid 와 구분할 수 있게)
    const failed = result.state === "invalid" || result.state === "error";
    return json({ ok: !failed, state, kind: deep ? "deep" : undefined }, result.state === "error" ? 500 : 200);
  }
  const [title, body] = COPY[copyKey(result)][result.lang];
  // 확인 직후 — 마음에 안 드는 판이면 여기서 바로 바꿀 수 있게 두 판을 함께 보여 준다.
  let extra =
    result.state === "confirmed" && result.unsubToken
      ? prefsPanel(url.origin, result.unsubToken, result.emailLang ?? "ko")
      : "";
  if ((result.state === "confirmed" || result.state.startsWith("deepPrefs")) && result.deepToken) {
    extra += deepPanel(url.origin, result.deepToken, result.deepCategories ?? [], result.lang);
  }
  return htmlPage(title, body, result.lang, publicBase(env) ?? undefined, extra, result.state === "error" ? 500 : 200);
}

function briefEnabled(env: IngestEnv): boolean {
  const flag = (env.EMAIL_BRIEF_ENABLED ?? "true").trim().toLowerCase();
  return flag !== "false" && flag !== "0" && flag !== "off";
}

/** 심층 보고서 자동 해설(모델 글) — 키가 없으면 어차피 규칙 조립으로 내려간다 */
function deepAiEnabled(env: IngestEnv): boolean {
  const flag = (env.EMAIL_DEEP_REPORT_AI_ENABLED ?? "true").trim().toLowerCase();
  return flag !== "false" && flag !== "0" && flag !== "off";
}

/**
 * 확인 직후의 1회 발송 — 잠금을 먼저 잡고(한 번만), 잠겼으면 보내고, 실패해도 확인 자체는 건드리지 않는다.
 * 0051 이전 DB라 칸이 없으면 잠금을 못 잡으므로 발송을 건너뛴다(구독은 이미 켜져 있다).
 */
async function claimOnce(
  db: D1Database,
  column: "welcome_sent_at" | "deep_welcome_at",
  email: string,
): Promise<boolean> {
  try {
    const res = await db
      .prepare(`UPDATE email_subscribers SET ${column} = ?1 WHERE email = ?2 AND ${column} IS NULL`)
      .bind(new Date().toISOString(), email)
      .run();
    return (((res.meta as { changes?: number } | undefined)?.changes) ?? 0) > 0;
  } catch {
    return false;
  }
}

/** 한 통도 못 나갔으면 잠금을 돌려준다 — 「보냈다」가 아니라 「시도했다」로 남기지 않기 위해 */
async function releaseClaim(
  db: D1Database,
  column: "welcome_sent_at" | "deep_welcome_at",
  email: string,
): Promise<void> {
  try {
    await db.prepare(`UPDATE email_subscribers SET ${column} = NULL WHERE email = ?1 AND ${column} IS NOT NULL`).bind(email).run();
  } catch {
    // 칸이 없거나 이미 지워졌으면 그만이다
  }
}

export type ConfirmWelcomeResult = {
  /** 아침 브리핑 한 통 */
  briefing: { state: "sent" | "skipped" | "failed"; reason?: string };
  /** 고른 분야 심층 보고서 */
  deep: { state: "sent" | "skipped" | "failed"; sent?: number; failed?: number; reason?: string };
};

/**
 * 구독을 막 확인한 사람에게 **그 자리에서** 한 통씩 보낸다.
 *
 *  - 처음 확인한 구독자: 최신 자료로 만든 아침 브리핑 1통(내일 7시 메일과 같은 모양).
 *  - 이번 확인으로 심층 보고서 신청이 끝났으면: 고른 분야마다 카니우식 심층 보고서 1통.
 *  - 이미 구독 중이던 사람이 심층만 더한 경우: 브리핑은 보내지 않는다(그날 아침에 이미 받았다).
 *
 * 확인 링크를 두 번 눌러도 두 통이 되지 않게 D1의 잠금 칸(welcome_sent_at·deep_welcome_at)을 먼저 잡고,
 * Resend 쪽에는 분야·주소별 멱등 키를 붙인다. 보내기가 실패해도 확인(활성화)은 이미 끝난 뒤라 깨지지 않는다.
 */
export async function sendConfirmWelcome(env: IngestEnv, confirm: {
  state: "confirmed" | "invalid";
  email?: string;
  emailLang?: EmailLang;
  country?: string | null;
  unsubToken?: string;
  deepToken?: string;
  deepCategories?: DeepReportCategoryId[];
  firstConfirm?: boolean;
}): Promise<ConfirmWelcomeResult> {
  const out: ConfirmWelcomeResult = { briefing: { state: "skipped" }, deep: { state: "skipped" } };
  if (confirm.state !== "confirmed" || !confirm.email) return out;
  const base = publicBase(env);
  if (!mailConfigured(env) || !base) {
    return { briefing: { state: "skipped", reason: "not_configured" }, deep: { state: "skipped", reason: "not_configured" } };
  }

  const now = Date.now();
  const log = (message: string) => console.warn(`[email-welcome] ${message}`);
  const dispatch = {
    publicBase: base,
    feedBase: env.EMAIL_BRIEF_FEED_BASE?.trim() || undefined,
    // 워커→사이트 `/api/*` 읽기 가드 통과 — 워커 fetch 는 UA 도 없어 시크릿 Bearer 가 필요하다
    internalApiSecret: env.INGEST_CRON_SECRET?.trim() || undefined,
    canSend: true,
    send: (mail: { to: string; subject: string; text: string; html: string; headers?: Record<string, string>; idempotencyKey: string }) =>
      sendMail(env, mail),
    now,
    // 확인 직후 7개 분야가 나가도 같은 날·분야·언어의 원고는 한 번만 쓴다(D1 원고 보관)
    narrativeWriter: deepAiEnabled(env)
      ? createAnthropicNarrativeWriter({ apiKey: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL })
      : undefined,
    draftStore: d1DeepDraftStore(env.DB as unknown as DispatchDb, log),
    translation: {
      apiKey: env.ANTHROPIC_API_KEY?.trim() || null,
      model: env.ANTHROPIC_MODEL?.trim() || undefined,
      enabled: (env.EMAIL_LOCALE_TRANSLATION_ENABLED ?? "true").trim().toLowerCase() !== "false",
    },
    // 개장 전 트레이더 노트의 AI 1줄 — (날짜, 플랜, 언어) 하나에 한 번만. 같은 플랜·언어 구독자는 캐시를 나눠 쓴다.
    traderSummary: {
      enabled: (env.EMAIL_TRADER_SUMMARY_AI_ENABLED ?? "true").trim().toLowerCase() !== "false",
      writer: createAnthropicNarrativeWriter({
        apiKey: env.ANTHROPIC_API_KEY,
        model: env.ANTHROPIC_MODEL,
      }),
      store: d1TraderSummaryStore(env.DB as unknown as DispatchDb, (message) =>
        console.warn(`[trader-mail] ${message}`),
      ),
    },
    digestEnabled: digestEnabled(env),
    briefEnabled: briefEnabled(env),
    log,
  };

  try {
    if (confirm.firstConfirm) {
      if (await claimOnce(env.DB, "welcome_sent_at", confirm.email)) {
        const brief = await sendWelcomeBriefing(
          { ...dispatch, db: env.DB as unknown as DispatchDb },
          {
            email: confirm.email,
            lang: confirm.emailLang ?? "ko",
            country: confirm.country ?? "",
            unsubToken: confirm.unsubToken ?? "",
          },
        );
        out.briefing = brief.sent ? { state: "sent" } : { state: "failed", reason: brief.reason };
        if (!brief.sent) await releaseClaim(env.DB, "welcome_sent_at", confirm.email);
      } else {
        out.briefing = { state: "skipped", reason: "already-sent" };
      }
    } else {
      out.briefing = { state: "skipped", reason: "already-subscribed" };
    }

    const categories = confirm.deepCategories ?? [];
    if (categories.length > 0 && confirm.deepToken) {
      if (await claimOnce(env.DB, "deep_welcome_at", confirm.email)) {
        const deep = await sendDeepReportBatch(
          dispatch,
          {
            email: confirm.email,
            lang: confirm.emailLang ?? "ko",
            country: confirm.country ?? "",
            categories,
            unsubscribeUrl: emailActionUrl(base, "unsubscribe", confirm.deepToken),
          },
        );
        out.deep = deep.sent > 0
          ? { state: "sent", sent: deep.sent, failed: deep.failed }
          : { state: "failed", sent: 0, failed: deep.failed, reason: deep.reason ?? "send_failed" };
        if (deep.sent === 0) await releaseClaim(env.DB, "deep_welcome_at", confirm.email);
      } else {
        out.deep = { state: "skipped", reason: "already-sent" };
      }
    }
  } catch (error) {
    log(error instanceof Error ? error.message : "welcome send failed");
  }
  return out;
}

/**
 * 하루 한 번의 발송 — 실제 순서는 `src/lib/insight/dailyBriefingDispatch.ts`가 갖고 있다.
 * 여기서는 워커의 D1·Resend를 그 순서에 끼워 넣기만 한다(같은 순서를 화면·테스트에서도 쓸 수 있게).
 */
export async function runDailyEmailDigest(
  env: IngestEnv,
  opts: { force?: boolean; now?: number; retryOnly?: boolean; fetchImpl?: typeof fetch } = {},
): Promise<DigestRunResult> {
  const base = publicBase(env);
  return runDailyBriefing({
    db: env.DB as unknown as DispatchDb,
    publicBase: base ?? "",
    canSend: mailConfigured(env),
    digestEnabled: digestEnabled(env),
    briefEnabled: briefEnabled(env),
    feedBase: env.EMAIL_BRIEF_FEED_BASE?.trim() || undefined,
    // 워커→사이트 `/api/*` 읽기 가드 통과 — 워커 fetch 는 UA 도 없어 시크릿 Bearer 가 필요하다
    internalApiSecret: env.INGEST_CRON_SECRET?.trim() || undefined,
    translation: {
      apiKey: env.ANTHROPIC_API_KEY?.trim() || null,
      model: env.ANTHROPIC_MODEL?.trim() || undefined,
      enabled: (env.EMAIL_LOCALE_TRANSLATION_ENABLED ?? "true").trim().toLowerCase() !== "false",
    },
    // 개장 전 트레이더 노트의 AI 1줄 — (날짜, 플랜, 언어) 하나에 한 번만. 같은 플랜·언어 구독자는 캐시를 나눠 쓴다.
    traderSummary: {
      enabled: (env.EMAIL_TRADER_SUMMARY_AI_ENABLED ?? "true").trim().toLowerCase() !== "false",
      writer: createAnthropicNarrativeWriter({
        apiKey: env.ANTHROPIC_API_KEY,
        model: env.ANTHROPIC_MODEL,
      }),
      store: d1TraderSummaryStore(env.DB as unknown as DispatchDb, (message) =>
        console.warn(`[trader-mail] ${message}`),
      ),
    },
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
    retryOnly: opts.retryOnly,
    fetchImpl: opts.fetchImpl,
    log: (message) => console.warn(`[email-digest] ${message}`),
  });
}

export async function handleEmailRequest(
  request: Request,
  env: IngestEnv,
  url: URL,
  ctx?: ExecutionContext,
): Promise<Response | null> {
  if (!url.pathname.startsWith("/email/")) return null;

  if (url.pathname === "/email/subscribe" && request.method === "POST") {
    try {
      const body = (await request.json()) as {
        email?: unknown;
        lang?: unknown;
        country?: unknown;
        company?: unknown;
        consent?: unknown;
        deepReport?: unknown;
        daily?: unknown;
        deepCategories?: unknown;
        tier?: unknown;
      };
      const result = await subscribeEmail(
        env,
        {
          email: typeof body.email === "string" ? body.email : "",
          // 고른 값이 없으면 undefined로 넘긴다 — 워커는 이 요청의 헤더로 감지한다.
          lang: body.lang,
          country: body.country,
          company: typeof body.company === "string" ? body.company : "",
          consent: body.consent === true,
          deepReport: body.deepReport === true,
          daily: body.daily === false ? false : undefined,
          deepCategories: body.deepCategories,
          tier: body.tier,
        },
        request,
      );
      return json(result.body, result.status);
    } catch (error) {
      const missing = error instanceof Error && /no such (table|column)/i.test(error.message);
      return json(
        { ok: false, error: missing ? "migration_missing" : "subscribe_failed" },
        missing ? 503 : 500,
      );
    }
  }

  if (url.pathname === "/email/confirm" && request.method === "GET") {
    try {
      const result = await confirmEmail(env.DB, url.searchParams.get("token") ?? "", url.searchParams.get("cats"));
      if (result.state === "confirmed") {
        // 사이트(/email/confirm)는 워커에 8초만 기다렸다 답을 받는다 — 응답을 붙잡지 않고 뒤에서 보낸다.
        const task = sendConfirmWelcome(env, result).catch((error) => {
          console.warn("[email-welcome]", error instanceof Error ? error.message : error);
        });
        if (ctx) ctx.waitUntil(task);
        else await task;
      }
      return actionResponse(request, url, result, env);
    } catch (error) {
      // 토큰이 무효인 것이 아니라 확인 처리(DB)가 실패한 것이다 — invalid 로 뭉뚱그리면
      // 사용자는 원인을 알 수 없고 서버 쪽 오류도 로그에 남지 않는다. 토큰 원문은 남기지 않는다.
      console.error("[email-confirm] confirm failed:", error instanceof Error ? error.message : String(error));
      return actionResponse(request, url, { state: "error", lang: "ko" }, env);
    }
  }

  if (url.pathname === "/email/unsubscribe" && (request.method === "GET" || request.method === "POST")) {
    try {
      const result = await unsubscribeEmail(env.DB, url.searchParams.get("token") ?? "");
      if (result.state === "unsubscribed" && result.kind === "deep") {
        return actionResponse(request, url, { state: "unsubscribedDeep", lang: result.lang }, env);
      }
      return actionResponse(request, url, result, env);
    } catch {
      return actionResponse(request, url, { state: "invalid", lang: "ko" }, env);
    }
  }

  if (url.pathname === "/email/prefs" && (request.method === "GET" || request.method === "POST")) {
    const token = url.searchParams.get("token") ?? "";
    const set = url.searchParams.get("set");
    try {
      if (set && normalizeEmailLang(set)) {
        const result = await changeEmailPrefs(env.DB, token, set);
        if (result.state === "invalid") return actionResponse(request, url, { state: "invalid", lang: "ko" }, env);
        return actionResponse(
          request,
          url,
          { state: "prefsSaved", lang: result.lang, emailLang: result.emailLang, unsubToken: token },
          env,
        );
      }
      const row = await rowByToken(env.DB, "unsub_token", token);
      if (!row) return actionResponse(request, url, { state: "invalid", lang: "ko" }, env);
      return actionResponse(
        request,
        url,
        { state: "prefs", lang: langOf(row.lang), emailLang: normalizeEmailLang(row.lang) ?? "ko", unsubToken: token },
        env,
      );
    } catch {
      return actionResponse(request, url, { state: "invalid", lang: "ko" }, env);
    }
  }

  if (url.pathname === "/email/deep-prefs" && (request.method === "GET" || request.method === "POST")) {
    const token = url.searchParams.get("token") ?? "";
    try {
      if (request.method === "POST") {
        const form = await request.formData().catch(() => null);
        const picked = form ? form.getAll("cat").map(String) : [];
        const result = await changeDeepCategories(env.DB, token, picked);
        if (result.state === "invalid") return actionResponse(request, url, { state: "invalid", lang: "ko" }, env);
        // 폼은 눈으로 보는 화면이라 POST에도 쪽지를 돌려준다(JSON은 ?format=json 으로만).
        const wantJson = url.searchParams.get("format") === "json";
        if (wantJson) return json({ ok: result.state === "saved", state: result.state });
        const [title, body] = COPY[result.state === "saved" ? "deepPrefsSaved" : "deepPrefsEmpty"][result.lang];
        return htmlPage(
          title,
          body,
          result.lang,
          publicBase(env) ?? undefined,
          deepPanel(url.origin, token, result.categories ?? [], result.lang),
        );
      }
      const row = await rowByToken(env.DB, "deep_unsub_token", token);
      if (!row || row.deep_report !== 1) return actionResponse(request, url, { state: "invalid", lang: "ko" }, env);
      return actionResponse(
        request,
        url,
        {
          state: "deepPrefs",
          lang: langOf(row.lang),
          deepToken: token,
          deepCategories: normalizeDeepCategories(row.deep_categories),
        },
        env,
      );
    } catch {
      return actionResponse(request, url, { state: "invalid", lang: "ko" }, env);
    }
  }

  if (url.pathname === "/email/digest" && request.method === "POST") {
    const header = request.headers.get("authorization") || "";
    const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const secret = env.INGEST_CRON_SECRET?.trim() ?? "";
    const allowed = secret
      ? verifyWorkerSecret(request, "email-digest", bearer, secret)
      : env.ALLOW_UNAUTHENTICATED_INGEST === "true";
    if (!allowed) return json({ error: "unauthorized" }, 401);
    let force = url.searchParams.get("force") === "1";
    if (!force && (request.headers.get("content-type") || "").includes("application/json")) {
      const body = (await request.json().catch(() => ({}))) as { force?: boolean };
      force = body.force === true;
    }
    try {
      const result = await runDailyEmailDigest(env, { force });
      return json({ ok: true, ...result });
    } catch (error) {
      return json(
        { ok: false, error: error instanceof Error ? error.message : "digest failed" },
        500,
      );
    }
  }

  return json({ error: "not found" }, 404);
}
