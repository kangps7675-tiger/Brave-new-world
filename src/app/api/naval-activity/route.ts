import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { navareaFeatures } from "@/db/schema";
import { US_CARRIERS_SEED } from "@/data/usCarriers";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { apiStubResponse } from "@/lib/apiStub";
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
  type NavalOceanId,
  type NavalReportInput,
  type NavalWarningInput,
} from "@/lib/maritime/navalActivity";
import { listApprovedMapObservations } from "@/lib/shipMovements/queries";
import { loadUsCarrierSnapshot } from "@/lib/usCarriers/snapshotStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 지구본 레이어·패널용 — 한 번에 최대 몇 건까지 */
const MAX_LIMIT = 400;
const DEFAULT_LIMIT = 160;
/** 항행경보는 전 세계 in-force 스냅샷이라 수백 건이다. 군사성만 남기므로 앞에서 넉넉히 본다 */
const WARNING_SCAN_LIMIT = 900;

const OCEAN_IDS = new Set<NavalOceanId>(NAVAL_OCEAN_ORDER);
const COUNTRY_IDS = new Set<NavalCountryCode>(NAVAL_COUNTRY_ORDER);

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

/**
 * 5대양 각국 군사 해양활동 — 국가별 분리 레이어.
 *
 * 출처 세 갈래를 한 번에 내려 준다.
 *  · NGA/JHOD 항행경보 중 군사성 경보만 (D1 스냅샷, 서버에서 상류를 다시 찌르지 않는다)
 *  · 미 해군 항모 전단 (D1 스냅샷, 없으면 시드)
 *  · 해군 동향 보도 (승인된 함선 이동 관측)
 *
 * 한 출처가 실패해도 나머지는 그대로 내보낸다. `sources`가 어느 출처가
 * 실제로 응답했는지를 들고 가므로 화면은 "없음"과 "못 받음"을 구분해 적을 수 있다.
 *
 * Query: ?lang=ko|en &ocean=all|pacific|atlantic|indian|arctic|southern|unknown
 *        &country=all|US|CN|RU|KR|KP|JP|NATO|IN|OTHER|UNKNOWN &limit=1..400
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
  const available = { warnings: false, carriers: false, reports: false };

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
    sources: available,
  });

  const counts = countNavalItems(result.items);
  const filtered = filterNavalItems(result.items, { ocean, country }).slice(0, limit);

  return NextResponse.json(
    {
      lang,
      items: filtered,
      /** 필터와 무관한 전체 집계 — 칩에 총수를 적기 위해 */
      counts,
      filteredTotal: filtered.length,
      /** 경보를 몇 건 읽고 몇 건을 왜 뺐는지 — 숨기지 않는다 */
      warningScan: result.warningScan,
      sources: result.sources,
      dataAsOf: result.dataAsOf,
      fetchedAt: new Date().toISOString(),
      note: navalActivityNote(lang),
    },
    { headers: publicCacheHeaders(CDN_CACHE.navalActivity) },
  );
}
