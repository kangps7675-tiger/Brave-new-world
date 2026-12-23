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
import { buildBriefMail, countBriefItems, koreaDateLabel } from "./koreaBriefMail";
import type { PrimarySourceInput } from "./primarySources";
import {
  buildStraitWatch,
  hasStraitContent,
  isStraitRegion,
  renderStraitWatchSection,
  straitSubjectTail,
  type NgaRow,
  type StraitIncidentRow,
  type StraitQuoteRow,
  type StraitWatch,
} from "./straitWatch";
import { needsCountrySection, renderCountryImpactSection } from "./countryBriefMail";
import type { CountryBrief, CountryCode } from "../countryBrief/types";
import { COUNTRY_CODES } from "../countryBrief/types";
import { normalizeCountry } from "../emailGeo";
import { formatUtcFull } from "../provenance";
import {
  buildTraderTerminalIntel,
  kstDateKey,
  normalizeTraderMailPlan,
  parseWatchlist,
  renderTraderTerminalMail,
  terminalMetrics,
  traderPlanAtLeast,
  type TraderDeepReportRef,
  type TraderMailPlan,
  type TraderTerminalIntel,
} from "./traderTerminalMail";
import { loadTraderTerminalRaw } from "./traderTerminalLoad";
import { internalApiAuthHeaders } from "./internalApiAuth";
import {
  generateTraderSummary,
  type TraderSummaryLang,
  type TraderSummaryStore,
  type TraderSummaryWriter,
} from "./traderTerminalSummary";
import { d1DeepDigestStore, digestToMailRef } from "./morningDeepDigest";
import {
  categoryForWeekday,
  normalizeDeepCategories,
  type DeepReportCategoryId,
} from "../deepReportCategories";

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
  /**
   * 내부 워커→사이트 읽기 API 인증 시크릿 — Cloudflare 크론이 `INGEST_CRON_SECRET` 을 넘긴다.
   * 사이트 `/api/*` 읽기 가드를 통과하려면 `Authorization: Bearer` 가 필요하다(워커 fetch 는 UA 도 없다).
   * 브라우저에서 부르는 쪽은 비운다(세션 쿠키·같은 출처로 통과). 로그에 남기지 않는다.
   */
  internalApiSecret?: string | null;
  now?: number;
  force?: boolean;
  retryOnly?: boolean;
  briefEnabled?: boolean;
  digestEnabled?: boolean;
  /** 개장 전 트레이더 노트(5초 요약·근거 대조·공식 원문)를 맨 앞에 붙일지 — 기본 켬 */
  traderBriefEnabled?: boolean;
  /**
   * 개장 전 트레이더 노트의 AI 1줄 교차 인사이트 — (날짜, 플랜, 언어) 하나에 한 번만 만든다.
   * writer 가 없거나 실패하면 규칙 1줄로 내려간다(과금 없음). enabled:false 는 모델 호출을 끈다.
   */
  traderSummary?: {
    writer?: TraderSummaryWriter;
    store?: TraderSummaryStore;
    enabled?: boolean;
  };
  /**
   * 언어별 번역 — 서버 Anthropic 키. 없으면 비영어 구독자는 글로벌 영어 판 그대로 받는다(발송은 계속된다).
   * `enabled: false`는 번역을 끄는 스위치(비용 점검용).
   */
  translation?: { apiKey?: string | null; model?: string; enabled?: boolean };
  fetchImpl?: typeof fetch;
  /** 다시 부를 때 쉬는 시간(ms). 기본 500 — 시험에서 0으로 두면 기다리지 않는다 */
  retryDelayMs?: number;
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
  /** 메일 맨 아래 「오늘의 주요 해협」 칸에 실린 새 사건 수(0이어도 칸은 나간다) */
  straits?: number;
  recipients?: number;
  sent?: number;
  failed?: number;
  /** 브리핑 원천을 못 받았을 때의 이유(해상 요약으로 대신 나갔다는 뜻) */
  briefError?: string;
};

type SubRow = {
  email: string;
  lang: string;
  status: string;
  unsub_token: string;
  country?: string | null;
  /** 아침 트레이더 노트 플랜 — free | signal | pro | desk (옛 행·빈 값은 free) */
  plan?: string | null;
  /** Desk — 찍어둔 자산·거점 토큰(쉼표 구분) */
  desk_watchlist?: string | null;
  /** 심층 보고서 구독 — 1이면 오늘 분야가 맞을 때 아침 한 통에 심층 보고서 절을 싣는다 */
  deep_report?: number | null;
  deep_categories?: string | null;
};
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

export async function fetchJson(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs = 15_000,
  attempts = 3,
  retryDelayMs = 500,
  internalApiSecret?: string | null,
): Promise<unknown> {
  let last: unknown = null;
  for (let i = 0; i < attempts; i += 1) {
    let res: Response;
    try {
      res = await fetchImpl(url, {
        headers: { accept: "application/json", ...internalApiAuthHeaders(internalApiSecret) },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      last = error;
      if (i < attempts - 1 && retryDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (i + 1)));
      }
      continue;
    }
    // 4xx는 다시 불러도 같은 답이다 — 5xx·네트워크 실패만 다시 시도한다
    if (!res.ok) {
      const error = new Error(`feed ${res.status} ${new URL(url).pathname}`);
      if (res.status < 500) throw error;
      last = error;
    } else {
      try {
        return await res.json();
      } catch (error) {
        last = error;
      }
    }
    if (i < attempts - 1 && retryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (i + 1)));
    }
  }
  throw last instanceof Error ? last : new Error("feed failed");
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
  retryDelayMs = 500,
  internalApiSecret?: string | null,
): Promise<BriefLoad> {
  // 사이트 읽기 API가 잠깐 식었거나 5xx를 돌려주는 날이 있다 — 한 번 더 본다.
  // 하루 한 번 가는 메일이라 여기서 포기하면 그날 본문은 해상 요약으로 떨어진다.
  let lastError = "brief feed failed";
  for (let round = 0; round < 2; round += 1) {
    try {
      const [newsRaw, docsRaw, standingRaw] = await Promise.all([
        fetchJson(`${base}/api/news-stream?lang=${lang}`, fetchImpl, 15_000, 3, retryDelayMs, internalApiSecret),
        // 소식은 24시간만 싣지만, 관보·근거법령은 오늘 사건의 배경으로 과거 문서도 쓴다 — 석 달치를 받아 온다.
        fetchJson(`${base}${recentDocsQuery(BRIEF_DOC_DAYS)}`, fetchImpl, 15_000, 3, retryDelayMs, internalApiSecret),
        // 몇 해 전 조약·협정은 석 달 창 밖에 있다 — 갈래를 좁혀 10년 창에서 따로 받는다(실패해도 계속).
        fetchJson(`${base}${standingDocsQuery()}`, fetchImpl, 15_000, 3, retryDelayMs, internalApiSecret).catch(() => ({ docs: [] })),
      ]);
      const news = newsFromPayload(newsRaw);
      const docs = mergeDocLists(docsFromPayload(docsRaw), docsFromPayload(standingRaw));
      const brief = buildBriefFromFeeds({ news, docs, now, lang });
      // 1차 자료 목록도 10년 창으로 — 오래된 조약은 briefForEmail의 강한 관련성 판정을 통과할 때만 남는다
      return { brief, primarySources: primarySourcesFromDocs(docs, now, { days: STANDING_DOC_DAYS, max: 40 }), error: null };
    } catch (error) {
      lastError = (error instanceof Error ? error.message : "brief feed failed").slice(0, 180);
      if (round === 0 && retryDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, retryDelayMs * 4));
    }
  }
  return { brief: null, primarySources: [], error: lastError };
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

/** 보험료 보도를 돌아보는 창(일) — 오늘 보도가 없는 해역도 "마지막으로 알려진 값"을 적을 수 있게 넉넉히 본다 */
const QUOTE_LOOKBACK_DAYS = 14;

/**
 * 하단 「오늘의 주요 해협」 칸의 재료 — 세 해역의 사건·보험료만 D1에서 읽는다.
 * 표를 못 읽어도 메일은 나가야 하므로 실패는 빈 값으로 삼킨다(그날은 "기록 없음"으로 적힌다).
 */
async function loadStraitWatch(
  db: DispatchDb,
  window: { startMs: number; endMs: number },
  now: number,
): Promise<StraitWatch> {
  const since = new Date(window.startMs - 3_600_000).toISOString();
  const quoteSince = new Date(now - QUOTE_LOOKBACK_DAYS * 86_400_000).toISOString();
  const empty = (): StraitWatch => buildStraitWatch({ ukmto: [], nga: [], quotes: [], window, now });
  try {
    const [uk, ngaRaw, quoteRows] = await Promise.all([
      db
        .prepare(
          `SELECT id, incident_number, incident_type_name, place, region, vessel_name, vessel_type,
                  vessel_under_pirate_control, crew_held, detail,
                  utc_date_of_incident, first_seen_at, lat, lng
           FROM ukmto_incidents
           WHERE first_seen_at IS NOT NULL AND first_seen_at >= ?1
           ORDER BY first_seen_at DESC
           LIMIT 120`,
        )
        .bind(since)
        .all<{
          id: string;
          incident_number: number | null;
          incident_type_name: string;
          place: string | null;
          region: string | null;
          vessel_name: string | null;
          vessel_type: string | null;
          vessel_under_pirate_control: number | null;
          crew_held: number | null;
          detail: string | null;
          utc_date_of_incident: string | null;
          first_seen_at: string | null;
          lat: number;
          lng: number;
        }>(),
      db
        .prepare(
          `SELECT id, description, warning_date, lat, lng
           FROM navarea_features
           WHERE source = 'nga' AND warning_date >= ?1
           ORDER BY warning_date DESC
           LIMIT 200`,
        )
        .bind(since)
        .all<{ id: string; description: string; warning_date: string; lat: number | null; lng: number | null }>(),
      db
        .prepare(
          `SELECT region, rate_pct, rate_high_pct, rate_prev_pct, direction, outlet, headline, url, published_at
           FROM war_risk_quotes
           WHERE region IN ('hormuz', 'red-sea', 'black-sea') AND rate_pct IS NOT NULL AND ingested_at >= ?1
           ORDER BY published_at DESC
           LIMIT 200`,
        )
        .bind(quoteSince)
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
        }>(),
    ]);

    const ukmto: StraitIncidentRow[] = (uk.results ?? []).map((r) => ({
      id: r.id,
      incidentNumber: r.incident_number,
      incidentTypeName: r.incident_type_name,
      place: r.place,
      region: r.region,
      vesselName: r.vessel_name,
      vesselType: r.vessel_type,
      underPirateControl: Boolean(r.vessel_under_pirate_control),
      crewHeld: r.crew_held,
      detail: r.detail,
      occurredAt: r.utc_date_of_incident,
      firstSeenAt: r.first_seen_at,
      lat: r.lat,
      lng: r.lng,
    }));
    const nga: NgaRow[] = (ngaRaw.results ?? []).map((r) => ({
      id: r.id,
      description: r.description,
      warningDate: r.warning_date,
      lat: r.lat,
      lng: r.lng,
    }));
    const quotes: StraitQuoteRow[] = (quoteRows.results ?? []).map((r) => ({
      region: r.region,
      ratePct: r.rate_pct,
      rateHighPct: r.rate_high_pct,
      ratePrevPct: r.rate_prev_pct,
      direction: r.direction,
      outlet: r.outlet,
      headline: r.headline,
      url: r.url,
      publishedAt: r.published_at,
    }));
    return buildStraitWatch({ ukmto, nga, quotes, window, now });
  } catch {
    return empty();
  }
}

/** 구독자의 나라 — 저장된 국가가 먼저, 옛 행은 고른 언어로 짐작한다(영어·한국어는 짐작하지 않는다) */
const LANG_TO_BRIEF_COUNTRY: Record<string, CountryCode> = {
  ja: "JP",
  "zh-TW": "TW",
  "zh-CN": "CN",
  ru: "RU",
  de: "DE",
};

function subscriberCountry(sub: SubRow): CountryCode | null {
  const code = normalizeCountry(sub.country);
  if (code && (COUNTRY_CODES as readonly string[]).includes(code)) return code as CountryCode;
  const lang = typeof sub.lang === "string" ? sub.lang.trim() : "";
  return LANG_TO_BRIEF_COUNTRY[lang] ?? null;
}

/** 나라별 시사점 — 지구본·웹이 쓰는 같은 API(`/api/country-brief`)에서 받는다. 실패하면 그 칸만 빠진다. */
async function loadCountryBrief(
  base: string,
  country: CountryCode,
  lang: DigestLang,
  fetchImpl: typeof fetch,
  retryDelayMs = 500,
  internalApiSecret?: string | null,
): Promise<CountryBrief | null> {
  try {
    const raw = await fetchJson(`${base}/api/country-brief?country=${country}&lang=${lang}`, fetchImpl, 12_000, 2, retryDelayMs, internalApiSecret);
    const brief = raw as CountryBrief;
    return Array.isArray(brief?.axes) ? brief : null;
  } catch {
    return null;
  }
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
  const retryDelayMs = options.retryDelayMs ?? 500;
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
      .prepare(
        `SELECT email, lang, status, unsub_token, country, plan, desk_watchlist, deep_report, deep_categories
         FROM email_subscribers WHERE status = 'active'`,
      )
      .all<SubRow>();
    const recipients = subs.results ?? [];
    const krRecipients = recipients.filter((sub) => resolveBriefEdition(sub.country, sub.lang) === "kr");
    const globalRecipients = recipients.filter((sub) => resolveBriefEdition(sub.country, sub.lang) === "global-en");
    const siteBase = options.feedBase ? trimBase(options.feedBase) : base;
    const internalApiSecret = options.internalApiSecret;

    // 2) 판별 브리핑 — 화면(/korea)과 같은 재료. 글로벌 판은 영어 뉴스 스냅샷(?lang=en)으로 세운다.
    const koLoaded: BriefLoad =
      options.briefEnabled === false || (krRecipients.length === 0 && recipients.length > 0)
        ? { brief: null, primarySources: [], error: options.briefEnabled === false ? "brief_disabled" : null }
        : await loadDailyBrief(siteBase, now, fetchImpl, "ko", retryDelayMs, internalApiSecret);
    const globalLoaded: BriefLoad =
      options.briefEnabled === false || globalRecipients.length === 0
        ? { brief: null, primarySources: [], error: options.briefEnabled === false ? "brief_disabled" : null }
        : await loadDailyBrief(siteBase, now, fetchImpl, "en", retryDelayMs, internalApiSecret);
    for (const [name, load] of [["kr", koLoaded], ["global-en", globalLoaded]] as const) {
      if (load.error) log(`brief unavailable (${name}): ${load.error}`);
    }

    // 제목·기록에 남기는 건수는 메일에 실제로 실릴 것(최신 24시간·관보 제외)만 센 것이다
    const koCounts = koLoaded.brief ? countBriefItems(briefForEmail(koLoaded.brief, now)) : { news: 0, docs: 0 };
    const globalCounts = globalLoaded.brief
      ? countGlobalBriefItems(briefForEmail(globalLoaded.brief, now))
      : { news: 0, docs: 0 };
    const counts = koLoaded.brief ? koCounts : globalCounts;

    // 2-0) 개장 전 트레이더 노트 — 5초 요약 표(시차 괴리 Top 3·어젯밤 고래 베팅·구조적 노출 자산),
    //      중단 1줄 근거 대조, 01~03 절(급변·물리/매크로·공식 원문 A4). 원응답은 한 번만 받고
    //      판(ko/en)별 인텔을 만든 뒤, 구독자 플랜·언어마다 한 번씩만 렌더한다. 전부 못 받으면 leading은 빈다.
    type TerminalBlock = { text: string; html: string };
    const terminalRaw =
      recipients.length === 0 || options.traderBriefEnabled === false
        ? null
        : await loadTraderTerminalRaw({ base: siteBase, now, fetchImpl, retryDelayMs, log, internalApiSecret });
    const terminalIntel: Record<"ko" | "en", TraderTerminalIntel | null> = { ko: null, en: null };
    if (terminalRaw) {
      for (const lang of ["ko", "en"] as const) {
        terminalIntel[lang] = buildTraderTerminalIntel(terminalRaw, { lang, now, publicBase: base });
      }
    }

    // 2-0-1) 공용 AI 1줄 — (플랜, 언어) 하나에 하루 한 번. 같은 플랜·언어 구독자가 여럿이어도 호출은 한 번이다.
    //        플랜이 pro 미만뿐이면 한 번도 부르지 않는다(비용 0원).
    const summaryByPlanLang = new Map<string, string>();
    if (terminalRaw && options.traderSummary?.enabled !== false) {
      const wanted = new Set<string>();
      for (const sub of recipients) {
        const plan = normalizeTraderMailPlan(sub.plan);
        if (!traderPlanAtLeast(plan, "pro")) continue;
        const lang: TraderSummaryLang = resolveBriefEdition(sub.country, sub.lang) === "kr" ? "ko" : "en";
        wanted.add(`${plan}:${lang}`);
      }
      await Promise.all(
        [...wanted].map(async (key) => {
          const [plan, lang] = key.split(":") as [TraderMailPlan, TraderSummaryLang];
          const intel = terminalIntel[lang];
          if (!intel) return;
          const result = await generateTraderSummary({
            intel,
            plan,
            lang,
            now,
            writer: options.traderSummary?.writer,
            store: options.traderSummary?.store,
            log,
          });
          summaryByPlanLang.set(key, result.text);
        }),
      );
    }

    // 2-0-2) 오늘의 심층 보고서 요약 — 07:30 정기 심층 보고서가 D1에 남긴 다이제스트.
    //        모닝 브리핑을 받는 구독자는 심층 보고서를 따로 한 통 받지 않고 이 아침 한 통의 절로 받는다.
    const morningCategory: DeepReportCategoryId = categoryForWeekday(
      new Date(now + 9 * 3_600_000).getUTCDay(),
    );
    const deepDigestStore = d1DeepDigestStore(db, log);
    const morningDeepReports: Record<"ko" | "en", TraderDeepReportRef | null> = { ko: null, en: null };
    if (recipients.length > 0) {
      for (const lang of ["ko", "en"] as const) {
        const digest = await deepDigestStore.get(kstDateKey(now), morningCategory, lang);
        if (digest) morningDeepReports[lang] = digestToMailRef(digest, base);
      }
    }
    const wantsMorningDeepReport = (sub: SubRow, lang: "ko" | "en"): boolean => {
      if (!morningDeepReports[lang]) return false;
      const plan = normalizeTraderMailPlan(sub.plan);
      if (plan === "desk") return true;
      if (Number(sub.deep_report) !== 1) return false;
      return normalizeDeepCategories(sub.deep_categories).includes(morningCategory);
    };

    const terminalCache = new Map<string, TerminalBlock | null>();
    const terminalFor = (sub: SubRow, lang: "ko" | "en"): TerminalBlock | null => {
      const intel = terminalIntel[lang];
      if (!intel) return null;
      const plan = normalizeTraderMailPlan(sub.plan);
      const watchlist = parseWatchlist(sub.desk_watchlist);
      const deepRef = wantsMorningDeepReport(sub, lang) ? morningDeepReports[lang] : null;
      const summary = traderPlanAtLeast(plan, "pro") ? summaryByPlanLang.get(`${plan}:${lang}`) ?? null : null;
      const key = `${plan}|${lang}|${deepRef ? "deep" : "-"}|${summary ?? "-"}|${watchlist.join(",")}`;
      const hit = terminalCache.get(key);
      if (hit !== undefined) return hit;
      const rendered = renderTraderTerminalMail(intel, {
        plan,
        lang,
        publicBase: base,
        now,
        aiSummary: summary,
        deepReports: deepRef ? [deepRef] : undefined,
        watchlist,
      });
      terminalCache.set(key, rendered);
      return rendered;
    };
    const terminalLead = (sub: SubRow, lang: "ko" | "en"): TerminalBlock[] | undefined => {
      const block = terminalFor(sub, lang);
      return block ? [block] : undefined;
    };
    const probeLeadKo = terminalIntel.ko
      ? renderTraderTerminalMail(terminalIntel.ko, { plan: "free", lang: "ko", publicBase: base, now })
      : null;
    const probeLeadEn = terminalIntel.en
      ? renderTraderTerminalMail(terminalIntel.en, { plan: "free", lang: "en", publicBase: base, now })
      : null;
    const traderHasContent = Boolean(probeLeadKo || probeLeadEn);
    // 상단 핵심 지표 4칸 스트립 — 트레이더 인텔의 실제 시세에서 가져온다(숫자를 지어내지 않는다)
    const koMetrics = terminalIntel.ko ? terminalMetrics(terminalIntel.ko, "ko") : undefined;
    const enMetrics = terminalIntel.en ? terminalMetrics(terminalIntel.en, "en") : undefined;

    // 실을 내용이 있는지 먼저 확인한다 — 빈 브리핑으로 발송을 시작하지 않는다.
    const koProbe = koLoaded.brief
      ? buildBriefMail({
          brief: koLoaded.brief,
          publicBase: base,
          resolve: resolveBriefRef,
          primarySources: koLoaded.primarySources,
          unsubscribeUrl: emailActionUrl(base, "unsubscribe", "0".repeat(64)),
          now,
          metrics: koMetrics,
          leading: probeLeadKo ? [probeLeadKo] : undefined,
        })
      : null;
    const globalProbe = globalLoaded.brief
      ? buildGlobalBriefMail({
          brief: globalLoaded.brief,
          publicBase: base,
          unsubscribeUrl: emailActionUrl(base, "unsubscribe", "0".repeat(64)),
          now,
          metrics: enMetrics,
          leading: probeLeadEn ? [probeLeadEn] : undefined,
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
    const anyBrief = useKr || useGlobal;
    const lastBriefError = koLoaded.error ?? globalLoaded.error ?? null;

    // 3-1) 메일 맨 아래 「오늘의 주요 해협」 칸 — 브리핑을 받는 날에도 늘 싣는다.
    //      새 사건이 0건인 날에도 현황 한 줄이 나가도록 표는 매일 읽는다(세 번의 조회).
    const straitWatch = recipients.length > 0 ? await loadStraitWatch(db, window, now) : null;
    const straitSections = new Map<DigestLang, { text: string; html: string }>();
    const straitSectionFor = (lang: DigestLang) => {
      if (!straitWatch) return null;
      const hit = straitSections.get(lang);
      if (hit) return hit;
      const made = renderStraitWatchSection(straitWatch, { lang, publicBase: base });
      straitSections.set(lang, made);
      return made;
    };

    // 3-2) 나라별 시사점 — 지구본·웹이 쓰는 같은 API. 구독자가 있는 (나라, 언어)만 부른다.
    //      못 받으면 그 칸만 빠지고 메일은 그대로 나간다.
    const countryBriefs = new Map<string, CountryBrief | null>();
    const countryKeys = new Set<string>();
    for (const sub of recipients) {
      const code = subscriberCountry(sub);
      if (!needsCountrySection(code)) continue;
      const lang: DigestLang = resolveBriefEdition(sub.country, sub.lang) === "kr" ? "ko" : "en";
      countryKeys.add(`${code}:${lang}`);
    }
    if (countryKeys.size > 0) {
      await Promise.all(
        [...countryKeys].map(async (key) => {
          const [code, lang] = key.split(":") as [CountryCode, DigestLang];
          const brief = await loadCountryBrief(siteBase, code, lang, fetchImpl, retryDelayMs, internalApiSecret);
          if (!brief) log(`country brief unavailable (${key})`);
          countryBriefs.set(key, brief);
        }),
      );
    }

    const sectionsFor = (sub: SubRow, briefLang: DigestLang): { text: string; html: string }[] => {
      const lang: DigestLang = briefLang === "ko" ? "ko" : "en";
      const out: { text: string; html: string }[] = [];
      const code = subscriberCountry(sub);
      if (needsCountrySection(code)) {
        const brief = countryBriefs.get(`${code}:${lang}`);
        const section = brief ? renderCountryImpactSection(brief, { lang, publicBase: base }) : null;
        if (section) out.push(section);
      }
      const strait = straitSectionFor(lang);
      if (strait) out.push(strait);
      return out;
    };

    const fallbackEmpty = incidentCount === 0 && quotes.length === 0;
    const straitHasContent = straitWatch ? hasStraitContent(straitWatch) : false;

    if (!anyBrief && fallbackEmpty && !straitHasContent && !traderHasContent) {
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
      // 내 나라 시사점(있으면) + 오늘의 해협 — 브리핑 본문 뒤에 붙는다
      const sections = sectionsFor(sub, edition === "kr" ? "ko" : "en");
      // 이 구독자의 개장 전 트레이더 노트 — 플랜·언어가 같은 구독자는 같은 렌더를 나눠 쓴다
      const lead = terminalLead(sub, edition === "kr" ? "ko" : "en");
      let mail: { subject: string; text: string; html: string } | null = null;
      // 이 구독자에게 실제로 나간 본문 — 판별 건수는 메일 제목이 아니라 이 값으로 센다
      let sentAs: "kr" | "global-en" | "maritime" = "maritime";
      let sentLang: EmailLang | null = null;
      if (edition === "kr" && useKr && koLoaded.brief) {
        // 한국 판 — 개장 전 트레이더 노트 뒤에 한국 시점 시사점 브리핑 본문
        mail = buildBriefMail({
          brief: koLoaded.brief,
          publicBase: base,
          resolve: resolveBriefRef,
          primarySources: koLoaded.primarySources,
          unsubscribeUrl: unsub,
          now,
          metrics: koMetrics,
          leading: lead,
          sections,
        });
        if (mail) sentAs = "kr";
      } else if (edition === "global-en" && useGlobal && globalLoaded.brief) {
        // 그 언어로 번역해 둔 판이 있으면 그것으로 — 같은 날 같은 언어는 한 번만 번역한 본문을 나눠 쓴다
        const plan = localePlans.get(subLang);
        if (plan) {
          mail = renderLocaleBriefMail({ plan, publicBase: base, unsubscribeUrl: unsub, now, metrics: enMetrics, leading: lead, sections });
          if (mail) sentLang = subLang;
        }
        if (!mail) {
          // 글로벌 영어 판 — 같은 24시간, 영어 라벨·원문 제목·글로벌 시점 요약
          mail = buildGlobalBriefMail({
            brief: globalLoaded.brief,
            publicBase: base,
            unsubscribeUrl: unsub,
            now,
            metrics: enMetrics,
            leading: lead,
            sections,
          });
        }
        if (mail) sentAs = "global-en";
      }
      // 그 판의 브리핑을 못 만든 날·렌더 실패 → 해상 요약(있을 때만).
      // 세 해역은 아래 상세 칸이 맡으므로 목록에서는 빼 두 번 싣지 않고, 남는 것이 없으면 해협 칸만으로 한 통을 만든다.
      if (!mail) {
        const otherIncidents = (digestLang === "en" ? enIncidents : koIncidents).filter((i) => !isStraitRegion(i.region));
        const otherQuotes = quotes.filter((q) => !isStraitRegion(q.region));
        const traderFallback = [...(lead ?? [])];
        const fallbackSections = [...traderFallback, ...sections];
        const straitOnly =
          otherIncidents.length === 0 && otherQuotes.length === 0 && traderFallback.length === 0 && straitHasContent && straitWatch;
        mail = buildDigest(
          {
            incidents: otherIncidents,
            quotes: otherQuotes,
            unsubscribeUrl: unsub,
            now,
            sections: fallbackSections,
            allowSectionsOnly: fallbackSections.length > 0,
            subject: straitOnly
              ? digestLang === "ko"
                ? `[CrossCheckGlobe] ${straitSubjectTail(straitWatch, "ko")} · ${koreaDateLabel(now)}`
                : `[CrossCheckGlobe] ${straitSubjectTail(straitWatch, "en")} · ${formatUtcFull(now, "en").slice(0, 10)}`
              : undefined,
          },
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
      straits: straitWatch?.incidentCount ?? 0,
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

export type WelcomeBriefRecipient = {
  email: string;
  lang: string;
  country?: string | null;
  /** 이 구독자의 일간 브리핑 해지 열쇠(메일 맨 아래 링크) */
  unsubToken: string;
};

export type WelcomeBriefResult = {
  sent: boolean;
  reason?: string;
  mode?: "brief" | "maritime";
  news?: number;
  docs?: number;
};

/**
 * 구독을 막 확인한 사람에게 **지금** 보내는 아침 브리핑 한 통.
 *
 * 하루 한 번의 발송(runDailyBriefing)과 같은 재료·같은 렌더러를 쓴다 — 그래야 내일 7시에 오는 메일과
 * 오늘 바로 오는 메일이 같은 모양이고, 두 벌의 문구를 관리하지 않는다. 다른 점은 셋뿐이다.
 *  1. 받는 사람이 한 명이라 판(edition)을 그 사람의 저장된 국가·언어로만 정한다.
 *  2. 날짜 잠금(email_digest_runs)을 잡지 않는다 — 그날의 정기 발송을 막거나 밀리지 않게.
 *  3. 한 번만 나가도록 부르는 쪽이 확인 직후의 잠금(welcome_sent_at)을 먼저 잡는다. 여기서는 키만 다르게 단다.
 *
 * 브리핑을 못 만든 날(원천 장애)에는 정기 발송과 같은 방식으로 해상 요약으로 대신한다.
 * 그것도 없으면 메일을 만들지 않고 이유만 돌려준다(빈 메일을 보내지 않는다).
 */
export async function sendWelcomeBriefing(
  options: DispatchOptions,
  recipient: WelcomeBriefRecipient,
): Promise<WelcomeBriefResult> {
  const { db, publicBase } = options;
  const log = options.log ?? (() => {});
  if (options.digestEnabled === false) return { sent: false, reason: "disabled" };
  if (!publicBase) return { sent: false, reason: "no_public_base" };
  if (!options.canSend) return { sent: false, reason: "not_configured" };

  const base = trimBase(publicBase);
  const siteBase = options.feedBase ? trimBase(options.feedBase) : base;
  const internalApiSecret = options.internalApiSecret;
  const now = options.now ?? Date.now();
  const fetchImpl = options.fetchImpl ?? fetch;
  const retryDelayMs = options.retryDelayMs ?? 500;
  const window = digestWindow(now);
  const sub: SubRow = {
    email: recipient.email,
    lang: recipient.lang,
    status: "active",
    unsub_token: recipient.unsubToken,
    country: recipient.country ?? "",
  };
  const edition = resolveBriefEdition(sub.country, sub.lang);
  const subLang = resolveBriefLang(sub.country, sub.lang);
  const digestLang = digestLangOf(sub);
  const mailLang: DigestLang = edition === "kr" ? "ko" : "en";
  const unsub = emailActionUrl(base, "unsubscribe", sub.unsub_token);

  // 1) 그 사람의 판에 맞는 브리핑 재료 — 화면과 같은 읽기 API.
  const loaded: BriefLoad =
    options.briefEnabled === false
      ? { brief: null, primarySources: [], error: "brief_disabled" }
      : await loadDailyBrief(siteBase, now, fetchImpl, mailLang, retryDelayMs, internalApiSecret);
  if (loaded.error) log(`welcome brief unavailable: ${loaded.error}`);

  // 1-1) 개장 전 트레이더 노트 — 정기 발송과 같은 재료·같은 렌더러. 전부 못 받으면 leading은 빈 값.
  const terminalRaw =
    options.traderBriefEnabled === false
      ? null
      : await loadTraderTerminalRaw({ base: siteBase, now, fetchImpl, retryDelayMs, log, internalApiSecret });
  const traderIntel = terminalRaw
    ? buildTraderTerminalIntel(terminalRaw, { lang: mailLang, now, publicBase: base })
    : null;
  const traderRendered = traderIntel
    ? renderTraderTerminalMail(traderIntel, { plan: "free", lang: mailLang, publicBase: base, now })
    : null;
  const leading = traderRendered ? [traderRendered] : undefined;
  const welcomeMetrics = traderIntel ? terminalMetrics(traderIntel, mailLang) : undefined;

  // 2) 본문 뒤에 붙는 칸(내 나라 시사점·오늘의 해협) — 정기 발송과 같은 순서.
  const sections: { text: string; html: string }[] = [];
  const country = subscriberCountry(sub);
  if (country !== null && needsCountrySection(country)) {
    const brief = await loadCountryBrief(siteBase, country, mailLang, fetchImpl, retryDelayMs, internalApiSecret);
    const section = brief ? renderCountryImpactSection(brief, { lang: mailLang, publicBase: base }) : null;
    if (section) sections.push(section);
  }
  const straitWatch = await loadStraitWatch(db, window, now);
  const hasStraits = hasStraitContent(straitWatch);
  const strait = hasStraits ? renderStraitWatchSection(straitWatch, { lang: mailLang, publicBase: base }) : null;
  if (strait) sections.push(strait);

  // 3) 본문 — 한국 판은 한국 시사점 브리핑, 글로벌 판은 번역본(있으면) 아니면 영어 원문.
  let mail: { subject: string; text: string; html: string } | null = null;
  let mode: "brief" | "maritime" = "brief";
  if (loaded.brief) {
    if (edition === "kr") {
      mail = buildBriefMail({
        brief: loaded.brief,
        publicBase: base,
        resolve: resolveBriefRef,
        primarySources: loaded.primarySources,
        unsubscribeUrl: unsub,
        now,
        metrics: welcomeMetrics,
        leading,
        sections,
      });
    } else {
      const apiKey = options.translation?.enabled === false ? null : options.translation?.apiKey?.trim() || null;
      if (apiKey && needsTranslation(subLang)) {
        const plan = buildLocalePlan(loaded.brief, now, subLang);
        const translated = plan ? await translateLocalePlan(plan, { apiKey, model: options.translation?.model, fetchImpl }) : null;
        if (translated) mail = renderLocaleBriefMail({ plan: translated, publicBase: base, unsubscribeUrl: unsub, now, metrics: welcomeMetrics, leading, sections });
        else if (plan) log(`welcome locale translation unavailable (${subLang}) — sending English`);
      }
      if (!mail) {
        mail = buildGlobalBriefMail({ brief: loaded.brief, publicBase: base, unsubscribeUrl: unsub, now, metrics: welcomeMetrics, leading, sections });
      }
    }
  }

  // 4) 브리핑을 못 만들었으면 정기 발송과 같은 대체 본문(해상 요약).
  let news: number | undefined;
  let docs: number | undefined;
  if (mail && loaded.brief) {
    const counts = edition === "kr" ? countBriefItems(briefForEmail(loaded.brief, now)) : countGlobalBriefItems(briefForEmail(loaded.brief, now));
    news = counts.news;
    docs = counts.docs;
  }
  if (!mail) {
    mode = "maritime";
    const [incidents, quotes] = await Promise.all([loadIncidents(db, window, digestLang), loadQuotes(db, window)]);
    const otherIncidents = incidents.filter((i) => !isStraitRegion(i.region));
    const otherQuotes = quotes.filter((q) => !isStraitRegion(q.region));
    const fallbackSections = [...(leading ?? []), ...sections];
    const straitOnly = otherIncidents.length === 0 && otherQuotes.length === 0 && !leading && hasStraits;
    mail = buildDigest(
      {
        incidents: otherIncidents,
        quotes: otherQuotes,
        unsubscribeUrl: unsub,
        now,
        sections: fallbackSections,
        allowSectionsOnly: fallbackSections.length > 0,
        subject: straitOnly
          ? digestLang === "ko"
            ? `[CrossCheckGlobe] ${straitSubjectTail(straitWatch, "ko")} · ${koreaDateLabel(now)}`
            : `[CrossCheckGlobe] ${straitSubjectTail(straitWatch, "en")} · ${formatUtcFull(now, "en").slice(0, 10)}`
          : undefined,
      },
      digestLang,
    );
  }
  if (!mail) return { sent: false, reason: loaded.error ? "brief_unavailable" : "empty" };

  const result = await options.send({
    to: sub.email,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    headers: {
      "List-Unsubscribe": `<${unsub}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    // 확인 직후 한 통 — 정기 발송 키(`straitdesk-daily-…`)와 따로 둬서 그날 7시 메일을 막지 않는다.
    idempotencyKey: `straitdesk-welcome-${await emailKey(sub.email)}`,
  });
  return {
    sent: result.ok,
    reason: result.ok ? undefined : result.error ?? "send_failed",
    mode,
    news,
    docs,
  };
}
