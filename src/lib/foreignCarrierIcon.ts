/**
 * 미 해군 외 주요국 항모·키로프급 마커 SVG.
 *
 * - 탑다운: 뷰박스 `48×22`는 그대로 두고 **렌더 크기만 실측 만재배수량(톤수) 등급으로 차등**한다.
 *   8만 톤급 49×22 · 6.5만 톤급 46×21 · 4~4.5만 톤급 42×19 · 2.7~2.8만 톤급 38×17.
 *   10만 톤급 미 항모(니미츠·포드)는 `US_CARRIER_MARKER_SIZE`(52×24)로 따로 그린다.
 * - 키로프급: 옆모습 `100×20`(5.0:1). 미 항모 마커와 같은 면적·존재감이
 *   되도록 길이를 1.5배(72px, 작전중 78px)로 잡고 높이는 5.0:1로 따른다 → 72×14.4.
 *   **키로프급은 만재배수량 등급과 무관하게 이 크기를 절대 바꾸지 않는다.**
 * - 색은 `FOREIGN_CARRIER_PALETTES` 상수에서만 나온다(외부 입력 없음, safeColor로 한 번 더 거른다).
 */
import {
  FOREIGN_CARRIER_PALETTES,
  type ForeignCarrierCountry,
  type ForeignCarrierSilhouetteKind,
} from "@/data/foreignCarrierMeta";
import {
  FOREIGN_CARRIER_DECK_SILHOUETTES,
  FOREIGN_DECK_VIEWBOX,
  KIROV_DARK_FILL,
  KIROV_SIDE_SILHOUETTE,
  KIROV_SIDE_VIEWBOX,
} from "@/data/foreignCarrierSilhouette";
import { CARRIER_MARKER_ICON_SIZE } from "@/data/usCarrierDeckSilhouette";
import { safeColor } from "@/lib/svgSafe";

export type ForeignIconSize = { width: number; height: number };

/**
 * 키로프급 옆모습 길이 배수 — 미 항모(48×22 = 1056px²)와 같은 면적(72×14.4 = 1036.8px²)이
 * 되는 길이다. v3 프리뷰의 「72px 표준 항모급」과 같은 값.
 */
export const KIROV_MARKER_WIDTH_SCALE = 1.5;

/** 키로프급 옆모습 높이 — 전장:수면 위 높이 = 5.0:1. */
export function kirovSideIconHeight(width: number): number {
  return Math.round((width / (KIROV_SIDE_VIEWBOX.width / KIROV_SIDE_VIEWBOX.height)) * 100) / 100;
}

/**
 * 탑다운 마커 렌더 크기 — 사용자 확정 「실측 만재배수량(톤수)」 등급별.
 * 뷰박스 `48×22`는 그대로 두고 width/height만 바꾼다.
 * - 8만 톤급: 49×22 (중국 푸젠 CV-18)
 * - 6.5만 톤급: 46×21 (중국 랴오닝 CV-16 · 산둥 CV-17 / 영국 R08 · R09)
 * - 4~4.5만 톤급: 42×19 (프랑스 샤를 드 골 R91 / 인도 비크란트 R11 · 비크라마디티야 R33)
 * - 2.7~2.8만 톤급: 38×17 (일본 이즈모 DDH-183 · 가가 DDH-184)
 * 10만 톤급 미 항모(CVN-68~78)는 이 표가 아니라 `usCarrierMarkers`에서 52×24로 그린다.
 */
export const FOREIGN_CARRIER_DECK_SIZES: Record<
  Exclude<ForeignCarrierSilhouetteKind, "ru-kirov-side">,
  ForeignIconSize
> = {
  "cn-angled-cat": { width: 49, height: 22 },
  "cn-angled-ski": { width: 46, height: 21 },
  "gb-twin-island": { width: 46, height: 21 },
  "fr-angled": { width: 42, height: 19 },
  "in-ski-jump": { width: 42, height: 19 },
  "jp-flat-top": { width: 38, height: 17 },
};

/**
 * 마커 아이콘 크기.
 * - 탑다운: 만재배수량 등급별 고정 크기(위 표) — 상태(deployed)와 무관하게 바뀌지 않는다.
 * - 키로프급: 같은 면적·존재감이 되도록 길이 72(작전중 78), 높이는 5.0:1(14.4/15.6) 고정.
 */
export function foreignCarrierIconSize(
  silhouette: ForeignCarrierSilhouetteKind,
  deployed: boolean,
): ForeignIconSize {
  if (silhouette === "ru-kirov-side") {
    const baseWidth = deployed ? CARRIER_MARKER_ICON_SIZE.width + 4 : CARRIER_MARKER_ICON_SIZE.width;
    const width = Math.round(baseWidth * KIROV_MARKER_WIDTH_SCALE * 100) / 100;
    return { width, height: kirovSideIconHeight(width) };
  }
  return FOREIGN_CARRIER_DECK_SIZES[silhouette];
}

function deckIconSvg(
  silhouette: Exclude<ForeignCarrierSilhouetteKind, "ru-kirov-side">,
  fill: string,
  stroke: string,
  size: ForeignIconSize,
): string {
  const shape = FOREIGN_CARRIER_DECK_SILHOUETTES[silhouette];
  const { width: vbW, height: vbH } = FOREIGN_DECK_VIEWBOX;
  const lines = shape.lines
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${stroke}" stroke-opacity="0.9" stroke-width="0.7" stroke-linecap="round"/>`,
    )
    .join("");
  const marks = shape.marks
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${stroke}" stroke-opacity="0.8" stroke-width="0.55" stroke-linecap="round"/>`,
    )
    .join("");
  const islands = shape.islands
    .map(
      (d) =>
        `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="0.5" stroke-linejoin="miter"/>`,
    )
    .join("");

  return `
    <svg width="${size.width}" height="${size.height}" viewBox="0 0 ${vbW} ${vbH}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="${shape.hull}" fill="${fill}" stroke="${stroke}" stroke-width="0.9" stroke-linejoin="round"/>
      ${lines}
      ${islands}
      ${marks}
    </svg>
  `.trim();
}

function kirovSideIconSvg(fill: string, stroke: string, size: ForeignIconSize): string {
  const kb = KIROV_SIDE_SILHOUETTE;
  const { width: vbW, height: vbH } = KIROV_SIDE_VIEWBOX;
  const path = (d: string, attrs: string) => `<path d="${d}" ${attrs}/>`;
  const fillPaths = kb.fillPaths
    .map((d) => path(d, `fill="${fill}" stroke="${stroke}" stroke-width="1.1" stroke-linejoin="round"`))
    .join("");
  const darkFills = kb.darkFills
    .map((d) => path(d, `fill="${KIROV_DARK_FILL}" stroke="${stroke}" stroke-width="0.8" stroke-linejoin="round"`))
    .join("");
  const hiFills = kb.hiFills
    .map((d) => path(d, `fill="${stroke}" stroke="${stroke}" stroke-width="0.5" stroke-linejoin="miter"`))
    .join("");
  const hiLines = kb.hiLines
    .map((d) => path(d, `fill="none" stroke="${stroke}" stroke-width="0.9" stroke-linecap="round"`))
    .join("");
  const softLines = kb.softLines
    .map(
      (d) =>
        path(d, `fill="none" stroke="${stroke}" stroke-opacity="0.55" stroke-width="0.7" stroke-linecap="round"`),
    )
    .join("");
  const darkLines = kb.darkLines
    .map((d) => path(d, `fill="none" stroke="${KIROV_DARK_FILL}" stroke-width="1.0"`))
    .join("");
  const domes = kb.domes
    .map(
      (d) =>
        `<circle cx="${d.cx}" cy="${d.cy}" r="${d.r}" fill="${KIROV_DARK_FILL}" stroke="${stroke}" stroke-width="0.6"/>`,
    )
    .join("");

  return `
    <svg width="${size.width}" height="${size.height}" viewBox="0 0 ${vbW} ${vbH}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="${kb.hull}" fill="${fill}" stroke="${stroke}" stroke-width="1.4" stroke-linejoin="round"/>
      ${fillPaths}
      ${darkFills}
      ${hiFills}
      ${softLines}
      ${darkLines}
      ${hiLines}
      ${domes}
    </svg>
  `.trim();
}

/** 외국 항모·키로프급 마커 SVG 문자열. */
export function foreignCarrierIconSvg(input: {
  silhouette: ForeignCarrierSilhouetteKind;
  country: ForeignCarrierCountry;
  size?: ForeignIconSize;
}): string {
  const palette = FOREIGN_CARRIER_PALETTES[input.country];
  const fill = safeColor(palette.fill, "#09090b");
  const stroke = safeColor(palette.stroke, "#64748b");
  const size = input.size ?? foreignCarrierIconSize(input.silhouette, false);
  if (input.silhouette === "ru-kirov-side") {
    return kirovSideIconSvg(fill, stroke, size);
  }
  return deckIconSvg(input.silhouette, fill, stroke, size);
}

/** 마커 뒤에 까는 국가색 글로우(정적 drop-shadow). */
export function foreignCarrierGlowShadow(country: ForeignCarrierCountry): string {
  const stroke = safeColor(FOREIGN_CARRIER_PALETTES[country].stroke, "#64748b");
  return `0 1px 2px rgba(0,0,0,0.9), 0 0 2.5px ${stroke}99`;
}
