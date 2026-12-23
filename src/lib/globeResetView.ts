/**
 * 창을 닫은 뒤 「전체 지구본 보기」를 권할지 — 순수 코드. 표시는 GlobeDashboard가 한다.
 *
 * 사건 파일을 닫았을 때 카메라를 억지로 멀리 빼지 않는다. 방금 본 지역의 마커·지형을 이어서
 * 보려는 사람에게 갑자기 지구 전체로 튕기는 건 읽던 자리를 빼앗는 일이다. 대신 되돌아갈 길만
 * 작은 단추로 남긴다. 그래서 이 판단은 "지금 얼마나 들어와 있나" 하나만 본다.
 *
 * 기준 고도는 화면을 채운 전역 궤도(entryOrbitCamera)다. 화면 크기에 따라 달라지므로
 * 상수로 두지 않고 호출할 때 넘긴다.
 */

export const GLOBE_RESET_VIEW = {
  /**
   * 전역 궤도 고도의 이 비율보다 가까이 들어와 있으면 「들어와 있다」로 본다.
   * 0.8 — 지구가 화면을 거의 다 채운 상태에서 조금만 당겨도 단추가 뜨지 않게.
   */
  offerBelowFactor: 0.8,
  /** 물러나는 카메라 이동 — 이 정도면 "부드럽게"로 읽힌다 */
  flyMs: 1_200,
} as const;

export function shouldOfferGlobeReset(
  altitude: number,
  homeAltitude: number,
): boolean {
  if (!Number.isFinite(altitude) || !Number.isFinite(homeAltitude)) return false;
  if (homeAltitude <= 0) return false;
  return altitude < homeAltitude * GLOBE_RESET_VIEW.offerBelowFactor;
}
