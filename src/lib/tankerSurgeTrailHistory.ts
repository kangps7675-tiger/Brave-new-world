/**
 * 집결 기체의 과거 위치를 D1 `adsb_track_history`에서 읽어 trail로 붙인다.
 *
 * 이력은 cron 워커가 이미 10분마다 적재한다(trackHistory.ts, 30분 버킷당 기체 1행).
 * 여기서는 새로 쓰지 않고, 집결 기체 hex만 최근 12시간 행을 읽는다(idx_adsb_hist_hex_at).
 * D1이 없거나 조회가 실패하면 원래 집결 목록을 그대로 돌려준다 — 경보를 막지 않는다.
 */

import { and, asc, gte, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { adsbTrackHistory } from "@/db/schema";
import {
  attachSurgeTrailsFromHistory,
  TANKER_SURGE_TRAIL_HISTORY_MAX_POINTS,
} from "@/lib/tankerSurgeTrails";
import type { TankerVipSurge } from "@/lib/tankerVipSurge";

/** 궤적을 읽어 볼 최근 시간 */
export const TANKER_TRAIL_HISTORY_HOURS = 12;
/** 한 요청에서 D1에 묻는 hex 상한 */
export const TANKER_TRAIL_HISTORY_MAX_HEXES = 80;
/** 한 요청에서 읽는 행 상한 */
export const TANKER_TRAIL_HISTORY_ROW_LIMIT = 4000;

export async function attachAdsbTrackHistory(
  surges: readonly TankerVipSurge[],
  nowMs: number = Date.now(),
): Promise<TankerVipSurge[]> {
  if (!surges || surges.length === 0) return surges ? [...surges] : [];
  const hexes = [
    ...new Set(
      surges
        .flatMap((surge) => surge.aircraft.map((ac) => (ac.hex || ac.id || "").toLowerCase()))
        .filter((hex) => hex !== ""),
    ),
  ].slice(0, TANKER_TRAIL_HISTORY_MAX_HEXES);
  if (hexes.length === 0) return [...surges];

  try {
    const db = await getDb();
    const since = new Date(nowMs - TANKER_TRAIL_HISTORY_HOURS * 3_600_000).toISOString();
    const rows = await db
      .select({
        hex: adsbTrackHistory.hex,
        lat: adsbTrackHistory.lat,
        lng: adsbTrackHistory.lng,
        sampledAt: adsbTrackHistory.sampledAt,
      })
      .from(adsbTrackHistory)
      .where(
        and(
          inArray(adsbTrackHistory.hex, hexes),
          gte(adsbTrackHistory.sampledAt, since),
        ),
      )
      .orderBy(asc(adsbTrackHistory.sampledAt))
      .limit(TANKER_TRAIL_HISTORY_ROW_LIMIT);
    return attachSurgeTrailsFromHistory(surges, rows, TANKER_SURGE_TRAIL_HISTORY_MAX_POINTS);
  } catch {
    return [...surges];
  }
}
