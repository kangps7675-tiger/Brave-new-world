import {
  EMAIL_DIGEST_CRON,
  buildDigest,
  digestWindow,
  emailActionUrl,
  type DigestLang,
} from "../emailDigest";
import { needsTranslation, resolveBriefEdition, resolveBriefLang, type EmailLang } from "../emailGeo";
import {
  pickDigestIncidents,
  pickDigestQuotes,
  type NgaDigestRow,
  type QuoteDigestRow,
  type UkmtoDigestRow,
} from "../emailDigestPick";
import { briefForEmail } from "./briefForEmail";
import { mergeDocLists, recentDocsQuery, standingDocsQuery, STANDING_DOC_DAYS } from "../officialDocs/docWindows";
import {
  buildLocalePlan,
  renderLocaleBriefMail,
  translateLocalePlan,
  type LocalePlan,
} from "./briefLocale";
import { buildBriefFromFeeds, docsFromPayload, newsFromPayload, primarySourcesFromDocs } from "./briefFeeds";
import { resolveBriefRef } from "./briefEmailResolve";
import { buildGlobalBriefMail, countGlobalBriefItems } from "./globalBriefMail";
import type { KoreaBrief } from "./koreaBrief";
import { buildBriefMail, countBriefItems } from "./koreaBriefMail";
import type { PrimarySourceInput } from "./primarySources";

/**
 * 하루 한 번 가는 메일의 발송 순서 — 접수·확인·해지와 분리해 여기서만 정한다.
 *
 * 1. 같은 한국시간 날짜의 실행 기록을 먼저 잡는다(email_digest_runs). 화면·워커가 같이 돌아도 하루 한 번.
 * 2. 구독자를 판(edition)으로 가른다 — `kr`(한국 시점 한국어)과 `global-en`(글로벌 영어 원문). 판과 언어는 구독자가
 *    저장한 국가·언어로 정해진다(`resolveBriefEdition`·`resolveBriefLang`) — 감지는 접수할 때 끝내고, 발송은 저장된 값만 본다.
 * 3. 판마다 사이트의 읽기 API에서 화면과 같은 뉴스·공식 문서를 받아 브리핑을 만든다(한국어 판·영어 판 각각).
 *    글로벌 판 구독자가 영어 밖의 언어를 골랐으면, 그 **언어별로 딱 한 번** 번역해(같은 날 같은 언어 구독자가 나눠 쓴다)
 *    그 언어로 렌더링한다. 구독자가 없는 언어는 부르지 않고(비용 0원), 키가 없거나 실패하면 영어 원문으로 보낸다.
 * 4. 못 만들면(원천 장애·새 소식 없음) 해상 요약으로 대신하고, 그것도 없으면 빈 메일을 보내지 않는다.
 * 5. 구독자마다 다른 해지 링크와 List-Unsubscribe 헤더를 달고, 같은 날짜·같은 주소에는 한 번만 보낸다.
 *
 * D1·Resend·fetch는 부르는 쪽이 넣는다(워커는 실제 서비스, 테스트는 가짜) — 이 파일은 그 셋만 쓰는 순수한 순서다.
 */

export { EMAIL_DIGEST_CRON };

const RETRY_GAP_MS = 15 * 60 * 1000;
const GIVE_UP_MS = 6 * 3_600_000;

type ResultList<T> = { results?: T[] };

export type DispatchStmt = {
  bind(...values: unknown[]): DispatchStmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<ResultList<T>>;
  run(): Promise<{ meta?: { changes?: number } }>;
};

export type DispatchDb = { prepare(sql: string): DispatchStmt };

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
  idempotencyKey: string;
};

export type DispatchOptions = {
  db: DispatchDb;
  /** 확인·해지·웹 보기 링크의 공개 주소 */
  publicBase: string;
  /** Resend 키와 보내는 주소가 갖춰졌는가 */
  canSend: boolean;
  send: (mail: OutgoingMail) => Promise<{ ok: boolean; error?: string }>;
  /** 브리핑 재료를 받아 올 사이트. 비우면 publicBase */
  feedBase?: string;
  now?: number;
  force?: boolean;
  retryOnly?: boolean;
  briefEnabled?: boolean;
  digestEnabled?: boolean;
  /**
   * 언어별 번역 — 서버 Anthropic 키. 없으면 비영어 구독자는 글로벌 영어 판 그대로 받는다(발송은 계속된다).
   * `enabled: false`는 번역을 끄는 스위치(비용 점검용).
   */
  translation?: { apiKey?: string | null; model?: string; enabled?: boolean };
  fetchImpl?: typeof fetch;
  log?: (message: string) => void;
};

export type DailyDispatchResult = {
  skipped: boolean;
  reason?: string;
  dateKey?: string;
  /** 판별 발송 수 — kr = 한국 시점 한국어, globalEn = 글로벌 판(영어 원문 + 번역 포함) */
  editions?: { kr: number; globalEn: number };
  /** 번역해 보낸 언어별 수 — 예: { ja: 2, de: 1 }. 번역이 없던 날은 비어 있다 */
  locales?: Record<string, number>;
  /** 이번 발송의 본문: 매일 아침 브리핑(brief) 또는 대체 해상 요약(maritime) */
  mode?: "brief" | "maritime";
  /** 브리핑에 실린 새 소식·공식 문서 수(한국어 판 기준, 글로벌 판만 있으면 그 판 기준) */
  news?: number;
  docs?: number;
  incidents?: number;
  quotes?: number;
  recipients?: number;
  sent?: number;
  failed?: number;
  /** 브리핑 원천을 못 받았을 때의 이유(해상 요약으로 대신 나갔다는 뜻) */
  briefError?: string;
};

type SubRow = { email: string; lang: string; status: string; unsub_token: string; country?: string | null };
type RunRow = { window_date: string; started_at: string; finished_at: string | null };

type BriefLoad = {
  brief: KoreaBrief | null;
  primarySources: PrimarySourceInput[];
  error: string | null;
};

/** 대체 해상 요약은 두 언어만 있다 — 한국 판은 ko, 그 밖(번역 대상 포함)은 en */
const digestLangOf = (sub: SubRow): DigestLang => (resolveBriefLang(sub.country, sub.lang) === "ko" ? "ko" : "en");
const trimBase = (base: string) => base.replace(/\/+$/, "");

async function emailKey(email: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

async function fetchJson(url: string, fetchImpl: typeof fetch, timeoutMs = 15_000): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`feed ${res.status} ${new URL(url).pathname}`);
  return res.json();
}

/** 오늘 소식·최근 문서를 받는 창(일). 메일의 「새 소식」은 24시간이지만, 최근 며칠 문서까지 함께 본다 */
export const BRIEF_DOC_DAYS = 90;

/**
 * 사이트의 읽기 API에서 화면과 같은 뉴스·공식 문서를 받아 브리핑을 세운다.
 * 원천이 죽어 있으면 error만 남기고 brief=null — 부르는 쪽이 해상 요약으로 대신한다(메일을 통째로 건너뛰지 않는다).
 * `lang`은 어느 판의 재료인가 — `en`이면 영어 뉴스 스냅샷(`?lang=en`)을 받아 기사·문서 제목을 영어로 고른다.
 */
async function loadDailyBrief(
  base: string,
  now: number,
  fetchImpl: typeof fetch,
  lang: DigestLang = "ko",
): Promise<BriefLoad> {
  try {
    const [newsRaw, docsRaw, standingRaw] = await Promise.all([
      fetchJson(`${base}/api/news-stream?lang=${lang}`, fetchImpl),
      // 소식은 24시간만 싣지만, 관보·근거법령은 오늘 사건의 배경으로 과거 문서도 쓴다 — 석 달치를 받아 온다.
      fetchJson(`${base}${recentDocsQuery(BRIEF_DOC_DAYS)}`, fetchImpl),
      // 몇 해 전 조약·협정은 석 달 창 밖에 있다 — 갈래를 좁혀 10년 창에서 따로 받는다(실패해도 계속).
      fetchJson(`${base}${standingDocsQuery()}`, fetchImpl).catch(() => ({ docs: [] })),
    ]);
    const news = newsFromPayload(newsRaw);
    const docs = mergeDocLists(docsFromPayload(docsRaw), docsFromPayload(standingRaw));
    const brief = buildBriefFromFeeds({ news, docs, now, lang });
    // 1차 자료 목록도 10년 창으로 — 오래된 조약은 briefForEmail의 강한 관련성 판정을 통과할 때만 남는다
    return { brief, primarySources: primarySourcesFromDocs(docs, now, { days: STANDING_DOC_DAYS, max: 40 }), error: null };
  } catch (error) {
    return {
      brief: null,
      primarySources: [],
      error: (error instanceof Error ? error.message : "brief feed failed").slice(0, 180),
    };
  }
}

async function loadIncidents(
  db: DispatchDb,
  window: { startMs: number; endMs: number },
  lang: DigestLang,
) {
  const since = new Date(window.startMs - 3_600_000).toISOString();
  const uk = await db
    .prepare(
      `SELECT id, incident_type_name, place, region, vessel_name, vessel_type,
              utc_date_of_incident, utc_date_created, first_seen_at, lat, lng
       FROM ukmto_incidents
       WHERE first_seen_at IS NOT NULL AND first_seen_at >= ?1
       ORDER BY first_seen_at DESC
       LIMIT 80`,
    )
    .bind(since)
    .all<{
      id: string;
      incident_type_name: string;
      place: string | null;
      region: string | null;
      vessel_name: string | null;
      vessel_type: string | null;
      utc_date_of_incident: string | null;
      utc_date_created: string | null;
      first_seen_at: string | null;
      lat: number;
      lng: number;
    }>();
  const nga = await db
    .prepare(
      `SELECT id, description, warning_date, lat, lng
       FROM navarea_features
       WHERE source = 'nga' AND warning_date >= ?1
       ORDER BY warning_date DESC
       LIMIT 200`,
    )
    .bind(since)
    .all<{
      id: string;
      description: string;
      warning_date: string;
      lat: number | null;
      lng: number | null;
    }>();
  const ukmto: UkmtoDigestRow[] = (uk.results ?? []).map((r) => ({
    id: r.id,
    incidentTypeName: r.incident_type_name,
    place: r.place,
    region: r.region,
    vesselName: r.vessel_name,
    vesselType: r.vessel_type,
    utcDateOfIncident: r.utc_date_of_incident,
    utcDateCreated: r.utc_date_created,
    firstSeenAt: r.first_seen_at,
    lat: r.lat,
    lng: r.lng,
  }));
  const ngaRows: NgaDigestRow[] = (nga.results ?? []).map((r) => ({
    id: r.id,
    description: r.description,
    warningDate: r.warning_date,
    lat: r.lat,
    lng: r.lng,
  }));
  return pickDigestIncidents(ukmto, ngaRows, window, lang);
}

async function loadQuotes(db: DispatchDb, window: { startMs: number; endMs: number }) {
  const since = new Date(window.startMs).toISOString();
  const until = new Date(window.endMs).toISOString();
  const rows = await db
    .prepare(
      `SELECT region, rate_pct, rate_high_pct, rate_prev_pct, direction, outlet, headline, url,
              published_at, ingested_at
       FROM war_risk_quotes
       WHERE ingested_at >= ?1 AND ingested_at < ?2 AND rate_pct IS NOT NULL`,
    )
    .bind(since, until)
    .all<{
      region: string;
      rate_pct: number | null;
      rate_high_pct: number | null;
      rate_prev_pct: number | null;
      direction: string | null;
      outlet: string | null;
      headline: string;
      url: string;
      published_at: string | null;
      ingested_at: string | null;
    }>();
  const mapped: QuoteDigestRow[] = (rows.results ?? []).map((r) => ({
    region: r.region,
    ratePct: r.rate_pct,
    rateHighPct: r.rate_high_pct,
    ratePrevPct: r.rate_prev_pct,
    direction: r.direction,
    outlet: r.outlet,
    headline: r.headline,
    url: r.url,
    publishedAt: r.published_at,
    ingestedAt: r.ingested_at,
  }));
  return pickDigestQuotes(mapped, window);
}

/** 하루 한 번의 발송을 끝까지 진행한다. 같은 날짜에 두 번 불러도 두 번째는 아무것도 보내지 않는다. */
export async function runDailyBriefing(options: DispatchOptions): Promise<DailyDispatchResult> {
  const { db, publicBase } = options;
  const log = options.log ?? (() => {});
  if (options.digestEnabled === false) return { skipped: true, reason: "disabled" };
  if (!publicBase) return { skipped: true, reason: "no_public_base" };
  const base = trimBase(publicBase);
  if (!options.canSend) return { skipped: true, reason: "not_configured" };

  const now = options.now ?? Date.now();
  const fetchImpl = options.fetchImpl ?? fetch;
  const window = digestWindow(now);

  if (options.retryOnly) {
    const existing = await db
      .prepare(`SELECT window_date, started_at, finished_at FROM email_digest_runs WHERE window_date = ?1`)
      .bind(window.dateKey)
      .first<RunRow>();
    if (!existing || existing.finished_at) return { skipped: true, reason: "nothing-to-retry" };
  }

  if (options.force) {
    await db.prepare(`DELETE FROM email_digest_runs WHERE window_date = ?1`).bind(window.dateKey).run();
  }

  const nowIso = new Date(now).toISOString();
  const claim = await db
    .prepare(
      `INSERT INTO email_digest_runs (window_date, started_at) VALUES (?1, ?2)
     ON CONFLICT(window_date) DO NOTHING`,
    )
    .bind(window.dateKey, nowIso)
    .run();
  const claimed = ((claim.meta as { changes?: number } | undefined)?.changes ?? 0) > 0;
  if (!claimed) {
    const existing = await db
      .prepare(`SELECT window_date, started_at, finished_at FROM email_digest_runs WHERE window_date = ?1`)
      .bind(window.dateKey)
      .first<RunRow>();
    if (!existing) return { skipped: true, reason: "claim-failed", dateKey: window.dateKey };
    if (existing.finished_at) return { skipped: true, reason: "already-sent", dateKey: window.dateKey };
    const started = Date.parse(existing.started_at);
    if (Number.isFinite(started) && now - started < RETRY_GAP_MS) {
      return { skipped: true, reason: "in-progress", dateKey: window.dateKey };
    }
    if (Number.isFinite(started) && now - started > GIVE_UP_MS) {
      await db
        .prepare(`UPDATE email_digest_runs SET finished_at = ?1, error = 'gave-up' WHERE window_date = ?2 AND finished_at IS NULL`)
        .bind(nowIso, window.dateKey)
        .run();
      return { skipped: true, reason: "gave-up", dateKey: window.dateKey };
    }
    await db
      .prepare(`UPDATE email_digest_runs SET started_at = ?1, error = NULL WHERE window_date = ?2 AND finished_at IS NULL`)
      .bind(nowIso, window.dateKey)
      .run();
  }

  const finish = async (patch: {
    incidents: number;
    quotes: number;
    recipients: number;
    sent: number;
    error: string | null;
    done: boolean;
  }) => {
    await db
      .prepare(
        `UPDATE email_digest_runs
       SET finished_at = ?1, incident_count = ?2, quote_count = ?3,
           recipient_count = ?4, sent = ?5, error = ?6
       WHERE window_date = ?7`,
      )
      .bind(
        patch.done ? new Date().toISOString() : null,
        patch.incidents,
        patch.quotes,
        patch.recipients,
        patch.sent,
        patch.error,
        window.dateKey,
      )
      .run();
  };

  try {
    // 1) 구독자와 판 — 저장된 국가·언어로만 가른다. 감지(헤더)는 접수할 때 이미 끝났다.
    const subs = await db
      .prepare(`SELECT email, lang, status, unsub_token, country FROM email_subscribers WHERE status = 'active'`)
      .all<SubRow>();
    const recipients = subs.results ?? [];
    const krRecipients = recipients.filter((sub) => resolveBriefEdition(sub.country, sub.lang) === "kr");
    const globalRecipients = recipients.filter((sub) => resolveBriefEdition(sub.country, sub.lang) === "global-en");

    // 2) 판별 브리핑 — 화면(/korea)과 같은 재료. 글로벌 판은 영어 뉴스 스냅샷(?lang=en)으로 세운다.
    const koLoaded: BriefLoad =
      options.briefEnabled === false || (krRecipients.length === 0 && recipients.length > 0)
        ? { brief: null, primarySources: [], error: options.briefEnabled === false ? "brief_disabled" : null }
        : await loadDailyBrief(options.feedBase ? trimBase(options.feedBase) : base, now, fetchImpl, "ko");
    const globalLoaded: BriefLoad =
      options.briefEnabled === false || globalRecipients.length === 0
        ? { brief: null, primarySources: [], error: options.briefEnabled === false ? "brief_disabled" : null }
        : await loadDailyBrief(options.feedBase ? trimBase(options.feedBase) : base, now, fetchImpl, "en");
    for (const [name, load] of [["kr", koLoaded], ["global-en", globalLoaded]] as const) {
      if (load.error) log(`brief unavailable (${name}): ${load.error}`);
    }

    // 제목·기록에 남기는 건수는 메일에 실제로 실릴 것(최신 24시간·관보 제외)만 센 것이다
    const koCounts = koLoaded.brief ? countBriefItems(briefForEmail(koLoaded.brief, now)) : { news: 0, docs: 0 };
    const globalCounts = globalLoaded.brief
      ? countGlobalBriefItems(briefForEmail(globalLoaded.brief, now))
      : { news: 0, docs: 0 };
    const counts = koLoaded.brief ? koCounts : globalCounts;
    // 실을 내용이 있는지 먼저 확인한다 — 빈 브리핑으로 발송을 시작하지 않는다.
    const koProbe = koLoaded.brief
      ? buildBriefMail({
          brief: koLoaded.brief,
          publicBase: base,
          resolve: resolveBriefRef,
          primarySources: koLoaded.primarySources,
          unsubscribeUrl: emailActionUrl(base, "unsubscribe", "0".repeat(64)),
          now,
        })
      : null;
    const globalProbe = globalLoaded.brief
      ? buildGlobalBriefMail({
          brief: globalLoaded.brief,
          publicBase: base,
          unsubscribeUrl: emailActionUrl(base, "unsubscribe", "0".repeat(64)),
          now,
        })
      : null;
    const useKr = koProbe !== null;
    const useGlobal = globalProbe !== null;

    // 2-1) 언어별 번역 — 글로벌 판 구독자 중 영어 밖의 언어를 고른 사람이 있는 언어만, 언어당 한 번.
    //      구독자가 없는 언어는 여기 목록에 없으므로 부르지 않는다(비용 0원). 실패한 언어는 영어 원문으로 간다.
    const translation = options.translation;
    const apiKey = translation?.enabled === false ? null : translation?.apiKey?.trim() || null;
    const localePlans = new Map<EmailLang, LocalePlan>();
    if (useGlobal && globalLoaded.brief && apiKey) {
      const wanted = new Set<EmailLang>();
      for (const sub of globalRecipients) {
        const lang = resolveBriefLang(sub.country, sub.lang);
        if (needsTranslation(lang)) wanted.add(lang);
      }
      for (const lang of wanted) {
        const plan = buildLocalePlan(globalLoaded.brief, now, lang);
        if (!plan) continue;
        const translated = await translateLocalePlan(plan, { apiKey, model: translation?.model, fetchImpl });
        if (translated) localePlans.set(lang, translated);
        else log(`locale translation unavailable (${lang}) — sending English`);
      }
    }

    // 3) 대체 본문 — 그 판의 브리핑을 못 만든 구독자가 있을 때만 해상 요약을 읽는다.
    const needKrFallback = krRecipients.length > 0 && !useKr;
    const needGlobalFallback = globalRecipients.length > 0 && !useGlobal;
    let koIncidents: Awaited<ReturnType<typeof loadIncidents>> = [];
    let enIncidents: Awaited<ReturnType<typeof loadIncidents>> = [];
    let quotes: Awaited<ReturnType<typeof loadQuotes>> = [];
    if (needKrFallback || needGlobalFallback) {
      [koIncidents, enIncidents, quotes] = await Promise.all([
        needKrFallback ? loadIncidents(db, window, "ko") : Promise.resolve([]),
        needGlobalFallback ? loadIncidents(db, window, "en") : Promise.resolve([]),
        loadQuotes(db, window),
      ]);
    }
    const incidentCount = Math.max(koIncidents.length, enIncidents.length);
    const fallbackEmpty = incidentCount === 0 && quotes.length === 0;
    const anyBrief = useKr || useGlobal;
    const lastBriefError = koLoaded.error ?? globalLoaded.error ?? null;

    if (!anyBrief && fallbackEmpty) {
      await finish({ incidents: 0, quotes: 0, recipients: recipients.length, sent: 0, error: lastBriefError, done: true });
      return {
        skipped: false,
        reason: lastBriefError ? "brief_unavailable" : "empty",
        dateKey: window.dateKey,
        mode: "maritime",
        briefError: lastBriefError ?? undefined,
        incidents: 0,
        quotes: 0,
        recipients: recipients.length,
        sent: 0,
        failed: 0,
      };
    }
    if (recipients.length === 0) {
      await finish({ incidents: incidentCount, quotes: quotes.length, recipients: 0, sent: 0, error: lastBriefError, done: true });
      return {
        skipped: false,
        reason: "no-recipients",
        dateKey: window.dateKey,
        mode: anyBrief ? "brief" : "maritime",
        news: counts.news,
        docs: counts.docs,
        incidents: incidentCount,
        quotes: quotes.length,
        recipients: 0,
        sent: 0,
        failed: 0,
      };
    }

    let sent = 0;
    let failed = 0;
    let lastError: string | null = null;
    const editions = { kr: 0, globalEn: 0 };
    const locales: Record<string, number> = {};
    for (const sub of recipients) {
      const digestLang = digestLangOf(sub);
      const edition = resolveBriefEdition(sub.country, sub.lang);
      const subLang = resolveBriefLang(sub.country, sub.lang);
      const unsub = emailActionUrl(base, "unsubscribe", sub.unsub_token);
      let mail: { subject: string; text: string; html: string } | null = null;
      // 이 구독자에게 실제로 나간 본문 — 판별 건수는 메일 제목이 아니라 이 값으로 센다
      let sentAs: "kr" | "global-en" | "maritime" = "maritime";
      let sentLang: EmailLang | null = null;
      if (edition === "kr" && useKr && koLoaded.brief) {
        // 한국 판 — 기존 한국 시점 양피지 브리핑 그대로
        mail = buildBriefMail({
          brief: koLoaded.brief,
          publicBase: base,
          resolve: resolveBriefRef,
          primarySources: koLoaded.primarySources,
          unsubscribeUrl: unsub,
          now,
        });
        if (mail) sentAs = "kr";
      } else if (edition === "global-en" && useGlobal && globalLoaded.brief) {
        // 그 언어로 번역해 둔 판이 있으면 그것으로 — 같은 날 같은 언어는 한 번만 번역한 본문을 나눠 쓴다
        const plan = localePlans.get(subLang);
        if (plan) {
          mail = renderLocaleBriefMail({ plan, publicBase: base, unsubscribeUrl: unsub, now });
          if (mail) sentLang = subLang;
        }
        if (!mail) {
          // 글로벌 영어 판 — 같은 24시간, 영어 라벨·원문 제목·글로벌 시점 요약
          mail = buildGlobalBriefMail({
            brief: globalLoaded.brief,
            publicBase: base,
            unsubscribeUrl: unsub,
            now,
          });
        }
        if (mail) sentAs = "global-en";
      }
      // 그 판의 브리핑을 못 만든 날·렌더 실패 → 해상 요약(있을 때만)
      if (!mail) {
        mail = buildDigest(
          { incidents: digestLang === "en" ? enIncidents : koIncidents, quotes, unsubscribeUrl: unsub, now },
          digestLang,
        );
      }
      if (!mail) continue;
      const result = await options.send({
        to: sub.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        headers: {
          "List-Unsubscribe": `<${unsub}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        // 같은 날짜·같은 주소로는 한 번만. 브리핑과 대체 본문이 같은 키를 쓴다(하루 한 통).
        idempotencyKey: `straitdesk-daily-${window.dateKey}-${await emailKey(sub.email)}`,
      });
      if (result.ok) {
        sent += 1;
        if (sentAs === "global-en") {
          editions.globalEn += 1;
          if (sentLang) locales[sentLang] = (locales[sentLang] ?? 0) + 1;
        } else if (sentAs === "kr") editions.kr += 1;
      } else {
        failed += 1;
        lastError = result.error ?? "send_failed";
      }
    }
    const done = failed === 0;
    await finish({
      incidents: incidentCount,
      quotes: quotes.length,
      recipients: recipients.length,
      sent,
      error: lastError ?? lastBriefError,
      done,
    });
    return {
      skipped: false,
      dateKey: window.dateKey,
      mode: anyBrief ? "brief" : "maritime",
      editions,
      locales: Object.keys(locales).length > 0 ? locales : undefined,
      news: counts.news,
      docs: counts.docs,
      incidents: incidentCount,
      quotes: quotes.length,
      recipients: recipients.length,
      sent,
      failed,
      reason: !done ? "partial" : anyBrief ? "sent" : "sent-maritime-fallback",
      briefError: lastBriefError ?? undefined,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "digest failed";
    await finish({ incidents: 0, quotes: 0, recipients: 0, sent: 0, error: message.slice(0, 300), done: false });
    return { skipped: false, reason: "error", dateKey: window.dateKey, failed: 1 };
  }
}
