import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { gdeltPoints, militaryExercises, navareaFeatures, officialDocFeed } from "@/db/schema";
import { US_CARRIERS_SEED } from "@/data/usCarriers";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import { loadMergedForeignCarriers } from "@/lib/navalPositions/store";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { apiStubResponse } from "@/lib/apiStub";
import { localizeNavalTitles, localizeQuoteSummaries } from "@/lib/activityLocalization";
import { CDN_CACHE, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  buildNavalActivity,
  countNavalItems,
  filterNavalItems,
  navalActivityNote,
  NAVAL_COUNTRY_ORDER,
  NAVAL_OCEAN_ORDER,
  type NavalCarrierInput,
  type NavalCountryCode,
  type NavalDigestInput,
  type NavalOceanId,
  type NavalReportInput,
  type NavalWarningInput,
} from "@/lib/maritime/navalActivity";
import { collectNavalNews } from "@/lib/maritime/navalNewsFeeds";
import { listApprovedMapObservations } from "@/lib/shipMovements/queries";
import { loadUsCarrierSnapshot } from "@/lib/usCarriers/snapshotStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** RSS·Google News 23곳을 처음 받을 때 몇 초 걸린다 — 인스턴스당 5분 캐시로 이후 요청은 짧다. */
export const maxDuration = 60;

/** 지구본 레이어·패널용 — 한 번에 최대 몇 건까지 */
const MAX_LIMIT = 400;
const DEFAULT_LIMIT = 160;
/** 항행경보는 전 세계 in-force 스냅샷이라 수백 건이다. 군사성만 남기므로 앞에서 넉넉히 본다 */
const WARNING_SCAN_LIMIT = 900;
/** 훈련·공식 발표·보도는 최근 것만 — 하루이틀치로는 나라별 칸이 비어서 30일을 본다 */
const DIGEST_WINDOW_DAYS = 30;
/** GDELT는 보도 좌표를 보강하는 데만 쓴다 — 제목이 없어 활동 판정에는 못 쓴다 */
const GDELT_WINDOW_DAYS = 30;
/**
 * 좌표 보강에 쓸 GDELT 묶음.
 *
 * 수집 워커(`workers/cron-ingest/src/gdeltExport.ts`)는 지역 묶음 이름에
 * `-tension`을 붙여 저장한다(`pacific-tension`). 예전에 여기서 `pacific`만
 * 찾아서 표에 행이 쌓여도 늘 0건으로 잡혔고, 그래서 보도 좌표 보강이
 * 한 번도 돌지 않았다. 두 표기를 같이 넣고 바다와 관련된 대만 묶음도 쓴다.
 */
const GDELT_TAGS = [
  "maritime",
  "pacific",
  "atlantic",
  "arctic",
  "taiwan",
  "maritime-tension",
  "pacific-tension",
  "atlantic-tension",
  "arctic-tension",
  "taiwan-tension",
];
const GDELT_SCAN_LIMIT = 1500;
const EXERCISE_SCAN_LIMIT = 200;
const OFFICIAL_DOC_SCAN_LIMIT = 300;

const OCEAN_IDS = new Set<NavalOceanId>(NAVAL_OCEAN_ORDER);
const COUNTRY_IDS = new Set<NavalCountryCode>(NAVAL_COUNTRY_ORDER);

/**
 * 보도 수집은 RSS 23곳을 두드린다 — 인스턴스당 5분 정도 돌려 쓴다.
 *
 * 지구본은 이 레이어를 여러 번 다시 요청한다. 캐시가 없으면 그때마다 23곳을 다시
 * 부르고, 외부가 느린 날에는 함수가 60초에서 잘린다. 실패한 수집은 기억하지 않는다
 * (하나도 못 받았으면 다음 요청이 바로 다시 시도한다).
 */
const NEWS_CACHE_MS = 5 * 60_000;
let newsCache: { at: number; value: Awaited<ReturnType<typeof collectNavalNews>> } | null = null;

async function collectNavalNewsCached(): Promise<Awaited<ReturnType<typeof collectNavalNews>> | null> {
  if (newsCache && Date.now() - newsCache.at < NEWS_CACHE_MS) return newsCache.value;
  const value = await collectNavalNews().catch(() => null);
  if (value && value.feedsOk > 0) newsCache = { at: Date.now(), value };
  return value;
}

function parseOcean(value: string | null): NavalOceanId | "all" {
  if (!value) return "all";
  const v = value.trim().toLowerCase();
  return v === "all" || !OCEAN_IDS.has(v as NavalOceanId) ? "all" : (v as NavalOceanId);
}

function parseCountry(value: string | null): NavalCountryCode | "all" {
  if (!value) return "all";
  const v = value.trim().toUpperCase();
  return v === "ALL" || !COUNTRY_IDS.has(v as NavalCountryCode)
    ? "all"
    : (v as NavalCountryCode);
}

function parseLang(value: string | null): "ko" | "en" {
  return value?.toLowerCase() === "en" ? "en" : "ko";
}

function parseLimit(value: string | null): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(n)));
}

/** 훈련 수행자 코드 → 우리 국가 코드 */
const EXERCISE_ACTOR_COUNTRY: Partial<Record<string, NavalCountryCode>> = {
  nk: "KP",
  cn: "CN",
  ru: "RU",
  us: "US",
  rok: "KR",
  jp: "JP",
  nato: "NATO",
  tw: "TW",
  ir: "IR",
};

/**
 * 공식 발표 발행처 → 국가 (본문에서 주체를 못 찾았을 때만 쓰는 힌트).
 * 발행처 id는 ISO 2자리(us·cn·gb…)라 그대로 국가 코드로 쓸 수 있다. eu만 NATO로 묶는다.
 */
const ISSUER_COUNTRY_OVERRIDES: Partial<Record<string, NavalCountryCode>> = {
  eu: "NATO",
};

function issuerCountry(issuerId: string): NavalCountryCode | null {
  const id = issuerId.trim().toUpperCase();
  if (ISSUER_COUNTRY_OVERRIDES[id.toLowerCase()]) return ISSUER_COUNTRY_OVERRIDES[id.toLowerCase()]!;
  return COUNTRY_IDS.has(id as NavalCountryCode) ? (id as NavalCountryCode) : null;
}

/**
 * 5대양 각국 군사 해양활동 — 국가별 분리 레이어.
 *
 * 출처 여섯 갈래를 한 번에 내려 준다.
 *  · NGA/JHOD 항행경보 중 군사성 경보만 (D1 스냅샷, 서버에서 상류를 다시 찌르지 않는다)
 *  · 미 해군 항모 전단 (D1 스냅샷, 없으면 시드)
 *  · 해군 동향 보도 (승인된 함선 이동 관측)
 *  · 해상군사 보도 (해군·해경 관련 RSS·나라별 Google News 질의, 최근 2주)
 *  · 군사훈련 기록 중 해상 훈련 (D1)
 *  · 정부·군 공식 발표 중 해상 활동 (D1)
 *
 * 한 출처가 실패해도 나머지는 그대로 내보낸다. `sources`가 어느 출처가
 * 실제로 응답했는지를 들고 가므로 화면은 "없음"과 "못 받음"을 구분해 적을 수 있다.
 *
 * Query: ?lang=ko|en &ocean=all|pacific|atlantic|indian|arctic|southern|unknown
 *        &country=all|US|CN|RU|KR|KP|JP|TW|NATO|IN|OTHER|UNKNOWN (그 밖의 나라 코드는 navalActivity.ts 목록) &limit=1..400
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.navalActivity);
  if (limited) return limited;

  const stub = apiStubResponse("naval-activity", request);
  if (stub) return stub;

  const url = new URL(request.url);
  const lang = parseLang(url.searchParams.get("lang"));
  const ocean = parseOcean(url.searchParams.get("ocean"));
  const country = parseCountry(url.searchParams.get("country"));
  const limit = parseLimit(url.searchParams.get("limit"));

  let warnings: NavalWarningInput[] = [];
  let carriers: NavalCarrierInput[] = [];
  let reports: NavalReportInput[] = [];
  const available = {
    warnings: false,
    carriers: false,
    reports: false,
    news: false,
    exercises: false,
    officialDocs: false,
    gdelt: false,
  };

  const digestWindowStart = Date.now() - DIGEST_WINDOW_DAYS * 86_400_000;
  const digestFloorIso = new Date(digestWindowStart).toISOString();

  /** 훈련·공식 발표·보도 수집은 서로 독립이라 한 번에 돌린다 */
  const [newsResult, exerciseResult, docResult, gdeltResult] = await Promise.all([
    collectNavalNewsCached(),
    (async (): Promise<NavalDigestInput[] | null> => {
      try {
        const db = await getDb();
        const rows = await db
          .select()
          .from(militaryExercises)
          .where(eq(militaryExercises.active, 1))
          .orderBy(desc(militaryExercises.announcedAt))
          .limit(EXERCISE_SCAN_LIMIT);
        const floorDay = digestFloorIso.slice(0, 10);
        const seen = new Set<string>();
        const out: NavalDigestInput[] = [];
        for (const row of rows) {
          // NAVAREA에서 파생된 훈련은 항행경보 쪽에 이미 있다 — 두 번 싣지 않는다
          if (row.id.startsWith("navarea-ex-")) continue;
          const lastDate = row.endsAt ?? row.startsAt ?? row.announcedAt ?? null;
          if (!lastDate || lastDate < floorDay) continue;
          const actors = (() => {
            try {
              return JSON.parse(row.actorsJson) as string[];
            } catch {
              return [] as string[];
            }
          })();
          const sourceList = (() => {
            try {
              return JSON.parse(row.sourcesJson) as Array<{ name?: string; url?: string }>;
            } catch {
              return [] as Array<{ name?: string; url?: string }>;
            }
          })();
          const hint =
            actors.map((actor) => EXERCISE_ACTOR_COUNTRY[actor]).find(Boolean) ?? null;
          const title = row.title.replace(/\s+/g, " ").trim();
          if (!title || seen.has(title)) continue;
          seen.add(title);
          out.push({
            id: row.id,
            sourceType: "military-exercise",
            title,
            summary: row.summary,
            publisher: sourceList[0]?.name ?? null,
            url: sourceList[0]?.url ?? null,
            publishedAt: row.announcedAt ?? row.startsAt ?? row.ingestedAt,
            lat: row.lat,
            lng: row.lng,
            countryHint: hint,
            allowSeaOnly: true,
          });
        }
        return out;
      } catch {
        return null;
      }
    })(),
    (async (): Promise<NavalDigestInput[] | null> => {
      try {
        const db = await getDb();
        const rows = await db
          .select({
            id: officialDocFeed.id,
            issuerId: officialDocFeed.issuerId,
            title: officialDocFeed.title,
            titleKo: officialDocFeed.titleKo,
            summary: officialDocFeed.summary,
            summaryKo: officialDocFeed.summaryKo,
            url: officialDocFeed.url,
            publishedAt: officialDocFeed.publishedAt,
            feed: officialDocFeed.feed,
          })
          .from(officialDocFeed)
          .where(gte(officialDocFeed.publishedAt, digestFloorIso.slice(0, 10)))
          .orderBy(desc(officialDocFeed.publishedAt))
          .limit(OFFICIAL_DOC_SCAN_LIMIT);
        const seen = new Set<string>();
        const out: NavalDigestInput[] = [];
        for (const row of rows) {
          const title = (row.titleKo || row.title || "").replace(/\s+/g, " ").trim();
          if (!title) continue;
          // 같은 발표를 매일 내는 기관(대만 국방부 일일 발표)은 최신 한 건만 남긴다
          const key = `${row.issuerId}|${title.replace(/[（(]?\d{4}-\d{2}-\d{2}[)）]?/g, "").trim()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({
            id: row.id,
            sourceType: "official-doc",
            title,
            summary: (row.summaryKo || row.summary || "").trim() || null,
            publisher: row.feed || null,
            url: row.url,
            publishedAt: row.publishedAt ? `${row.publishedAt}T00:00:00Z` : null,
            countryHint: issuerCountry(row.issuerId),
            allowSeaOnly: true,
          });
        }
        return out;
      } catch {
        return null;
      }
    })(),
    (async (): Promise<Map<string, { lat: number; lng: number }> | null> => {
      try {
        const db = await getDb();
        const since = new Date(Date.now() - GDELT_WINDOW_DAYS * 86_400_000).toISOString();
        const rows = await db
          .select({ url: gdeltPoints.url, lat: gdeltPoints.lat, lng: gdeltPoints.lng })
          .from(gdeltPoints)
          .where(and(inArray(gdeltPoints.queryTag, GDELT_TAGS), gte(gdeltPoints.ingestedAt, since)))
          .orderBy(desc(gdeltPoints.ingestedAt))
          .limit(GDELT_SCAN_LIMIT);
        const byUrl = new Map<string, { lat: number; lng: number }>();
        for (const row of rows) {
          if (!row.url || !Number.isFinite(row.lat) || !Number.isFinite(row.lng)) continue;
          if (row.lat < -90 || row.lat > 90 || row.lng < -180 || row.lng > 180) continue;
          if (byUrl.has(row.url)) continue;
          byUrl.set(row.url, { lat: row.lat, lng: row.lng });
        }
        return byUrl;
      } catch {
        return null;
      }
    })(),
  ]);

  const digests: NavalDigestInput[] = [];
  if (newsResult) {
    available.news = newsResult.feedsOk > 0;
    for (const candidate of newsResult.candidates) {
      digests.push({
        id: candidate.id,
        sourceType: "naval-news",
        title: candidate.title,
        summary: candidate.summary,
        publisher: candidate.publisher,
        url: candidate.url,
        publishedAt: candidate.publishedAt,
        allowSeaOnly: false,
      });
    }
  }
  if (exerciseResult) {
    available.exercises = true;
    digests.push(...exerciseResult);
  }
  if (docResult) {
    available.officialDocs = true;
    digests.push(...docResult);
  }

  // GDELT가 이미 지오코딩한 기사 URL이면 좌표를 붙인다 — 해역 이름이 제목에 없어도
  // 지구본에서 볼 수 있게. 위치의 성격은 buildNavalActivity가 "대략 지점"으로 적는다.
  let gdeltLocated = 0;
  if (gdeltResult) {
    available.gdelt = true;
    for (const digest of digests) {
      if (digest.lat != null && digest.lng != null) continue;
      if (!digest.url) continue;
      const hit = gdeltResult.get(digest.url);
      if (!hit) continue;
      digest.lat = hit.lat;
      digest.lng = hit.lng;
      gdeltLocated += 1;
    }
  }

  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(navareaFeatures)
      .orderBy(desc(navareaFeatures.warningDate))
      .limit(WARNING_SCAN_LIMIT);
    warnings = rows.map((row) => ({
      id: row.id,
      region: row.region,
      source: row.source,
      date: row.warningDate,
      areaHint: row.areaHint,
      description: row.description,
      lat: row.lat,
      lng: row.lng,
    }));
    available.warnings = true;
  } catch {
    available.warnings = false;
  }

  try {
    const snapshot = await loadUsCarrierSnapshot();
    const list = snapshot?.carriers?.length ? snapshot.carriers : US_CARRIERS_SEED;
    carriers = list.map((carrier) => ({
      id: carrier.id,
      name: carrier.name,
      hull: carrier.hull,
      lat: carrier.lat,
      lng: carrier.lng,
      status: carrier.status,
      location: carrier.location,
      asOf: carrier.asOf ?? null,
      evidenceUrl: carrier.evidenceUrl ?? null,
    }));
    available.carriers = carriers.length > 0;
  } catch {
    available.carriers = false;
  }

  /*
   * 주요국 항모·키로프급 기함 — 모항 기준 시드가 기본값이고, D1 오버라이드 표에서
   * 3요소(HTTPS 출처 URL · asOf · 좌표)와 출처 등급(tier1~3)을 통과한 행만 덮어쓴다.
   * D1 미연결·실패 시 조용히 정적 시드로 폴백한다(loadMergedForeignCarriers 내부에서 처리).
   * 좌표는 실시간 추적이 아니라 공개 발표·모항 기준이며, 각 항목의 `asOf`와 출처 URL을 그대로 내려 준다.
   */
  let foreignCarriers = FOREIGN_CARRIERS_SEED;
  try {
    const merged = await loadMergedForeignCarriers();
    foreignCarriers = merged.carriers;
  } catch {
    foreignCarriers = FOREIGN_CARRIERS_SEED;
  }
  carriers = [
    ...carriers,
    ...foreignCarriers.map((carrier) => {
      const foreign = carrier.foreign;
      return {
        id: carrier.id,
        name: carrier.name,
        hull: carrier.hull,
        lat: carrier.lat,
        lng: carrier.lng,
        status: carrier.status,
        location: carrier.location,
        asOf: carrier.asOf ?? foreign.asOf,
        evidenceUrl: carrier.evidenceUrl ?? foreign.evidenceUrl,
        country: foreign.country,
        statusLabelKo: foreign.statusLabelKo,
        statusLabelEn: foreign.statusLabelEn,
      };
    }),
  ];

  try {
    const db = await getDb();
    const rows = await listApprovedMapObservations(db, { limit: 120 });
    reports = rows.map((row) => ({
      id: row.id,
      navyCode: row.navyCode,
      navyLabel: lang === "en" ? row.navyLabelEn : row.navyLabelKo,
      vesselName: row.vesselName,
      hullNumber: row.hullNumber,
      title: lang === "en" ? row.titleEn : row.titleKo,
      summary: lang === "en" ? row.summaryEn : row.summaryKo,
      lat: row.lat,
      lng: row.lng,
      observedAt: row.observedAt,
      source: row.source,
      sourceUrl: row.sourceUrl,
    }));
    available.reports = true;
  } catch {
    available.reports = false;
  }

  const result = buildNavalActivity({
    warnings,
    carriers,
    reports,
    digests,
    sources: available,
  });

  const counts = countNavalItems(result.items);
  const filtered = filterNavalItems(result.items, { ocean, country }).slice(0, limit);

  // 화면에 나갈 제목만 화면 언어로 맞춘다 — 중국어·러시아어·우크라이나어 원문이 그대로 보이던 자리.
  // 시간 예산(3초)을 넘긴 제목은 원문 그대로 두고 다음 요청에서 채운다.
  const titleLocalization = await localizeNavalTitles(filtered, lang);
  // 보도·훈련·공식 발표의 요약(근거 인용)도 외국어다. 원문은 남기고 번역을 따로 붙인다.
  // 제목 번역이 끝난 뒤 남은 시간에만 돌므로, 목록이 길면 다음 요청으로 밀린다.
  const quoteLocalization = await localizeQuoteSummaries(filtered, lang);

  const digestKept = result.items.filter(
    (item) =>
      item.sourceType === "naval-news" ||
      item.sourceType === "military-exercise" ||
      item.sourceType === "official-doc",
  ).length;

  return NextResponse.json(
    {
      lang,
      items: filtered,
      /** 필터와 무관한 전체 집계 — 칩에 총수를 적기 위해 */
      counts,
      filteredTotal: filtered.length,
      /** 경보를 몇 건 읽고 몇 건을 왜 뺐는지 — 숨기지 않는다 */
      warningScan: result.warningScan,
      /** 보도·훈련·공식 발표를 몇 건 읽고 몇 건을 실었는지 */
      digestScan: {
        received: digests.length,
        kept: digestKept,
        newsFeedsOk: newsResult?.feedsOk ?? 0,
        newsFeedsFailed: newsResult?.feedsFailed ?? 0,
        gdeltRows: gdeltResult?.size ?? 0,
        gdeltLocated,
      },
      sources: result.sources,
      dataAsOf: result.dataAsOf,
      fetchedAt: new Date().toISOString(),
      /** 제목을 몇 건 옮겼고 몇 건을 다음 요청으로 미뤘는지 — 화면에 원문이 남은 이유를 숨기지 않는다 */
      titleLocalization,
      quoteLocalization,
      note: navalActivityNote(lang),
    },
    { headers: publicCacheHeaders(CDN_CACHE.navalActivity) },
  );
}
