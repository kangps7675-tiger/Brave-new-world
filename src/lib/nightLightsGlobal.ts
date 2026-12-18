/**
 * 전 세계 야경 — 위성 사진 없이 벡터로 직접 깐다.
 *
 * 예전에는 NASA Black Marble 타일을 받아 다시 구웠다. 그 타일은 줌 8(한 칸 약 500m)에서 끝나서
 * 키우면 네모 칸이 깨져 보였다. 이제는 Natural Earth(퍼블릭 도메인)의 도시 면적·고속도로·도시 점을
 * `scripts/build-night-lights-vector.py`로 가볍게 줄여 `public/data/night-lights/`에 두고,
 * 지도 위에서 선과 점과 면으로 칠한다. 벡터라 어디까지 키워도 깨지지 않는다.
 *
 * 지구 전체가 보이는 줌(0~4.5)은 도시 점을 히트맵으로 뭉쳐 NASA 위성 야경처럼 보이게 하고, 점·면·선은 그 뒤에 올라온다.
 *
 * 줌 구간: 이 자료는 지구 전체~줌 10까지 맡고, 줌 7.5부터 바탕지도 타일의 길·건물 불빛
 * (`CITY_GLOW_SPECS`)이 이어받는다. 겹치는 2.5줌 동안 이쪽이 서서히 꺼진다.
 *
 * 한계: Natural Earth의 도시 면적은 MODIS 토지피복에서 온 것이고 도로는 큰 길만 있다. 위성 야경이
 * 보여 주던 시골 불빛, 어업 선단, 가스 불꽃은 없다. 도시와 고속도로가 있는 곳만 밝다.
 * 도로 자료가 드문 지역(일부 아프리카·중앙아시아)은 도시 점과 면적만으로 이어 보인다.
 */

import {
  BLOC_COUNTRY_LAYER_IDS,
  CITY_GLOW_LAYER_IDS,
  NIGHT_LIGHTS_LAYER_ID_PREFIXES,
} from "@/lib/nightSideLayer";
import { NIGHT_FADE_DAY_SIN, NIGHT_FADE_DEEP_SIN } from "@/lib/solarTerminator";

export const NIGHT_LIGHTS_DATA_BASE = "/data/night-lights";

export const NIGHT_LIGHTS_SOURCE_URLS = {
  places: `${NIGHT_LIGHTS_DATA_BASE}/places.json`,
  heat: `${NIGHT_LIGHTS_DATA_BASE}/heat.json`,
  urban: `${NIGHT_LIGHTS_DATA_BASE}/urban.json`,
  roads: `${NIGHT_LIGHTS_DATA_BASE}/roads.json`,
  roadsMinor: `${NIGHT_LIGHTS_DATA_BASE}/roads-minor.json`,
} as const;

export type NightLightsSourceKey = keyof typeof NIGHT_LIGHTS_SOURCE_URLS;

export const NIGHT_LIGHTS_SOURCE_IDS: Record<NightLightsSourceKey, string> = {
  places: "night-lights-places",
  heat: "night-lights-heat",
  urban: "night-lights-urban",
  roads: "night-lights-roads",
  roadsMinor: "night-lights-roads-minor",
};

/** 아래 레이어 표시에 쓰는 출처 문구 */
export const NIGHT_LIGHTS_GLOBAL_ATTRIBUTION = "Natural Earth";
export const NIGHT_LIGHTS_GLOBAL_ATTRIBUTION_URL = "https://www.naturalearthdata.com/";

/** 도시 점의 크기 계수 — 인구가 클수록 크지만 제곱근이라 대도시가 화면을 먹지는 않는다 */
const SIZE_FACTOR: unknown[] = ["+", 0.35, ["sqrt", ["/", ["get", "p"], 8_000_000]]];

/**
 * 밝기 보정 — 자료의 `e`(0~1, 없으면 1)만큼 색의 알파를 줄인다. 전력난이 심한 곳(평양 바깥 북한 등)의
 * 도시 면적·도로가 보통 도시처럼 환하지 않게 하려는 것이다. 값은 `scripts/build-night-lights-vector.py`가 굽는다.
 */
export function lightByE(hex: string): unknown[] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`lightByE: 잘못된 색 ${hex}`);
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  return [
    "interpolate",
    ["linear"],
    ["coalesce", ["get", "e"], 1],
    0,
    `rgba(${r},${g},${b},0)`,
    1,
    `rgba(${r},${g},${b},1)`,
  ];
}

/**
 * NASA Black Marble의 색감: 어두운 곳은 갈색빛 주황, 중간은 호박색, 밝은 도심은 따뜻한 흰색으로 올라간다.
 * 도시 면적은 밝기 비율 `e`에 도시 크기(`a`, km²)를 곱해 «큰 도시일수록 하얗게» 만든다. 400km²에서 크기 가중치가 1이 된다.
 * 값은 화면을 보고 잡은 게 아니라 같은 곡선을 파이썬으로 세계 지도에 그려 NASA 야경 사진과 눈으로 맞춘 시작값이다.
 */
export const NIGHT_URBAN_BRIGHTNESS: unknown[] = [
  "*",
  ["coalesce", ["get", "e"], 1],
  ["+", 0.5, ["*", 0.5, ["min", 1, ["sqrt", ["/", ["coalesce", ["get", "a"], 30], 400]]]]],
];

export function nightRamp(alphaScale = 1): unknown[] {
  const a = (v: number) => Number((v * alphaScale).toFixed(3));
  return [
    "interpolate",
    ["linear"],
    NIGHT_URBAN_BRIGHTNESS,
    0,
    "rgba(110,45,8,0)",
    0.12,
    `rgba(150,62,12,${a(0.5)})`,
    0.35,
    `rgba(236,118,28,${a(0.8)})`,
    0.65,
    `rgba(255,184,86,${a(0.92)})`,
    1,
    `rgba(255,236,196,${a(1)})`,
  ];
}

function scaled(k: number): unknown[] {
  return ["*", SIZE_FACTOR, k];
}

export type NightLightsGlobalSpec = {
  id: string;
  kind: "circle" | "fill" | "line" | "heatmap";
  source: NightLightsSourceKey;
  /** 줌별 세기 비율(0~1). 곱하는 최대값은 `max` */
  stops: readonly (readonly [number, number])[];
  max: number;
  /** 약한 기기·초경량 모드에서도 올리는 레이어 */
  lite?: boolean;
  /** MapLibre 필터 식. 점이 설 자리를 고른다 */
  filter?: unknown;
  /** 색·크기 등 불투명도를 뺀 paint */
  paint: Record<string, unknown>;
};

/**
 * 점은 «점으로 보일 만한 곳»에만 찍는다. 도시 면적이 있는 도시(`u`=1)는 면 번짐과 길 선으로 보이고,
 * 전력난·전쟁으로 어둡게 둔 곳(밝기 비율 `e` 0.2 미만)은 점도 찍지 않는다. 남는 것은 면으로 그릴 모양이 없는 작은 도시와 마을이다.
 */
export const NIGHT_DOT_MIN_LIGHT = 0.2;
export const NIGHT_DOT_FILTER = [
  "all",
  ["!=", ["coalesce", ["get", "u"], 0], 1],
  [">=", ["coalesce", ["get", "e"], 1], NIGHT_DOT_MIN_LIGHT],
] as const;

/** 면적(폴리곤)이 있는 도시의 점 — 멀리서는 점으로 보이다가 줌이 오르면 면에 자리를 넘긴다 */
export const NIGHT_CITY_DOT_FILTER = [
  "all",
  ["==", ["coalesce", ["get", "u"], 0], 1],
  [">=", ["coalesce", ["get", "e"], 1], NIGHT_DOT_MIN_LIGHT],
] as const;

/**
 * 도시 불빛이 지상에서 차지하는 반경(km)을 화면 px로 옮기는 식.
 * 줌 z에서 한 픽셀은 적도에서 40,075,017m / (512 × 2^z)이고, 도시가 몰린 위도 35도에서는 cos(35°)배로 줄어든다.
 * 점 하나는 NASA 격자(0.05도, 약 5km) 한 칸에서 뽑은 것이라 번짐 반경은 7km로 잡았다. 12km일 때 위성 사진보다 알갱이가 커 보였다(시작값). 도시권은 점이 모여서 커 보인다.
 * 멀리서는 도시가 1~3px 점이 되고, 줌이 오르면 지상 크기 그대로 커진다. 반경은 줌 1 오를 때마다 2배다.
 */
export const NIGHT_HEAT_GROUND_RADIUS_KM = 7;
export const NIGHT_HEAT_REF_LAT_DEG = 35;
/** 도시 불빛 반경이 몇 px인가. 렌더 비용 때문에 위로 100px, 아래로 2px(화면 점 하나의 번짐)에서 자른다. */
export function nightHeatRadiusPx(zoom: number): number {
  const mPerPx = (40_075_016.686 / (512 * 2 ** zoom)) * Math.cos((NIGHT_HEAT_REF_LAT_DEG * Math.PI) / 180);
  return Math.min(100, Math.max(2, (NIGHT_HEAT_GROUND_RADIUS_KM * 1000) / mPerPx));
}
/** 같은 식에서 뽑은 스타일 정지점. 지수 보간(밑 2)이 줌마다 2배 커지는 모양을 그대로 따른다. */
export const HEAT_RADIUS_STOPS: readonly number[] = [0, 2, 3, 2, 4, nightHeatRadiusPx(4), 8, nightHeatRadiusPx(8), 10, 100];

export const NIGHT_LIGHTS_GLOBAL_SPECS: readonly NightLightsGlobalSpec[] = [
  {
    // 지구 전체가 보이는 줌의 주인공. 점이 아니라 도시가 모인 곳이 뭉쳐서 빛나고, 도시가 드문 곳은 어둡다.
    // 줌 4.5부터는 아래 점·면·선이 올라오지만 이 층도 곧장 끄지 않는다. 반경을 지도 위 거리로 비슷하게 키우며 줌 8까지 대부분 남기고 줌 11에서 꺼서
    // 도시 점 사이의 빈 곳이 갑자기 어두워지지 않게 한다. 가중치는 불빛 기준 인구(`p`)와 밝기 비율(`e`, NASA 위성 값)이다.
    id: "night-places-heat",
    kind: "heatmap",
    source: "heat",
    stops: [
      [0, 1],
      [4.5, 1],
      [8, 0.75],
      [11, 0],
    ],
    max: 1,
    lite: true,
    paint: {
      // w는 heat.json이 도시 면·도로·작은 도시에서 뽑은 점마다 가진 값(0.1~1)이다. NASA 밝기 e와 도시 크기가 이미 들어 있다.
      "heatmap-weight": ["get", "w"],
      "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 0, 1.0, 4, 1.0, 6, 0.5, 8, 0.35, 10, 0.35],
      "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], ...HEAT_RADIUS_STOPS],
      "heatmap-color": [
        "interpolate",
        ["linear"],
        ["heatmap-density"],
        0,
        "rgba(255,200,120,0)",
        0.04,
        "rgba(160,105,50,0.25)",
        0.2,
        "rgba(240,172,98,0.58)",
        0.5,
        "rgba(255,216,152,0.82)",
        1,
        "rgba(255,246,225,1)",
      ],
    },
  },
  {
    // 면적이 없는 작은 도시·마을의 빛무리. 멀리서 볼 때 점으로 보이고(줌 3~4.5에서 서서히 켜짐), 줌 11~12에서 바탕지도 길·가로등에 자리를 넘긴다.
    id: "night-places-halo",
    kind: "circle",
    source: "places",
    filter: NIGHT_DOT_FILTER,
    stops: [
      [0, 0],
      [3, 0],
      [4.5, 1],
      [11, 1],
      [12, 0],
    ],
    max: 0.6,
    lite: true,
    paint: {
      "circle-color": "#ffa63d",
      "circle-blur": 1,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        3,
        scaled(1.65),
        6.5,
        scaled(3.3),
        9,
        scaled(7.7),
        11,
        scaled(13.2),
      ],
    },
  },
  {
    // 작은 도시·마을 중심의 밝은 알맹이.
    id: "night-places-core",
    kind: "circle",
    source: "places",
    filter: NIGHT_DOT_FILTER,
    stops: [
      [0, 0],
      [3, 0],
      [4.5, 1],
      [11, 1],
      [12, 0],
    ],
    max: 0.9,
    lite: true,
    paint: {
      "circle-color": "#fff0c4",
      "circle-blur": 0.6,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        3,
        scaled(0.28),
        6.5,
        scaled(0.44),
        9,
        scaled(0.99),
        11,
        scaled(1.65),
      ],
    },
  },
  {
    // 면적이 있는 도시도 멀리서는 점이다. 줌 3~4.5에서 켜졌다가 도시 면(줌 4~5.5)과 둘레 빛이 올라오는 동안 줌 5.5~8에서 꺼져 점이 면으로 번져 가듯 이어진다.
    id: "night-city-dots-halo",
    kind: "circle",
    source: "places",
    filter: NIGHT_CITY_DOT_FILTER,
    stops: [
      [0, 0],
      [3, 0],
      [4.5, 1],
      [5.5, 1],
      [8, 0],
    ],
    max: 0.45,
    lite: true,
    paint: {
      "circle-color": "#ffa63d",
      "circle-blur": 1,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        3,
        scaled(1.65),
        6.5,
        scaled(3.3),
        8,
        scaled(5.5),
      ],
    },
  },
  {
    id: "night-city-dots-core",
    kind: "circle",
    source: "places",
    filter: NIGHT_CITY_DOT_FILTER,
    stops: [
      [0, 0],
      [3, 0],
      [4.5, 1],
      [5.5, 1],
      [8, 0],
    ],
    max: 0.7,
    lite: true,
    paint: {
      "circle-color": "#fff0c4",
      "circle-blur": 0.6,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        3,
        scaled(0.28),
        6.5,
        scaled(0.5),
        8,
        scaled(0.77),
      ],
    },
  },
  {
    // 도시 면적을 따라 번지는 둘레 빛. 면이 작은 줌에서는 점 하나로 보이므로 선 폭을 넉넉히 준다.
    id: "night-urban-halo",
    kind: "line",
    source: "urban",
    stops: [
      [3.5, 0],
      [5.5, 1],
      [8, 1],
      [10.5, 0],
    ],
    max: 0.55,
    paint: {
      "line-color": nightRamp(0.9),
      "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 1.2, 6, 4.2, 9, 10],
      "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1.5, 6, 5.5, 9, 14],
    },
  },
  {
    id: "night-urban-fill",
    kind: "fill",
    source: "urban",
    stops: [
      [4, 0],
      [5.5, 1],
      [7.5, 1],
      [10, 0],
    ],
    max: 0.7,
    lite: true,
    paint: {
      "fill-color": nightRamp(),
      "fill-antialias": true,
    },
  },
  {
    id: "night-roads-major",
    kind: "line",
    source: "roads",
    stops: [
      [3.5, 0],
      [5, 1],
      [9, 1],
      [11.5, 0],
    ],
    max: 0.7,
    lite: true,
    paint: {
      "line-color": lightByE("#ffbb55"),
      "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 0.4, 9, 1.6],
      "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 6, 1.5, 9, 3.2],
    },
  },
  {
    id: "night-roads-minor",
    kind: "line",
    source: "roadsMinor",
    stops: [
      [5, 0],
      [6.2, 1],
      [9, 1],
      [11.5, 0],
    ],
    max: 0.6,
    paint: {
      "line-color": lightByE("#ffcf82"),
      "line-blur": ["interpolate", ["linear"], ["zoom"], 5, 0.3, 9, 1.2],
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 8, 1.3, 10, 2.4],
    },
  },
];

/** 기기 등급에 맞는 레이어 목록 */
export function nightLightsGlobalSpecsFor(lite: boolean): readonly NightLightsGlobalSpec[] {
  return lite ? NIGHT_LIGHTS_GLOBAL_SPECS.filter((s) => s.lite) : NIGHT_LIGHTS_GLOBAL_SPECS;
}

/** 등급에 맞는 목록이 실제로 쓰는 소스 키 — 안 쓰는 파일은 받지 않는다 */
export function nightLightsSourceKeysFor(lite: boolean): NightLightsSourceKey[] {
  return [...new Set(nightLightsGlobalSpecsFor(lite).map((s) => s.source))];
}

/** 한 레이어의 불투명도 속성 이름 */
export function nightLightsOpacityProp(spec: NightLightsGlobalSpec): string {
  if (spec.kind === "heatmap") return "heatmap-opacity";
  return spec.kind === "circle" ? "circle-opacity" : spec.kind === "line" ? "line-opacity" : "fill-opacity";
}

/** 태양 직하점(도). `subsolarPoint`가 돌려주는 값과 같다 */
export type NightLightsSun = { lat: number; lon: number };

/**
 * 피처마다 «그 자리가 얼마나 밤인가»(0~1)를 지도 안에서 계산하는 식.
 * 데이터의 `la`·`lo`(도형 중심)로 태양 고도의 sin을 구하고 `nightShadeWeight`와 같은 곡선을 쓴다.
 * 지도 중심 하나로 밤낮을 정하면 지구 전체를 볼 때 낮 쪽 도시에도 불이 들어온다.
 */
export function nightWeightExpression(sun: NightLightsSun): unknown {
  const k = Math.PI / 180;
  const dec = sun.lat * k;
  const sinEl = [
    "+",
    ["*", ["sin", ["*", ["get", "la"], k]], Number(Math.sin(dec).toFixed(5))],
    [
      "*",
      ["*", ["cos", ["*", ["get", "la"], k]], Number(Math.cos(dec).toFixed(5))],
      ["cos", ["*", ["-", ["get", "lo"], Number(sun.lon.toFixed(3))], k]],
    ],
  ];
  const t = ["var", "t"];
  return [
    "let",
    "t",
    ["max", 0, ["min", 1, ["/", ["-", sinEl, NIGHT_FADE_DEEP_SIN], NIGHT_FADE_DAY_SIN - NIGHT_FADE_DEEP_SIN]]],
    ["-", 1, ["*", ["*", t, t], ["-", 3, ["*", 2, t]]]],
  ];
}

/**
 * 줌별 불투명도 식. 태양 위치를 주면 피처마다 밤인 곳만 켜지고, 주지 않으면 전부 꺼진다.
 * 낮 쪽 피처의 불투명도는 0이다.
 */
export function nightLightsGlobalOpacity(spec: NightLightsGlobalSpec, sun?: NightLightsSun | null): unknown {
  if (!sun) {
    return ["interpolate", ["linear"], ["zoom"], ...spec.stops.flatMap(([zoom]) => [zoom, 0])];
  }
  if (spec.kind === "heatmap") {
    // 히트맵 불투명도는 줌만 받는다. 피처 데이터(la·lo)가 든 식을 넣으면 MapLibre가 거부해 0으로 남는다.
    // 밤낮은 `nightLightsHeatWeight`가 가중치로 가린다.
    return [
      "interpolate",
      ["linear"],
      ["zoom"],
      ...spec.stops.flatMap(([zoom, ratio]) => [zoom, Number((spec.max * ratio).toFixed(3))]),
    ];
  }
  const weight = nightWeightExpression(sun);
  const flat = spec.stops.flatMap(([zoom, ratio]) => [zoom, ["*", Number((spec.max * ratio).toFixed(3)), weight]]);
  return ["interpolate", ["linear"], ["zoom"], ...flat];
}

/**
 * 히트맵의 가중치 식. 원래 가중치(인구·밝기)에 «그 자리가 밤인 정도»를 곱한다.
 * 태양 위치가 없으면 원래 가중치 그대로다(불투명도가 0이라 어차피 안 보인다).
 */
export function nightLightsHeatWeight(spec: NightLightsGlobalSpec, sun?: NightLightsSun | null): unknown {
  const base = spec.paint?.["heatmap-weight"];
  if (!base || !sun) return base;
  return ["*", base, nightWeightExpression(sun)];
}

/** 지도에서 레이어 순서를 읽고 옮기는 데 필요한 최소 표면 */
export type NightLightsOrderMap = {
  getStyle: () => { layers?: { id: string }[] } | undefined;
  getLayer: (id: string) => unknown;
  moveLayer: (id: string, beforeId?: string) => void;
};

/**
 * 도시 불빛은 은은한 진영 면 위에 얹혀야 진영 빛깔에 눌리지 않는다. React가 진영 면을 불빛보다 늦게 붙이므로
 * 불빛 레이어가 마지막 진영 면보다 아래에 있으면 그 바로 위(다음 레이어 앞)로 옮긴다. 이미 위에 있으면 건드리지 않는다.
 * 옮긴 레이어 수를 돌려준다.
 */
export function placeNightLightsAboveBlocs(map: NightLightsOrderMap): number {
  try {
    const layers = map.getStyle()?.layers ?? [];
    let lastBloc = -1;
    for (let i = 0; i < layers.length; i += 1) {
      if (BLOC_COUNTRY_LAYER_IDS.includes(layers[i].id)) lastBloc = i;
    }
    if (lastBloc < 0) return 0;
    const mine = NIGHT_LIGHTS_GLOBAL_SPECS.map((s) => s.id).filter((id) => map.getLayer(id));
    const belowBloc = mine.some((id) => layers.findIndex((l) => l.id === id) < lastBloc);
    if (!belowBloc) return 0;
    const anchor = layers[lastBloc + 1]?.id;
    for (const id of mine) map.moveLayer(id, anchor);
    return mine.length;
  } catch {
    return 0;
  }
}

/**
 * 시가지 길·가로등 불빛(`CITY_GLOW_SPECS`)을 전 세계 야경 레이어 위로 올린다.
 *
 * 전 세계 야경의 도시 면적(`night-urban-fill`·`night-urban-halo`)은 Natural Earth의 큰 덩어리여서
 * 줌 8~10에서 그 아래 길 선을 갈색 안개로 덮는다(2026-12-17: 확대했는데 점과 면만 보이고 길 선이
 * 묻혔다는 지적). 둘은 줌 10~12에서 꺼지므로 위로 올려도 그 구간에서 같이 보이고, 그 위에서 길 그물이
 * 또렷하게 읽힌다. 이미 위에 있으면 건드리지 않는다(드래그 중 레이어 이동이 반복되지 않게).
 * 옮긴 레이어 수를 돌려준다.
 */
export function placeCityGlowAboveNightLights(map: NightLightsOrderMap): number {
  try {
    const layers = map.getStyle()?.layers ?? [];
    let lastGlobal = -1;
    for (let i = 0; i < layers.length; i += 1) {
      if (NIGHT_LIGHTS_LAYER_ID_PREFIXES.some((prefix) => layers[i].id.startsWith(prefix))) lastGlobal = i;
    }
    if (lastGlobal < 0) return 0;
    const mine = CITY_GLOW_LAYER_IDS.filter((id) => map.getLayer(id));
    const below = mine.some((id) => layers.findIndex((l) => l.id === id) < lastGlobal);
    if (!below) return 0;
    // 위에 있는 레이어 자리 바로 앞에 두면 순서를 지키며 한군데로 모인다
    const anchor = layers[lastGlobal + 1]?.id;
    for (const id of mine) map.moveLayer(id, anchor);
    return mine.length;
  } catch {
    return 0;
  }
}
