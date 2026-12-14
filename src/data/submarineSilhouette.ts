/**
 * 잠수함 俯視(탑다운) 실루엣 — 매끈한 시가형 선체 · 세일 · 페어워터 플레인 · VLS · 함미 십자타.
 *
 * 예전에는 8방위 옆모습(E/W 등) 아이콘을 방위마다 갈아 끼웠는데, 지도에서 배가
 * 회전할 때 형태가 튀고 28px에서 흑백 톱니로 보였다. 항모·위장선과 같이
 * **탑다운 헐 하나를 침로만큼 회전**시키는 쪽으로 바꾼다.
 *
 * viewBox 64×64, 코 = 위(+Y). 지도에서는 icon-rotate(heading)가 방향을 맡는다.
 */

export type SubmarineIconSize = {
  width: number;
  height: number;
};

export const SUBMARINE_VIEWBOX = { width: 64, height: 64 } as const;

export const SUBMARINE_REFERENCE = {
  description: "SSN/SSBN cigar hull — sail, fairwater planes, VLS, cruciform stern",
  sourceNote: "conflict-view original paths (2026)",
};

/** AIS 마커 — 28~38px 구간에서 쓰는 기본 크기 */
export const SUBMARINE_MARKER_SIZE: SubmarineIconSize = {
  width: 34,
  height: 34,
};

export const SUBMARINE_HULL_FILL = "#1e293b";
export const SUBMARINE_HULL_STROKE = "rgba(226,232,240,0.72)";
export const SUBMARINE_SAIL_FILL = "#0f172a";
export const SUBMARINE_DETAIL_FILL = "#334155";
export const SUBMARINE_DETAIL_STROKE = "rgba(226,232,240,0.34)";

/** 선체 — 매끈한 시가형. 함수 끝은 둥글게 닫힌다. */
const HULL =
  "M32,5C36.4,7.4,38.9,13.6,39,23.6C39.1,32.4,38.6,41.6,36.9,47.8" +
  "C35.3,53.6,33.7,56.8,32,59C30.3,56.8,28.7,53.6,27.1,47.8" +
  "C25.4,41.6,24.9,32.4,25,23.6C25.1,13.6,27.6,7.4,32,5Z";

/** 세일(코닝타워) — 앞은 유선형, 뒤는 각진 페어링 */
const SAIL =
  "M29.2,15.2C29.2,14.1,30.1,13.4,32,13.4C33.9,13.4,34.8,14.1,34.8,15.2" +
  "L34.8,25.2C34.8,26.9,33.8,27.6,32,27.6C30.2,27.6,29.2,26.9,29.2,25.2Z";

/** 우현 페어워터 플레인 (좌현은 빌더가 미러) */
const FAIRWATER_RIGHT =
  "M37.4,22.9L44.1,23.1C44.7,23.1,44.9,23.5,44.9,24.1L44.9,25.4" +
  "C44.9,26,44.7,26.4,44.1,26.4L37.4,26.6Z";

/** 함미 수평타 */
const STERN_PLANE_RIGHT =
  "M36.6,48.9L42.7,49.6C43.3,49.7,43.5,50.1,43.5,50.6L43.5,51.5" +
  "C43.5,52,43.2,52.3,42.6,52.3L36.6,51.7Z";

/** 함미 수직타 (탑다운에서는 가는 띠) */
const RUDDER = "M31.1,44.6L32.9,44.6L32.9,57.4L31.1,57.4Z";

/** 갑판 척추선 */
const SPINE = "M32,8.4L32,56.4";

/** VLS 미사일 해치 6기 — 세일 뒤 2열×3행 */
const VLS_HATCHES: readonly string[] = [
  "M29.5,29.2L31.1,29.2L31.1,30.6L29.5,30.6Z",
  "M32.9,29.2L34.5,29.2L34.5,30.6L32.9,30.6Z",
  "M29.5,32.0L31.1,32.0L31.1,33.4L29.5,33.4Z",
  "M32.9,32.0L34.5,32.0L34.5,33.4L32.9,33.4Z",
  "M29.5,34.8L31.1,34.8L31.1,36.2L29.5,36.2Z",
  "M32.9,34.8L34.5,34.8L34.5,36.2L32.9,36.2Z",
];

/** 프로펠러 허브 */
const PROP_HUB = "M32,56.1m-1.5,0a1.5,1.5 0 1,0 3,0a1.5,1.5 0 1,0 -3,0Z";

export const SUBMARINE_TOP_DOWN = {
  hull: HULL,
  spine: SPINE,
  rudder: RUDDER,
  sail: SAIL,
  fairwaterRight: FAIRWATER_RIGHT,
  sternPlaneRight: STERN_PLANE_RIGHT,
  vlsHatches: VLS_HATCHES,
  propHub: PROP_HUB,
} as const;
