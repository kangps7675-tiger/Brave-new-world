import {
  SUBMARINE_DETAIL_FILL,
  SUBMARINE_DETAIL_STROKE,
  SUBMARINE_HULL_FILL,
  SUBMARINE_HULL_STROKE,
  SUBMARINE_MARKER_SIZE,
  SUBMARINE_SAIL_FILL,
  SUBMARINE_TOP_DOWN,
  SUBMARINE_VIEWBOX,
  type SubmarineIconSize,
} from "@/data/submarineSilhouette";

const VIEWBOX = `${SUBMARINE_VIEWBOX.width} ${SUBMARINE_VIEWBOX.height}`;

/**
 * 화면에서 보여야 하는 윤곽 두께(CSS px).
 * 항공기 마커와 같은 규칙 — viewBox 단위 고정이면 28px에서 사라지고 132px에서 뭉툭해진다.
 */
const SCREEN_STROKE_PX = 1;

/**
 * cssSize를 알면 윤곽 두께를 화면 픽셀 기준으로 환산한다.
 * 모르면 viewBox 64 기준 1.6(=34px에서 약 0.85px)으로 둔다.
 */
function strokeUnits(cssSize: number | undefined, screenPx: number): number {
  if (!cssSize || !Number.isFinite(cssSize) || cssSize <= 0) return 1.6;
  const scale = SUBMARINE_VIEWBOX.width / cssSize;
  return Math.min(4, Math.max(0.5, screenPx * scale));
}

/**
 * 잠수함 탑다운 아이콘 SVG — 항모·위장선처럼 침로(heading)만큼 회전시켜 쓴다.
 *
 * 예전 옆모습(E/W) 아이콘은 방위마다 형태가 바뀌어 회전 중에 튀었고,
 * 28px에서 흰 테두리가 톱니처럼 보였다. 지금은 매끈한 시가형 선체 하나에
 * 세일·페어워터 플레인·VLS·함미타를 얹고, 방향은 `icon-rotate`가 맡는다.
 */
export function submarineTopDownIconSvg(
  size: SubmarineIconSize = SUBMARINE_MARKER_SIZE,
  cssSize?: number,
): string {
  const { width, height } = size;
  const bodyStroke = Number(strokeUnits(cssSize, SCREEN_STROKE_PX).toFixed(3));
  const detailStroke = Number(strokeUnits(cssSize, SCREEN_STROKE_PX * 0.55).toFixed(3));
  const t = SUBMARINE_TOP_DOWN;

  const mirror = (d: string) =>
    d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_m, x, y) => `${64 - Number(x)},${y}`);

  const details = [
    // 갑판 척추선
    `<path d="${t.spine}" fill="none" stroke="${SUBMARINE_DETAIL_FILL}" stroke-width="${detailStroke}" stroke-opacity="0.55" stroke-linecap="round"/>`,
    // 함미 수직타
    `<path d="${t.rudder}" fill="${SUBMARINE_DETAIL_FILL}" stroke="none"/>`,
    // 페어워터 플레인 (좌·우)
    `<path d="${t.fairwaterRight}" fill="${SUBMARINE_DETAIL_FILL}" stroke="${SUBMARINE_DETAIL_STROKE}" stroke-width="${detailStroke}" stroke-linejoin="round"/>`,
    `<path d="${mirror(t.fairwaterRight)}" fill="${SUBMARINE_DETAIL_FILL}" stroke="${SUBMARINE_DETAIL_STROKE}" stroke-width="${detailStroke}" stroke-linejoin="round"/>`,
    // 함미 수평타 (좌·우)
    `<path d="${t.sternPlaneRight}" fill="${SUBMARINE_DETAIL_FILL}" stroke="${SUBMARINE_DETAIL_STROKE}" stroke-width="${detailStroke}" stroke-linejoin="round"/>`,
    `<path d="${mirror(t.sternPlaneRight)}" fill="${SUBMARINE_DETAIL_FILL}" stroke="${SUBMARINE_DETAIL_STROKE}" stroke-width="${detailStroke}" stroke-linejoin="round"/>`,
    // 프로펠러 허브
    `<circle cx="32" cy="56.4" r="1.5" fill="${SUBMARINE_DETAIL_FILL}" stroke="none"/>`,
    // VLS 해치 — 밝은 테로 점처럼 보이게
    ...t.vlsHatches.map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${SUBMARINE_DETAIL_STROKE}" stroke-width="${detailStroke}" stroke-linejoin="round"/>`,
    ),
    // 세일 — 어둡게, 얇은 빛 테두리
    `<path d="${t.sail}" fill="${SUBMARINE_SAIL_FILL}" stroke="rgba(226,232,240,0.6)" stroke-width="${detailStroke}" stroke-linejoin="round"/>`,
  ].join("");

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${VIEWBOX}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="${t.hull}" fill="${SUBMARINE_HULL_FILL}" stroke="${SUBMARINE_HULL_STROKE}" stroke-width="${bodyStroke}" stroke-linejoin="round" stroke-linecap="round"/>
      ${details}
    </svg>
  `.trim();
}

/** 마커 글로우 — 군함·항모와 같은 계열의 붉은 그림자 */
export function submarineGlowShadow(): string {
  return `0 1px 2px rgba(0,0,0,0.9), 0 0 3px rgba(239,68,68,0.38)`;
}
