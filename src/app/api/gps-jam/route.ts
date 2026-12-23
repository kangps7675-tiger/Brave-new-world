import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { cachedFetchJson } from "@/lib/apiCache";
import {
  CDN_CACHE,
  NO_STORE_HEADERS,
  publicCacheHeaders,
} from "@/lib/httpCacheHeaders";
import {
  gpsJamCsvUrl,
  gpsJamDateUtc,
  parseGpsJamCsv,
  parseGpsJamCsvRows,
  type GpsJamCell,
} from "@/lib/gpsJam";
import {
  aggregateRealtimeCells,
  buildBaselineZones,
  collectRealtimeAircraft,
  collectSurgeZones,
  isLowNavAccuracy,
  realtimeSpacingMs,
  GPS_BASELINE_DAYS,
  REALTIME_SNAPSHOT_TTL_MS,
  REALTIME_WATCH_ZONES,
  selectWatchZones,
  type BaselineZone,
  type GpsJamMode,
  type GpsJamRealtimeInfo,
  type RealtimeCell,
  type SurgeZone,
  type WatchZone,
} from "@/lib/gpsJamRealtime";
import { nameSurgeZones } from "@/lib/gpsJamZoneNames";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GPSJam.org 일별 H3 CSV + adsb.lol 실시간 NIC·NACp 표본.
 *
 * - CSV: 상류는 하루 1회(~04:00 UTC) 발행 — 메모리 6h. 비공식 정적 피드이므로 User-Agent에
 *   사이트 식별을 적는다(익명 크롤러 위장 금지).
 * - 실시간 표본: 30분마다 어제 핫스팟 상위 4곳의 250NM 원과 전 세계 군용 `/v2/mil`을 한 번씩
 *   받는다. 무료 한도(하루 500회)를 넘기지 않도록 30분 캐시와 요청 간격을 둔다.
 * - 응답 CDN 캐시는 15분(swr 30분) — 하루 단위에서 실시간 표본 주기로 짧게 바꿨다.
 * - 실시간 표본을 못 받으면 `mode: "csv-only"` 와 빈 `realtimeCells`·`surgeZones`를 돌려준다.
 *   빈 목록을 추정값으로 채우지 않는다.
 */
const CSV_TTL_MS = 6 * 60 * 60 * 1000;
const CSV_CACHE_KEY = "gpsjam:h3_4:lookback10";
const REALTIME_CACHE_KEY = "gpsjam:realtime:v1";
const GPSJAM_CDN = publicCacheHeaders(CDN_CACHE.gpsjamRealtime);
const ATTRIBUTION =
  "GPS interference: GPSJam.org (John Wiseman) · ADS-B Exchange · ADS-B NIC/NACp (adsb.lol, ODbL)";
const REALTIME_ATTRIBUTION = "ADS-B NIC/NACp · adsb.lol (ODbL)";
const USER_AGENT =
  "StraitDesk/1.0 (+https://straitdesk.app; contact: kangps7675@gmail.com; non-commercial situational dashboard; GPSJam daily CSV)";

type GpsJamCsvSnapshot = {
  date: string;
  daysAgo: number;
  cells: GpsJamCell[];
  baselineZones: Map<string, BaselineZone>;
  /** 평시 대비 배수용 일별 권역 지도 — 최근 GPS_BASELINE_DAYS일까지 거슬러 모은다(하루 1맵) */
  historyDays: Map<string, BaselineZone>[];
  attribution: string;
};

type GpsJamRealtimeSnapshot = {
  status: "ok" | "unavailable";
  observedAt: string;
  aircraft: number;
  lowAircraft: number;
  cells: RealtimeCell[];
  surgeZones: SurgeZone[];
  watchZones: WatchZone[];
  requested: number;
  failed: number;
  rateLimited: boolean;
  error?: string;
};

async function fetchCsv(daysAgo: number): Promise<{ date: string; text: string } | null> {
  const date = gpsJamDateUtc(daysAgo);
  const url = gpsJamCsvUrl(date);
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      headers: {
        Accept: "text/csv,text/plain,*/*",
        "User-Agent": USER_AGENT,
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || text.length < 32) return null;
    // HTML 에러 페이지 방어
    if (/^\s*</.test(text) || /<!DOCTYPE/i.test(text)) return null;
    return { date, text };
  } catch {
    return null;
  }
}

/** 전일부터 거슬러 올라가며 가장 최근 가용 CSV 사용 (발행 지연·공백일 대비) */
const LOOKBACK_DAYS = 10;
/** 평시 배수용 과거 CSV를 찾을 때 더 거슬러 볼 수 있는 상한(일) */
const HISTORY_LOOKBACK_DAYS = 16;

async function loadCsvSnapshot(): Promise<GpsJamCsvSnapshot> {
  let hit: { date: string; text: string } | null = null;
  let daysAgo = 1;
  for (let ago = 1; ago <= LOOKBACK_DAYS; ago += 1) {
    hit = await fetchCsv(ago);
    if (hit) {
      daysAgo = ago;
      break;
    }
  }
  if (!hit) {
    throw new Error(
      `GPSJam CSV unavailable for the last ${LOOKBACK_DAYS} UTC days (gpsjam.org/data)`,
    );
  }
  const cells = parseGpsJamCsv(hit.text); // MIN_AIRCRAFT + low 제외
  const rows = parseGpsJamCsvRows(hit.text);
  const baselineZones = buildBaselineZones(rows);
  // 평시 대비 배수 — 오래된 날부터 거슬러 올라가며 가용 CSV를 최대 GPS_BASELINE_DAYS일 모은다.
  // 공백일·발행 지연은 건너뛰고, 못 받은 날은 표본에서 빠질 뿐 다른 날을 막지 않는다(무료 GPSJam CSV).
  const historyDays: Map<string, BaselineZone>[] = [];
  for (let ago = daysAgo + 1; ago <= HISTORY_LOOKBACK_DAYS && historyDays.length < GPS_BASELINE_DAYS; ago += 1) {
    const past = await fetchCsv(ago);
    if (!past) continue;
    const pastRows = parseGpsJamCsvRows(past.text);
    if (pastRows.length === 0) continue;
    historyDays.push(buildBaselineZones(pastRows));
  }
  return {
    date: hit.date,
    daysAgo,
    cells,
    baselineZones,
    historyDays,
    attribution: ATTRIBUTION,
  };
}

async function loadRealtimeSnapshot(csv: GpsJamCsvSnapshot): Promise<GpsJamRealtimeSnapshot> {
  const observedAt = new Date().toISOString();
  const watchZones = selectWatchZones(csv.cells, REALTIME_WATCH_ZONES);
  try {
    const result = await collectRealtimeAircraft({
      watchZones,
      spacingMs: realtimeSpacingMs(process.env.ADSB_LOL_REALTIME_SPACING_MS),
    });
    if (result.aircraft.length === 0) {
      return {
        status: "unavailable",
        observedAt,
        aircraft: 0,
        lowAircraft: 0,
        cells: [],
        surgeZones: [],
        watchZones,
        requested: result.requested,
        failed: result.failed,
        rateLimited: result.rateLimited,
        error: result.rateLimited
          ? "adsb.lol rate limited the realtime sample"
          : "no ADS-B NIC/NACp sample",
      };
    }
    const cells = aggregateRealtimeCells(result.aircraft, csv.baselineZones);
    const rawZones = collectSurgeZones(cells, csv.baselineZones, {
      historyDays: csv.historyDays,
      baselineWindowDays: Math.max(GPS_BASELINE_DAYS, csv.historyDays.length),
    });
    const surgeZones = await nameSurgeZones(rawZones);
    return {
      status: "ok",
      observedAt,
      aircraft: result.aircraft.length,
      lowAircraft: result.aircraft.filter(isLowNavAccuracy).length,
      cells,
      surgeZones,
      watchZones,
      requested: result.requested,
      failed: result.failed,
      rateLimited: result.rateLimited,
    };
  } catch (error) {
    return {
      status: "unavailable",
      observedAt,
      aircraft: 0,
      lowAircraft: 0,
      cells: [],
      surgeZones: [],
      watchZones,
      requested: 0,
      failed: 0,
      rateLimited: false,
      error: publicErrorMessage(error, "realtime ADS-B sample failed"),
    };
  }
}

export async function GET() {
  try {
    const { data: csv, cached } = await cachedFetchJson(
      CSV_CACHE_KEY,
      CSV_TTL_MS,
      loadCsvSnapshot,
    );
    let realtimeData: GpsJamRealtimeSnapshot | null = null;
    let realtimeCached = false;
    try {
      const rt = await cachedFetchJson(
        REALTIME_CACHE_KEY,
        REALTIME_SNAPSHOT_TTL_MS,
        () => loadRealtimeSnapshot(csv),
      );
      realtimeData = rt.data;
      realtimeCached = rt.cached;
    } catch {
      realtimeData = null;
    }
    const rtOk = realtimeData?.status === "ok";
    const mode: GpsJamMode = rtOk ? "realtime+csv" : "csv-only";
    const realtime: GpsJamRealtimeInfo = {
      status: rtOk ? "ok" : "unavailable",
      observedAt: realtimeData?.observedAt ?? null,
      aircraft: realtimeData?.aircraft ?? 0,
      lowAircraft: realtimeData?.lowAircraft ?? 0,
      cellCount: realtimeData?.cells.length ?? 0,
      watchZoneCount: realtimeData?.watchZones.length ?? 0,
      rateLimited: realtimeData?.rateLimited ?? false,
      failedRequests: realtimeData?.failed ?? 0,
      cached: realtimeCached,
      error: rtOk ? undefined : (realtimeData?.error ?? "realtime sample unavailable"),
    };
    return NextResponse.json(
      {
        fetchedAt: new Date().toISOString(),
        cached,
        date: csv.date,
        daysAgo: csv.daysAgo,
        cellCount: csv.cells.length,
        cells: csv.cells,
        attribution: csv.attribution,
        realtimeAttribution: REALTIME_ATTRIBUTION,
        mode,
        realtimeCells: rtOk ? realtimeData!.cells : [],
        surgeZones: rtOk ? realtimeData!.surgeZones : [],
        realtime,
      },
      { headers: GPSJAM_CDN },
    );
  } catch (error) {
    const message = publicErrorMessage(error, "GPSJam fetch failed");
    const realtime: GpsJamRealtimeInfo = {
      status: "unavailable",
      observedAt: null,
      aircraft: 0,
      lowAircraft: 0,
      cellCount: 0,
      watchZoneCount: 0,
      rateLimited: false,
      failedRequests: 0,
      cached: false,
      error: message,
    };
    return NextResponse.json(
      {
        fetchedAt: new Date().toISOString(),
        cached: false,
        date: null,
        daysAgo: null,
        cellCount: 0,
        cells: [] as GpsJamCell[],
        attribution: ATTRIBUTION,
        realtimeAttribution: REALTIME_ATTRIBUTION,
        mode: "csv-only" as GpsJamMode,
        realtimeCells: [] as RealtimeCell[],
        surgeZones: [] as SurgeZone[],
        realtime,
        error: message,
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
