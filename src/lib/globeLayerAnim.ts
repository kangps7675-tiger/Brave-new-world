/**
 * 레이어가 지금 화면에 그려지고 있는지 — 애니메이션 루프를 한 프레임이라도 아끼기 위한 판정.
 *
 * setPaintProperty는 호출마다 맵 전체 재렌더를 유발한다. 레이어가 꺼져 있거나 아직
 * 만들어지지 않았는데도 8~11Hz로 계속 칠하면 유휴 상태 GPU·CPU를 그냥 버리는 셈이다.
 * maplibre 인스턴스를 그대로 받되, 테스트할 수 있게 구조만 본다.
 */
type LayerProbe = {
  getLayer: (id: string) => unknown;
  getLayoutProperty: (layerId: string, name: "visibility") => unknown;
};

export function isLayerVisible(map: unknown, layerId: string): boolean {
  if (!map) return false;
  const probe = map as Partial<LayerProbe>;
  if (typeof probe.getLayer !== "function") return false;
  try {
    if (!probe.getLayer(layerId)) return false;
  } catch {
    return false;
  }
  if (typeof probe.getLayoutProperty !== "function") return true;
  try {
    // 레이어를 아예 만들지 않고 끄는 경우(visibility: "none")도 있다
    return probe.getLayoutProperty(layerId, "visibility") !== "none";
  } catch {
    // 스타일 교체 중 — 판정할 수 없으면 그린다고 본다(깜빡임 방지)
    return true;
  }
}
