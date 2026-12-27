import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  HOURLY_BASELINE_MAX_WINDOW_DAYS,
  HOURLY_BASELINE_METRICS,
  HOURLY_BASELINE_MIN_SAMPLES,
  HOURLY_BASELINE_WINDOW_DAYS,
  evaluateHourlyBaseline,
  formatHourlyBaselineMessage,
  gridCellIdFor,
  isHourlyBaselineMetric,
  parseGridCellId,
  type HourlyBaselineMetric,
  type HourlyBaselineStatus,
} from "@/lib/signalBaseline";
import {
  loadHourlyBaselineRows,
  type HourlyBaselineRow,
} from "@/lib/signalBaselineHourlyStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASELINE_CDN = publicCacheHeaders(CDN_CACHE.baselineHourly);

type BaselineApiResponse = {
  ok: boolean;
  status: HourlyBaselineStatus | "unavailable";
  cellId: string;
  metric: HourlyBaselineMetric;
  /** 가장 최근 시간대의 값 (기준선 표본에는 넣지 않는다) */
  currentValue: number | null;
  /** 가장 최근 값의 시간대 (UTC YYYY-MM-DDTHH) */
  currentBucketHour: string | null;
  sampleCount: number;
  minSamples: number;
  baselineMean: number | null;
  baselineStd: number | null;
  ratio: number | null;
  zScore: number | null;
  windowDays: number;
  message: string;
  messageEn: string;
  generatedAt: string;
};

type ErrorBody = { ok: false; error: string; message: string };

function badRequest(error: string, message: string) {
  const body: ErrorBody = { ok: false, error, message };
  return NextResponse.json(body, { status: 400, headers: NO_STORE_HEADERS });
}

function parseMetric(raw: string | null): HourlyBaselineMetric | null {
  if (raw == null || raw.trim() === "") return "adsb_mil";
  const metric = raw.trim().toLowerCase();
  return isHourlyBaselineMetric(metric) ? metric : null;
}

function parseWindowDays(raw: string | null): number | null {
  if (raw == null || raw.trim() === "") return HOURLY_BASELINE_WINDOW_DAYS;
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return null;
  const days = Number(text);
  if (!Number.isInteger(days) || days < 1 || days > HOURLY_BASELINE_MAX_WINDOW_DAYS) return null;
  return days;
}

function resolveCell(searchParams: URLSearchParams): string | null {
  const rawCell = searchParams.get("cellId");
  if (rawCell != null && rawCell.trim() !== "") {
    const parsed = parseGridCellId(rawCell);
    return parsed ? rawCell.trim() : null;
  }
  const rawLat = searchParams.get("lat");
  const rawLng = searchParams.get("lng");
  if (rawLat == null || rawLng == null || rawLat.trim() === "" || rawLng.trim() === "") {
    return null;
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return gridCellIdFor(lat, lng);
}

function buildPayload(
  rows: HourlyBaselineRow[] | null,
  ctx: { cellId: string; metric: HourlyBaselineMetric; windowDays: number; minSamples: number },
): BaselineApiResponse {
  const generatedAt = new Date().toISOString();
  const base = {
    cellId: ctx.cellId,
    metric: ctx.metric,
    minSamples: ctx.minSamples,
    windowDays: ctx.windowDays,
    generatedAt,
  };

  if (rows === null) {
    return {
      ok: false,
      status: "unavailable",
      ...base,
      currentValue: null,
      currentBucketHour: null,
      sampleCount: 0,
      baselineMean: null,
      baselineStd: null,
      ratio: null,
      zScore: null,
      message: formatHourlyBaselineMessage(
        { status: "unavailable", sampleCount: 0, minSamples: ctx.minSamples },
        "ko",
      ),
      messageEn: formatHourlyBaselineMessage(
        { status: "unavailable", sampleCount: 0, minSamples: ctx.minSamples },
        "en",
      ),
    };
  }

  const clean = rows
    .filter(
      (row) =>
        typeof row.bucketHour === "string" &&
        row.bucketHour.length >= 13 &&
        Number.isFinite(row.value) &&
        row.value >= 0,
    )
    .sort((a, b) => a.bucketHour.localeCompare(b.bucketHour));

  if (clean.length === 0) {
    const messageInput = {
      status: "insufficient_history" as const,
      sampleCount: 0,
      minSamples: ctx.minSamples,
    };
    return {
      ok: true,
      status: "insufficient_history",
      ...base,
      currentValue: null,
      currentBucketHour: null,
      sampleCount: 0,
      baselineMean: null,
      baselineStd: null,
      ratio: null,
      zScore: null,
      message: formatHourlyBaselineMessage(messageInput, "ko"),
      messageEn: formatHourlyBaselineMessage(messageInput, "en"),
    };
  }

  const latest = clean[clean.length - 1]!;
  const historyValues = clean.slice(0, -1).map((row) => row.value);
  const verdict = evaluateHourlyBaseline(latest.value, historyValues, ctx.minSamples);
  const messageInput = {
    status: verdict.status,
    sampleCount: verdict.sampleCount,
    minSamples: ctx.minSamples,
    baselineMean: verdict.baselineMean,
    ratio: verdict.ratio,
  };

  return {
    ok: true,
    status: verdict.status,
    ...base,
    currentValue: latest.value,
    currentBucketHour: latest.bucketHour,
    sampleCount: verdict.sampleCount,
    baselineMean: verdict.baselineMean,
    baselineStd: verdict.baselineStd,
    ratio: verdict.ratio,
    zScore: verdict.zScore,
    message: formatHourlyBaselineMessage(messageInput, "ko"),
    messageEn: formatHourlyBaselineMessage(messageInput, "en"),
  };
}

/**
 * GET /api/baseline — 전세계 10° 격자 평시 기준선(시간별)과 지금 값의 배수 판정.
 *
 * 쿼리
 *  - `cellId=g10:<lat>:<lng>` (예: `g10:30:120`) 또는 `lat=<위도>&lng=<경도>`
 *  - `metric=adsb_mil|tanker|ais_vessel|firms_hotspot|navarea` (기본 `adsb_mil`)
 *  - `windowDays=1..35` (기본 14)
 *
 * 반환
 *  - `status`: insufficient_history | normal | elevated | surge | unavailable
 *  - `sampleCount`, `baselineMean`, `baselineStd`, `ratio`, `zScore`, `windowDays`, `message`
 *  - 표본이 minSamples(24시간) 미만이면 숫자를 만들지 않고 「기준선 수집 중 (표본 N시간)」을 돌려준다.
 *  - 표를 못 읽으면(미적용·D1 오류) 500 대신 200 · ok:false · status "unavailable" (no-store).
 *  - 같은 표를 모든 방문자가 받으므로 60초 기억·CDN 캐시. 한 IP 분당 60회를 넘기면 429.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.baselineHourly);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const metric = parseMetric(searchParams.get("metric"));
  if (!metric) {
    return badRequest(
      "invalid_metric",
      `metric must be one of: ${HOURLY_BASELINE_METRICS.join(", ")}`,
    );
  }
  const windowDays = parseWindowDays(searchParams.get("windowDays"));
  if (windowDays == null) {
    return badRequest(
      "invalid_window_days",
      `windowDays must be an integer from 1 to ${HOURLY_BASELINE_MAX_WINDOW_DAYS}`,
    );
  }
  const cellId = resolveCell(searchParams);
  if (!cellId) {
    return badRequest(
      "invalid_location",
      "pass cellId=g10:<lat>:<lng> or lat & lng within valid ranges",
    );
  }

  let rows: HourlyBaselineRow[] | null;
  try {
    rows = await loadHourlyBaselineRows({ cellId, metric, windowDays });
  } catch {
    rows = null;
  }

  const payload = buildPayload(rows, {
    cellId,
    metric,
    windowDays,
    minSamples: HOURLY_BASELINE_MIN_SAMPLES,
  });

  return NextResponse.json(payload, {
    status: 200,
    headers: payload.status === "unavailable" ? NO_STORE_HEADERS : BASELINE_CDN,
  });
}
