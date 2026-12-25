import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { getDb, isD1Unavailable } from "@/db";
import { verdictAccuracyRecords } from "@/db/schema";
import { buildDailyResult, kstDayOf, type DailyResult } from "@/lib/dailyResult";
import type { NewsStreamPayload } from "@/lib/news/types";
import {
  VERDICT_ACCURACY_ALGO_VERSION,
  VERDICT_ACCURACY_MAX_READ_ROWS,
  VERDICT_ACCURACY_PENDING_LOOKBACK_SEC,
  buildAccuracyClusters,
  buildVerdictAccuracyPayload,
  isFlashVerdict,
  normalizeVerdictAccuracyLimit,
  planVerdictAccuracy,
  unavailableVerdictAccuracy,
  type AccuracyOutcome,
  type AccuracyOutcomeReason,
  type VerdictAccuracyPayload,
  type VerdictAccuracyRecord,
} from "@/lib/verdictAccuracy";

/**
 * 사건 배지 판정 적중률 저장소 — D1 읽기·쓰기.
 *
 * 쓰기 한 곳: 뉴스 스트림 빌드가 끝날 때마다 `recordNewsVerdicts(payload)`가 불린다.
 *  - 처음 보는 사건은 초기 판정 스냅샷을 남기고(같은 사건·규칙 판은 한 번만),
 *  - 이미 있는 대기 기록은 같은 사건의 새 배지나 철회·정정 문구로 채점한다.
 * 이 작업은 best-effort다 — 실패해도 뉴스 응답을 막지 않고, D1이 없으면 조용히 `ok:false`로 돌아온다.
 *
 * 읽기는 `loadVerdictAccuracy` 하나다. 기록이 0건이면 200 · status "collecting"으로
 * 「실측 누적 중 (0건 기록 · 채점 대기)」를 돌려주고, 저장소를 못 읽었으면 unavailable 로 답한다
 * (「0건」과 「못 읽음」을 섞지 않는다). 응답은 60초 기억한다.
 */

const CACHE_TTL_MS = 60_000;

/** 마이그레이션이 아직 안 붙은 D1에서도 첫 기록이 터지지 않게 표를 한 번 만들고 간다 */
let tableReady: Promise<void> | null = null;

async function ensureTables(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      const db = await getDb();
      await db.run(
        sql.raw(`CREATE TABLE IF NOT EXISTS verdict_accuracy_records (
          id TEXT PRIMARY KEY NOT NULL,
          cluster_id TEXT NOT NULL,
          algo_version TEXT NOT NULL,
          verdict TEXT NOT NULL,
          independent_count INTEGER NOT NULL DEFAULT 0,
          sources_json TEXT NOT NULL,
          title TEXT NOT NULL,
          link TEXT,
          theater TEXT,
          first_seen_at INTEGER NOT NULL,
          recorded_at TEXT NOT NULL,
          outcome TEXT,
          outcome_reason TEXT,
          observed_verdict TEXT,
          observed_at INTEGER,
          evaluated_at TEXT,
          UNIQUE (cluster_id, algo_version)
        )`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_var_outcome ON verdict_accuracy_records (outcome, evaluated_at)`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_var_first_seen ON verdict_accuracy_records (first_seen_at)`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_var_algo ON verdict_accuracy_records (algo_version, first_seen_at)`),
      );
    })().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  await tableReady;
}

/** 테스트 전용 — 표 확인 표시를 지운다 */
export function __resetVerdictAccuracyTableReadyForTests(): void {
  tableReady = null;
}

type DbRow = {
  id: string;
  clusterId: string;
  algoVersion: string;
  verdict: string;
  independentCount: number | null;
  sourcesJson: string | null;
  title: string;
  link: string | null;
  theater: string | null;
  firstSeenAt: number;
  recordedAt: string;
  outcome: string | null;
  outcomeReason: string | null;
  observedVerdict: string | null;
  observedAt: number | null;
  evaluatedAt: string | null;
};

function parseSources(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string").slice(0, 8);
  } catch {
    return [];
  }
}

const OUTCOMES: readonly AccuracyOutcome[] = ["held", "upgraded", "retracted"];
const OUTCOME_REASONS: readonly AccuracyOutcomeReason[] = [
  "same_verdict",
  "verdict_upgraded",
  "verdict_downgraded",
  "retraction_text",
];

function rowToRecord(row: DbRow): VerdictAccuracyRecord | null {
  if (!isFlashVerdict(row.verdict)) return null;
  if (typeof row.clusterId !== "string" || !row.clusterId) return null;
  const outcome = typeof row.outcome === "string" && OUTCOMES.includes(row.outcome as AccuracyOutcome)
    ? (row.outcome as AccuracyOutcome)
    : null;
  const outcomeReason =
    typeof row.outcomeReason === "string" && OUTCOME_REASONS.includes(row.outcomeReason as AccuracyOutcomeReason)
      ? (row.outcomeReason as AccuracyOutcomeReason)
      : null;
  const observedVerdict = isFlashVerdict(row.observedVerdict) ? row.observedVerdict : null;
  return {
    id: row.id,
    clusterId: row.clusterId,
    algoVersion: row.algoVersion,
    verdict: row.verdict,
    independentCount: Number(row.independentCount ?? 0),
    sources: parseSources(row.sourcesJson),
    title: row.title ?? "",
    link: row.link ?? null,
    theater: row.theater ?? null,
    firstSeenAt: Number(row.firstSeenAt ?? 0),
    recordedAt: row.recordedAt,
    outcome,
    outcomeReason: outcome ? outcomeReason : null,
    observedVerdict: outcome ? observedVerdict : null,
    observedAt: outcome && row.observedAt != null ? Number(row.observedAt) : null,
    evaluatedAt: outcome ? row.evaluatedAt ?? null : null,
  };
}

async function readExistingForPlanning(
  clusterIds: string[],
  nowSec: number,
  algoVersion: string,
): Promise<VerdictAccuracyRecord[]> {
  const db = await getDb();
  const lookbackSec = nowSec - VERDICT_ACCURACY_PENDING_LOOKBACK_SEC;
  const pendingOnly = and(
    isNull(verdictAccuracyRecords.outcome),
    gte(verdictAccuracyRecords.firstSeenAt, lookbackSec),
  );
  const scope =
    clusterIds.length > 0
      ? or(inArray(verdictAccuracyRecords.clusterId, clusterIds), pendingOnly)
      : pendingOnly;
  const rows = await db
    .select()
    .from(verdictAccuracyRecords)
    .where(and(eq(verdictAccuracyRecords.algoVersion, algoVersion), scope))
    .orderBy(desc(verdictAccuracyRecords.firstSeenAt))
    .limit(500);
  const out: VerdictAccuracyRecord[] = [];
  for (const row of rows as DbRow[]) {
    const record = rowToRecord(row);
    if (record) out.push(record);
  }
  return out;
}

export type RecordVerdictsResult = {
  ok: boolean;
  inserted: number;
  updated: number;
  reason?: string;
};

/**
 * 뉴스 스트림 빌드 결과에서 사건 배지 판정을 기록·채점한다. 절대 던지지 않는다.
 * D1이 없으면 `{ ok:false, reason:"db_unavailable" }`으로 조용히 돌아간다.
 */
export async function recordNewsVerdicts(
  payload: NewsStreamPayload,
  now: number = Date.now(),
): Promise<RecordVerdictsResult> {
  try {
    const { clusters, texts } = buildAccuracyClusters(payload);
    if (clusters.length === 0 && texts.length === 0) {
      return { ok: true, inserted: 0, updated: 0 };
    }
    await ensureTables();
    const db = await getDb();
    const nowSec = Math.floor(now / 1000);
    const existing = await readExistingForPlanning(
      clusters.map((cluster) => cluster.clusterId),
      nowSec,
      VERDICT_ACCURACY_ALGO_VERSION,
    );
    const plan = planVerdictAccuracy({
      existing,
      observations: clusters,
      payloadTexts: texts,
      now,
      algoVersion: VERDICT_ACCURACY_ALGO_VERSION,
    });

    let inserted = 0;
    const chunk = 50;
    for (let i = 0; i < plan.inserts.length; i += chunk) {
      const rows = plan.inserts.slice(i, i + chunk).map((record) => ({
        id: record.id,
        clusterId: record.clusterId,
        algoVersion: record.algoVersion,
        verdict: record.verdict,
        independentCount: record.independentCount,
        sourcesJson: JSON.stringify(record.sources),
        title: record.title,
        link: record.link,
        theater: record.theater,
        firstSeenAt: record.firstSeenAt,
        recordedAt: record.recordedAt,
        outcome: null,
        outcomeReason: null,
        observedVerdict: null,
        observedAt: null,
        evaluatedAt: null,
      }));
      await db.insert(verdictAccuracyRecords).values(rows).onConflictDoNothing();
      inserted += rows.length;
    }

    let updated = 0;
    for (const update of plan.updates) {
      const result = await db
        .update(verdictAccuracyRecords)
        .set({
          outcome: update.outcome,
          outcomeReason: update.outcomeReason,
          observedVerdict: update.observedVerdict,
          observedAt: update.observedAt,
          evaluatedAt: update.evaluatedAt,
        })
        .where(and(eq(verdictAccuracyRecords.id, update.id), isNull(verdictAccuracyRecords.outcome)));
      const affected = (result as { rowsAffected?: number } | undefined)?.rowsAffected;
      updated += typeof affected === "number" ? affected : 1;
    }

    return { ok: true, inserted, updated };
  } catch (error) {
    return {
      ok: false,
      inserted: 0,
      updated: 0,
      reason: isD1Unavailable(error) ? "db_unavailable" : "error",
    };
  }
}

let cached: { key: string; at: number; payload: VerdictAccuracyPayload } | null = null;

/** 테스트 전용 — 기억된 응답을 비운다 */
export function __resetVerdictAccuracyCacheForTests(): void {
  cached = null;
}

/**
 * 공개 적중률 한 벌. D1을 못 읽으면 `ok:false · status:"unavailable"`을 돌려준다(0건과 구분).
 */
export async function loadVerdictAccuracy(
  options: { limit?: number | string | null; now?: number; bypassCache?: boolean } = {},
): Promise<VerdictAccuracyPayload> {
  const now = options.now ?? Date.now();
  const limit = normalizeVerdictAccuracyLimit(options.limit ?? undefined);
  const key = `limit:${limit}`;
  if (!options.bypassCache && cached && cached.key === key && now - cached.at < CACHE_TTL_MS) {
    return cached.payload;
  }

  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(verdictAccuracyRecords)
      .where(eq(verdictAccuracyRecords.algoVersion, VERDICT_ACCURACY_ALGO_VERSION))
      .orderBy(desc(verdictAccuracyRecords.firstSeenAt))
      .limit(VERDICT_ACCURACY_MAX_READ_ROWS);
    const records: VerdictAccuracyRecord[] = [];
    for (const row of rows as DbRow[]) {
      const record = rowToRecord(row);
      if (record) records.push(record);
    }
    const payload = buildVerdictAccuracyPayload(records, {
      now,
      limit,
      algoVersion: VERDICT_ACCURACY_ALGO_VERSION,
    });
    cached = { key, at: now, payload };
    return payload;
  } catch {
    return unavailableVerdictAccuracy(now);
  }
}

/**
 * 하루 결과 카드용 숫자. `day`는 KST 날짜(YYYY-MM-DD)이고 없으면 오늘이다.
 * D1을 못 읽거나 날짜 형식이 틀리면 null이다(0건과 섞지 않는다).
 */
export async function loadDailyResult(options: { day?: string | null; now?: number } = {}): Promise<DailyResult | null> {
  const now = options.now ?? Date.now();
  const day = options.day && /^\d{4}-\d{2}-\d{2}$/.test(options.day) ? options.day : kstDayOf(now);
  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(verdictAccuracyRecords)
      .where(eq(verdictAccuracyRecords.algoVersion, VERDICT_ACCURACY_ALGO_VERSION))
      .orderBy(desc(verdictAccuracyRecords.firstSeenAt))
      .limit(VERDICT_ACCURACY_MAX_READ_ROWS);
    const records: VerdictAccuracyRecord[] = [];
    for (const row of rows as DbRow[]) {
      const record = rowToRecord(row);
      if (record) records.push(record);
    }
    return buildDailyResult(records, day);
  } catch {
    return null;
  }
}
