/**
 * 위장·다크플리트 선박 — 俯視(top-down) 컨테이너 피더형 상선 헐.
 *
 * 왜 옆모습이 아닌가: 위장선은 군함이 아니라 선명·선종을 바꿔 단 상선이다.
 * 군함 옆모습(E/W) 실루엣을 쓰면 군함처럼 보이고, 카메라를 돌릴 때만 좌우가 뒤집혀
 * 침로를 읽을 수 없다. 상선과 같은 俯視 헐을 침로만큼 돌려야 "어디로 가는가"가 읽힌다.
 *
 * 무엇을 그렸나: 일반 상선 마커(코가 뾰족한 오각형)와 같은 자리·같은 방향 규칙을 쓰되,
 * 겉모습은 실제 컨테이너선이다. 둥근 선수, 평행 동체, 평평한 선미, 선수 쪽 갑판에
 * 컨테이너 베이 5줄×3열, 선미 거주구와 굴뚝. 위장의 핵심은 컨테이너 사이에 섞인
 * 발사 셀이라 가운데 열 세 칸만 주황 테두리로 눌러 찍었다(무기고 개조선 ZHONG DA 79류).
 * 탱커형 다크플리트에도 같은 아이콘을 쓰므로 «이 칸이 무기»라는 단정은 아이콘이 아니라
 * 카드의 근거 문구가 맡는다.
 *
 * 색: 헐은 어두운 스텔스 톤(#1e293b), 테두리는 경고 주황(#f59e0b).
 * 어두운 바다에서는 주황 테두리가, 밝은 바탕에서는 어두운 헐이 형태를 만든다.
 *
 * viewBox는 32×32, 뱃머리가 위(+Y). symbol 레이어에서는 `icon-rotate`가,
 * DOM 배지에서는 Marker 회전이 방향을 담당하므로 아이콘 자체는 항상 북쪽 고정이다.
 */

export const DISGUISED_HULL_FILL = "#1e293b";
export const DISGUISED_DECKHOUSE_FILL = "#475569";
export const DISGUISED_WARNING_STROKE = "#f59e0b";

/** 마커 기본 크기(px) — 일반 상선 22px보다 한 단계 큰 경고 대상 */
export const DISGUISED_ICON_SIZE = { width: 30, height: 30 } as const;

/** 둥근 선수 → 평행 동체 → 평평한 선미 (일반 상선 마커와 같은 폭·길이) */
export const DISGUISED_HULL_PATH =
  "M16 1.2 C17.5 3.4 20.5 7.6 22.4 12.2 L22.6 26.6 L21.2 30.2 L10.8 30.2 L9.4 26.6 L9.6 12.2 C11.5 7.6 14.5 3.4 16 1.2 Z";

/** 선미 거주구·함교 */
export const DISGUISED_DECKHOUSE_PATH = "M12 24.8 L20 24.8 L20 28.8 L12 28.8 Z";

const BAY_COLUMNS = [10.7, 14.35, 18] as const;
const BAY_ROWS = [12.2, 14.6, 17, 19.4, 21.8] as const;
const BAY_W = 3.3;
const BAY_H = 2;
/** 위장 발사 셀 — 가운데 열의 가운데 세 줄 */
const HIDDEN_CELL_ROWS = [14.6, 17, 19.4] as const;

function containerBayPaths(): string {
  const cells: string[] = [];
  for (const x of BAY_COLUMNS) {
    for (const y of BAY_ROWS) {
      const hidden = x === BAY_COLUMNS[1] && (HIDDEN_CELL_ROWS as readonly number[]).includes(y);
      if (hidden) continue;
      cells.push(`M${x} ${y} h${BAY_W} v${BAY_H} h-${BAY_W} Z`);
    }
  }
  return cells.join(" ");
}

function hiddenCellPaths(): string {
  const inset = 0.3;
  return HIDDEN_CELL_ROWS.map(
    (y) =>
      `M${BAY_COLUMNS[1] + inset} ${y + inset} h${BAY_W - 2 * inset} v${BAY_H - 2 * inset} h-${BAY_W - 2 * inset} Z`,
  ).join(" ");
}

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
        d="${containerBayPaths()}"
        fill="${DISGUISED_DECKHOUSE_FILL}"
        stroke="none"
        opacity="0.9"
      />
      <path
        d="${hiddenCellPaths()}"
        fill="${DISGUISED_DECKHOUSE_FILL}"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="0.6"
        stroke-linejoin="miter"
      />
      <path
        d="${DISGUISED_DECKHOUSE_PATH}"
        fill="${DISGUISED_DECKHOUSE_FILL}"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="0.55"
        stroke-opacity="0.7"
        stroke-linejoin="round"
      />
      <circle cx="16" cy="26.8" r="1.05" fill="${DISGUISED_HULL_FILL}" stroke="${DISGUISED_WARNING_STROKE}" stroke-width="0.5" stroke-opacity="0.8"/>
      <path
        d="M16 4.8 L16 10"
        fill="none"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="0.9"
        stroke-opacity="0.5"
        stroke-dasharray="1.2 1.1"
        stroke-linecap="round"
      />
    </svg>
  `.trim();
}
