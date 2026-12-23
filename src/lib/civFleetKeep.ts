/**
 * 민간 항적 전 세계 목록을 갱신할 때, 얇은 응답이 꽉 찬 목록을 덮지 않게 한다.
 *
 * 서버는 OpenSky 전 세계 스냅숏이 막히면(쿨다운·동시 요청·25초 타임아웃) 거점 6곳(최대 240대)이나
 * 데모 점으로 답한다. 폴링마다 응답 출처가 바뀌면 지구본의 비행기가 수천 대에서 수백 대로
 * 줄었다가 다시 불어나, 화면에서는 "다 떴다가 만다"로 보인다.
 */

/** 이 비율 아래로 줄어든 응답은 얇다고 본다 */
export const THIN_FLEET_RATIO = 0.4;

/** 이 수 미만인 목록은 원래 얇아서 비교하지 않는다 */
export const THIN_FLEET_MIN_PREV = 100;

/** 꽉 찬 목록을 이 시간까지만 붙들고 있는다 — 위치가 낡은 채로 오래 두지 않는다 */
export const FLEET_KEEP_MAX_MS = 5 * 60_000;

export type CivFleetDecision = "take" | "keep";

export function decideCivFleet(input: {
  prevCount: number;
  prevAt: number | null;
  nextCount: number;
  nextIsDemo: boolean;
  now: number;
}): CivFleetDecision {
  const { prevCount, prevAt, nextCount, nextIsDemo, now } = input;
  if (prevCount <= 0 || prevAt == null) return "take";
  if (now - prevAt > FLEET_KEEP_MAX_MS) return "take";
  // 데모 점은 실제 비행기를 대신하지 않는다
  if (nextIsDemo) return "keep";
  if (prevCount >= THIN_FLEET_MIN_PREV && nextCount < prevCount * THIN_FLEET_RATIO) return "keep";
  return "take";
}
