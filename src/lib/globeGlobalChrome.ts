/**
 * 전역(지구 전체) 뷰 판정 — 부유 알약 라벨과 지원선을 끄는 경계.
 *
 * 지구본 부트 고도 6.05 ≈ zoom 3.11, 최대 궤도 7.2 ≈ zoom 2.53. 그 화면에서는
 *  - `Atlantic Bastion (GIUK Gap)` 같은 전략태세 알약과 개관 콜아웃이 유럽~아시아에 겹쳐 뜨고,
 *  - 전략지원 연결선이 대륙을 가로질러
 * 지도가 아니라 라벨 판이 된다. 한 단계 들어가면(줌 3.4↑) 다시 켠다.
 */
export const GLOBAL_CHROME_MAX_ZOOM = 3.4;

export function isGlobalOverviewZoom(mapZoom: number | undefined): boolean {
  return (
    typeof mapZoom === "number" && Number.isFinite(mapZoom) && mapZoom < GLOBAL_CHROME_MAX_ZOOM
  );
}
