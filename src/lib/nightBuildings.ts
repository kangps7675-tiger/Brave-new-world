import type { BasemapMode } from "@/lib/basemapMode";

/**
 * 밤의 3D 건물 색. 낮 지도의 회청색 건물이 야경 위에 그대로 올라오면 불빛을 덮으므로,
 * 밤의 정도(0 낮 ~ 1 한밤)만큼 어두운 남색과 따뜻한 불빛 색으로 섞는다.
 * 건물마다 `id`로 여덟 가지 중 하나를 골라 어떤 건물은 불이 켜져 있고 어떤 건물은 꺼져 있게 한다.
 * 숫자는 화면을 보고 잡은 값이 아니라 시작값이다.
 */
export const DAY_BUILDING_COLOR: Record<BasemapMode, string> = {
  intel: "#6f7d95",
  terrain: "#c4b8a8",
};

/** 한밤의 건물 색 여덟 가지: 꺼진 건물이 더 많고 켜진 건물은 주황·따뜻한 흰색·차가운 흰색으로 갈린다 */
export const NIGHT_BUILDING_COLORS = [
  "#0b1120",
  "#0d1322",
  "#101728",
  "#0c1220",
  "#5a3d1c",
  "#7a5a2c",
  "#8a8068",
  "#50607a",
] as const;

function rgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`nightBuildings: 잘못된 색 ${hex}`);
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

/** 두 색을 t(0~1)만큼 섞는다. */
export function mixHex(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = rgb(a);
  const [br, bg, bb] = rgb(b);
  const h = (x: number) => Math.round(x).toString(16).padStart(2, "0");
  return `#${h(ar + (br - ar) * k)}${h(ag + (bg - ag) * k)}${h(ab + (bb - ab) * k)}`;
}

/** fill-extrusion-color 식. 낮(weight 0)이면 낮 색 한 가지, 밤이면 건물마다 갈린다. */
export function nightBuildingColor(mode: BasemapMode, nightWeight: number): unknown {
  const w = Math.max(0, Math.min(1, nightWeight));
  const day = DAY_BUILDING_COLOR[mode];
  if (w <= 0.001) return day;
  const mixed = NIGHT_BUILDING_COLORS.map((c) => mixHex(day, c, w));
  return [
    "match",
    ["%", ["round", ["coalesce", ["id"], 0]], 8],
    0, mixed[0],
    1, mixed[1],
    2, mixed[2],
    3, mixed[3],
    4, mixed[4],
    5, mixed[5],
    6, mixed[6],
    mixed[7],
  ];
}
