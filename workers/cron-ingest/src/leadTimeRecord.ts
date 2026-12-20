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
  buildLeadTimeRecord,
  normalizeLeadTimeLimit,
  type LeadTimeRawRow,
  type LeadTimeRecordPayload,
} from "../../../src/lib/leadTimeRecord";

export type LeadTimeDbRow = {
  watch_id: string;
  watch_json: string;
  fired_at: string | null;
  fired_news_json: string | null;
};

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
  return buildLeadTimeRecord(rows, { limit, now });
}
