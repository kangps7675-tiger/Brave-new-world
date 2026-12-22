/**
 * /api/ais 요청 `max` 안전 상한.
 *
 * 2026-12-23 실서버 재현: 전지구 `GET /api/ais?max=3000&class=all&provider=auto`만
 * 19시간 전 싱가포르 23척(`stale: true`)을 돌려주고, 같은 시각 `max=2999` 이하는
 * 888척 신선 데이터를 돌려줬다. 지구본이 보내는 값이 정확히 `3000`이었다.
 *
 * `readAisFromD1`의 D1 조회는 `max`로만 크기가 정해지고 `max=3000`에서만 두 경계에
 * 정확히 닿는다 — 전지구 메인 조회 `min(max*3, 9000)` = 9000, 길목 박스 조회
 * `max(60, floor(max*0.2))` = 600. `max=2999`면 8997/599로 경계 밖이고 신선 데이터가
 * 그대로 나온다. 전지구 실데이터가 900척 안팎이라 2500이면 충분하고 두 경계에서
 * 500씩 멀어진다.
 *
 * 클라이언트(liveAisFetchMax)와 서버(라우트·readAisFromD1)가 같은 값을 써서
 * 어느 한쪽만 바뀌어도 `max=3000` 경계에 다시 닿지 않게 한다.
 */
export const AIS_FETCH_MAX_SAFE = 2500;

/** 요청 max를 안전 상한 이하로 클램프 — 기존 클라이언트의 max=3000 요청도 400 없이 받는다 */
export function clampAisFetchMax(max: number): number {
  if (!Number.isFinite(max)) return AIS_FETCH_MAX_SAFE;
  return Math.max(1, Math.min(Math.floor(max), AIS_FETCH_MAX_SAFE));
}
