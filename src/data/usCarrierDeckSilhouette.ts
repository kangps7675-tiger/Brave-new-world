/**
 * US Navy CVN 실루엣.
 * - 지도 표지: 공중俯視 갑판 (항모답게) + 군함색
 * - 옆모습 E/W 경로는 레거시로 유지
 */

/** SVG viewBox — 가로=함진행 · 俯視 */
export const CARRIER_DECK_VIEWBOX = { width: 48, height: 22 } as const;

/** 옆모습 캔버스 — 군함 프로필과 동일 64² (레거시) */
export const CARRIER_PROFILE_VIEWBOX = { width: 64, height: 64 } as const;

export const CARRIER_DECK_REFERENCE = {
  imagePath: "/assets/reference/us-carrier-deck-aerial.png",
  description:
    "US Navy aircraft carrier — top-down deck silhouette for map markers (warship fill)",
  bowDirection: "east" as const,
  sourceNote: "CrossCheckGlobe design reference (2026)",
};

/** 俯視 외곽선 (레거시) */
export const CARRIER_HULL_OUTLINE_PATH =
  "M 2.2,5.2 L 2.2,15.8 L 13.5,16.6 L 21.2,20.2 L 33.8,19.4 L 40.2,16.8 " +
  "L 44.8,13.6 L 47.2,11 L 44.6,8.2 L 38.4,6.2 L 36.2,5.4 " +
  "L 34.8,2.6 L 30.6,2.6 L 28.8,5.2 L 18.5,5.6 L 2.2,5.2 Z";

export const CARRIER_AXIAL_RUNWAY_PATH = "M 5.5,11 L 43.5,11";
export const CARRIER_ANGLED_RUNWAY_PATH = "M 15.5,17.2 L 39.5,10.6";
export const CARRIER_CENTERLINE_PATH = "M 6,11.8 L 42,11.8";
export const CARRIER_ISLAND_PATH =
  "M 29.2,5.4 L 31.2,2.8 L 35.6,2.8 L 36.8,5.6 L 35.2,6.8 L 30.4,6.6 Z";
export const CARRIER_RADAR_DOMES: ReadonlyArray<{ cx: number; cy: number; r: number }> = [
  { cx: 24, cy: 9.2, r: 1.15 },
  { cx: 32.5, cy: 8.8, r: 1.05 },
];

export type CarrierDeckIconSize = {
  width: number;
  height: number;
};

/** 지도 마커 — 俯視 갑판 비율 (viewBox 48×22) */
export const CARRIER_MARKER_ICON_SIZE: CarrierDeckIconSize = {
  width: 48,
  height: 22,
};

export const CARRIER_MARKER_ANCHOR_X_RATIO = 0.42;

export function carrierMarkerAnchorOffsetPx(iconWidth = CARRIER_MARKER_ICON_SIZE.width): number {
  return Math.round(iconWidth * CARRIER_MARKER_ANCHOR_X_RATIO);
}

export type CarrierProfileDrawing = {
  hull: string;
  details: readonly string[];
};

/** E: 선수→좌 — CVN 옆모습 (긴 갑판 · 섬 · 낮은 헐) */
export const CARRIER_PROFILE_E: CarrierProfileDrawing = {
  hull:
    "M 2,40 L 4,34 L 8,30 L 14,28 L 24,27 L 48,27 L 56,28 L 60,31 L 62,36 L 61.5,42 L 58,44.5 L 40,45.5 L 16,45 L 6,43 L 2,40.5 Z",
  details: [
    "M 6,27 L 58,27 L 58,29.5 L 6,29.5 Z",
    "M 38,10 L 48,10 L 48.5,27 L 37.5,27 Z",
    "M 39.5,6 L 46.5,6 L 46.8,10 L 39.2,10 Z",
    "M 42,2 L 44.5,2 L 44.2,6 L 42.3,6 Z",
    "M 41,4 L 46,4 L 45.7,5.5 L 41.3,5.5 Z",
    "M 10,23 L 16,23 L 16,27 L 10,27 Z",
    "M 52,23 L 58,23 L 58,27 L 52,27 Z",
  ],
};

/** W: 선수→우 */
export const CARRIER_PROFILE_W: CarrierProfileDrawing = {
  hull:
    "M 62,40 L 60,34 L 56,30 L 50,28 L 40,27 L 16,27 L 8,28 L 4,31 L 2,36 L 2.5,42 L 6,44.5 L 24,45.5 L 48,45 L 58,43 L 62,40.5 Z",
  details: [
    "M 58,27 L 6,27 L 6,29.5 L 58,29.5 Z",
    "M 26,10 L 16,10 L 15.5,27 L 26.5,27 Z",
    "M 24.5,6 L 17.5,6 L 17.2,10 L 24.8,10 Z",
    "M 22,2 L 19.5,2 L 19.8,6 L 21.7,6 Z",
    "M 23,4 L 18,4 L 18.3,5.5 L 22.7,5.5 Z",
    "M 54,23 L 48,23 L 48,27 L 54,27 Z",
    "M 12,23 L 6,23 L 6,27 L 12,27 Z",
  ],
};

/* ────────────────────────────────────────────────────────────────
 * 미 항모 함급별 갑판 — 니미츠급(CVN-68~77) vs 제럴드 R. 포드급(CVN-78~)
 *
 * - 니미츠급: 위 `CARRIER_*` 좌표 그대로. 아일랜드 중후방(x 29~37),
 *   스팀 캐터펄트 4기(활주로 라인 2본 + 센터라인).
 * - 포드급: 아일랜드를 훨씬 후방(함미 쪽 x 10~16)으로 옮기고 더 작고 날렵하게,
 *   후방(함미) 갑판을 확장(y 4.2~17.4 — 니미츠 5.2~15.8보다 넓다),
 *   EMALS 4기 라인(함수 평행 2본 + 앵글드 웨이스트 2본)으로 구분한다.
 *   색·`usni-carrier` API 경로는 기존과 같다.
 * ──────────────────────────────────────────────────────────────── */

export type UsCarrierDeckClass = "nimitz" | "ford";

export const US_CARRIER_DECK_CLASS_LABELS: Record<UsCarrierDeckClass, { ko: string; en: string }> = {
  nimitz: { ko: "니미츠급", en: "Nimitz-class" },
  ford: { ko: "제럴드 R. 포드급", en: "Gerald R. Ford-class" },
};

/** 만재배수량(톤) 표기 — 호버 카드·메타에 짧게 쓴다. */
export const US_CARRIER_FULL_LOAD: Record<
  UsCarrierDeckClass,
  { tons: number; ko: string; en: string }
> = {
  nimitz: { tons: 104000, ko: "약 10.4만 t (만재)", en: "~104,000 t full load" },
  ford: { tons: 101600, ko: "약 10.2만 t (만재)", en: "~101,600 t full load" },
};

/** 미 항모 마커 렌더 크기 — 10만 톤급 공통 52×24 (뷰박스 48×22 유지) */
export const US_CARRIER_MARKER_SIZE: CarrierDeckIconSize = { width: 52, height: 24 };

/** 첫 포드급 함번 — CVN-78 제럴드 R. 포드, CVN-79 등 이후 함번도 포드급. */
export const FORD_CLASS_FIRST_HULL_NUMBER = 78;

/** 함번(CVN)으로 함급을 가른다 — CVN-68~77 니미츠급, CVN-78~ 포드급. */
export function usCarrierDeckClass(carrier: { id?: string; hull?: string }): UsCarrierDeckClass {
  const source = `${carrier.hull ?? ""} ${carrier.id ?? ""}`;
  const match = /CVN[\s-]*(\d+)/i.exec(source);
  const number = match ? Number(match[1]) : Number.NaN;
  return Number.isFinite(number) && number >= FORD_CLASS_FIRST_HULL_NUMBER ? "ford" : "nimitz";
}

/** 제럴드 R. 포드급 갑판 외곽 — 함미(왼쪽) 갑판 확장 + 함미 쪽 아일랜드 홈 */
export const FORD_HULL_OUTLINE_PATH =
  "M 1.4,4.2 L 1.4,17.4 L 11.4,18.2 L 21.0,20.6 L 33.6,19.8 L 40.4,17.2 " +
  "L 45.2,13.8 L 47.6,11 L 44.8,8 L 38.4,5.8 L 17.2,5 L 15.6,2.2 L 10.8,2.2 " +
  "L 9.4,4.8 L 1.4,4.2 Z";

/** 제럴드 R. 포드급 아일랜드 — 함미 쪽으로 옮기고 더 작고 날렵하게 */
export const FORD_ISLAND_PATH =
  "M 10.0,4.9 L 11.2,2.5 L 14.6,2.4 L 16.0,4.8 L 14.6,6.3 L 10.8,6.2 Z";

/** EMALS 4기 — 함수 평행 2본 + 앵글드 웨이스트 2본 */
export const FORD_EMALS_PATHS: readonly string[] = [
  "M 30.2,8.3 L 45.6,8.4",
  "M 30.2,9.9 L 46.0,10.0",
  "M 11.8,17.8 L 36.6,11.5",
  "M 14.8,18.6 L 38.8,12.6",
];

export const FORD_CENTERLINE_PATH = "M 5.0,11.8 L 43.0,11.8";

export const FORD_RADAR_DOMES: ReadonlyArray<{ cx: number; cy: number; r: number }> = [
  { cx: 11.4, cy: 8.2, r: 0.95 },
  { cx: 14.8, cy: 7.8, r: 0.85 },
];
