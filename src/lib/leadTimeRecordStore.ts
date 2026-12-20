import { and, desc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  leadTimeScanState,
  retroactiveFollowupWatches,
  signalBaselineDaily,
} from "@/db/schema";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import {
  LEAD_TIME_ROW_LIMIT,
  LEAD_TIME_SCAN_INTERVAL_MINUTES,
  buildLeadTimeRecord,
  classifyLeadTimeBaseline,
  emptyLeadTimeBaseline,
  emptyLeadTimeWatchLoop,
  normalizeLeadTimeLimit,
  unavailableLeadTimeRecord,
  type LeadTimeBaselineStatus,
  type LeadTimeRawRow,
  type LeadTimeRecordPayload,
  type LeadTimeWatchLoop,
} from "@/lib/leadTimeRecord";

/**
 * 공개 선행 적중 기록 읽기 — D1 우선, 없으면 cron 워커 공개 엔드포인트.
 *
 * D1 에서 읽는 칸은 `watch_id`·`watch_json`·`fired_at`·`fired_news_json` 네 개뿐이다.
 * 구독자 식별자(`client_key`·`push_endpoint`·`id`)는 SELECT 하지 않는다 — 개인정보가
 * 응답으로 나갈 경로를 아예 만들지 않는다.
 *
 * 결과는 60초 기억한다(발동 줄은 5분 크론이 쓰므로 그보다 짧게). 같은 표를 모든 방문자가
 * 똑같이 받으므로 라우트가 엣지 CDN 에도 60초 둔다. 추가 유료 API 호출은 없다.
 *
 * 저장소를 못 읽었으면 「0건」이 아니라 `ok:false·status:"unavailable"` 로 답한다.
 */

const CACHE_TTL_MS = 60_000;

let cached: { key: string; at: number; payload: LeadTimeRecordPayload } | null = null;

/** 테스트 전용 — 기억된 응답을 비운다 */
export function __resetLeadTimeRecordCacheForTests(): void {
  cached = null;
}

/** D1 에서 «발동한» 줄만 읽는다. 표가 없으면 throw — 호출측이 unavailable 로 답한다 */
export async function readLeadTimeRowsFromD1(): Promise<LeadTimeRawRow[]> {
  const db = await getDb();
  const rows = await db
    .select({
      watchId: retroactiveFollowupWatches.watchId,
      watchJson: retroactiveFollowupWatches.watchJson,
      firedAt: retroactiveFollowupWatches.firedAt,
      firedNewsJson: retroactiveFollowupWatches.firedNewsJson,
    })
    .from(retroactiveFollowupWatches)
    .where(
      and(
        isNotNull(retroactiveFollowupWatches.firedAt),
        isNotNull(retroactiveFollowupWatches.firedNewsJson),
      ),
    )
    .orderBy(desc(retroactiveFollowupWatches.firedAt))
    .limit(LEAD_TIME_ROW_LIMIT);
  return rows;
}

/**
 * 지금 후속 속보를 기다리는 **고유 선행신호 수**.
 * 구독자(`client_key`)가 여럿이면 같은 신호가 여러 줄로 쌓이므로 `watch_id` 중복을 걷어낸다.
 * `client_key`·`push_endpoint`·`id`는 SELECT 하지 않는다. 표가 없으면 null(미확인).
 */
export async function readActiveWatchesCountFromD1(now: number): Promise<number | null> {
  try {
    const db = await getDb();
    const nowIso = new Date(now).toISOString();
    const rows = await db
      .selectDistinct({ watchId: retroactiveFollowupWatches.watchId })
      .from(retroactiveFollowupWatches)
      .where(
        and(
          eq(retroactiveFollowupWatches.enabled, 1),
          isNull(retroactiveFollowupWatches.firedAt),
          gt(retroactiveFollowupWatches.expiresAt, nowIso),
        ),
      );
    return rows.length;
  } catch {
    return null;
  }
}

/** 5분 크론이 마지막으로 대기열을 훑은 시각. 표가 없으면 null */
export async function readLastScanAtFromD1(): Promise<string | null> {
  try {
    const db = await getDb();
    const rows = await db
      .select({ lastScanAt: leadTimeScanState.lastScanAt })
      .from(leadTimeScanState)
      .where(eq(leadTimeScanState.id, "retro_followup"))
      .limit(1);
    const value = rows[0]?.lastScanAt;
    return typeof value === "string" && value.trim() ? value : null;
  } catch {
    return null;
  }
}

/** `signal_baseline_daily` 적재 상태. 표가 없으면 unavailable */
export async function readBaselineStatusFromD1(now: number): Promise<LeadTimeBaselineStatus> {
  try {
    const db = await getDb();
    const rows = await db
      .select({
        rows: sql<number>`count(*)`,
        metrics: sql<number>`count(distinct ${signalBaselineDaily.metric})`,
        firstDay: sql<string | null>`min(${signalBaselineDaily.day})`,
        latestDay: sql<string | null>`max(${signalBaselineDaily.day})`,
        lastWrittenAt: sql<string | null>`max(${signalBaselineDaily.updatedAt})`,
      })
      .from(signalBaselineDaily);
    const row = rows[0];
    if (!row) return classifyLeadTimeBaseline(
      { rows: 0, metrics: 0, firstDay: null, latestDay: null, lastWrittenAt: null },
      now,
    );
    return classifyLeadTimeBaseline(
      {
        rows: Number(row.rows ?? 0),
        metrics: Number(row.metrics ?? 0),
        firstDay: row.firstDay ?? null,
        latestDay: row.latestDay ?? null,
        lastWrittenAt: row.lastWrittenAt ?? null,
      },
      now,
    );
  } catch {
    return emptyLeadTimeBaseline();
  }
}

async function readLeadTimeFromIngestWorker(
  limit: number,
  now: number,
): Promise<LeadTimeRecordPayload | null> {
  const base = ingestWorkerBase();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/lead-time-record?limit=${limit}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<LeadTimeRecordPayload> | null;
    if (
      !json ||
      typeof json !== "object" ||
      json.ok !== true ||
      !Array.isArray(json.cases) ||
      !json.summary
    ) {
      return null;
    }
    const payload = json as LeadTimeRecordPayload;
    return {
      ...payload,
      fetchedAt: typeof json.fetchedAt === "string" ? json.fetchedAt : new Date(now).toISOString(),
      loop: payload.loop ?? emptyLeadTimeWatchLoop(),
      baseline: payload.baseline ?? emptyLeadTimeBaseline(),
    };
  } catch {
    return null;
  }
}

export async function loadLeadTimeRecord(
  options: { limit?: number | string | null; now?: number; bypassCache?: boolean } = {},
): Promise<LeadTimeRecordPayload> {
  const now = options.now ?? Date.now();
  const limit = normalizeLeadTimeLimit(options.limit ?? undefined);
  const key = `limit:${limit}`;
  if (!options.bypassCache && cached && cached.key === key && now - cached.at < CACHE_TTL_MS) {
    return cached.payload;
  }

  let rows: LeadTimeRawRow[] | null = null;
  try {
    rows = await readLeadTimeRowsFromD1();
  } catch {
    rows = null;
  }

  let payload: LeadTimeRecordPayload | null;
  if (rows !== null) {
    // 발동 기록이 0건이어도 「지금 감시 중인 선행신호 수 · 최근 스캔 시각 · 기준선 적재 상태」를
    // 함께 돌려줘 터미널이 실제로 24시간 추적 루프를 돌리고 있음을 보여 준다.
    const [activeWatches, lastScanAt, baseline] = await Promise.all([
      readActiveWatchesCountFromD1(now),
      readLastScanAtFromD1(),
      readBaselineStatusFromD1(now),
    ]);
    const loop: LeadTimeWatchLoop = {
      activeWatches,
      lastScanAt,
      scanIntervalMinutes: LEAD_TIME_SCAN_INTERVAL_MINUTES,
    };
    payload = { ...buildLeadTimeRecord(rows, { limit, now }), loop, baseline };
  } else {
    payload = await readLeadTimeFromIngestWorker(limit, now);
  }

  if (!payload) return unavailableLeadTimeRecord(now);
  cached = { key, at: now, payload };
  return payload;
}
