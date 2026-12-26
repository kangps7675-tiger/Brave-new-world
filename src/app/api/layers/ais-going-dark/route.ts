/**
 * 「AIS 끄기(Going Dark)」 레이어 — D1 `ais_position_history`의 직전 30분 버킷과 그 전 버킷을
 * 격자(기본 10°)별로 비교해, 방금까지 잘 잡히던 배가 다음 버킷에서 동시에 사라진 격자를 찾는다.
 *
 * 추가 유료 API 호출 0건 · LLM 0원. 읽는 것은 D1에 이미 쌓인 AIS 위치 이력뿐이다.
 *  - `ais_position_history`: 30분 버킷당 선박 1행(크론 ingest가 적재). 배가 AIS를 끄면 그 버킷에 행이 없다.
 *  - `ais_vessels`: 선종(`ship_type`) 보강용 — 유조선·화물선·군함 분류에 쓴다.
 *
 * 오탐 차단 (핵심)
 *  - "원래 배가 없는 해역"(직전 척수 < minVessels)은 coverage_gap으로 계산에서 뺀다.
 *  - 수신이 무너진 시각(현재 전역 척수가 직전의 25% 미만)이나 격자가 통째로 빈 경우도 coverage_gap이다.
 *    남아 있는 배가 있는데 일부만 사라졌을 때만 watch / anomaly로 올린다.
 *  - 직전 시계열이 없거나 오래됐으면 값을 지어내지 않고 `status: "insufficient_history"` + 빈 signals.
 *  - 국가·해역 하드코딩 없음 — 지구 전체를 같은 격자로 자른다.
 */
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cachedFetchJson } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  AIS_GOING_DARK_BUCKET_MINUTES,
  AIS_GOING_DARK_DEFAULTS,
  AIS_GOING_DARK_GRID_DEG_DEFAULT,
  assessAisReceiverHealth,
  detectAisGoingDark,
  resolveAisGoingDarkOptions,
  type AisGoingDarkResult,
  type AisGoingDarkSnapshot,
  type AisSnapshotVessel,
} from "@/lib/aisGoingDark";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 2 * 60_000;
const LAYER_HEADERS = publicCacheHeaders({ sMaxAge: 120, swr: 240 });
const DB_TIMEOUT_MS = 4_500;

const BUCKET_MS = AIS_GOING_DARK_BUCKET_MINUTES * 60_000;
/** 버킷 하나에서 읽는 최대 행 — 이에 닿으면 truncated로 표시한다 */
const MAX_ROWS_PER_BUCKET = 12_000;
const DEFAULT_MAX_AGE_MINUTES = 180;

const LIMITATIONS = [
  "AIS 이력은 크론 수집이 10° 셀당 24척·전체 3,000척 안팎으로 솎아낸 표본이다. 솎아내기 순서가 바뀌면 같은 배가 빠질 수 있어 격자 척수가 적은 곳(기본 8척 미만)은 판정하지 않는다.",
  "선박의 마지막 신호 시각이 30분 버킷 안에 들어야 그 버킷에 잡힌다. 위성·지상 수신 음영이나 보고 주기가 긴 배는 실제보다 자주 '사라짐'으로 보일 수 있다.",
  "격자(기본 10°)는 면적이 넓다. 어느 해역인지는 각 신호의 cluster(사라진 배들의 직전 위치 중심·반경)로 좁혀 본다.",
  "남아 있는 배가 있으면서 일부만 사라졌을 때만 watch / anomaly로 올린다. 격자가 통째로 비면 수신 장애(coverage_gap)로 보고 신호로 올리지 않는다.",
  "이 신호는 관측 사실만 말한다. AIS 고의 차단·전파 방해·수신 공백 같은 원인은 판정하지 않는다.",
];

const INSUFFICIENT_NOTE: Record<string, string> = {
  no_history: "ais_position_history에 AIS 위치 이력이 아직 없어 계산하지 않았습니다.",
  history_stale:
    "가장 최근 AIS 이력 버킷이 너무 오래돼(신선도 한도 초과) 지금의 '사라짐'으로 판정하지 않았습니다.",
  no_previous_bucket: "직전 30분 버킷에 선박 이력이 없어 비교하지 않았습니다.",
  no_current_bucket: "현재(최근 닫힌) 30분 버킷에 선박 이력이 없어 비교하지 않았습니다.",
  table_missing: "AIS 위치 이력 표(ais_position_history)를 읽지 못해 계산하지 않았습니다.",
};

export type AisGoingDarkLayerStatus = "ok" | "insufficient_history" | "unavailable";

export type AisGoingDarkBucketInfo = {
  start: string;
  end: string;
  vessels: number;
  truncated: boolean;
};

export type AisGoingDarkSignal = AisGoingDarkResult & {
  cellId: string;
  cellLat: number;
  cellLng: number;
};

export type AisGoingDarkLayerPayload = {
  ok: boolean;
  status: AisGoingDarkLayerStatus;
  reason: string | null;
  generatedAt: string;
  source: "d1:ais_position_history";
  bucketMinutes: number;
  dtMinutes: number;
  currentBucket: AisGoingDarkBucketInfo | null;
  previousBucket: AisGoingDarkBucketInfo | null;
  lagMinutes: number | null;
  receiver: {
    healthy: boolean | null;
    reason: string | null;
    previousTotal: number;
    currentTotal: number;
  };
  grid: { cellDeg: number; cellsEvaluated: number };
  thresholds: {
    minVessels: number;
    watchDarkRatio: number;
    anomalyDarkRatio: number;
    minDarkCount: number;
    receiverCollapseRatio: number;
    maxAgeMinutes: number;
  };
  stats: {
    anomalyCells: number;
    watchCells: number;
    normalCells: number;
    coverageGapCells: number;
    darkVessels: number;
  };
  count: number;
  signals: AisGoingDarkSignal[];
  note: string;
  limitations: string[];
};

type AisHistoryRow = {
  mmsi: string;
  lat: number | null;
  lng: number | null;
  shipName?: string | null;
  category?: string | null;
  sampledAt?: string | null;
  shipType?: number | null;
};

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("ais_going_dark_db_timeout")), ms);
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
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cellOf(lat: number, lng: number, cellDeg: number): { id: string; lat: number; lng: number } {
  const iy = Math.floor(lat / cellDeg);
  const ix = Math.floor(lng / cellDeg);
  return {
    id: `${iy}:${ix}`,
    lat: Math.min(90, (iy + 0.5) * cellDeg),
    lng: Math.min(180, (ix + 0.5) * cellDeg),
  };
}

function toSnapshotVessels(rows: ReadonlyArray<AisHistoryRow>): AisSnapshotVessel[] {
  const out: AisSnapshotVessel[] = [];
  for (const row of rows) {
    if (row.lat == null || row.lng == null) continue;
    out.push({
      mmsi: String(row.mmsi),
      lat: Number(row.lat),
      lng: Number(row.lng),
      shipType: row.shipType == null ? null : Number(row.shipType),
      shipName: row.shipName ?? null,
      category: row.category ?? null,
      timestamp: row.sampledAt ?? null,
    });
  }
  return out;
}

async function loadBucketRows(db: Awaited<ReturnType<typeof getDb>>, startMs: number): Promise<AisHistoryRow[]> {
  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(startMs + BUCKET_MS).toISOString();
  return db.all<AisHistoryRow>(
    sql`SELECT h.mmsi AS mmsi, h.lat AS lat, h.lng AS lng, h.ship_name AS shipName,
               h.category AS category, h.sampled_at AS sampledAt, v.ship_type AS shipType
        FROM ais_position_history h
        LEFT JOIN ais_vessels v ON v.mmsi = h.mmsi
        WHERE h.sampled_at >= ${startIso} AND h.sampled_at < ${endIso}
        LIMIT ${MAX_ROWS_PER_BUCKET}`,
  );
}

function basePayload(nowMs: number, cellDeg: number, minVessels: number, maxAgeMinutes: number): AisGoingDarkLayerPayload {
  const opts = resolveAisGoingDarkOptions({ minVessels });
  return {
    ok: true,
    status: "insufficient_history",
    reason: null,
    generatedAt: new Date(nowMs).toISOString(),
    source: "d1:ais_position_history",
    bucketMinutes: AIS_GOING_DARK_BUCKET_MINUTES,
    dtMinutes: AIS_GOING_DARK_BUCKET_MINUTES,
    currentBucket: null,
    previousBucket: null,
    lagMinutes: null,
    receiver: { healthy: null, reason: null, previousTotal: 0, currentTotal: 0 },
    grid: { cellDeg, cellsEvaluated: 0 },
    thresholds: {
      minVessels: opts.minVessels,
      watchDarkRatio: opts.watchDarkRatio,
      anomalyDarkRatio: opts.anomalyDarkRatio,
      minDarkCount: opts.minDarkCount,
      receiverCollapseRatio: opts.receiverCollapseRatio,
      maxAgeMinutes,
    },
    stats: { anomalyCells: 0, watchCells: 0, normalCells: 0, coverageGapCells: 0, darkVessels: 0 },
    count: 0,
    signals: [],
    note: "",
    limitations: [...LIMITATIONS],
  };
}

function insufficient(payload: AisGoingDarkLayerPayload, reason: string): AisGoingDarkLayerPayload {
  return {
    ...payload,
    ok: true,
    status: "insufficient_history",
    reason,
    note: INSUFFICIENT_NOTE[reason] ?? "판정에 필요한 이력이 모자라 계산하지 않았습니다.",
  };
}

async function buildPayload(
  nowMs: number,
  params: { cellDeg: number; minVessels: number; maxAgeMinutes: number },
): Promise<AisGoingDarkLayerPayload> {
  const { cellDeg, minVessels, maxAgeMinutes } = params;
  const payload = basePayload(nowMs, cellDeg, minVessels, maxAgeMinutes);

  const db = await getDb();

  let latestLast: string | null = null;
  try {
    const latestRows = await db.all<{ last: string | null }>(
      sql`SELECT MAX(sampled_at) AS last FROM ais_position_history`,
    );
    latestLast = latestRows[0]?.last ? String(latestRows[0].last) : null;
  } catch {
    return { ...payload, ok: false, status: "unavailable", reason: "table_missing", note: INSUFFICIENT_NOTE.table_missing! };
  }

  const latestMs = latestLast ? Date.parse(latestLast) : NaN;
  if (!Number.isFinite(latestMs)) {
    return insufficient(payload, "no_history");
  }

  // 닫힌 버킷만 쓴다 — 열린 버킷은 아직 수집 중이라 '사라짐'이 부풀려진다
  const nowBucketStart = Math.floor(nowMs / BUCKET_MS) * BUCKET_MS;
  const maxBucketStart = Math.floor(latestMs / BUCKET_MS) * BUCKET_MS;
  const currentStart = maxBucketStart >= nowBucketStart ? nowBucketStart - BUCKET_MS : maxBucketStart;
  const previousStart = currentStart - BUCKET_MS;
  const lagMinutes = (nowMs - (currentStart + BUCKET_MS)) / 60_000;

  const withBuckets: AisGoingDarkLayerPayload = { ...payload, lagMinutes: Math.round(lagMinutes * 10) / 10 };

  if (lagMinutes > maxAgeMinutes) {
    return insufficient(withBuckets, "history_stale");
  }

  const [previousRows, currentRows] = await Promise.all([
    loadBucketRows(db, previousStart),
    loadBucketRows(db, currentStart),
  ]);

  const previousInfo: AisGoingDarkBucketInfo = {
    start: new Date(previousStart).toISOString(),
    end: new Date(previousStart + BUCKET_MS).toISOString(),
    vessels: previousRows.length,
    truncated: previousRows.length >= MAX_ROWS_PER_BUCKET,
  };
  const currentInfo: AisGoingDarkBucketInfo = {
    start: new Date(currentStart).toISOString(),
    end: new Date(currentStart + BUCKET_MS).toISOString(),
    vessels: currentRows.length,
    truncated: currentRows.length >= MAX_ROWS_PER_BUCKET,
  };
  const withRowInfo: AisGoingDarkLayerPayload = {
    ...withBuckets,
    previousBucket: previousInfo,
    currentBucket: currentInfo,
  };

  if (currentRows.length === 0) return insufficient(withRowInfo, "no_current_bucket");
  if (previousRows.length === 0) return insufficient(withRowInfo, "no_previous_bucket");

  const previousVessels = toSnapshotVessels(previousRows);
  const currentVessels = toSnapshotVessels(currentRows);

  // 전역(버킷 전체) MMSI 수로 수신 상태를 가늠한다
  const previousMmsi = new Set(previousVessels.map((v) => v.mmsi));
  const currentMmsi = new Set(currentVessels.map((v) => v.mmsi));
  const receiver = assessAisReceiverHealth(previousMmsi.size, currentMmsi.size);
  const receiverFlag = receiver.healthy === false ? false : undefined;

  const prevCells = new Map<string, AisSnapshotVessel[]>();
  for (const v of previousVessels) {
    const key = cellOf(v.lat, v.lng, cellDeg).id;
    const list = prevCells.get(key);
    if (list) list.push(v);
    else prevCells.set(key, [v]);
  }
  const currCells = new Map<string, AisSnapshotVessel[]>();
  for (const v of currentVessels) {
    const key = cellOf(v.lat, v.lng, cellDeg).id;
    const list = currCells.get(key);
    if (list) list.push(v);
    else currCells.set(key, [v]);
  }

  const prevSnapshotBase = { capturedAt: previousInfo.start, receiverHealthy: receiverFlag };
  const currSnapshotBase = { capturedAt: currentInfo.start, receiverHealthy: receiverFlag };

  const signals: AisGoingDarkSignal[] = [];
  let normalCells = 0;
  let coverageGapCells = 0;
  let cellsEvaluated = 0;

  for (const [cellId, prevVessels] of prevCells) {
    if (prevVessels.length < minVessels) {
      coverageGapCells += 1;
      continue;
    }
    cellsEvaluated += 1;
    const curVessels = currCells.get(cellId) ?? [];
    const prevSnapshot: AisGoingDarkSnapshot = { ...prevSnapshotBase, vessels: prevVessels };
    const currSnapshot: AisGoingDarkSnapshot = { ...currSnapshotBase, vessels: curVessels };
    const result = detectAisGoingDark(prevSnapshot, currSnapshot, {
      dtMinutes: BUCKET_MS / 60_000,
      minVessels,
      receiverHealthy: receiverFlag,
      globallyVisibleMmsi: currentMmsi,
    });
    if (result.status === "anomaly" || result.status === "watch") {
      const center = cellOf(prevVessels[0]!.lat, prevVessels[0]!.lng, cellDeg);
      signals.push({ ...result, cellId, cellLat: center.lat, cellLng: center.lng });
    } else if (result.status === "normal") {
      normalCells += 1;
    } else {
      coverageGapCells += 1;
    }
  }

  signals.sort((a, b) => {
    if (a.status !== b.status) return a.status === "anomaly" ? -1 : 1;
    const ratioDiff = (b.darkRatio ?? 0) - (a.darkRatio ?? 0);
    if (ratioDiff !== 0) return ratioDiff;
    const countDiff = b.darkCount - a.darkCount;
    if (countDiff !== 0) return countDiff;
    return a.cellId.localeCompare(b.cellId);
  });

  const anomalyCells = signals.filter((s) => s.status === "anomaly").length;
  const watchCells = signals.filter((s) => s.status === "watch").length;
  const darkVessels = signals.reduce((sum, s) => sum + s.darkCount, 0);

  const note =
    signals.length === 0
      ? cellsEvaluated === 0
        ? `직전 버킷에서 ${minVessels}척 이상이던 격자가 없어 판정하지 않았습니다(전역 수신 ${receiver.healthy === false ? "장애" : "정상 또는 판단 보류"}).`
        : `직전 버킷에서 ${minVessels}척 이상이던 격자 ${cellsEvaluated}곳을 비교했고, 동시에 사라진 배가 기준을 넘은 격자는 없습니다.`
      : `격자 ${cellsEvaluated}곳 중 ${signals.length}곳에서 방금까지 잡히던 배가 동시에 사라졌습니다(anomaly ${anomalyCells} · watch ${watchCells}). 원인은 미확인입니다.`;

  return {
    ...withRowInfo,
    ok: true,
    status: "ok",
    reason: null,
    receiver: {
      healthy: receiver.healthy,
      reason: receiver.reason,
      previousTotal: receiver.previousTotal,
      currentTotal: receiver.currentTotal,
    },
    grid: { cellDeg, cellsEvaluated },
    stats: { anomalyCells, watchCells, normalCells, coverageGapCells, darkVessels },
    count: signals.length,
    signals,
    note,
  };
}

function unavailablePayload(
  nowMs: number,
  reason: string,
  params: { cellDeg: number; minVessels: number; maxAgeMinutes: number },
): AisGoingDarkLayerPayload {
  const payload = basePayload(nowMs, params.cellDeg, params.minVessels, params.maxAgeMinutes);
  return {
    ...payload,
    ok: false,
    status: "unavailable",
    reason,
    note: `D1을 읽지 못해 계산하지 않았습니다 (${reason}).`,
  };
}

export async function GET(request: Request) {
  const nowMs = Date.now();
  const searchParams = new URL(request.url).searchParams;
  const cellDeg = numParam(searchParams, "cellDeg", AIS_GOING_DARK_GRID_DEG_DEFAULT, 1, 20);
  const minVessels = numParam(
    searchParams,
    "minVessels",
    AIS_GOING_DARK_DEFAULTS.minVessels,
    2,
    100,
  );
  const maxAgeMinutes = numParam(searchParams, "maxAgeMinutes", DEFAULT_MAX_AGE_MINUTES, 30, 720);

  const cacheKey = `layers:ais-going-dark:v1:${cellDeg}:${minVessels}:${maxAgeMinutes}`;
  try {
    const { data } = await cachedFetchJson<AisGoingDarkLayerPayload>(cacheKey, CACHE_TTL_MS, () =>
      withTimeout(buildPayload(nowMs, { cellDeg, minVessels, maxAgeMinutes }), DB_TIMEOUT_MS),
    );
    return NextResponse.json(data, { headers: data.ok ? LAYER_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown";
    return NextResponse.json(
      unavailablePayload(nowMs, reason, { cellDeg, minVessels, maxAgeMinutes }),
      { headers: NO_STORE_HEADERS },
    );
  }
}
