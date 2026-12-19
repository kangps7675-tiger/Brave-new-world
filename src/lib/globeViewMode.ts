/**
 * 지구본 보기 모드 — 인텔(기본) / 지형.
 *
 * 2026-12-19 사용자 지시: "지구본은 인텔모드랑 지형모드 나누자 … 뷰를 위해서",
 * "인텔이든 지형이든 야경이랑 구름 체크박스 6개 이렇게 3가지는 유효해".
 *
 * - 인텔: 지금까지처럼 속보 핀·NASA 열점·미 항모 전단·뉴스 마커까지 지구본 위에 전부 올린다.
 * - 지형: 인텔 오버레이만 한꺼번에 내려 Blue Marble·바다 햇빛 반사·야경·구름이 돋보이게 한다.
 *   하단 체크박스 6개(선박·민항기·군용기·진영색·전선·구름)와 야경은 두 모드 모두에서 그대로 듣는다.
 *
 * 베이스맵(`basemapMode` — 다크 벡터 / 밝은 벡터)과는 다른 축이다. 지형 모드에서도
 * 베이스맵은 그대로 두어야 저줌 Blue Marble과 해 궤도 글로우가 살아 있다.
 */
export type GlobeViewMode = "intel" | "terrain";

export const DEFAULT_GLOBE_VIEW_MODE: GlobeViewMode = "intel";

export const GLOBE_VIEW_MODE_STORAGE_KEY = "straitdesk-globe-view-mode-v1";

/** 모르는 값·빈 값은 기본(인텔)으로 — 저장소가 망가져도 화면이 이상해지지 않게 */
export function parseGlobeViewMode(value: unknown): GlobeViewMode {
  return value === "terrain" ? "terrain" : "intel";
}

export function loadGlobeViewMode(): GlobeViewMode {
  if (typeof window === "undefined") return DEFAULT_GLOBE_VIEW_MODE;
  try {
    return parseGlobeViewMode(window.localStorage.getItem(GLOBE_VIEW_MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_GLOBE_VIEW_MODE;
  }
}

export function saveGlobeViewMode(mode: GlobeViewMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GLOBE_VIEW_MODE_STORAGE_KEY, parseGlobeViewMode(mode));
  } catch {
    /* ignore quota */
  }
}
