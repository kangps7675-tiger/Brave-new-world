/**
 * 항모·키로프급 마커의 저줌 화면 배율 — MapLibre zoom 기준.
 *
 * 전역뷰(zoom 1~4)에서 항모(52×24)·키로프급(72×14.4) 마커가 수백 km를 덮어,
 * 정확한 항구 좌표에 있어도 선체가 육지 위로 넘쳐 보이는 착시가 있었다.
 * 좌표(lat·lng)는 그대로 두고 아이콘 화면 크기만 zoom에 맞춰 줄인다.
 *
 *   zoom ≤ 2.5 → 0.50×
 *   zoom 4.0   → 0.78×
 *   zoom ≥ 5.5 → 1.00× (현재 원크기, 줌인하면 항구 좌표 그대로)
 *
 * 구간마다 선형 보간이며 단조 증가한다. 적용은 지도 컨테이너의 CSS 변수
 * `--carrier-marker-zoom-scale`을 거친다(globals.css `.carrier-marker-root`).
 */
export const CARRIER_MARKER_ZOOM_SCALE_VAR = "--carrier-marker-zoom-scale";

/** [zoom, scale] 꺾은점 — 낮은 쪽·높은 쪽은 이 값으로 고정된다. */
export const CARRIER_MARKER_ZOOM_STOPS = [
  { zoom: 2.5, scale: 0.5 },
  { zoom: 4.0, scale: 0.78 },
  { zoom: 5.5, scale: 1.0 },
] as const;

/** MapLibre zoom → 항모 마커 화면 배율. 유한하지 않은 zoom은 원크기(1)로 둔다. */
export function carrierMarkerZoomScale(zoom: number): number {
  if (!Number.isFinite(zoom)) return CARRIER_MARKER_ZOOM_STOPS[2].scale;
  const first = CARRIER_MARKER_ZOOM_STOPS[0];
  const last = CARRIER_MARKER_ZOOM_STOPS[CARRIER_MARKER_ZOOM_STOPS.length - 1];
  if (zoom <= first.zoom) return first.scale;
  if (zoom >= last.zoom) return last.scale;
  for (let i = 1; i < CARRIER_MARKER_ZOOM_STOPS.length; i += 1) {
    const lo = CARRIER_MARKER_ZOOM_STOPS[i - 1];
    const hi = CARRIER_MARKER_ZOOM_STOPS[i];
    if (zoom <= hi.zoom) {
      const t = (zoom - lo.zoom) / (hi.zoom - lo.zoom);
      return lo.scale + (hi.scale - lo.scale) * t;
    }
  }
  return last.scale;
}

type CssVarTarget = { style: { setProperty(name: string, value: string): void } };

/** 대상별 직전에 심은 값 — 같은 값이면 style.setProperty를 다시 부르지 않는다 */
const lastApplied = new WeakMap<CssVarTarget, string>();

/**
 * 지도 컨테이너에 zoom 배율을 CSS 변수로 심는다. `.carrier-marker-root`가 상속받아
 * `transform: scale(var(--carrier-marker-zoom-scale, 1))`을 건다.
 * zoom 이벤트는 프레임마다 오므로 React 상태·재렌더 없이 이 변수만 갱신한다.
 * 저줌·원크기 구간처럼 배율이 일정한 구간에서는 직전 값과 같으므로 스타일 쓰기를 건너뛴다.
 */
export function applyCarrierMarkerZoomScale(
  target: CssVarTarget | null | undefined,
  zoom: number,
): number {
  const scale = carrierMarkerZoomScale(zoom);
  if (target) {
    const next = scale.toFixed(3);
    if (lastApplied.get(target) !== next) {
      lastApplied.set(target, next);
      target.style.setProperty(CARRIER_MARKER_ZOOM_SCALE_VAR, next);
    }
  }
  return scale;
}
