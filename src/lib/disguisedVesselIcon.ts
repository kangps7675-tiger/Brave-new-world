/**
 * 위장·다크플리트 선박 — 俯視(top-down) 컨테이너 피더선.
 *
 * 왜 옆모습이 아닌가: 위장선은 군함이 아니라 선명·선종을 바꿔 단 상선이다.
 * 군함 옆모습(E/W) 실루엣을 쓰면 군함처럼 보이고, 카메라를 돌릴 때만 좌우가 뒤집혀
 * 침로를 읽을 수 없다. 상선과 같은 俯視 헐을 침로만큼 돌려야 "어디로 가는가"가 읽힌다.
 *
 * 실제 배의 비율로 그렸다: 길이 대 폭이 3.6 대 1 안팎이다(컨테이너 피더선은 5~6 대 1이지만
 * 22~30px 마커에서 사라지지 않게 폭을 조금 넓혔다). 뾰족하게 갈라지는 선수, 평행 동체,
 * 둥글린 선미, 선수 갑판의 앵커 윈치, 컨테이너(색이 조금씩 다른 18칸, 6줄×3열),
 * 선미 쪽 거주구(양옆으로 튀어나온 함교 윙)와 굴뚝. 일반 상선 마커(코가 뾰족한 오각형)와
 * 같은 자리·같은 침로 회전 규칙을 쓴다.
 *
 * 위장의 표시: 컨테이너 사이에 섞인 발사 셀(무기고 개조선 ZHONG DA 79류)은 위에서 보면
 * 보통 컨테이너와 똑같다. 그래서 가운데 열 두 칸에만 가는 주황 테두리를 둘러 «눈에 띄지 않게
 * 섞여 있다»는 뜻만 남겼다. 탱커형 다크플리트에도 같은 아이콘을 쓰므로 «이 칸이 무기»라는
 * 단정은 아이콘이 아니라 카드의 근거 문구가 맡는다.
 *
 * 색: 헐은 어두운 스텔스 톤(#1e293b), 테두리는 경고 주황(#f59e0b).
 *
 * viewBox는 32×32, 뱃머리가 위(+Y). symbol 레이어에서는 `icon-rotate`가,
 * DOM 배지에서는 Marker 회전이 방향을 담당하므로 아이콘 자체는 항상 북쪽 고정이다.
 */

export const DISGUISED_HULL_FILL = "#1e293b";
export const DISGUISED_DECKHOUSE_FILL = "#475569";
export const DISGUISED_WARNING_STROKE = "#f59e0b";

/** 마커 기본 크기(px) — 일반 상선 22px보다 한 단계 큰 경고 대상 */
export const DISGUISED_ICON_SIZE = { width: 30, height: 30 } as const;

/** 뾰족한 선수 → 평행 동체 → 둥글린 선미 */
export const DISGUISED_HULL_PATH =
  "M16 1 C17.9 3.8 20.2 8.2 20.2 13 L20.2 28.4 Q20.2 31 17.6 31 L14.4 31 Q11.8 31 11.8 28.4 L11.8 13 C11.8 8.2 14.1 3.8 16 1 Z";

/** 함교·거주구 본체 */
export const DISGUISED_DECKHOUSE_PATH = "M13 22 L19 22 L19 25.8 L13 25.8 Z";

/** 함교 윙 — 거주구 양옆으로 튀어나온 부분 */
const BRIDGE_WING_PATH = "M12.2 22.4 L19.8 22.4 L19.8 23.6 L12.2 23.6 Z";

const BAY_COLUMNS = [12.4, 14.9, 17.4] as const;
const BAY_ROWS = [9.2, 11.15, 13.1, 15.05, 17, 18.95] as const;
const BAY_W = 2.2;
const BAY_H = 1.7;
/** 컨테이너 색 — 한 가지 회색이 아니라 조금씩 다른 세 톤 */
const BAY_TONES = ["#475569", "#52627a", "#3f4d63"] as const;
/** 위장 발사 셀 — 가운데 열의 두 칸 */
const HIDDEN_CELLS: readonly (readonly [number, number])[] = [
  [BAY_COLUMNS[1], BAY_ROWS[2]],
  [BAY_COLUMNS[1], BAY_ROWS[3]],
];

function cellPath(x: number, y: number, inset = 0): string {
  const w = BAY_W - 2 * inset;
  const h = BAY_H - 2 * inset;
  return `M${x + inset} ${y + inset} h${w} v${h} h-${w} Z`;
}

function containerBays(): string {
  return BAY_TONES.map((tone, toneIndex) => {
    const cells: string[] = [];
    BAY_COLUMNS.forEach((x, col) => {
      BAY_ROWS.forEach((y, row) => {
        if ((col * 2 + row) % BAY_TONES.length !== toneIndex) return;
        cells.push(cellPath(x, y));
      });
    });
    return `<path d="${cells.join(" ")}" fill="${tone}"/>`;
  }).join("");
}

function hiddenCells(): string {
  return HIDDEN_CELLS.map(([x, y]) => cellPath(x, y, 0.2)).join(" ");
}

export function disguisedVesselIconSvg(size: number = DISGUISED_ICON_SIZE.width): string {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="${DISGUISED_HULL_PATH}"
        fill="${DISGUISED_HULL_FILL}"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="1.1"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      ${containerBays()}
      <path
        d="${hiddenCells()}"
        fill="none"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="0.45"
        stroke-linejoin="miter"
      />
      <path d="${BRIDGE_WING_PATH}" fill="${DISGUISED_DECKHOUSE_FILL}"/>
      <path
        d="${DISGUISED_DECKHOUSE_PATH}"
        fill="${DISGUISED_DECKHOUSE_FILL}"
        stroke="${DISGUISED_WARNING_STROKE}"
        stroke-width="0.4"
        stroke-opacity="0.6"
        stroke-linejoin="round"
      />
      <rect x="14.7" y="5.8" width="2.6" height="1.1" rx="0.4" fill="${DISGUISED_DECKHOUSE_FILL}"/>
      <rect x="14.6" y="26.5" width="2.8" height="2.3" rx="0.8" fill="#334155"/>
      <rect x="14.6" y="26.9" width="2.8" height="0.6" fill="${DISGUISED_WARNING_STROKE}" fill-opacity="0.85"/>
    </svg>
  `.trim();
}
