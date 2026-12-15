import { desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, isD1Unavailable } from "@/db";
import { verdictTrackCheckpoint, verdictTrackRecord } from "@/db/schema";
import type {
  PolymarketTrackCheckpoint,
  PolymarketTrackHorizonSummary,
  PolymarketTrackRecordPayload,
  PolymarketTrackRecordRow,
} from "@/lib/polymarket/types";
import { parsePriceHistory } from "@/lib/polymarket/history";
import {
  ALGO_VERSION,
  EVAL_RETRY_COOLDOWN_MS,
  MAX_EVALUATIONS_PER_REQUEST,
  MAX_ROWS,
  PRICE_FETCH_TIMEOUT_MS,
  PRICE_WINDOW_BEFORE_SEC,
  TRACK_HORIZONS,
  TRACK_RECORD_SOURCE,
  checkpointTiming,
  emptyTally,
  judgeCheckpoint,
  parseResolution,
  pickPriceAt,
  tallyRows,
  type CheckpointStatus,
  type ResolvedOutcome,
  type ShownStatus,
  type TriggerFacts,
  type VerdictKind,
  type VerdictSnapshot,
} from "@/lib/polymarket/trackRecord";

/**
 * 적중 기록표 저장소 — D1 읽기·쓰기와 체크포인트 채점.
 *
 * 쓰기 두 곳
 *  1) 알림이 울린 순간의 발화(POST). append-only라 덮어쓰지 않는다(같은 id는 무시).
 *  2) 24시간·7일이 지난 발화의 채점(GET 중에 채운다). 값을 못 읽었으면 아무것도 저장하지 않고
 *     다음 요청에서 다시 시도한다 — "미확인"을 영구히 굳히지 않기 위해서다.
 *
 * 채점 값은 Polymarket 공개 시계열(data-api)에서 그 시각의 점을 다시 읽어 쓴다.
 * 값을 못 읽으면 미확인, 아직 때가 안 됐으면 대기 중이다. 어느 쪽도 0으로 채우지 않는다.
 */

const DATA_API = "https://data-api.polymarket.com/v2/prices-history";
const GAMMA_MARKET = "https://gamma-api.polymarket.com/markets";
const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";

/** 마이그레이션이 아직 안 붙은 D1에서도 첫 기록이 터지지 않게 표를 한 번 만들고 간다 */
let tableReady: Promise<void> | null = null;

async function ensureTables(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      const db = await getDb();
      await db.run(
        sql.raw(`CREATE TABLE IF NOT EXISTS verdict_track_record (
          id TEXT PRIMARY KEY NOT NULL,
          source TEXT NOT NULL,
          market_id TEXT NOT NULL,
          condition_id TEXT,
          token_id TEXT NOT NULL,
          question TEXT NOT NULL,
          market_url TEXT,
          end_date TEXT,
          direction TEXT NOT NULL,
          p_from REAL NOT NULL,
          p_to REAL NOT NULL,
          delta_pp REAL NOT NULL,
          window_sec INTEGER NOT NULL,
          spike_at INTEGER NOT NULL,
          verdict_kind TEXT NOT NULL,
          verdict_inputs TEXT NOT NULL,
          algo_version TEXT NOT NULL,
          created_at TEXT NOT NULL,
          UNIQUE (market_id, spike_at, algo_version)
        )`),
      );
      await db.run(sql.raw(`CREATE INDEX IF NOT EXISTS idx_vtr_spike_at ON verdict_track_record (spike_at)`));
      await db.run(sql.raw(`CREATE INDEX IF NOT EXISTS idx_vtr_market ON verdict_track_record (market_id, spike_at)`));
      await db.run(
        sql.raw(`CREATE TABLE IF NOT EXISTS verdict_track_checkpoint (
          record_id TEXT NOT NULL,
          horizon_hours INTEGER NOT NULL,
          checkpoint_at INTEGER NOT NULL,
          status TEXT NOT NULL,
          p_at REAL,
          price_at INTEGER,
          delta_pp REAL,
          retention REAL,
          resolved_outcome TEXT,
          source TEXT NOT NULL,
          note TEXT,
          evaluated_at TEXT NOT NULL,
          PRIMARY KEY (record_id, horizon_hours)
        )`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_vtc_status ON verdict_track_checkpoint (status, evaluated_at)`),
      );
    })().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  await tableReady;
}

/** 발화 하나를 남긴다 — 같은 id는 조용히 무시한다(append-only) */
export async function insertSnapshot(
  snapshot: VerdictSnapshot,
): Promise<{ recorded: boolean; id: string }> {
  await ensureTables();
  const db = await getDb();
  const id = `${snapshot.marketId}:${snapshot.spikeAt}:${snapshot.algoVersion}`;
  const inserted = await db
    .insert(verdictTrackRecord)
    .values({
      id,
      source: TRACK_RECORD_SOURCE,
      marketId: snapshot.marketId,
      conditionId: snapshot.conditionId,
      tokenId: snapshot.tokenId,
      question: snapshot.question,
      marketUrl: snapshot.marketUrl,
      endDate: snapshot.endDate,
      direction: snapshot.direction,
      pFrom: snapshot.pFrom,
      pTo: snapshot.pTo,
      deltaPp: snapshot.deltaPp,
      windowSec: snapshot.windowSec,
      spikeAt: snapshot.spikeAt,
      verdictKind: snapshot.verdictKind,
      verdictInputs: JSON.stringify(snapshot.facts),
      algoVersion: snapshot.algoVersion,
      createdAt: new Date().toISOString(),
    })
    .onConflictDoNothing()
    .returning({ id: verdictTrackRecord.id })
    .all();
  return { recorded: inserted.length > 0, id };
}

type SnapshotRow = typeof verdictTrackRecord.$inferSelect;

function readFacts(raw: string): TriggerFacts {
  try {
    const parsed = JSON.parse(raw) as Partial<TriggerFacts>;
    return {
      hasNews: parsed.hasNews === true,
      newsAt: typeof parsed.newsAt === "string" ? parsed.newsAt : null,
      newsSource: typeof parsed.newsSource === "string" ? parsed.newsSource : null,
      pressEmpty: typeof parsed.pressEmpty === "boolean" ? parsed.pressEmpty : null,
      whaleUsd: typeof parsed.whaleUsd === "number" ? parsed.whaleUsd : null,
      whaleAt: typeof parsed.whaleAt === "string" ? parsed.whaleAt : null,
      whaleSide: parsed.whaleSide === "buy" || parsed.whaleSide === "sell" ? parsed.whaleSide : null,
    };
  } catch {
    return {
      hasNews: false,
      newsAt: null,
      newsSource: null,
      pressEmpty: null,
      whaleUsd: null,
      whaleAt: null,
      whaleSide: null,
    };
  }
}

function kindOf(raw: string): VerdictKind {
  return raw === "news" || raw === "whale" ? raw : "unknown";
}

/** 발화 목록 — 최신순. 규칙 판이 다른 발화는 섞지 않는다 */
async function listSnapshots(limit: number): Promise<SnapshotRow[]> {
  await ensureTables();
  const db = await getDb();
  return db
    .select()
    .from(verdictTrackRecord)
    .where(eq(verdictTrackRecord.algoVersion, ALGO_VERSION))
    .orderBy(desc(verdictTrackRecord.spikeAt))
    .limit(limit)
    .all();
}

type CheckpointRow = typeof verdictTrackCheckpoint.$inferSelect;

async function listCheckpoints(recordIds: readonly string[]): Promise<CheckpointRow[]> {
  if (recordIds.length === 0) return [];
  const db = await getDb();
  return db
    .select()
    .from(verdictTrackCheckpoint)
    .where(inArray(verdictTrackCheckpoint.recordId, [...recordIds]))
    .all();
}

async function upsertCheckpoint(row: CheckpointRow): Promise<void> {
  const db = await getDb();
  await db
    .insert(verdictTrackCheckpoint)
    .values(row)
    .onConflictDoUpdate({
      target: [verdictTrackCheckpoint.recordId, verdictTrackCheckpoint.horizonHours],
      set: {
        status: row.status,
        pAt: row.pAt,
        priceAt: row.priceAt,
        deltaPp: row.deltaPp,
        retention: row.retention,
        resolvedOutcome: row.resolvedOutcome,
        source: row.source,
        note: row.note,
        evaluatedAt: row.evaluatedAt,
      },
    })
    .run();
}

/** 시계열 한 번 — 응답을 못 받은 것과 «그 시각 값이 없는 것»을 구분한다 */
type PriceLookup =
  | { kind: "ok"; p: number; t: number }
  | { kind: "empty" }
  | { kind: "error" };

async function readPriceNear(tokenId: string, targetSec: number): Promise<PriceLookup> {
  const params = new URLSearchParams({
    tokenId,
    start: String(targetSec - PRICE_WINDOW_BEFORE_SEC),
    end: String(targetSec + 1_800),
  });
  try {
    const res = await fetch(`${DATA_API}?${params.toString()}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(PRICE_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { kind: "error" };
    const json: unknown = await res.json().catch(() => null);
    if (json == null) return { kind: "error" };
    const point = pickPriceAt(parsePriceHistory(json), targetSec);
    return point ? { kind: "ok", p: point.p, t: point.t } : { kind: "empty" };
  } catch {
    return { kind: "error" };
  }
}

/** 마켓 해석 — 마감이 지났거나 값이 0/1에 붙었을 때만 묻는다(호출을 아끼려고) */
async function readResolution(marketId: string): Promise<{ closed: boolean; outcome: ResolvedOutcome | null }> {
  try {
    const res = await fetch(`${GAMMA_MARKET}/${encodeURIComponent(marketId)}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(PRICE_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { closed: false, outcome: null };
    return parseResolution(await res.json().catch(() => null));
  } catch {
    return { closed: false, outcome: null };
  }
}

/** 값을 못 읽은 자리를 매 요청마다 다시 두드리지 않게 — (발화·시점)별 마지막 시도 시각 */
const lastAttempt = new Map<string, number>();

/** 채점이 필요한 (발화·시점) — 때가 지났고, 행이 없고, 방금 시도하지 않았고, 마감 전인 것 */
function pendingCheckpoints(
  rows: readonly SnapshotRow[],
  checkpoints: readonly CheckpointRow[],
  now: number,
): Array<{ row: SnapshotRow; horizonHours: number }> {
  const have = new Set(checkpoints.map((cp) => `${cp.recordId}:${cp.horizonHours}`));
  const pending: Array<{ row: SnapshotRow; horizonHours: number }> = [];
  for (const row of rows) {
    for (const horizonHours of TRACK_HORIZONS) {
      const timing = checkpointTiming(row.spikeAt, horizonHours, now);
      if (!timing.elapsed) continue;
      const key = `${row.id}:${horizonHours}`;
      if (have.has(key)) continue;
      const attempted = lastAttempt.get(key) ?? 0;
      if (now - attempted < EVAL_RETRY_COOLDOWN_MS) continue;
      pending.push({ row, horizonHours });
    }
  }
  // 7일·오래된 것부터 — 하루가 지난 발화의 채점이 늦어지면 기록표가 빈 채로 남는다
  return pending.sort((a, b) => a.row.spikeAt - b.row.spikeAt || b.horizonHours - a.horizonHours);
}

/**
 * 한 칸 채점. 값을 못 읽었으면(네트워크 실패) null을 돌려주고 아무것도 저장하지 않는다 —
 * 다음 요청에서 다시 시도해야 하기 때문이다. «그 시각 점이 없음»은 미확인으로 저장한다.
 *
 * D1을 모르는 함수라 테스트가 fetch만 세워 두고 부를 수 있다.
 */
export async function evaluateCheckpoint(
  row: SnapshotRow,
  horizonHours: number,
  now: number,
): Promise<CheckpointRow | null> {
  const checkpointAt = row.spikeAt + horizonHours * 3_600;
  const price = await readPriceNear(row.tokenId, checkpointAt);
  if (price.kind === "error") return null;

  const evaluatedAt = new Date(now).toISOString();
  const base = {
    recordId: row.id,
    horizonHours,
    checkpointAt,
    evaluatedAt,
  };

  if (price.kind === "empty") {
    // 마감된 마켓은 시계열이 끊겨 있다. 해석 결과는 남의 짐작 없이 gamma에서 확인한다.
    const resolution = await readResolution(row.marketId);
    if (resolution.outcome) {
      return {
        ...base,
        status: "resolved",
        pAt: resolution.outcome === "yes" ? 1 : 0,
        priceAt: null,
        deltaPp: Math.round(((resolution.outcome === "yes" ? 1 : 0) - row.pFrom) * 1000) / 10,
        retention: null,
        resolvedOutcome: resolution.outcome,
        source: "gamma",
        note: "resolved",
      };
    }
    return {
      ...base,
      status: "unknown",
      pAt: null,
      priceAt: null,
      deltaPp: null,
      retention: null,
      resolvedOutcome: null,
      source: "none",
      note: "no_point",
    };
  }

  // 값이 0/1에 붙었거나 마감일이 지났으면 해석을 확인한다 — 짐작으로 «마감»이라 적지 않는다
  const endMs = row.endDate ? Date.parse(row.endDate) : Number.NaN;
  const endPassed = Number.isFinite(endMs) && now > endMs;
  const atEdge = price.p <= 0.001 || price.p >= 0.999;
  let resolvedOutcome: ResolvedOutcome | null = null;
  if (endPassed || atEdge) {
    const resolution = await readResolution(row.marketId);
    resolvedOutcome = resolution.outcome;
  }

  const judged = judgeCheckpoint({ pFrom: row.pFrom, pTo: row.pTo, pAt: price.p, resolved: resolvedOutcome });
  return {
    ...base,
    status: judged.status,
    pAt: price.p,
    priceAt: price.t,
    deltaPp: Math.round((price.p - row.pFrom) * 1000) / 10,
    retention: judged.retention == null ? null : Math.round(judged.retention * 1000) / 1000,
    resolvedOutcome,
    source: resolvedOutcome ? "gamma" : "data-api",
    note: null,
  };
}

function checkpointPayload(
  row: SnapshotRow,
  horizonHours: number,
  stored: CheckpointRow | undefined,
  now: number,
): PolymarketTrackCheckpoint {
  const timing = checkpointTiming(row.spikeAt, horizonHours, now);
  if (!stored) {
    return {
      horizonHours,
      checkpointAt: timing.checkpointAt,
      status: timing.elapsed ? "unknown" : "waiting",
      pAt: null,
      priceAt: null,
      deltaPp: null,
      retention: null,
      resolvedOutcome: null,
      source: "none",
      note: timing.elapsed ? "not_evaluated" : null,
      evaluatedAt: null,
    };
  }
  return {
    horizonHours,
    checkpointAt: stored.checkpointAt,
    status: stored.status as ShownStatus,
    pAt: stored.pAt,
    priceAt: stored.priceAt,
    deltaPp: stored.deltaPp,
    retention: stored.retention,
    resolvedOutcome: stored.resolvedOutcome === "yes" || stored.resolvedOutcome === "no" ? stored.resolvedOutcome : null,
    source: stored.source === "gamma" || stored.source === "data-api" ? stored.source : "none",
    note: stored.note,
    evaluatedAt: stored.evaluatedAt,
  };
}

/** 한 시점의 셈 — 종류별로 나눠 센다. 규칙이 다른 발화가 섞이지 않는다 */
function summarizeRows(rows: readonly PolymarketTrackRecordRow[], horizonHours: number): PolymarketTrackHorizonSummary {
  const flat = rows.map((row) => {
    const cp = row.checkpoints.find((c) => c.horizonHours === horizonHours);
    return { kind: row.verdictKind, status: (cp?.status ?? "unknown") as ShownStatus };
  });
  const byKind: Record<VerdictKind, ReturnType<typeof emptyTally>> = {
    news: tallyRows(flat, "news"),
    whale: tallyRows(flat, "whale"),
    unknown: tallyRows(flat, "unknown"),
  };
  return { horizonHours, overall: tallyRows(flat), byKind };
}

export type LoadOptions = { now?: number; limit?: number };

/**
 * 적중 기록표 한 벌 — 저장된 발화와 채점을 읽고, 때가 지난 칸을 몇 개까지 지금 채운다.
 *
 * D1이 없는 환경에서는 빈 표를 «기록 없음»으로 내보내지 않고 dbUnavailable로 밝힌다.
 */
export async function loadTrackRecord(options: LoadOptions = {}): Promise<PolymarketTrackRecordPayload> {
  const now = options.now ?? Date.now();
  const limit = Math.min(MAX_ROWS, Math.max(1, options.limit ?? MAX_ROWS));
  const fetchedAt = new Date(now).toISOString();

  let snapshots: SnapshotRow[] = [];
  try {
    snapshots = await listSnapshots(limit);
  } catch (error) {
    if (!isD1Unavailable(error)) throw error;
    return {
      ok: false,
      fetchedAt,
      algoVersion: ALGO_VERSION,
      rows: [],
      summary: TRACK_HORIZONS.map((horizonHours) => ({
        horizonHours,
        overall: emptyTally(),
        byKind: { news: emptyTally(), whale: emptyTally(), unknown: emptyTally() },
      })),
      dbUnavailable: true,
      note: "verdict track record store (D1) is not connected in this environment",
    };
  }

  let checkpoints: CheckpointRow[] = [];
  try {
    checkpoints = await listCheckpoints(snapshots.map((row) => row.id));
  } catch {
    checkpoints = [];
  }

  // 때가 지난 칸을 몇 개 채운다. 실패한 칸은 저장하지 않고 다음 요청으로 넘긴다.
  const pending = pendingCheckpoints(snapshots, checkpoints, now).slice(0, MAX_EVALUATIONS_PER_REQUEST);
  if (pending.length > 0) {
    for (const item of pending) lastAttempt.set(`${item.row.id}:${item.horizonHours}`, now);
    const evaluated = await Promise.all(
      pending.map((item) =>
        evaluateCheckpoint(item.row, item.horizonHours, now).catch(() => null),
      ),
    );
    const fresh = evaluated.filter((row): row is CheckpointRow => row != null);
    for (const row of fresh) {
      try {
        await upsertCheckpoint(row);
        checkpoints.push(row);
      } catch {
        // 저장에 실패해도 이번 응답에는 읽은 값을 그대로 보여 준다
        checkpoints.push(row);
      }
    }
  }

  const byId = new Map<string, CheckpointRow[]>();
  for (const cp of checkpoints) {
    const list = byId.get(cp.recordId) ?? [];
    list.push(cp);
    byId.set(cp.recordId, list);
  }

  const rows: PolymarketTrackRecordRow[] = snapshots.map((row) => {
    const stored = byId.get(row.id) ?? [];
    return {
      id: row.id,
      marketId: row.marketId,
      question: row.question,
      url: row.marketUrl,
      direction: row.direction === "spike" ? "spike" : "drop",
      pFrom: row.pFrom,
      pTo: row.pTo,
      deltaPp: row.deltaPp,
      spikeAt: row.spikeAt,
      verdictKind: kindOf(row.verdictKind),
      facts: readFacts(row.verdictInputs),
      algoVersion: row.algoVersion,
      checkpoints: TRACK_HORIZONS.map((horizonHours) =>
        checkpointPayload(row, horizonHours, stored.find((cp) => cp.horizonHours === horizonHours), now),
      ),
    };
  });

  return {
    ok: true,
    fetchedAt,
    algoVersion: ALGO_VERSION,
    rows,
    summary: TRACK_HORIZONS.map((horizonHours) => summarizeRows(rows, horizonHours)),
  };
}

/** 테스트에서 시도 기록을 비울 때 */
export function resetTrackRecordAttempts(): void {
  lastAttempt.clear();
}

/** 상태 문자열이 저장된 값으로 쓸 수 있는지 — 채점 쪽에서만 쓴다 */
export function isCheckpointStatus(value: string): value is CheckpointStatus {
  return value === "held" || value === "partial" || value === "reverted" || value === "resolved" || value === "unknown";
}
