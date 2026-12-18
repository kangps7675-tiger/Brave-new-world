/**
 * HTML 마커 중 카메라 방위(mapBearingDeg)에 따라 그림이 바뀌는 것만 골라낸다.
 *
 * 대부분 마커(gdelt 태그·뉴스 네온·콜아웃·사망자·정찰위성 등)는 방위와 무관한데,
 * MapGlobeView의 htmlMarkerNodes 메모가 통째로 mapBearingDeg에 묶여 지도를 5° 돌릴 때마다
 * 전체 <Marker> JSX를 다시 만들던 것을 막는다. 방위가 필요한 마커만 따로 메모한다.
 *
 * 방위를 쓰는 경우는 둘뿐이다:
 *  - ais-html: 옆모습(E/W) 실루엣 방향을 카메라 방위로 고른다(enriched.mapBearingDeg).
 *  - 수상전함 옆모습 밀리터리 마커: 진행 방향에 방위를 빼 상대 침로를 계산한다.
 */
export function htmlMarkerNeedsBearing(item: unknown): boolean {
  const displayKind = String((item as { displayKind?: string } | null)?.displayKind ?? "");
  if (displayKind === "ais-html") return true;
  const disguised = Boolean((item as { disguised?: boolean } | null)?.disguised);
  if (disguised) return false;
  const category = (item as { category?: string } | null)?.category;
  if (category !== "military") return false;
  const milKind = String((item as { militaryKind?: string | null } | null)?.militaryKind ?? "");
  return (
    milKind !== "" &&
    milKind !== "unknown" &&
    milKind !== "carrier" &&
    milKind !== "submarine"
  );
}

/**
 * htmlMarkerNodes 메모의 방위 의존 값. 방위가 필요한 마커가 하나도 없으면 0으로 고정해
 * mapBearingDeg가 5°씩 바뀌어도 메모가 다시 돌지 않게 한다.
 */
export function htmlMarkerBearingDependency(
  items: readonly unknown[],
  mapBearingDeg: number,
): number {
  for (const item of items) {
    if (htmlMarkerNeedsBearing(item)) return mapBearingDeg;
  }
  return 0;
}
