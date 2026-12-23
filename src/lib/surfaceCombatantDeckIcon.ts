import { safeColor, safeNumber } from "@/lib/svgSafe";
import {
  SURFACE_COMBATANT_ASPECT_DRAWINGS,
  SURFACE_COMBATANT_MARKER_SIZE,
  SURFACE_COMBATANT_PROFILE_SIZE,
  SURFACE_COMBATANT_TACTICAL_BRIDGE_BAR,
  SURFACE_COMBATANT_TACTICAL_BRIDGE_CUTOUT,
  SURFACE_COMBATANT_TACTICAL_HEADING_LINE,
  SURFACE_COMBATANT_TACTICAL_HULL,
  SURFACE_COMBATANT_TACTICAL_PALETTE,
  SURFACE_COMBATANT_TACTICAL_RING,
  SURFACE_COMBATANT_TACTICAL_SIZE,
  SURFACE_COMBATANT_TACTICAL_TICKS,
  SURFACE_COMBATANT_TACTICAL_VIEWBOX_SIZE,
  SURFACE_COMBATANT_VIEWBOX,
  surfaceCombatantAspectFromRelativeHeading,
  surfaceCombatantFacingFromRelativeHeading,
  surfaceCombatantRelativeHeading,
  type SurfaceCombatantAspect,
  type SurfaceCombatantIconSize,
} from "@/data/surfaceCombatantSilhouette";

const DEFAULT_FILL = "#0c0c0e";

export {
  surfaceCombatantAspectFromRelativeHeading,
  surfaceCombatantFacingFromRelativeHeading,
  surfaceCombatantRelativeHeading,
  SURFACE_COMBATANT_PROFILE_SIZE,
  SURFACE_COMBATANT_TACTICAL_SIZE,
  type SurfaceCombatantAspect,
  type SurfaceCombatantIconSize,
};

let tacticalMaskSeq = 0;

/**
 * 같은 문서에 여러 장을 innerHTML로 꽂아도 마스크가 서로 겹치지 않게 매번 새 id를 쓴다.
 * (MapLibre symbol 이미지는 SVG 한 장이 독립 문서로 로드되지만 DOM 배지는 아니다)
 */
function nextTacticalMaskId(): string {
  tacticalMaskSeq = (tacticalMaskSeq + 1) % 1_000_000;
  return `surface-combatant-tactical-cutout-${tacticalMaskSeq}`;
}

export type SurfaceCombatantTacticalIconOptions = {
  /**
   * 침로선을 그릴지. 침로를 모르는 배는 false로 그려 없는 방향을 북쪽으로 단정하지 않는다.
   * 기본값 true.
   */
  headingLine?: boolean;
  /** 링·함체 테두리·함교 강조색. 기본 크림슨 #ef4444 */
  accentColor?: string;
};

/**
 * AIS 수상전투함 지도 표지 — B안 전술 화살표형 (2026-12-22 승인 시안).
 *
 * 64×64 정사각 viewBox, 선수 ↑(+0°). 크림슨 전술 링 + 함교 컷아웃이 뚫린
 * 스틸 화살촉 함체 + 흰 침로선. 정적 SVG 하나로 끝낸다 — 필터·블러·그림자·애니메이션
 * 없음(저사양 모드에서도 그대로 안전하다). 회전은 지도 레이어의 `icon-rotate`가 맡는다.
 */
export function surfaceCombatantTacticalIconSvg(
  size: SurfaceCombatantIconSize = SURFACE_COMBATANT_TACTICAL_SIZE,
  options: SurfaceCombatantTacticalIconOptions = {},
): string {
  const accent = safeColor(
    options.accentColor,
    SURFACE_COMBATANT_TACTICAL_PALETTE.ring,
  );
  const showHeadingLine = options.headingLine ?? true;
  const width = safeNumber(size.width, SURFACE_COMBATANT_TACTICAL_SIZE.width);
  const height = safeNumber(size.height, SURFACE_COMBATANT_TACTICAL_SIZE.height);
  const vb = SURFACE_COMBATANT_TACTICAL_VIEWBOX_SIZE;
  const ring = SURFACE_COMBATANT_TACTICAL_RING;
  const line = SURFACE_COMBATANT_TACTICAL_HEADING_LINE;
  const maskId = nextTacticalMaskId();

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${vb} ${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <mask id="${maskId}">
          <rect x="0" y="0" width="${vb}" height="${vb}" fill="#fff"/>
          <path d="${SURFACE_COMBATANT_TACTICAL_BRIDGE_CUTOUT}" fill="#000"/>
        </mask>
      </defs>
      <circle cx="${ring.cx}" cy="${ring.cy}" r="${ring.r}" fill="none" stroke="${accent}" stroke-width="${ring.strokeWidth}" opacity="0.96"/>
      <path d="${SURFACE_COMBATANT_TACTICAL_TICKS}" fill="none" stroke="${accent}" stroke-width="1.4" stroke-linecap="square" opacity="0.9"/>
      ${
        showHeadingLine
          ? `<line x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" stroke="${SURFACE_COMBATANT_TACTICAL_PALETTE.headingLine}" stroke-width="${line.strokeWidth}" stroke-linecap="round"/>`
          : ""
      }
      <path d="${SURFACE_COMBATANT_TACTICAL_HULL}" fill="${SURFACE_COMBATANT_TACTICAL_PALETTE.hull}" mask="url(#${maskId})"/>
      <path d="${SURFACE_COMBATANT_TACTICAL_HULL}" fill="none" stroke="${accent}" stroke-width="1.9" stroke-linejoin="miter"/>
      <path d="${SURFACE_COMBATANT_TACTICAL_BRIDGE_BAR}" fill="none" stroke="${accent}" stroke-width="1.1" stroke-linejoin="miter"/>
    </svg>
  `.trim();
}

/**
 * 화면 상대 침로에 맞는 수상전투함 실루엣.
 * 호위·구축·초계·순양·미분류 군함 공용 (항모·잠수함 제외).
 * 옆모습(E/W) — 주간 함정 이동기·리스트(shipMovements)용으로 남긴다.
 * AIS 지도 표지는 B안 전술 화살표형(`surfaceCombatantTacticalIconSvg`)을 쓴다.
 */
export function surfaceCombatantIconSvg(
  fillColor: string = DEFAULT_FILL,
  size: SurfaceCombatantIconSize = SURFACE_COMBATANT_MARKER_SIZE,
  aspect: SurfaceCombatantAspect = "n",
): string {
  // 이 SVG 는 dangerouslySetInnerHTML 로 주입되고 fillColor 는 DB 유래
  // navyCode 에서 파생된다 → 속성 탈출 방지를 위해 검증한다.
  const safeFill = safeColor(fillColor, DEFAULT_FILL);
  const { width, height } = size;
  const vb = `${SURFACE_COMBATANT_VIEWBOX.width} ${SURFACE_COMBATANT_VIEWBOX.height}`;
  const drawing = SURFACE_COMBATANT_ASPECT_DRAWINGS[aspect];
  const sideProfile = aspect === "e" || aspect === "w";

  const details = drawing.details
    .map((d) =>
      sideProfile
        ? `<path d="${d}" fill="rgba(2,6,23,0.55)" stroke="rgba(255,255,255,0.72)" stroke-width="0.55" stroke-linejoin="round"/>`
        : `<path d="${d}" fill="rgba(15,23,42,0.48)" stroke="rgba(255,255,255,0.55)" stroke-width="0.65" stroke-linejoin="round"/>`,
    )
    .join("");

  const highlights = (drawing.highlights ?? [])
    .map(
      (d) =>
        `<path d="${d}" fill="rgba(248,250,252,0.78)" stroke="rgba(255,255,255,0.4)" stroke-width="0.35" stroke-linejoin="round"/>`,
    )
    .join("");

  const radomes = (drawing.radomes ?? [])
    .map(
      (r) =>
        `<circle cx="${r.cx}" cy="${r.cy}" r="${r.r}" fill="rgba(248,250,252,0.92)" stroke="rgba(15,23,42,0.5)" stroke-width="0.55"/>`,
    )
    .join("");

  const axis =
    !sideProfile && drawing.axis
      ? `<path d="${drawing.axis}" stroke="rgba(250,204,21,0.5)" stroke-width="0.65" stroke-linecap="round" stroke-dasharray="1.5 1.2"/>`
      : "";

  const waves = (drawing.waves ?? [])
    .map(
      (w, i) =>
        `<path d="${w}" fill="none" stroke="rgba(255,255,255,${0.55 - i * 0.12})" stroke-width="${1.15 - i * 0.15}" stroke-linecap="round"/>`,
    )
    .join("");

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      ${waves}
      <path
        d="${drawing.hull}"
        fill="${safeFill}"
        stroke="rgba(255,255,255,0.96)"
        stroke-width="${sideProfile ? 1.05 : 1.15}"
        stroke-linejoin="miter"
        stroke-linecap="square"
      />
      ${axis}
      ${details}
      ${highlights}
      ${radomes}
    </svg>
  `.trim();
}

/** 주간 함정 이동기·리스트 — 옆모습 고정 실루엣 (수면 포함 크롭) */
export function warshipProfileIconSvg(
  fillColor: string = "#ef4444",
  size: SurfaceCombatantIconSize = SURFACE_COMBATANT_PROFILE_SIZE,
  facing: "e" | "w" = "e",
): string {
  const full = surfaceCombatantIconSvg(
    fillColor,
    { width: SURFACE_COMBATANT_VIEWBOX.width, height: SURFACE_COMBATANT_VIEWBOX.height },
    facing,
  );
  // 64² 전체 중 함·웨이크 구간만 보이게 크롭
  return full.replace(
    /viewBox="0 0 64 64"/,
    'viewBox="0 4 64 56"',
  ).replace(
    /width="64" height="64"/,
    `width="${size.width}" height="${size.height}"`,
  );
}

export function surfaceCombatantGlowShadow(): string {
  return `0 1px 2px rgba(0,0,0,0.9), 0 0 3px rgba(239,68,68,0.38)`;
}
