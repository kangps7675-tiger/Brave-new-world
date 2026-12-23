/**
 * 잠수함 옆모습 실루엣 v2 — 오하이오·보레이급 날렵한 측면(OPTION B).
 *
 * 2026-12-22 강필성 님 확정. 예전 탑다운(통통한 헐 + 넓은 페어워터 플레인) 대신
 * `render_sub_v2.py`의 `draw_predator_sub_side` 좌표를 그대로 정밀 벡터 SVG로 옮겼다.
 * 코가 오른쪽(+X), 함수가 왼쪽이다. viewBox 100×26 (약 13:1 선체 비율).
 *
 * 3대 핵잠 국가 다크 팔레트:
 *  - 미국(US): 스틸 블루  #1d3f5e fill / #4e83b3 stroke
 *  - 중국(CN): 칠흑 블랙  #09090b fill / #64748b stroke
 *  - 러시아(RU): 다크 버건디 #6b111c fill / #b53342 stroke
 */

export type SubmarineIconSize = {
  width: number;
  height: number;
};

export type SubmarineNation = "US" | "CN" | "RU";

export type SubmarinePalette = {
  fill: string;
  stroke: string;
  /** 세일·미사일 등·꼬리날개·펌프제트 — 선체보다 어두운 바탕 */
  sailFill: string;
  /** 트래틀백·수선 강조선 */
  accent: string;
};

export const SUBMARINE_VIEWBOX = { width: 100, height: 26 } as const;

export const SUBMARINE_REFERENCE = {
  description: "Ohio / Borei-class side profile v2 — sleek 13:1 hull, swept sail, turtleback, tail fin, pump-jet",
  sourceNote: "CrossCheckGlobe original paths (OPTION B · 2026-12-22 confirmed)",
} as const;

/**
 * AIS 잠수함 마커 기본 크기 — 가로세로 비율을 viewBox(100:26)와 맞춘다.
 * 예전 34×34 정사각형과 달리 옆모습은 가로로 길다.
 */
export const SUBMARINE_MARKER_SIZE: SubmarineIconSize = {
  width: 65,
  height: 17,
};

/** 기존 AIS 잠수함 마커(국적 미상)의 중립 잉크 팔레트 — 예전 색 계열 유지 */
export const SUBMARINE_DEFAULT_PALETTE: SubmarinePalette = {
  fill: "#1e293b",
  stroke: "rgba(226,232,240,0.78)",
  sailFill: "#0f172a",
  accent: "rgba(148,163,184,0.42)",
};

/** 3대 핵잠 국가 다크 팔레트 — 강필성 님 확정(2026-12-22) */
export const SUBMARINE_NATION_PALETTES: Record<SubmarineNation, SubmarinePalette> = {
  US: {
    fill: "#1d3f5e",
    stroke: "#4e83b3",
    sailFill: "#0b1d2d",
    accent: "rgba(148,184,220,0.46)",
  },
  CN: {
    fill: "#09090b",
    stroke: "#64748b",
    sailFill: "#030304",
    accent: "rgba(148,163,184,0.4)",
  },
  RU: {
    fill: "#6b111c",
    stroke: "#b53342",
    sailFill: "#2c060b",
    accent: "rgba(217,120,132,0.46)",
  },
};

/* 하위 호환 색 상수 — AIS 쪽 코드가 직접 참조한다 */
export const SUBMARINE_HULL_FILL = SUBMARINE_DEFAULT_PALETTE.fill;
export const SUBMARINE_HULL_STROKE = SUBMARINE_DEFAULT_PALETTE.stroke;
export const SUBMARINE_SAIL_FILL = SUBMARINE_DEFAULT_PALETTE.sailFill;
export const SUBMARINE_DETAIL_FILL = "#334155";
export const SUBMARINE_DETAIL_STROKE = "rgba(226,232,240,0.34)";

/**
 * 선체 — 함수(왼쪽 x=2)에서 코(오른쪽 x=98.5)까지 매끈한 유선형.
 * 위 모서리 y=13.6, 아래 모서리 y=21 → 두께 7.4, 길이 96.5 (약 13:1).
 */
const HULL =
  "M2,16.6" +
  "C4.2,15.6,6.4,14.8,9.2,14.2" +
  "C12.8,13.75,17.5,13.6,22,13.6" +
  "L84,13.6" +
  "C88,13.6,92,13.8,94.6,14.05" +
  "C96.3,14.25,97.7,15.2,98.45,16.5" +
  "C98.8,17.2,98.7,18,98.1,18.75" +
  "C97.4,19.55,96,20.2,94.2,20.6" +
  "C92.8,20.9,91,21,89,21" +
  "L16,21" +
  "C12.5,21,9.4,20.55,7,19.8" +
  "C5.2,19.25,3.3,18.4,2,17.6" +
  "C1.7,17.3,1.7,16.9,2,16.6Z";

/** 후방 트래틀백(미사일 등) — 선체 위 가장자리 앞에 놓인 옅은 곡선 */
const TURTLEBACK = "M28,13.3C36,12.95,52,12.95,60,13.3";

/** 날렵한 세일 — 앞쪽은 앞으로 쓸어내린 곡선, 뒤쪽은 각지게 */
const SAIL =
  "M63,13.6" +
  "C63.6,11.6,64.2,9.4,64.7,8.2" +
  "L73.2,8.2" +
  "C74.1,10,75.3,11.9,76.4,13.6Z";

/** 잠망경·마스트 가는 선 */
const MAST = "M69.2,8.2L69.2,5.4";

/** 함수 쪽 키 큰 꼬리날개 */
const TAIL_FIN = "M4.5,15.8C5.4,13.6,6.4,11.4,7.2,9.8L10.5,9.8C11.5,11.2,12.5,12.7,13.5,14Z";

/** 펌프제트 추진기 덮개 */
const PUMP_JET = "M1.2,15.6L3.2,15.6L3.2,18.8L1.2,18.8Z";

/** 수선 강조선 — 선체 가운데 옅게 지나는 선 */
const WATERLINE = "M12,17.3L92,17.3";

export const SUBMARINE_SIDE_PROFILE = {
  hull: HULL,
  turtleback: TURTLEBACK,
  sail: SAIL,
  mast: MAST,
  tailFin: TAIL_FIN,
  pumpJet: PUMP_JET,
  waterline: WATERLINE,
} as const;

/** 예전 이름 별칭 — 옛 import가 남아 있어도 같은 측면 실루엣을 가리킨다 */
export const SUBMARINE_TOP_DOWN = SUBMARINE_SIDE_PROFILE;
