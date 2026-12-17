/**
 * 국가 단위 면(面) 페인트의 줌 감쇠 규칙.
 *
 * 지구본(줌 ≤ 4)에서는 나라를 칠한 면이 "누가 어느 편인가"를 한눈에 보여준다.
 * 반대로 지역 스케일(줌 ≥ 6)에서는 그 면이 실제 지형색·산맥 음영·도시를 덮어버린다.
 * 그래서 모든 국가 면 레이어는 같은 구간으로 걷힌다 — 줌 4에서 피처의 fillOpacity
 * 그대로, 줌 6에서 0. 경계선은 면이 빠진 뒤에도 남아 어디가 어느 편인지 읽히게 하되
 * 알파는 낮춘다.
 *
 * 지구본에서 면은 진영이 한눈에 읽히게 칠하되(2026-12-17에 0.09에서 0.26으로, 같은 날 어두운 바탕에서 흐려 보여 0.45로 올림) 지형이
 * 비치도록 상한을 둔다. 피처의 fillOpacity가 옛 값(0.14~0.38)을 들고 있어도
 * BLOC_FILL_MAX_OPACITY에서 막는다.
 *
 * 대상: CRINK 위성국·축 허브·동맹 블록·지경학 블록(그리고 이후 추가되는 국가 면).
 */
export const BLOC_FILL_FADE_START_ZOOM = 4;
export const BLOC_FILL_FADE_END_ZOOM = 6;

/** 글로벌 뷰에서 진영 면이 낼 수 있는 최대 알파 — 진영이 한눈에 읽히되 지형이 비치는 정도 */
export const BLOC_FILL_MAX_OPACITY = 0.45;

/** 면이 빠진 뒤 경계선이 남기는 알파 — 축 위성국·허브, 동맹, 지경학이 모두 같다 */
export const BLOC_OUTLINE_ZOOMED_OPACITY = 0.18;

/**
 * 국가 면 불투명도 — 피처가 fillOpacity를 들고 있으면 그 값을, 없으면 fallback.
 * 어느 쪽이든 BLOC_FILL_MAX_OPACITY를 넘지 않게 막아 지구본의 진영 면을 은은하게 유지한다.
 * (zoom은 최상위 interpolate의 입력으로만 쓸 수 있어 피처별 값은 출력 쪽에 넣는다)
 */
export function blocFillOpacity(fallback: number): number {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    BLOC_FILL_FADE_START_ZOOM,
    ["min", ["coalesce", ["get", "fillOpacity"], fallback], BLOC_FILL_MAX_OPACITY],
    BLOC_FILL_FADE_END_ZOOM,
    0,
  ] as unknown as number;
}

/** 국가 경계선 불투명도 — 줌인하면 옅어지되 선은 남는다 */
export function blocOutlineOpacity(base: number): number {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    BLOC_FILL_FADE_START_ZOOM,
    base,
    BLOC_FILL_FADE_END_ZOOM + 1,
    BLOC_OUTLINE_ZOOMED_OPACITY,
  ] as unknown as number;
}

/**
 * 면 레이어가 화면에서 사라지는 줌 — 지도 라벨·마커 렌더링에서 이 이상은 빈 레이어다.
 * (테스트·문서용 상수. 값 자체는 위 식의 마지막 stop과 같다)
 */
export const BLOC_FILL_HIDDEN_FROM_ZOOM = BLOC_FILL_FADE_END_ZOOM;
