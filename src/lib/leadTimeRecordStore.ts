import { and, desc, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { retroactiveFollowupWatches } from "@/db/schema";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import {
  LEAD_TIME_ROW_LIMIT,
  buildLeadTimeRecord,
  normalizeLeadTimeLimit,
  unavailableLeadTimeRecord,
  type LeadTimeRawRow,
  type LeadTimeRecordPayload,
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
    return {
      ...(json as LeadTimeRecordPayload),
      fetchedAt: typeof json.fetchedAt === "string" ? json.fetchedAt : new Date(now).toISOString(),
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

  const payload =
    rows !== null
      ? buildLeadTimeRecord(rows, { limit, now })
      : await readLeadTimeFromIngestWorker(limit, now);

  if (!payload) return unavailableLeadTimeRecord(now);
  cached = { key, at: now, payload };
  return payload;
}
