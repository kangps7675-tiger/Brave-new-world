/**
 * 지도 위에 얹은 DOM(마커·콜아웃·팝업·컨트롤)을 누른 클릭인지 판정한다.
 *
 * maplibre는 `click` 리스너를 **캔버스 컨테이너**(`.maplibregl-canvas-container`)에 단다.
 * 마커 DOM도 그 안에 들어가므로, 콜아웃의 「닫기」를 눌러도 지도 클릭이 함께 발생한다.
 * 그러면 그 좌표의 국가 면이 잡혀 국가가 선택되고 카메라가 그 나라로 확대된다.
 * 닫기 버튼은 닫기만 해야 하므로, 이런 클릭은 지도 클릭에서 뺀다.
 */
export const MAP_OVERLAY_CLICK_SELECTOR =
  ".maplibregl-marker, .maplibregl-popup, .maplibregl-ctrl, [data-map-overlay], [data-ui-dismiss]";

type ClosestLike = { closest: (selector: string) => unknown };

export function isMapOverlayClickTarget(target: unknown): boolean {
  if (target == null || typeof target !== "object") return false;
  const el = target as Partial<ClosestLike>;
  if (typeof el.closest !== "function") return false;
  try {
    return Boolean(el.closest(MAP_OVERLAY_CLICK_SELECTOR));
  } catch {
    // DOM이 아닌 대상(테스트 더블·문서 노드)이면 지도 클릭으로 본다
    return false;
  }
}

/** 지도 클릭 이벤트(maplibre MapMouseEvent 모양)에서 판정 — originalEvent.target만 본다 */
export function isMapOverlayClick(event: { originalEvent?: { target?: unknown } } | null): boolean {
  return isMapOverlayClickTarget(event?.originalEvent?.target);
}

/** 지도 자체(캔버스·지구본 껍데기) */
const MAP_SURFACE_SELECTOR =
  "canvas.maplibregl-canvas, .maplibregl-map, .maplibregl-canvas-container, [data-globe-shell]";

/**
 * 진행 중인 카메라 이동(fly)을 끊을 “사용자의 지도 조작”인지.
 * 콜아웃·마커를 누른 것은 지도 조작이 아니다 — 닫기 버튼이 카메라를 목적지로 순간이동시키면
 * 화면이 갑자기 확대된 것처럼 보인다.
 */
export function isMapInterventionTarget(target: unknown): boolean {
  if (target == null || typeof target !== "object") return false;
  const el = target as Partial<ClosestLike>;
  if (typeof el.closest !== "function") return false;
  try {
    if (el.closest(MAP_OVERLAY_CLICK_SELECTOR)) return false;
    return Boolean(el.closest(MAP_SURFACE_SELECTOR));
  } catch {
    return false;
  }
}
