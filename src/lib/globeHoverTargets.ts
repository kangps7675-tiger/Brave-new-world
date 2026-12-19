/**
 * 지구본 호버 대상 판정.
 *
 * 국가 영토(country) 폴리곤은 호버해도 설명 카드를 띄우지 않는다(2026-12-19 필성 지시).
 * 마우스가 지도 위를 지날 때마다 국가 설명 카드가 떠서 화면을 가렸다.
 * 진영 블록·군사기지·분쟁 구역·GPS 재밍 등 다른 레이어 폴리곤은 그대로 호버 카드를 띄운다.
 */
export function isHoverablePolygonFeature(feature: unknown): boolean {
  if (feature == null || typeof feature !== "object") return false;
  return (feature as { polygonLayer?: unknown }).polygonLayer !== "country";
}
