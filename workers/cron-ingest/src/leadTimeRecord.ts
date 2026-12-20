/**
 * 공개 선행 적중 기록(Track Record) — cron 워커 쪽 D1 조회.
 *
 * Next 앱은 원래 D1 바인딩(또는 HTTP D1)으로 직접 읽고, 그게 안 되는 환경(Vercel 등)에서만
 * 이 워커의 `GET /lead-time-record` 를 부른다. 두 쪽 모두 같은 순수 함수
 * `buildLeadTimeRecord` 로 응답을 만든다.
 *
 * 읽는 칸은 `watch_id`·`watch_json`·`fired_at`·`fired_news_json` 네 개뿐이다.
 * `client_key`·`push_endpoint`·`id` 는 SELECT 하지 않는다.
 */

import {
  LEAD_TIME_ROW_LIMIT,
  LEAD_TIME_SCAN_INTERVAL_MINUTES,
  buildLeadTimeRecord,
  classifyLeadTimeBaseline,
  emptyLeadTimeBaseline,
  normalizeLeadTimeLimit,
  type LeadTimeBaselineStatus,
  type LeadTimeRawRow,
  type LeadTimeRecordPayload,
  type LeadTimeWatchLoop,
} from "../../../src/lib/leadTimeRecord";

export type LeadTimeDbRow = {
  watch_id: string;
  watch_json: string;
  fired_at: string | null;
  fired_news_json: string | null;
};

/** 지금 후속 속보를 기다리는 고유 선행신호 수 — 구독자 중복을 걷어낸다. 표가 없으면 null */
export async function readActiveWatchesCount(db: D1Database, now: number): Promise<number | null> {
  try {
    const row = await db
      .prepare(
        `SELECT COUNT(DISTINCT watch_id) AS n
         FROM retroactive_followup_watches
         WHERE enabled = 1 AND fired_at IS NULL AND expires_at > ?1`,
      )
      .bind(new Date(now).toISOString())
      .first<{ n: number }>();
    return row ? Number(row.n) : 0;
  } catch {
    return null;
  }
}

/** 5분 크론이 대기열을 마지막으로 훑은 시각. 표가 없으면 null */
export async function readLastScanAt(db: D1Database): Promise<string | null> {
  try {
    const row = await db
      .prepare(`SELECT last_scan_at FROM lead_time_scan_state WHERE id = 'retro_followup'`)
      .first<{ last_scan_at: string }>();
    return row?.last_scan_at ?? null;
  } catch {
    return null;
  }
}

/** `signal_baseline_daily` 적재 상태. 표가 없으면 unavailable */
export async function readBaselineStatus(db: D1Database, now: number): Promise<LeadTimeBaselineStatus> {
  try {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS rows,
                COUNT(DISTINCT metric) AS metrics,
                MIN(day) AS firstDay,
                MAX(day) AS latestDay,
                MAX(updated_at) AS lastWrittenAt
         FROM signal_baseline_daily`,
      )
      .first<{
        rows: number;
        metrics: number;
        firstDay: string | null;
        latestDay: string | null;
        lastWrittenAt: string | null;
      }>();
    return classifyLeadTimeBaseline(
      {
        rows: Number(row?.rows ?? 0),
        metrics: Number(row?.metrics ?? 0),
        firstDay: row?.firstDay ?? null,
        latestDay: row?.latestDay ?? null,
        lastWrittenAt: row?.lastWrittenAt ?? null,
      },
      now,
    );
  } catch {
    return emptyLeadTimeBaseline();
  }
}

/** 발동한 줄만 최신순으로 읽어 공개 Track Record 응답을 만든다. 표가 없으면 throw */
export async function readLeadTimeRecord(
  db: D1Database,
  opts: { limit?: number | string | null; now?: number } = {},
): Promise<LeadTimeRecordPayload> {
  const now = opts.now ?? Date.now();
  const limit = normalizeLeadTimeLimit(opts.limit ?? undefined);
  const result = await db
    .prepare(
      `SELECT watch_id, watch_json, fired_at, fired_news_json
       FROM retroactive_followup_watches
       WHERE fired_at IS NOT NULL AND fired_news_json IS NOT NULL
       ORDER BY fired_at DESC
       LIMIT ?1`,
    )
    .bind(LEAD_TIME_ROW_LIMIT)
    .all<LeadTimeDbRow>();
  const rows: LeadTimeRawRow[] = (result.results ?? []).map((row) => ({
    watchId: row.watch_id,
    watchJson: row.watch_json,
    firedAt: row.fired_at,
    firedNewsJson: row.fired_news_json,
  }));
  const [activeWatches, lastScanAt, baseline] = await Promise.all([
    readActiveWatchesCount(db, now),
    readLastScanAt(db),
    readBaselineStatus(db, now),
  ]);
  const loop: LeadTimeWatchLoop = {
    activeWatches,
    lastScanAt,
    scanIntervalMinutes: LEAD_TIME_SCAN_INTERVAL_MINUTES,
  };
  return { ...buildLeadTimeRecord(rows, { limit, now }), loop, baseline };
}
