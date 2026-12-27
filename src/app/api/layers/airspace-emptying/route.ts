/**
 * 「공역 텅 빔(Airspace Emptying)」 레이어 — 평시 민항기 격자 기준선과 지금의 민항기 분포를 맞대어,
 * 크게 빈 격자를 관측 사실로 내보낸다.
 *
 * 추가 유료 API 호출 0건 · LLM 0원. 읽는 것은 D1에 이미 수집된 두 가지뿐이다.
 *  - 현재: `adsb_aircraft`(mode='civ')의 최근 스냅숏 좌표 → 격자별 민항기 수
 *  - 기준선: `airspace_cell_baseline_daily`(선택 표) — 격자·UTC 시별 일일 민항기 수의 평균
 *
 * 기준선 표가 없거나 표본이 부족하면 가짜 기준선을 만들지 않고
 * `status: "insufficient_history"` + 빈 `signals`로 돌려준다. 원인은 판정하지 않는다.
 */
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cachedFetchJson } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  AIRSPACE_BASELINE_TABLE,
  AIRSPACE_EMPTYING_DEFAULTS,
  AIRSPACE_GRID_DEFAULT_DEG,
  countAircraftByCell,
  detectAirspaceEmptying,
  resolveAirspaceEmptyingOptions,
  summarizeAirspaceBaselineRows,
  type AirspaceBaselineDailyRow,
  type AirspaceEmptyingSignal,
} from "@/lib/airspaceEmptying";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 2 * 60_000;
const LAYER_HEADERS = publicCacheHeaders({ sMaxAge: 120, swr: 240 });
const DB_TIMEOUT_MS = 4_500;

/** 민항 스냅숏 신선도 기본값 — `ADSB_CIV_MAX_AGE_MIN`(55분)과 맞춘다 */
const DEFAULT_MAX_AGE_MINUTES = 55;
const DEFAULT_WINDOW_DAYS = 28;
const MAX_CURRENT_ROWS = 12_000;
const MAX_BASELINE_ROWS = 30_000;
const MAX_EXCLUDED_RETURNED = 40;

const LIMITATIONS = [
  "현재 값은 최근 수집 창(기본 55분) 안에 수집된 민항기 스냅숏을 격자에 합산한 수다. 한 시각의 전 세계 스냅숏이 아니다.",
  "기준선은 격자·UTC 시별 평균이다. 시간별 표본이 부족하면 전체 평균으로 비교하므로 야간 저수요 시간대에 오탐이 날 수 있다.",
  "평시 원래 한산한 격자(전체 기준선 평균이 기본 8대 미만)는 제외한다. 작은 공역의 급감은 잡히지 않는다.",
  "이 신호는 관측 사실만 말한다. 공역 폐쇄·미사일·분쟁 같은 원인은 판정하지 않는다.",
];

export type AirspaceEmptyingLayerStatus = "ok" | "insufficient_history" | "unavailable";

export type AirspaceEmptyingLayerPayload = {
  ok: boolean;
  status: AirspaceEmptyingLayerStatus;
  generatedAt: string;
  source: "d1:adsb_aircraft";
  observedAt: string | null;
  grid: {
    cellDeg: number;
    cells: number;
    aircraft: number;
    aircraftTruncated: boolean;
  };
  baseline: {
    table: string;
    state: "ready" | "missing_table" | "no_samples";
    cellsWithBaseline: number;
    cellsWithHourlyBaseline: number;
    windowDays: number;
  };
  thresholds: {
    minSamples: number;
    minBaselineCount: number;
    alertDropPct: number;
    watchDropPct: number;
    minAbsoluteDrop: number;
    utcHour: number;
  };
  stats: {
    evaluatedCells: number;
    comparedCells: number;
    signalCells: number;
    alertCells: number;
    watchCells: number;
    normalCells: number;
    insufficientHistoryCells: number;
    quietBaselineCells: number;
    noBaselineCells: number;
    hourlyBaselineCells: number;
  };
  count: number;
  signals: AirspaceEmptyingSignal[];
  excluded: AirspaceEmptyingSignal[];
  excludedTruncated: boolean;
  note: string;
  limitations: string[];
};

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("airspace_emptying_db_timeout")), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function numParam(
  searchParams: URLSearchParams,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = searchParams.get(key);
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

async function buildPayload(
  nowMs: number,
  params: { cellDeg: number; maxAgeMinutes: number; windowDays: number },
): Promise<AirspaceEmptyingLayerPayload> {
  const { cellDeg, maxAgeMinutes, windowDays } = params;
  const utcHour = new Date(nowMs).getUTCHours();
  const resolved = resolveAirspaceEmptyingOptions({ utcHour });
  const generatedAt = new Date(nowMs).toISOString();

  const db = await getDb();
  const cutoffIso = new Date(nowMs - maxAgeMinutes * 60_000).toISOString();

  const metaRows = await db.all<{ n: number | null; last: string | null }>(
    sql`SELECT COUNT(*) AS n, MAX(ingested_at) AS last
        FROM adsb_aircraft
        WHERE mode = 'civ' AND ingested_at >= ${cutoffIso}`,
  );
  const currentTotal = Math.max(0, Number(metaRows[0]?.n ?? 0));
  const observedAt = metaRows[0]?.last ? String(metaRows[0].last) : null;

  let aircraftRows: Array<{ lat: number | null; lng: number | null }> = [];
  if (currentTotal > 0) {
    aircraftRows = await db.all<{ lat: number | null; lng: number | null }>(
      sql`SELECT lat, lng
          FROM adsb_aircraft
          WHERE mode = 'civ' AND ingested_at >= ${cutoffIso}
          LIMIT ${MAX_CURRENT_ROWS}`,
    );
  }

  const tableRows = await db.all<{ name: string }>(
    sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ${AIRSPACE_BASELINE_TABLE}`,
  );
  const baselineTableExists = tableRows.length > 0;
  let baselineRows: AirspaceBaselineDailyRow[] = [];
  if (baselineTableExists) {
    const dayCutoff = new Date(nowMs - windowDays * 86_400_000).toISOString().slice(0, 10);
    baselineRows = await db.all<AirspaceBaselineDailyRow>(
      sql`SELECT cell_id, lat, lng, utc_hour, day, count
          FROM ${sql.raw(AIRSPACE_BASELINE_TABLE)}
          WHERE day >= ${dayCutoff}
          LIMIT ${MAX_BASELINE_ROWS}`,
    );
  }

  const currentCells = countAircraftByCell(aircraftRows, cellDeg);
  const baselines = summarizeAirspaceBaselineRows(baselineRows);
  const results = detectAirspaceEmptying(currentCells, baselines, { utcHour });
  const signals = results.filter((r) => r.severity != null);
  const excluded = results.filter((r) => r.severity == null);

  const stats = {
    evaluatedCells: currentCells.length,
    comparedCells: results.filter(
      (r) =>
        r.status === "normal" ||
        r.status === "empty_alert" ||
        r.status === "empty_watch" ||
        r.status === "quiet_baseline",
    ).length,
    signalCells: signals.length,
    alertCells: signals.filter((r) => r.severity === "alert").length,
    watchCells: signals.filter((r) => r.severity === "watch").length,
    normalCells: results.filter((r) => r.status === "normal").length,
    insufficientHistoryCells: results.filter((r) => r.status === "insufficient_history").length,
    quietBaselineCells: results.filter((r) => r.status === "quiet_baseline").length,
    noBaselineCells: results.filter((r) => r.status === "no_baseline").length,
    hourlyBaselineCells: results.filter((r) => r.baselineSource === "utc_hour").length,
  };

  const baselineState: AirspaceEmptyingLayerPayload["baseline"]["state"] = !baselineTableExists
    ? "missing_table"
    : baselineRows.length === 0
      ? "no_samples"
      : "ready";

  // 표본이 기준을 넘어 실제로 기준선과 견준 격자가 하나라도 있으면 판정 단계까지 간 것이다
  const status: AirspaceEmptyingLayerStatus =
    stats.comparedCells > 0 || signals.length > 0 ? "ok" : "insufficient_history";

  let note: string;
  if (currentCells.length === 0) {
    note = `최근 ${maxAgeMinutes}분 안에 수집된 민항기 스냅숏(adsb_aircraft·mode='civ')이 없어 계산하지 않았습니다.`;
  } else if (baselineState === "missing_table") {
    note = `평시 격자 기준선 표(${AIRSPACE_BASELINE_TABLE})가 아직 없어 급감 판정을 하지 않았습니다. 기준선 표본이 ${resolved.minSamples}일 이상 쌓이면 자동으로 판정을 시작합니다.`;
  } else if (baselineState === "no_samples") {
    note = `평시 격자 기준선 표본이 아직 없어 급감 판정을 하지 않았습니다. 기준선 표본이 ${resolved.minSamples}일 이상 쌓이면 자동으로 판정을 시작합니다.`;
  } else if (status === "insufficient_history") {
    note = `기준선 표본이 ${resolved.minSamples}일치 미만인 격자뿐이라 급감 판정을 하지 않았습니다.`;
  } else if (signals.length === 0) {
    note = `현재 격자 ${currentCells.length}곳 중 ${stats.comparedCells}곳을 평시 기준선과 비교했고, 급감 판정은 없습니다.`;
  } else {
    note = `현재 격자 ${currentCells.length}곳 중 ${signals.length}곳에서 평시 기준선 대비 급감이 관측됐습니다. 원인은 미확인입니다.`;
  }

  const baselineCellCount = baselines.length;
  const baselineHourlyCellCount = baselines.filter(
    (b) => b.hourlyMeans != null && b.hourlySampleCounts != null,
  ).length;

  // 공간을 아끼려고 제외 목록은 앞 40곳만 싣는다(판정에 쓰이지 않는 참고 목록)
  const excludedCapped = excluded.slice(0, MAX_EXCLUDED_RETURNED);

  return {
    ok: true,
    status,
    generatedAt,
    source: "d1:adsb_aircraft",
    observedAt,
    grid: {
      cellDeg,
      cells: currentCells.length,
      aircraft: aircraftRows.length,
      aircraftTruncated: currentTotal > aircraftRows.length,
    },
    baseline: {
      table: AIRSPACE_BASELINE_TABLE,
      state: baselineState,
      cellsWithBaseline: baselineCellCount,
      cellsWithHourlyBaseline: baselineHourlyCellCount,
      windowDays,
    },
    thresholds: {
      minSamples: resolved.minSamples,
      minBaselineCount: resolved.minBaselineCount,
      alertDropPct: resolved.alertDropPct,
      watchDropPct: resolved.watchDropPct,
      minAbsoluteDrop: resolved.minAbsoluteDrop,
      utcHour,
    },
    stats,
    count: signals.length,
    signals,
    excluded: excludedCapped,
    excludedTruncated: excluded.length > excludedCapped.length,
    note,
    limitations: [...LIMITATIONS],
  };
}

function unavailablePayload(nowMs: number, reason: string): AirspaceEmptyingLayerPayload {
  return {
    ok: false,
    status: "unavailable",
    generatedAt: new Date(nowMs).toISOString(),
    source: "d1:adsb_aircraft",
    observedAt: null,
    grid: { cellDeg: AIRSPACE_GRID_DEFAULT_DEG, cells: 0, aircraft: 0, aircraftTruncated: false },
    baseline: {
      table: AIRSPACE_BASELINE_TABLE,
      state: "missing_table",
      cellsWithBaseline: 0,
      cellsWithHourlyBaseline: 0,
      windowDays: DEFAULT_WINDOW_DAYS,
    },
    thresholds: {
      minSamples: AIRSPACE_EMPTYING_DEFAULTS.minSamples,
      minBaselineCount: AIRSPACE_EMPTYING_DEFAULTS.minBaselineCount,
      alertDropPct: AIRSPACE_EMPTYING_DEFAULTS.alertDropPct,
      watchDropPct: AIRSPACE_EMPTYING_DEFAULTS.watchDropPct,
      minAbsoluteDrop: AIRSPACE_EMPTYING_DEFAULTS.minAbsoluteDrop,
      utcHour: new Date(nowMs).getUTCHours(),
    },
    stats: {
      evaluatedCells: 0,
      comparedCells: 0,
      signalCells: 0,
      alertCells: 0,
      watchCells: 0,
      normalCells: 0,
      insufficientHistoryCells: 0,
      quietBaselineCells: 0,
      noBaselineCells: 0,
      hourlyBaselineCells: 0,
    },
    count: 0,
    signals: [],
    excluded: [],
    excludedTruncated: false,
    note: `D1을 읽지 못해 계산하지 않았습니다 (${reason}).`,
    limitations: [...LIMITATIONS],
  };
}

export async function GET(request: Request) {
  const nowMs = Date.now();
  const searchParams = new URL(request.url).searchParams;
  const cellDeg = numParam(searchParams, "cellDeg", AIRSPACE_GRID_DEFAULT_DEG, 1, 10);
  const maxAgeMinutes = numParam(
    searchParams,
    "maxAgeMinutes",
    DEFAULT_MAX_AGE_MINUTES,
    5,
    180,
  );
  const windowDays = numParam(searchParams, "windowDays", DEFAULT_WINDOW_DAYS, 7, 90);

  const cacheKey = `layers:airspace-emptying:v1:${cellDeg}:${maxAgeMinutes}:${windowDays}`;
  try {
    const { data } = await cachedFetchJson<AirspaceEmptyingLayerPayload>(
      cacheKey,
      CACHE_TTL_MS,
      () => withTimeout(buildPayload(nowMs, { cellDeg, maxAgeMinutes, windowDays }), DB_TIMEOUT_MS),
    );
    return NextResponse.json(data, {
      headers: data.ok ? LAYER_HEADERS : NO_STORE_HEADERS,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown";
    return NextResponse.json(unavailablePayload(nowMs, reason), { headers: NO_STORE_HEADERS });
  }
}
