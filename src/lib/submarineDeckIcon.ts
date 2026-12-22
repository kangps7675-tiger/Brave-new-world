import {
  SUBMARINE_DEFAULT_PALETTE,
  SUBMARINE_MARKER_SIZE,
  SUBMARINE_SIDE_PROFILE,
  SUBMARINE_VIEWBOX,
  type SubmarineIconSize,
  type SubmarineNation,
  type SubmarinePalette,
  SUBMARINE_NATION_PALETTES,
} from "@/data/submarineSilhouette";

const VIEWBOX = `${SUBMARINE_VIEWBOX.width} ${SUBMARINE_VIEWBOX.height}`;

/**
 * 화면에서 보여야 하는 윤곽 두께(CSS px).
 * 항공기 마커와 같은 규칙 — viewBox 단위 고정이면 작은 마커에서 사라지고 큰 마커에서 뭉툭해진다.
 */
const SCREEN_STROKE_PX = 1;

/**
 * cssSize를 알면 윤곽 두께를 화면 픽셀 기준으로 환산한다.
 * 모르면 viewBox 100 기준 1.6으로 둔다.
 */
function strokeUnits(cssSize: number | undefined, screenPx: number): number {
  if (!cssSize || !Number.isFinite(cssSize) || cssSize <= 0) return 1.6;
  const scale = SUBMARINE_VIEWBOX.width / cssSize;
  return Math.min(4, Math.max(0.5, screenPx * scale));
}

export function paletteForNation(nation: SubmarineNation): SubmarinePalette {
  return SUBMARINE_NATION_PALETTES[nation];
}

/**
 * 잠수함 옆모습 실루엣 v2(OPTION B) SVG — 오하이오·보레이급 날렵한 측면.
 *
 * 코가 오른쪽(+X)이다. AIS 마커는 침로(heading)만큼 회전시켜 쓴다.
 * `palette`를 주면 3대 핵잠 국가 다크 팔레트(미·중·러)로 그린다.
 */
export function submarineSideIconSvg(
  size: SubmarineIconSize = SUBMARINE_MARKER_SIZE,
  cssSize?: number,
  palette: SubmarinePalette = SUBMARINE_DEFAULT_PALETTE,
): string {
  const { width, height } = size;
  const bodyStroke = Number(strokeUnits(cssSize, SCREEN_STROKE_PX).toFixed(3));
  const detailStroke = Number(strokeUnits(cssSize, SCREEN_STROKE_PX * 0.55).toFixed(3));
  const p = SUBMARINE_SIDE_PROFILE;

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${VIEWBOX}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="${p.pumpJet}" fill="${palette.sailFill}" stroke="${palette.stroke}" stroke-width="${detailStroke}" stroke-linejoin="round"/>
      <path d="${p.tailFin}" fill="${palette.sailFill}" stroke="${palette.stroke}" stroke-width="${detailStroke}" stroke-linejoin="round"/>
      <path d="${p.hull}" fill="${palette.fill}" stroke="${palette.stroke}" stroke-width="${bodyStroke}" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="${p.turtleback}" fill="none" stroke="${palette.stroke}" stroke-width="${detailStroke}" stroke-opacity="0.62" stroke-linecap="round"/>
      <path d="${p.mast}" fill="none" stroke="${palette.stroke}" stroke-width="${detailStroke}" stroke-linecap="round"/>
      <path d="${p.waterline}" fill="none" stroke="${palette.accent}" stroke-width="${detailStroke}" stroke-linecap="round"/>
      <path d="${p.sail}" fill="${palette.sailFill}" stroke="${palette.stroke}" stroke-width="${detailStroke}" stroke-linejoin="round"/>
    </svg>
  `.trim();
}

/** 옛 이름 별칭 — 호출부가 바뀌기 전까지 같은 옆모습 v2를 돌려준다 */
export const submarineTopDownIconSvg = submarineSideIconSvg;

/** 마커 글로우 — 군함·항모와 같은 계열의 붉은 그림자 */
export function submarineGlowShadow(): string {
  return `0 1px 2px rgba(0,0,0,0.9), 0 0 3px rgba(239,68,68,0.38)`;
}
