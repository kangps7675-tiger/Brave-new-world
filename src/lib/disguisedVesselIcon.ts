/**
 * 위장·다크플리트 선박 — 俯視(top-down) 상선·탱커 헐.
 *
 * 왜 옆모습이 아닌가: 위장선은 군함이 아니라 선명·선종을 바꿔 단 상선·탱커다.
 * 군함과 같은 옆모습(E/W) 실루엣을 쓰면 군함처럼 보이고, 카메라를 돌릴 때만
 * 좌우가 뒤집혀 침로를 읽을 수 없다. 상선과 같은 俯視 헐을 침로만큼 돌리는 쪽이
 * "이 배가 어디로 가는가"를 그대로 보여준다.
 *
 * 색: 헐은 어두운 스텔스 톤(#1e293b), 테두리는 경고 주황(#f59e0b).
 * 어두운 바다에서는 주황 테두리가, 밝은 바탕에서는 어두운 헐이 형태를 만든다.
 * (예전 #c45c5c 벽돌색 옆모습은 밝은 바탕에서 흐리고 어두운 바다에서 뭉갰다)
 *
 * viewBox는 32×32, 뱃머리가 위(+Y). symbol 레이어에서는 `icon-rotate`가,
 * DOM 배지에서는 Marker 회전이 방향을 담당하므로 아이콘 자체는 항상 북쪽 고정이다.
 */

export const DISGUISED_HULL_FILL = "#1e293b";
export const DISGUISED_DECKHOUSE_FILL = "#475569";
export const DISGUISED_WARNING_STROKE = "#f59e0b";

/** 마커 기본 크기(px) — 일반 상선 22px보다 한 단계 큰 경고 대상 */
export const DISGUISED_ICON_SIZE = { width: 30, height: 30 } as const;

/** 선수 끝 → 어깨 → 평행 동체 → 평평한 함미 */
export const DISGUISED_HULL_PATH =
  "M16 1.2 L21.2 6.6 L25 12.3 L25 25.3 L21.5 29.9 L10.5 29.9 L7 25.3 L7 12.3 L10.8 6.6 Z";

/** 함미 쪽 함교·거주구 — 상선의 실루엣을 만드는 블록 */
export const DISGUISED_DECKHOUSE_PATH =
  "M12 19.2 L20 19.2 L20 25 L12 25 Z";

export function disguisedVesselIconSvg(size: number = DISGUISED_ICON_SIZE.width): string {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="${DISGUISED_HULL_PATH}"
        fill="${DISGUISED_HULL_FILL}"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="1.55"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <path
        d="${DISGUISED_DECKHOUSE_PATH}"
        fill="${DISGUISED_DECKHOUSE_FILL}"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="0.55"
        stroke-opacity="0.7"
        stroke-linejoin="round"
      />
      <path
        d="M9.6 11.2 L22.4 11.2 M9.4 15 L22.6 15"
        fill="none"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="0.6"
        stroke-opacity="0.38"
        stroke-linecap="round"
      />
      <path
        d="M16 6.6 L16 18.8"
        fill="none"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="0.9"
        stroke-opacity="0.5"
        stroke-dasharray="1.7 1.9"
        stroke-linecap="round"
      />
    </svg>
  `.trim();
}
