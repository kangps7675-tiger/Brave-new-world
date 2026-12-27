/**
 * 커서 좌표 HUD·고정 핀 카드가 같이 쓰는 위도·경도 표기 — 순수 함수.
 *
 * 2026-12-27 필성 지시(손맛 UX 4): 지구본 위 마우스를 따라오는 작은 좌표 표시.
 * 실제 지도 투영(`map.unproject`/`toGlobeCoords`)이 준 값만 받는다 — 지어낸 좌표 0건.
 * 값이 없거나 범위를 벗어나면 null을 돌려 화면에 아무것도 그리지 않는다.
 */

export type GlobeCoord = { lat: number; lng: number };

/** `37.42°N 126.53°E` — 소수 둘째 자리(약 1km). 모노스페이스 + tabular-nums와 같이 쓴다 */
export function formatGlobeCoord(coord: GlobeCoord | null | undefined): string | null {
  if (!coord) return null;
  const { lat, lng } = coord;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lng).toFixed(2)}°${ew}`;
}
