/**
 * 위장·다크플리트 선박 마커. 일반 상선(파란 오각형)과 한눈에 갈리는 경고 아이콘이다.
 *
 * 22~30px에서는 컨테이너 칸이나 함교 같은 디테일이 읽히지 않는다. 그래서 실물 묘사 대신
 * 색과 표식으로 «위험한 배»가 먼저 읽히게 했다: 붉은 헐에 밝은 테두리, 헐 안의 흰 느낌표,
 * 헐 뒤에 깔린 붉은 경고 후광. 헐은 일반 상선과 같은 俯視 외형이라 침로 회전은
 * 그대로 `icon-rotate`가 맡는다(뱃머리가 위).
 *
 * 무엇이 위장인지(무기고 개조, 선명 위조 등)는 아이콘이 단정하지 않고 카드의 근거 문구가 말한다.
 *
 * viewBox는 32×32, 뱃머리가 위(+Y).
 */

export const DISGUISED_HULL_FILL = "#dc2626";
export const DISGUISED_WARNING_STROKE = "#fff1f2";
export const DISGUISED_HALO_FILL = "#ef4444";

/** 마커 기본 크기(px) — 일반 상선 22px보다 한 단계 크다 */
export const DISGUISED_ICON_SIZE = { width: 34, height: 34 } as const;

/** 뾰족한 선수 → 평행 동체 → 둥글린 선미 */
export const DISGUISED_HULL_PATH =
  "M16 3 C18.2 6 21 10 21 14 L21 26 Q21 29 18.2 29 L13.8 29 Q11 29 11 26 L11 14 C11 10 13.8 6 16 3 Z";

/** 느낌표: 막대 + 점 */
export const DISGUISED_MARK_BAR = { x: 14.9, y: 11.2, width: 2.2, height: 8, rx: 1.1 } as const;
export const DISGUISED_MARK_DOT = { cx: 16, cy: 23, r: 1.35 } as const;

function markSvgParts(): string {
  const b = DISGUISED_MARK_BAR;
  const d = DISGUISED_MARK_DOT;
  return `<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="${b.rx}" fill="#ffffff"/>
      <circle cx="${d.cx}" cy="${d.cy}" r="${d.r}" fill="#ffffff"/>`;
}

/**
 * 지도 심볼 레이어용 헐. 느낌표는 뺀다: 헐은 침로대로 돌지만 느낌표는 뒤집히면 안 되므로
 * {@link disguisedVesselMarkSvg}를 회전 없는 레이어에 따로 올린다.
 */
export function disguisedVesselHullSvg(size: number = DISGUISED_ICON_SIZE.width): string {
  return disguisedVesselIconSvg(size, { mark: false });
}

/** 느낌표만 담은 같은 크기 이미지. 가운데 정렬이라 헐 위에 그대로 겹친다. */
export function disguisedVesselMarkSvg(size: number = DISGUISED_ICON_SIZE.width): string {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      ${markSvgParts()}
    </svg>
  `.trim();
}

export function disguisedVesselIconSvg(
  size: number = DISGUISED_ICON_SIZE.width,
  opts: { mark?: boolean } = {},
): string {
  const mark = opts.mark ?? true;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="${DISGUISED_HALO_FILL}" fill-opacity="0.3"/>
      <circle cx="16" cy="16" r="14.2" fill="none" stroke="${DISGUISED_HALO_FILL}" stroke-opacity="0.85" stroke-width="1"/>
      <path
        d="${DISGUISED_HULL_PATH}"
        fill="${DISGUISED_HULL_FILL}"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="1.4"
        stroke-linejoin="round"
      />
      ${mark ? markSvgParts() : ""}
    </svg>
  `.trim();
}
