/**
 * 이메일 구독 — 접수, 확인, 해지, 하루 한 번 발송 (Resend).
 * 키(RESEND_API_KEY)와 보내는 주소(EMAIL_FROM)가 없으면 보내지 않는다.
 *
 * 하루 한 번 가는 메일은 「매일 아침 브리핑」(한국 시사점 브리핑 본문)이다. 사이트의 읽기 API에서 화면과 같은
 * 뉴스·공식 문서를 받아 만들고, 만들지 못한 날(원천 실패·새 소식 없음)에만 해상 요약(buildDigest)으로 대신한다.
 * 같은 한국시간 날짜에는 한 번만 나간다(email_digest_runs의 날짜 키가 잠금이다).
 */
import type { IngestEnv } from "./env";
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
  langOptionLabel,
  normalizeEmailLang,
  resolveBriefEdition,
  type BriefEdition,
  type EmailLang,
} from "../../../src/lib/emailGeo";
import { C, EMAIL_CSS, FONT, a } from "../../../src/lib/emailTheme";
import {
  runDailyBriefing,
  type DispatchDb,
} from "../../../src/lib/insight/dailyBriefingDispatch";

export { EMAIL_DIGEST_CRON };

const CONFIRM_COOLDOWN_MS = 30 * 60 * 1000;
const HOURLY_CAP = 40;
const RETRY_GAP_MS = 15 * 60 * 1000;
const GIVE_UP_MS = 6 * 3_600_000;
const TOKEN_RE = /^[a-f0-9]{64}$/;

function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i += 1) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

type SubRow = {
  email: string;
  lang: string;
  /** 접속 국가(ISO alpha-2). 모르는 옛 행은 빈 문자열 */
  country?: string | null;
  status: string;
  unsub_token: string;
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

/**
 * 확인·해지 결과를 워커 주소에서 바로 열었을 때 보여 주는 쪽지.
 * 사이트의 /email/done 과 같은 미색 종이·짙은 잉크를 쓰고, 좁은 화면과 다크 모드도 따라간다.
 * `extraHtml`은 부르는 쪽이 만든 작은 덧붙임(브리핑 판을 바꾸는 링크 등) — 이미 이스케이프된 HTML만 넘긴다.
 */
function htmlPage(
  title: string,
  body: string,
  lang: DigestLang = "ko",
  homeUrl?: string,
  extraHtml = "",
): Response {
  const ko = lang === "ko";
  const home = homeUrl
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" ${a("ctaWrap")}><a href="${escapeHtml(homeUrl)}" ${a("cta")}>${ko ? "지구본 열기" : "Open the globe"} →</a></td></tr></table>`
    : "";
  const foot = ko
    ? "conflict-view · 하루 한 번만 보냅니다. 메일 맨 아래 「수신 해지」 한 번으로 언제든 그칠 수 있습니다."
    : "conflict-view · one email a day. One click on “Unsubscribe” in any email stops it.";
  const html =
    `<!doctype html><html lang="${ko ? "ko" : "en"}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">` +
    `<meta name="color-scheme" content="light dark"><title>${escapeHtml(title)} · conflict-view</title>` +
    `${EMAIL_CSS}<style>body{margin:0}@media (prefers-color-scheme:dark){body{background:#16140f!important}}</style></head>` +
    `<body style="margin:0;background:${C.page};font-family:${FONT}">` +
    `<main style="max-width:34rem;margin:0 auto;padding:28px 16px 56px">` +
    `<div ${a("frame")}>` +
    `<div ${a("band")}>conflict-view<span ${a("bandDate")}>${ko ? "매일 아침 브리핑" : "Daily briefing"}</span></div>` +
    `<div ${a("body")}><h1 ${a("mailTitle")}>${escapeHtml(title)}</h1><p ${a("mailLead")}>${escapeHtml(body)}</p>${extraHtml}${home}</div>` +
    `</div><p ${a("foot")}>${escapeHtml(foot)}</p>` +
    `</main></body></html>`;
  return new Response(html, {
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

async function sendMail(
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
  const from = env.EMAIL_FROM?.trim();
  if (!key || !from) return { ok: false, error: "not_configured" };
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
  input: { email: string; lang?: unknown; country?: unknown; company?: string; consent?: boolean; deepReport?: boolean },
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

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  if (await hourlyCapReached(env.DB, now)) return { status: 200, body: { ok: true, edition: geo.edition } };

  const deep = input.deepReport === true;
  const cooldown = new Date(now - CONFIRM_COOLDOWN_MS).toISOString();

  // 이미 구독 중인 주소가 심층 보고서를 더 신청하면, 그 주소 주인이 맞는지 확인 메일을 한 번 더 보낸다.
  // 폼에 남의 주소를 적어 몰래 신청하는 것을 막으려는 것이다. 확인 링크를 누르기 전에는 신청이 켜지지 않는다.
  if (deep) {
    const existing = await env.DB.prepare(`SELECT status, deep_report FROM email_subscribers WHERE email = ?1`)
      .bind(email)
      .first<{ status: string; deep_report: number }>();
    if (existing?.status === "active") {
      if (existing.deep_report === 1) return { status: 200, body: { ok: true, edition: geo.edition } };
      const token = randomToken();
      const upd = await env.DB.prepare(
        `UPDATE email_subscribers
         SET confirm_token = ?1, confirm_sent_at = ?2, deep_report_pending = 1
         WHERE email = ?3 AND status = 'active' AND (confirm_sent_at IS NULL OR confirm_sent_at <= ?4)`,
      )
        .bind(token, nowIso, email, cooldown)
        .run();
      if (((upd.meta as { changes?: number } | undefined)?.changes ?? 0) === 0) {
        return { status: 200, body: { ok: true, edition: geo.edition } };
      }
      const mail = buildConfirmMail({ confirmUrl: emailActionUrl(base, "confirm", token), deepReport: true }, geo.lang === "ko" ? "ko" : "en");
      const sentDeep = await sendMail(env, {
        to: email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        idempotencyKey: `straitdesk-confirm-${token}`,
      });
      if (!sentDeep.ok) {
        await env.DB.prepare(
          `UPDATE email_subscribers SET confirm_sent_at = NULL, confirm_token = NULL, deep_report_pending = 0 WHERE email = ?1 AND status = 'active'`,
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
  const res = await env.DB.prepare(
    `INSERT INTO email_subscribers (
       email, lang, country, status, confirm_token, unsub_token, created_at, confirm_sent_at, consent_at, deep_report_pending
     ) VALUES (?1, ?2, ?3, 'pending', ?4, ?5, ?6, ?6, ?6, ?8)
     ON CONFLICT(email) DO UPDATE SET
       lang = excluded.lang,
       country = excluded.country,
       status = 'pending',
       confirm_token = excluded.confirm_token,
       unsub_token = excluded.unsub_token,
       confirm_sent_at = excluded.confirm_sent_at,
       consent_at = excluded.consent_at,
       deep_report_pending = excluded.deep_report_pending,
       deep_report = 0,
       unsubscribed_at = NULL
     WHERE email_subscribers.status != 'active'
       AND (email_subscribers.confirm_sent_at IS NULL OR email_subscribers.confirm_sent_at <= ?7)`,
  )
    .bind(email, geo.lang, geo.country ?? "", confirmToken, unsubToken, nowIso, cooldown, deep ? 1 : 0)
    .run();
  const changed = (res.meta as { changes?: number } | undefined)?.changes ?? 0;
  if (changed === 0) return { status: 200, body: { ok: true, edition: geo.edition } };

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
      `UPDATE email_subscribers SET confirm_sent_at = NULL WHERE email = ?1 AND status = 'pending'`,
    )
      .bind(email)
      .run();
    return { status: 502, body: { ok: false, error: "send_failed" } };
  }
  return { status: 200, body: { ok: true, edition: geo.edition } };
}

async function rowByToken(
  db: D1Database,
  column: "confirm_token" | "unsub_token",
  token: string,
): Promise<SubRow | null> {
  if (!TOKEN_RE.test(token)) return null;
  return db
    .prepare(
      `SELECT email, lang, country, status, unsub_token FROM email_subscribers WHERE ${column} = ?1`,
    )
    .bind(token)
    .first<SubRow>();
}

export async function confirmEmail(
  db: D1Database,
  token: string,
): Promise<{ state: "confirmed" | "invalid"; lang: DigestLang; emailLang?: EmailLang; unsubToken?: string }> {
  const row = await rowByToken(db, "confirm_token", token);
  if (!row || row.status === "unsubscribed") return { state: "invalid", lang: "ko" };
  const lang = langOf(row.lang);
  const emailLang = normalizeEmailLang(row.lang) ?? "ko";
  await db
    .prepare(
      `UPDATE email_subscribers
       SET status = 'active', confirmed_at = ?1, confirm_token = NULL,
           deep_report = CASE WHEN deep_report_pending = 1 THEN 1 ELSE deep_report END,
           deep_report_at = CASE WHEN deep_report_pending = 1 THEN ?1 ELSE deep_report_at END,
           deep_report_pending = 0
       WHERE confirm_token = ?2`,
    )
    .bind(new Date().toISOString(), token)
    .run();
  return { state: "confirmed", lang, emailLang, unsubToken: row.unsub_token };
}

export async function unsubscribeEmail(
  db: D1Database,
  token: string,
): Promise<{ state: "unsubscribed" | "invalid"; lang: DigestLang }> {
  const row = await rowByToken(db, "unsub_token", token);
  if (!row) return { state: "invalid", lang: "ko" };
  const lang = langOf(row.lang);
  if (row.status !== "unsubscribed") {
    await db
      .prepare(
        `UPDATE email_subscribers
         SET status = 'unsubscribed', unsubscribed_at = ?1, confirm_token = NULL,
             deep_report = 0, deep_report_pending = 0
         WHERE unsub_token = ?2`,
      )
      .bind(new Date().toISOString(), token)
      .run();
  }
  return { state: "unsubscribed", lang };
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
    ko: ["구독이 확인되었습니다", "내일 아침 7시(한국시간)부터 매일 브리핑이 도착합니다. 전선별 새 소식과 공식 문서 원문, 한국 시사점을 한 통에 담습니다. 언제든 메일 아래 「수신 해지」 한 번으로 그칠 수 있습니다."],
    en: ["You're subscribed", "Your first daily briefing arrives tomorrow at 07:00 KST (22:00 UTC): what changed on each front in the last 24 hours, with the primary documents behind it. This is the global English edition — the Korean edition adds what it means for Korea. One click on “Unsubscribe” stops it at any time."],
  },
  unsubscribed: {
    ko: ["수신을 해지했습니다", "더 이상 메일이 가지 않습니다. 다시 받으려면 같은 주소로 신청하고 확인 버튼을 누르면 됩니다."],
    en: ["Unsubscribed", "No further emails will be sent. To start again, subscribe with the same address and press the confirmation button."],
  },
  invalid: {
    ko: ["링크가 유효하지 않습니다", "이미 확인했거나 주소가 바뀌었을 수 있습니다."],
    en: ["This link is not valid", "It may already have been used, or the address may have changed."],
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

function actionResponse(
  request: Request,
  url: URL,
  result: { state: keyof typeof COPY; lang: DigestLang; emailLang?: EmailLang; unsubToken?: string },
  env: IngestEnv,
): Response {
  const wantJson =
    url.searchParams.get("format") === "json" ||
    (request.headers.get("accept") || "").includes("application/json");
  if (wantJson || request.method === "POST") {
    return json({ ok: result.state !== "invalid", state: result.state });
  }
  const [title, body] = COPY[result.state][result.lang];
  // 확인 직후 — 마음에 안 드는 판이면 여기서 바로 바꿀 수 있게 두 판을 함께 보여 준다.
  const extra =
    result.state === "confirmed" && result.unsubToken
      ? prefsPanel(url.origin, result.unsubToken, result.emailLang ?? "ko")
      : "";
  return htmlPage(title, body, result.lang, publicBase(env) ?? undefined, extra);
}

function briefEnabled(env: IngestEnv): boolean {
  const flag = (env.EMAIL_BRIEF_ENABLED ?? "true").trim().toLowerCase();
  return flag !== "false" && flag !== "0" && flag !== "off";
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
    translation: {
      apiKey: env.ANTHROPIC_API_KEY?.trim() || null,
      model: env.ANTHROPIC_MODEL?.trim() || undefined,
      enabled: (env.EMAIL_LOCALE_TRANSLATION_ENABLED ?? "true").trim().toLowerCase() !== "false",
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
      const result = await confirmEmail(env.DB, url.searchParams.get("token") ?? "");
      return actionResponse(request, url, result, env);
    } catch {
      return actionResponse(request, url, { state: "invalid", lang: "ko" }, env);
    }
  }

  if (url.pathname === "/email/unsubscribe" && (request.method === "GET" || request.method === "POST")) {
    try {
      const result = await unsubscribeEmail(env.DB, url.searchParams.get("token") ?? "");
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

  if (url.pathname === "/email/digest" && request.method === "POST") {
    const header = request.headers.get("authorization") || "";
    const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const secret = env.INGEST_CRON_SECRET?.trim() ?? "";
    const allowed = secret
      ? safeEqual(bearer, secret)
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
