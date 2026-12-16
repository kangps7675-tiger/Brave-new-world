/**
 * 밤의 지구 — 실시간 낮/밤 경계 음영과 NASA VIIRS 야경 도시 불빛.
 *
 * ── 무엇을 그리나 ────────────────────────────────────────────────
 * ① `night-side-shade` — 태양 고도로 계산한 밤 반구 음영. 경계가 아니라 넓게 번지는
 *    그라디언트다(태양 고도 +1.7° → −11°). 깊은 밤은 짙은 남색(알파 0.94)으로 지형을
 *    눌러 버리고, 경계 쪽으로 갈수록 따뜻한 호박색 안개가 옅게 남는다. 지구본 위에서
 *    경계가 칼로 자른 띠로 보이지 않게 하려는 것이고, 극점을 감싸는 링을 그리고 있지
 *    않으므로 그린란드·남극이 대낮 색으로 남는 감김 사고도 없다.
 * ② `night-city-lights` — NASA GIBS `VIIRS_Black_Marble` 타일을 받아 브라우저 안에서
 *    다시 굽는다. 검은 배경은 투명으로, 도시·도로·강줄기의 불빛은 호박금색 네온
 *    거미줄로. 낮 쪽은 태양 고도로 지운다.
 *
 * ③ 낮 쪽 햇빛 — ①과 같은 타일에 같은 태양 고도 값으로 칠한다. 태양이 높은 곳이 환하게
 *    밝고 경계 쪽은 호박빛이 옅게 낀다. 알파는 16~30%이고 이 타일은 핀과 글자 아래에 깔린다.
 *    밤 음영과 한 장이라 낮/밤 경계가 어긋날 수 없다.
 *
 * ── 왜 타일을 다시 굽나 ──────────────────────────────────────────
 * Black Marble 타일은 불투명하다. 그대로 얹으면 밤낮 할 것 없이 지구본이 검은 판으로
 * 덮인다. 게다가 "불빛 없는 육지"가 타일마다 다른 회색으로 채워져 있어(독일 30~46,
 * 그린란드 빙상 81) 고정 임계값으로는 어느 한쪽이 반드시 안개처럼 뜬다. 그래서 픽셀마다
 * **주변 밝기(반경 10px 블러)를 빼서** 배경을 0으로 만들고, 남은 대비만 불빛으로 쓴다.
 * 빙상처럼 고른 면은 통째로 투명해지고, 도시 불빛만 남는다.
 *
 * ── 갱신 ────────────────────────────────────────────────────────
 * 태양 위치는 1분에 0.25° 움직인다. 타일 URL에 태양 위치를 0.5° 단위로 박아 두고,
 * 그 값이 바뀔 때만 소스를 갈아 끼운다(2분에 한 번). 경계 페이드 폭이 12°라 0.5°
 * 점프는 보이지 않는다. 카메라 이동과는 무관하게 도는 타이머라 드래그·줌 중 재렌더는 없다.
 */

import {
  NIGHT_FADE_DAY_SIN,
  nightWeightsFromSines,
  sinElevationForTile,
  type SubsolarPoint,
} from "@/lib/solarTerminator";

/** MapLibre 커스텀 프로토콜 — 밤 음영과 야경 타일 */
export const NIGHT_SHADE_PROTOCOL = "nightshade";
export const NIGHT_LIGHTS_PROTOCOL = "nightlights";

export const NIGHT_SHADE_SOURCE_ID = "night-side-shade-source";
export const NIGHT_SHADE_LAYER_ID = "night-side-shade";
export const NIGHT_LIGHTS_SOURCE_ID = "night-city-lights-source";
export const NIGHT_LIGHTS_LAYER_ID = "night-city-lights";

/**
 * 진영 면 레이어 — 야경 불빛은 이 묶음 위에 올라가야 은은한 진영 빛깔에 가리지 않는다.
 * MapGlobeView가 그리는 순서(축 위성국 → 축 허브 → 동맹 → 지경학)의 면·경계 쌍이다.
 */
export const BLOC_COUNTRY_LAYER_IDS: readonly string[] = [
  "axis-satellite-countries-fill",
  "axis-satellite-countries-outline",
  "axis-hub-countries-fill",
  "axis-hub-countries-outline",
  "allied-bloc-countries-fill",
  "allied-bloc-countries-outline",
  "geoecon-bloc-countries-fill",
  "geoecon-bloc-countries-outline",
];
const BLOC_COUNTRY_LAYER_ID_SET = new Set(BLOC_COUNTRY_LAYER_IDS);

/** 타일 한 장의 픽셀 크기 — GIBS Level8 행렬과 같은 256 */
export const NIGHT_TILE_PX = 256;
/** 음영은 매끄러운 스칼라 장이라 줌 5 위로는 타일을 더 받을 이유가 없다 */
export const NIGHT_SHADE_MAX_ZOOM = 5;
/** Black Marble 자료 자체가 Level8까지다 */
export const NIGHT_LIGHTS_MAX_ZOOM = 8;
/**
 * 초경량 모드·약한 기기의 야경 타일 상한. 지구 전체가 보이는 줌에서는 타일 몇 장이면 되고,
 * 이 줌을 넘으면 같은 타일을 늘려 그려서 새 타일을 받지도, 새로 굽지도 않는다.
 */
export const NIGHT_LIGHTS_LITE_MAX_ZOOM = 4;

/** 깊은 밤 음영 알파 — 지형을 눌러 도시 불빛이 떠 보이게 하는 값(낮 지형이 밝아진 만큼 더 깊게 누른다) */
export const NIGHT_SHADE_ALPHA = 0.94;
/** 야경 래스터 불투명도 — 확대하면 도시 불빛이 넓게 번져 화면을 덮으므로 옅게 줄인다 */
export const NIGHT_LIGHTS_OPACITY = 0.95;
export const NIGHT_LIGHTS_RASTER_OPACITY = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  NIGHT_LIGHTS_OPACITY,
  4,
  0.9,
  6,
  0.7,
  7,
  0.6,
  /*
   * 원본이 줌 8 해상도(한 칸 약 500m)라 그 위로 키우면 깨진 이미지가 땅을 덮는다.
   * 줌 7부터 서서히 걷고 8.5에서 완전히 지운다. 그 뒤는 길·건물 불빛(`CITY_GLOW_SPECS`)이 맡는다.
   */
  8.5,
  0,
] as const;

/** 시가지 바탕 면 불빛 레이어 id (기존) */
export const CITY_GLOW_LAYER_ID = "night-city-glow";
/** 시가지 불빛의 따뜻한 색 — 야경 위성 사진의 나트륨등 색에 맞춘다 */
export const CITY_GLOW_COLOR = "#ffc66e";
/** 한밤의 시가지 바탕 면 불투명도 상한. 길·건물 불빛이 주인공이라 옅게 깐다 */
export const CITY_GLOW_MAX_OPACITY = 0.2;

/**
 * 확대 야경 — 위성 사진은 줌 8에서 끝나므로 그 위는 바탕지도 벡터로 그린다.
 * 실제 야경은 가로등이 켜진 길의 그물이라 길을 가는 선으로 밝히고, 큰 길은 낮은 줌부터,
 * 골목은 높은 줌에서만 켠다. 건물 윤곽은 줌 13부터 약하게 얹는다.
 * 세기는 `nightWeight`(0 낮 ~ 1 한밤)를 곱해 낮에는 0이 된다.
 */
export interface CityGlowSpec {
  id: string;
  type: "fill" | "line" | "symbol";
  sourceLayer: "landuse" | "transportation" | "building";
  filter: unknown[] | null;
  minzoom: number;
  /** 불투명도가 0에서 max까지 차오르는 줌 구간 */
  fadeFrom: number;
  fadeTo: number;
  max: number;
  /** 색(문자열이나 `match` 식). 없으면 `CITY_GLOW_COLOR` */
  color?: string | unknown[];
  /** line-width (줌별) — line 레이어만 */
  width?: unknown[];
  blur?: unknown[];
  /**
   * symbol 레이어 — 길 위(`line`)에는 일정 간격으로, 건물(`point`)에는 하나씩 불빛 점을 찍는다.
   * 데이터를 따로 굽지 않고 바탕지도 타일의 길·건물에서 어디서나 그린다.
   */
  symbol?: {
    placement: "line" | "point";
    /** 점 간격(px, 줌별). 미터로 고정되도록 줌마다 두 배로 늘린다 */
    spacing?: unknown[];
    /** icon-size (줌별) */
    size: unknown[];
    /** icon-image 식. 길 종류나 건물마다 다른 색 점을 고른다 */
    image: unknown;
  };
  /** 약한 기기·초경량 모드에서도 올리는 레이어 */
  lite?: boolean;
}

/**
 * 약한 기기·초경량 모드의 한도. 큰 길과 중간 길만 올리고, 이 줌을 넘으면 레이어가 사라져
 * 그 줌 위로는 바탕지도 타일을 이 소스에서 더 받지 않는다.
 */
export const CITY_GLOW_LITE_MAX_ZOOM = 12;

/** 기기 등급에 맞는 불빛 레이어 목록 */
export function cityGlowSpecsFor(lite: boolean): readonly CityGlowSpec[] {
  return lite ? CITY_GLOW_SPECS.filter((s) => s.lite) : CITY_GLOW_SPECS;
}

export const CITY_GLOW_SPECS: readonly CityGlowSpec[] = [
  {
    id: CITY_GLOW_LAYER_ID,
    type: "fill",
    sourceLayer: "landuse",
    filter: ["in", ["get", "class"], ["literal", ["residential", "commercial", "retail", "industrial"]]],
    minzoom: 6.5,
    fadeFrom: 6.5,
    fadeTo: 9,
    max: CITY_GLOW_MAX_OPACITY,
    color: ["match", ["get", "class"], "residential", "#ffb15c", ["commercial", "retail"], "#d9ebff", "industrial", "#e4ffbf", "#ffc66e"],
  },
  {
    // 길 둘레에 번지는 넓고 흐린 빛. 길이 촘촘한 시가지는 빛이 서로 겹쳐 한 덩어리로 밝아진다.
    id: "night-road-bloom",
    type: "line",
    sourceLayer: "transportation",
    filter: [
      "in",
      ["get", "class"],
      ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"]],
    ],
    minzoom: 9,
    fadeFrom: 9,
    fadeTo: 11.5,
    max: 0.16,
    color: ["match", ["get", "class"], ["motorway", "trunk"], "#ff9a3c", "primary", "#ffab55", "#ffb86a"],
    width: ["interpolate", ["linear"], ["zoom"], 9, 2, 12, 5, 15, 10, 18, 18],
    blur: ["interpolate", ["linear"], ["zoom"], 9, 3, 15, 7],
  },
  {
    id: "night-road-glow-major",
    type: "line",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
    minzoom: 7.5,
    fadeFrom: 7.5,
    fadeTo: 9.5,
    max: 0.75,
    color: ["match", ["get", "class"], ["motorway", "trunk"], "#ffb347", "primary", "#ffd27a", "#ffe6b0"],
    lite: true,
    width: ["interpolate", ["linear"], ["zoom"], 8, 0.7, 12, 2, 16, 5],
    blur: ["interpolate", ["linear"], ["zoom"], 8, 0.5, 14, 2],
  },
  {
    id: "night-road-glow-mid",
    type: "line",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["secondary", "tertiary"]]],
    minzoom: 9.5,
    fadeFrom: 9.5,
    fadeTo: 11.5,
    max: 0.6,
    color: ["match", ["get", "class"], "secondary", "#ffe1a0", "#fff0cf"],
    lite: true,
    width: ["interpolate", ["linear"], ["zoom"], 10, 0.4, 14, 1.4, 17, 3],
    blur: ["interpolate", ["linear"], ["zoom"], 10, 0.4, 16, 1.5],
  },
  {
    id: "night-road-glow-minor",
    type: "line",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["minor", "service"]]],
    minzoom: 10,
    fadeFrom: 10,
    fadeTo: 12,
    max: 0.6,
    color: ["match", ["get", "class"], "service", "#e6f1ff", "#ffd9a0"],
    width: ["interpolate", ["linear"], ["zoom"], 10, 0.3, 13, 0.8, 15, 1.3, 18, 3],
    blur: ["interpolate", ["linear"], ["zoom"], 10, 0.3, 17, 1.2],
  },
  {
    // 점묘 — 가로등. 간격은 화면 px가 아니라 거의 미터로 고정한다(줌이 하나 오르면 px 간격이 두 배).
    // 줌 14에서 3px, 17에서 24px이면 지표면 약 30m 간격이다. 숫자는 실측이 아니라 시작값이다.
    id: "night-lamps-a",
    type: "symbol",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["secondary", "tertiary", "minor", "service"]]],
    minzoom: 14.5,
    fadeFrom: 14.5,
    fadeTo: 16,
    max: 0.95,
    symbol: {
      placement: "line",
      spacing: ["interpolate", ["exponential", 2], ["zoom"], 14, 3, 17, 24],
      size: ["interpolate", ["linear"], ["zoom"], 14.5, 0.22, 17, 0.4, 19, 0.7],
      image: ["match", ["get", "class"], ["motorway", "trunk"], "night-lamp-sodium", "primary", "night-lamp-amber", "secondary", "night-lamp-amber", "tertiary", "night-lamp-warm", "minor", "night-lamp-warm", "night-lamp-cool"],
    },
  },
  {
    // 같은 길에 간격이 다른 점줄을 한 겹 더 얹는다(약 43m). 주기가 달라 자로 잰 듯 서지 않는다.
    id: "night-lamps-b",
    type: "symbol",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["secondary", "tertiary", "minor", "service"]]],
    minzoom: 15,
    fadeFrom: 15,
    fadeTo: 16.5,
    max: 0.7,
    symbol: {
      placement: "line",
      spacing: ["interpolate", ["exponential", 2], ["zoom"], 14, 4.3, 17, 34.4],
      size: ["interpolate", ["linear"], ["zoom"], 15, 0.2, 17, 0.36, 19, 0.62],
      image: ["match", ["get", "class"], ["secondary", "tertiary"], "night-lamp-warm", "minor", "night-lamp-cool", "night-lamp-green"],
    },
  },
  {
    // 큰 길은 간격이 넓고 점이 크다(약 50m).
    id: "night-lamps-major",
    type: "symbol",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
    minzoom: 13.5,
    fadeFrom: 13.5,
    fadeTo: 15,
    max: 0.95,
    symbol: {
      placement: "line",
      spacing: ["interpolate", ["exponential", 2], ["zoom"], 14, 5, 17, 40],
      size: ["interpolate", ["linear"], ["zoom"], 13.5, 0.25, 17, 0.5, 19, 0.85],
      image: ["match", ["get", "class"], ["motorway", "trunk"], "night-lamp-sodium", "night-lamp-amber"],
    },
  },
  {
    // 건물마다 불 켜진 창 하나. 다각형 위의 점 배치는 건물당 한 점을 찍는다.
    id: "night-building-dots",
    type: "symbol",
    sourceLayer: "building",
    filter: null,
    minzoom: 15,
    fadeFrom: 15,
    fadeTo: 16.5,
    max: 0.75,
    symbol: {
      placement: "point",
      size: ["interpolate", ["linear"], ["zoom"], 15, 0.18, 17, 0.34, 19, 0.6],
      image: ["match", ["%", ["round", ["+", ["coalesce", ["id"], 0], ["*", ["coalesce", ["get", "render_height"], 0], 13]]], 8], [0, 1], "night-lamp-sodium", [2, 3], "night-lamp-amber", [4, 5], "night-lamp-warm", 6, "night-lamp-cool", "night-lamp-green"],
    },
  },
  {
    id: "night-building-glow",
    type: "fill",
    sourceLayer: "building",
    filter: null,
    minzoom: 13,
    fadeFrom: 13,
    fadeTo: 14.5,
    max: 0.34,
    color: "#ffdca8",
  },
];

/** 불빛 점 이미지 이름 — 색마다 하나. 실제 야경처럼 가로등·창의 색이 한 가지가 아니다 */
export const NIGHT_LAMP_SPRITE_SIZE = 32;
export type LampPalette = { bloom: readonly [number, number, number]; core: readonly [number, number, number] };
export const NIGHT_LAMP_PALETTES = {
  /** 고압나트륨등 — 큰 길의 짙은 주황 */
  "night-lamp-sodium": { bloom: [255, 140, 40], core: [255, 215, 150] },
  /** 호박색 — 간선도로 */
  "night-lamp-amber": { bloom: [255, 185, 70], core: [255, 238, 190] },
  /** 따뜻한 흰색 LED — 주거지 골목 */
  "night-lamp-warm": { bloom: [255, 212, 145], core: [255, 248, 232] },
  /** 차가운 흰색 LED — 상가·서비스 도로 */
  "night-lamp-cool": { bloom: [175, 210, 255], core: [244, 250, 255] },
  /** 수은등 같은 옅은 연두 — 공업·시설 */
  "night-lamp-green": { bloom: [175, 235, 160], core: [244, 255, 232] },
} as const satisfies Record<string, LampPalette>;
export type NightLampSpriteId = keyof typeof NIGHT_LAMP_PALETTES;
export const NIGHT_LAMP_SPRITE_IDS = Object.keys(NIGHT_LAMP_PALETTES) as NightLampSpriteId[];

/**
 * 불빛 점 이미지 — 가운데는 밝은 심지, 바깥으로 색 번짐이 부드럽게 지는 32×32 RGBA.
 * 캔버스 없이 계산하므로 테스트에서도 값을 확인할 수 있다.
 */
export function nightLampSprite(
  palette: LampPalette = NIGHT_LAMP_PALETTES["night-lamp-warm"],
  size: number = NIGHT_LAMP_SPRITE_SIZE,
): { width: number; height: number; data: Uint8ClampedArray } {
  const data = new Uint8ClampedArray(size * size * 4);
  const c = (size - 1) / 2;
  const r = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot(x - c, y - c) / r; // 0 가운데 ~ 1 가장자리
      const core = Math.exp(-((d / 0.2) ** 2)); // 밝은 심지
      const bloom = Math.exp(-((d / 0.55) ** 2)) * 0.55; // 번짐
      const alpha = Math.max(0, Math.min(1, core + bloom)) * (d >= 1 ? 0 : 1);
      const t = Math.min(1, core * 1.4); // 심지일수록 core 색에 가깝다
      const i = (y * size + x) * 4;
      data[i] = Math.round(palette.bloom[0] + (palette.core[0] - palette.bloom[0]) * t);
      data[i + 1] = Math.round(palette.bloom[1] + (palette.core[1] - palette.bloom[1]) * t);
      data[i + 2] = Math.round(palette.bloom[2] + (palette.core[2] - palette.bloom[2]) * t);
      data[i + 3] = Math.round(alpha * 255);
    }
  }
  return { width: size, height: size, data };
}

/** 밤의 정도(0~1)를 받아 한 레이어의 불투명도 식을 낸다 */
export function cityGlowOpacity(spec: CityGlowSpec, nightWeight: number): unknown {
  const w = Math.max(0, Math.min(1, nightWeight));
  const peak = Number((spec.max * w).toFixed(3));
  return ["interpolate", ["linear"], ["zoom"], spec.fadeFrom, 0, spec.fadeTo, peak];
}

/** 깊은 밤 색 — 검정이 아니라 남색이라야 바다·육지가 남색 톤으로 남는다 */
export const NIGHT_NAVY_RGB: readonly [number, number, number] = [3, 6, 15];
/**
 * 박명의 기운 — 경계에서 한밤으로 넘어가는 구간에 옅게 끼는 푸른 기운.
 * 갈색 안개처럼 보이면 안 되므로 색은 남색 계열, 알파는 아주 낮게 잡는다.
 */
export const NIGHT_HAZE_RGB: readonly [number, number, number] = [28, 44, 76];
export const NIGHT_HAZE_CENTER = 0.5;
export const NIGHT_HAZE_WIDTH = 0.42;
export const NIGHT_HAZE_ALPHA = 0.12;
/** 경계 바로 안쪽에만 남기는 얇은 노을 — 폭을 넓히거나 색을 진하게 하면 진흙 띠가 된다 */
export const NIGHT_WARM_RGB: readonly [number, number, number] = [255, 214, 176];
export const NIGHT_WARM_CENTER = 0.1;
export const NIGHT_WARM_WIDTH = 0.08;
export const NIGHT_WARM_ALPHA = 0.055;

/**
 * 낮 쪽 햇빛 — 위성에서 내려다본 것처럼 태양이 높은 곳이 은은하게 밝고, 경계로 갈수록 따뜻해진다.
 *
 * 밤 음영과 같은 타일에 같은 태양 고도 값으로 칠하므로 경계가 어긋날 수 없다. 낮 쪽은
 * 완전한 낮이 시작되는 고도(NIGHT_FADE_DAY_SIN)에서 알파 0으로 출발해 밤 음영과 이음매 없이 이어진다.
 *  · 해가 낮은 구간(경계 쪽): 호박빛이 옅게 끼는 구간. 해 뜰 때와 질 때의 낮은 햇빛이다.
 *  · 해가 높은 구간: 따뜻한 흰빛이 직하점 쪽으로 갈수록 조금 더 밝다. 가장자리 어둑함(림 다크닝)의
 *    반대 방향이라 둥근 지구가 입체로 읽힌다.
 * 알파는 경계 쪽 16%, 직하점 30%까지다(2026-12-16에 "낮인 곳이 확 밝아야 한다"는 기준으로
 * 올렸다 — 밤 음영도 같이 깊게 눌러 명암 차이를 낸다).
 * 이 타일은 국경선·지명·핀 아래에 깔리므로 그것들은 씻기지 않고 땅과 바다만 밝아진다.
 */
export const DAY_LIGHT_LOW_RGB: readonly [number, number, number] = [255, 202, 138];
export const DAY_LIGHT_HIGH_RGB: readonly [number, number, number] = [255, 250, 238];
/** 낮은 해(호박빛)가 가장 짙은 고도 sin 값과 폭 — 아침·저녁 햇빛이 넓게 번지도록 폭을 넓혔다 */
export const DAY_LIGHT_LOW_CENTER_SIN = 0.14;
export const DAY_LIGHT_LOW_WIDTH_SIN = 0.2;
export const DAY_LIGHT_LOW_ALPHA = 0.16;
/** 높은 해가 가장 밝은 쪽(직하점)에서의 알파와 곡선 지수 — 낮은 해 구간도 빠르게 밝아지게 1.3 */
export const DAY_LIGHT_HIGH_ALPHA = 0.3;
export const DAY_LIGHT_HIGH_GAMMA = 1.3;

/** 도시 불빛 색 — 바깥은 호박색, 심지는 따뜻한 금색(흰색으로 밀면 확대했을 때 도시가 회백색 덩어리로 뜬다) */
export const NIGHT_LIGHT_AMBER_RGB: readonly [number, number, number] = [255, 146, 44];
export const NIGHT_LIGHT_CORE_RGB: readonly [number, number, number] = [255, 205, 120];
/** 주변 밝기를 빼는 반경(px) — 이보다 넓으면 도시 덩어리가 통째로 깎인다 */
export const NIGHT_LIGHT_BACKGROUND_RADIUS_PX = 10;
/** 주변 대비 → 불빛 세기 곡선 (0~255 기준) — 저줌 타일에서도 도시 불빛이 도드라지게 잡되 배경 잔삼이 새지 않게 */
export const NIGHT_LIGHT_CONTRAST_FROM = 4;
export const NIGHT_LIGHT_CONTRAST_TO = 115;
/** 심지 주변 번짐(블룸) 반경과 세기, 반복 횟수 */
export const NIGHT_LIGHT_GLOW_RADIUS_PX = 2;
export const NIGHT_LIGHT_GLOW_PASSES = 2;
export const NIGHT_LIGHT_GLOW_STRENGTH = 0.58;
/** 심지 색으로 넘어가는 곡선 지수 */
export const NIGHT_LIGHT_CORE_GAMMA = 0.65;

/** 태양 위치를 URL에 박는 단위(도) — 0.5°면 2분마다 한 번 갈아 끼운다 */
export const NIGHT_SUN_STEP_DEG = 0.5;

export const NIGHT_LIGHTS_ATTRIBUTION = "NASA GIBS · VIIRS Black Marble";
export const NIGHT_LIGHTS_ATTRIBUTION_URL = "https://earthdata.nasa.gov/gibs";

/**
 * NASA GIBS WMTS — VIIRS Black Marble(2016 연간 합성). 키가 없고 CORS가 열려 있으며
 * 미 정부 공작물(퍼블릭 도메인)이다. URL 순서는 {z}/{y}/{x}다(GIBS 규칙).
 */
export const NIGHT_LIGHTS_TEMPLATE =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png";

/**
 * 밤 음영을 끼워 넣을 자리 — 스타일의 첫 국경선 레이어 앞.
 * 그 자리는 지형·바다·도로보다 위, 국경선·지명보다 아래다. 즉 밤 음영이 땅과 바다를 누르되
 * 국경선과 영토 통제면·전선·마커는 그 위에 그대로 남는다(`빛나는 국경선 유지`).
 */
export function nightAnchorId(map: NightLayerMap): string | undefined {
  try {
    const layers = map.getStyle()?.layers ?? [];
    if (layers.length === 0) return undefined;
    for (const layer of layers) {
      if (layer.id.startsWith("boundary_") || layer.id.includes("admin_boundary")) {
        return layer.id;
      }
    }
    for (const layer of layers) {
      if (layer.type === "symbol" && layer.id.startsWith("place_")) return layer.id;
    }
    return layers.find((layer) => layer.type === "symbol")?.id;
  } catch {
    return undefined;
  }
}

/**
 * 야경 도시 불빛을 끼워 넣을 자리 — 마지막 진영 면·경계 레이어 바로 위(다음 레이어 앞).
 * 진영 면은 은은하지만 불빛은 그 위에 얹혀야 도시 거미줄이 진영 빛깔에 눌리지 않고,
 * 경로·마커·전선·라벨은 그대로 불빛 위에 남는다. 진영 면이 없으면 음영과 같은 자리다.
 */
export function nightLightsAnchorId(map: NightLayerMap): string | undefined {
  try {
    const layers = map.getStyle()?.layers ?? [];
    let lastBlocIndex = -1;
    for (let i = 0; i < layers.length; i += 1) {
      if (BLOC_COUNTRY_LAYER_ID_SET.has(layers[i].id)) lastBlocIndex = i;
    }
    if (lastBlocIndex >= 0) {
      return layers[lastBlocIndex + 1]?.id;
    }
  } catch {
    /* 스타일 조회 실패 — 음영 자리로 물러난다 */
  }
  return nightAnchorId(map);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 밤 정도 → 음영 한 픽셀의 색과 알파. 순수 함수(테스트 대상) */
export function nightShadeColor(weight: number): {
  r: number;
  g: number;
  b: number;
  a: number;
} {
  const w = clamp(weight, 0, 1);

  /** 종 모양 가중치 — center에서 1, width만큼 벗어나면 0 */
  const bell = (center: number, width: number) =>
    smoothstep(1, 0, Math.abs(w - center) / width);

  // 바탕은 짙은 남색. 밤의 정도가 그대로 불투명도가 된다(지형을 눌러 버리는 부분)
  let r = NIGHT_NAVY_RGB[0];
  let g = NIGHT_NAVY_RGB[1];
  let b = NIGHT_NAVY_RGB[2];
  let a = w * NIGHT_SHADE_ALPHA;

  /** 이미 깐 색 위에 한 겹 더 얹는다(소스오버) */
  const over = (
    srcR: number,
    srcG: number,
    srcB: number,
    srcA: number,
  ): void => {
    if (srcA <= 0.0001) return;
    const outA = srcA + a * (1 - srcA);
    if (outA <= 0.0001) return;
    const k = (a * (1 - srcA)) / outA;
    r = srcR * (1 - k) + r * k;
    g = srcG * (1 - k) + g * k;
    b = srcB * (1 - k) + b * k;
    a = outA;
  };

  // 박명의 푸른 기운, 그 안쪽에 얇은 노을 한 줄
  over(
    NIGHT_HAZE_RGB[0],
    NIGHT_HAZE_RGB[1],
    NIGHT_HAZE_RGB[2],
    bell(NIGHT_HAZE_CENTER, NIGHT_HAZE_WIDTH) * NIGHT_HAZE_ALPHA,
  );
  over(
    NIGHT_WARM_RGB[0],
    NIGHT_WARM_RGB[1],
    NIGHT_WARM_RGB[2],
    bell(NIGHT_WARM_CENTER, NIGHT_WARM_WIDTH) * NIGHT_WARM_ALPHA,
  );

  return {
    r: Math.round(clamp(r, 0, 255)),
    g: Math.round(clamp(g, 0, 255)),
    b: Math.round(clamp(b, 0, 255)),
    a: Math.round(clamp(a, 0, 1) * 255),
  };
}

/** 태양 고도 sin → 낮 쪽 햇빛 한 픽셀의 색과 알파. 순수 함수(테스트 대상) */
export function daySunlightColor(sinElevation: number): {
  r: number;
  g: number;
  b: number;
  a: number;
} {
  if (sinElevation <= NIGHT_FADE_DAY_SIN) return { r: 0, g: 0, b: 0, a: 0 };
  // 경계에서 알파 0으로 시작해 밤 음영과 이어진다
  const rise = smoothstep(NIGHT_FADE_DAY_SIN, NIGHT_FADE_DAY_SIN + 0.1, sinElevation);
  const lowBell = smoothstep(
    1,
    0,
    Math.abs(sinElevation - DAY_LIGHT_LOW_CENTER_SIN) / DAY_LIGHT_LOW_WIDTH_SIN,
  );
  const lowA = lowBell * DAY_LIGHT_LOW_ALPHA;
  const high = Math.pow(clamp((sinElevation - 0.1) / 0.9, 0, 1), DAY_LIGHT_HIGH_GAMMA);
  const highA = high * DAY_LIGHT_HIGH_ALPHA;
  const a = clamp((lowA + highA * (1 - lowA)) * rise, 0, 1);
  if (a <= 0.0001) return { r: 0, g: 0, b: 0, a: 0 };
  // 두 빛을 알파 비율로 섞는다: 낮은 해일수록 호박색, 높을수록 흰색
  const mix = lowA + highA <= 0 ? 0 : highA / (lowA + highA);
  return {
    r: Math.round(DAY_LIGHT_LOW_RGB[0] * (1 - mix) + DAY_LIGHT_HIGH_RGB[0] * mix),
    g: Math.round(DAY_LIGHT_LOW_RGB[1] * (1 - mix) + DAY_LIGHT_HIGH_RGB[1] * mix),
    b: Math.round(DAY_LIGHT_LOW_RGB[2] * (1 - mix) + DAY_LIGHT_HIGH_RGB[2] * mix),
    a: Math.round(a * 255),
  };
}

/** 밤 정도 배열 → RGBA 버퍼. 캔버스 없이 돌아 vitest에서 그대로 검증한다 */
export function paintNightShadePixels(
  weights: Float32Array | number[],
  out?: Uint8ClampedArray,
  /** 태양 고도 sin 배열 — 주면 낮 쪽에 햇빛을 얹는다. 없으면 밤 음영만 */
  sines?: Float32Array | number[],
): Uint8ClampedArray {
  const count = weights.length;
  const data = out ?? new Uint8ClampedArray(count * 4);
  // 알파를 0~255로 양자화한 조회표 — 픽셀마다 smoothstep을 다시 풀지 않는다
  const lut: { r: number; g: number; b: number; a: number }[] = [];
  for (let step = 0; step <= 256; step += 1) lut.push(nightShadeColor(step / 256));
  // 낮 햇빛 조회표 — 고도 sin을 0.03~1에서 512단계로 나눈다
  const dayLut: { r: number; g: number; b: number; a: number }[] = [];
  const daySpan = 1 - NIGHT_FADE_DAY_SIN;
  if (sines) {
    for (let step = 0; step <= 512; step += 1) {
      dayLut.push(daySunlightColor(NIGHT_FADE_DAY_SIN + (step / 512) * daySpan));
    }
  }
  for (let i = 0; i < count; i += 1) {
    let color = lut[Math.round(clamp(weights[i], 0, 1) * 256)] ?? lut[0];
    if (sines && weights[i] <= 0) {
      const sin = sines[i] ?? 0;
      if (sin > NIGHT_FADE_DAY_SIN) {
        const idx = Math.round(clamp((sin - NIGHT_FADE_DAY_SIN) / daySpan, 0, 1) * 512);
        color = dayLut[idx] ?? color;
      }
    }
    const o = i * 4;
    data[o] = color.r;
    data[o + 1] = color.g;
    data[o + 2] = color.b;
    data[o + 3] = color.a;
  }
  return data;
}

/** 분리형 박스 블러 (가로 → 세로). 경계는 가장자리 값을 늘린다 */
function boxBlur(
  source: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  if (radius <= 0) return source.slice();
  const window = radius * 2 + 1;
  const horizontal = new Float32Array(source.length);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let x = -radius; x <= radius; x += 1) sum += source[row + clampIndex(x, width)];
    for (let x = 0; x < width; x += 1) {
      horizontal[row + x] = sum / window;
      sum -= source[row + clampIndex(x - radius, width)];
      sum += source[row + clampIndex(x + radius + 1, width)];
    }
  }
  const out = new Float32Array(source.length);
  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let y = -radius; y <= radius; y += 1) {
      sum += horizontal[clampIndex(y, height) * width + x];
    }
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = sum / window;
      sum -= horizontal[clampIndex(y - radius, height) * width + x];
      sum += horizontal[clampIndex(y + radius + 1, height) * width + x];
    }
  }
  return out;
}

function clampIndex(value: number, length: number): number {
  return value < 0 ? 0 : value >= length ? length - 1 : value;
}

/**
 * Black Marble RGBA → 호박금색 네온 거미줄 RGBA(제자리).
 *
 * `weights`는 픽셀별 밤 정도(0=낮, 1=한밤)다. 낮 쪽은 알파를 0으로 만들어 도시 불빛이
 * 대낮 화면에 뜨지 않게 한다. 주변 밝기를 뺀 대비가 곧 불빛 세기라, 빙상처럼 고른 면은
 * 남지 않고 도로·강줄기 같은 얇은 구조가 살아난다.
 */
export function applyNightCityLights(
  data: Uint8ClampedArray | number[],
  width: number,
  height: number,
  weights: Float32Array | number[],
): void {
  const count = Math.min(width * height, Math.floor(data.length / 4));
  const brightness = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const o = i * 4;
    brightness[i] = Math.max(data[o], data[o + 1], data[o + 2]);
  }

  // 불빛 없는 육지·바다의 밝기는 타일마다 다르다 — 주변 밝기를 빼서 0으로 맞춘다
  const background = boxBlur(brightness, width, height, NIGHT_LIGHT_BACKGROUND_RADIUS_PX);
  const core = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const contrast = brightness[i] - background[i];
    core[i] = smoothstep(NIGHT_LIGHT_CONTRAST_FROM, NIGHT_LIGHT_CONTRAST_TO, contrast);
  }

  let glow: Float32Array = core;
  for (let pass = 0; pass < NIGHT_LIGHT_GLOW_PASSES; pass += 1) {
    glow = boxBlur(glow, width, height, NIGHT_LIGHT_GLOW_RADIUS_PX);
  }

  const [amberR, amberG, amberB] = NIGHT_LIGHT_AMBER_RGB;
  const [coreR, coreG, coreB] = NIGHT_LIGHT_CORE_RGB;
  for (let i = 0; i < count; i += 1) {
    const o = i * 4;
    const seed = core[i];
    const halo = glow[i] ?? 0;
    const alpha = clamp(seed + halo * (1 - seed) * NIGHT_LIGHT_GLOW_STRENGTH, 0, 1);
    const night = clamp(weights[i] ?? 0, 0, 1);
    const outAlpha = alpha * night;
    if (outAlpha <= 0.002) {
      data[o] = 0;
      data[o + 1] = 0;
      data[o + 2] = 0;
      data[o + 3] = 0;
      continue;
    }
    const t = Math.pow(clamp(seed, 0, 1), NIGHT_LIGHT_CORE_GAMMA);
    data[o] = Math.round(amberR * (1 - t) + coreR * t);
    data[o + 1] = Math.round(amberG * (1 - t) + coreG * t);
    data[o + 2] = Math.round(amberB * (1 - t) + coreB * t);
    data[o + 3] = Math.round(outAlpha * 255);
  }
}

/** 태양 위치 → 타일 URL 키 (0.5° 양자화). 같은 키면 같은 타일이라 캐시가 산다 */
export function nightSunKey(sun: SubsolarPoint): string {
  const step = NIGHT_SUN_STEP_DEG;
  return `${Math.round(sun.lat / step)}_${Math.round(sun.lon / step)}`;
}

/** 타일 URL 키 → 태양 위치 (양자화된 값 그대로) */
export function sunFromNightKey(key: string): SubsolarPoint | null {
  const match = /^(-?\d+)_(-?\d+)$/.exec(key ?? "");
  if (!match) return null;
  const lat = Number(match[1]) * NIGHT_SUN_STEP_DEG;
  const lon = Number(match[2]) * NIGHT_SUN_STEP_DEG;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

export function nightShadeTileUrl(sun: SubsolarPoint): string {
  return `${NIGHT_SHADE_PROTOCOL}://sun/${nightSunKey(sun)}/{z}/{x}/{y}`;
}

export function nightLightsTileUrl(sun: SubsolarPoint): string {
  return `${NIGHT_LIGHTS_PROTOCOL}://sun/${nightSunKey(sun)}/{z}/{x}/{y}`;
}

export type NightTileRef = { sun: SubsolarPoint; z: number; x: number; y: number };

export function parseNightTileUrl(url: string, protocol: string): NightTileRef | null {
  const pattern = new RegExp(`^${protocol}:\\/\\/sun\\/(-?\\d+_-?\\d+)\\/(\\d+)\\/(\\d+)\\/(\\d+)$`);
  const match = pattern.exec(url ?? "");
  if (!match) return null;
  const sun = sunFromNightKey(match[1]);
  if (!sun) return null;
  const z = Number(match[2]);
  const x = Number(match[3]);
  const y = Number(match[4]);
  if (!Number.isFinite(z)) return null;
  return { sun, z, x, y };
}

/** 실제로 GET 하는 GIBS 주소 — {z}/{y}/{x} 순서 */
export function nightLightsRasterUrl(z: number, x: number, y: number): string {
  return NIGHT_LIGHTS_TEMPLATE.replace("{z}", String(z))
    .replace("{y}", String(y))
    .replace("{x}", String(x));
}

type ScratchCanvas = {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
};

function createScratchCanvas(width: number, height: number): ScratchCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (ctx) return { canvas, ctx };
  }
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) return { canvas, ctx };
  }
  return null;
}

type NightProtocolHandler = (
  params: { url: string },
  abortController: AbortController,
) => Promise<{ data: ImageBitmap }>;

/** 밤 음영 타일 — 네트워크 없이 태양 고도만으로 칠한다 */
export const loadNightShadeTile: NightProtocolHandler = async (params) => {
  const tile = parseNightTileUrl(params.url, NIGHT_SHADE_PROTOCOL);
  if (!tile) throw new Error(`night shade tile: 잘못된 주소 ${params.url}`);
  const scratch = createScratchCanvas(NIGHT_TILE_PX, NIGHT_TILE_PX);
  if (!scratch) throw new Error("night shade tile: 캔버스를 만들 수 없습니다");
  const sines = sinElevationForTile(tile.z, tile.x, tile.y, NIGHT_TILE_PX, NIGHT_TILE_PX, tile.sun);
  const weights = nightWeightsFromSines(sines);
  const pixels = paintNightShadePixels(weights, undefined, sines);
  const image = scratch.ctx.createImageData(NIGHT_TILE_PX, NIGHT_TILE_PX);
  image.data.set(pixels);
  scratch.ctx.putImageData(image, 0, 0);
  return { data: await createImageBitmap(scratch.canvas) };
};

/** 야경 타일 — GIBS 원본을 받아 브라우저 안에서 네온 거미줄로 다시 굽는다 */
export const loadNightCityLightsTile: NightProtocolHandler = async (params, abortController) => {
  const tile = parseNightTileUrl(params.url, NIGHT_LIGHTS_PROTOCOL);
  if (!tile) throw new Error(`night lights tile: 잘못된 주소 ${params.url}`);
  const response = await fetch(nightLightsRasterUrl(tile.z, tile.x, tile.y), {
    signal: abortController?.signal,
    credentials: "omit",
    mode: "cors",
  });
  if (!response.ok) throw new Error(`night lights tile ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const scratch = createScratchCanvas(bitmap.width, bitmap.height);
    if (!scratch) return { data: bitmap };
    scratch.ctx.drawImage(bitmap, 0, 0);
    const image = scratch.ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const weights = nightWeightsFromSines(
      sinElevationForTile(tile.z, tile.x, tile.y, bitmap.width, bitmap.height, tile.sun),
    );
    applyNightCityLights(image.data, bitmap.width, bitmap.height, weights);
    scratch.ctx.putImageData(image, 0, 0);
    return { data: await createImageBitmap(scratch.canvas) };
  } finally {
    bitmap.close?.();
  }
};

/** 3D 지구본 위에서도 무대가 되는 최소한의 MapLibre Map 표면 */
export type NightLayerMap = {
  getStyle: () => { layers?: { id: string; type?: string }[] } | undefined;
  getSource: (id: string) => unknown;
  getLayer: (id: string) => unknown;
  addSource?: (id: string, source: Record<string, unknown>) => void;
  removeSource?: (id: string) => void;
  addLayer?: (layer: Record<string, unknown>, beforeId?: string) => void;
  removeLayer?: (id: string) => void;
  moveLayer?: (id: string, beforeId?: string) => void;
};

type TiledSource = { setTiles?: (tiles: string[]) => void };

/** 지도별로 지금 올라가 있는 태양 키 — 값이 바뀔 때만 소스를 갈아 끼운다 */
const appliedSunKeys = new WeakMap<object, string>();

function hasSetTiles(map: NightLayerMap, sourceId: string): boolean {
  const source = map.getSource(sourceId) as TiledSource | undefined;
  return typeof source?.setTiles === "function";
}

export function removeNightSide(map: NightLayerMap): void {
  try {
    for (const id of [NIGHT_LIGHTS_LAYER_ID, NIGHT_SHADE_LAYER_ID]) {
      if (map.getLayer(id)) map.removeLayer?.(id);
    }
    for (const id of [NIGHT_LIGHTS_SOURCE_ID, NIGHT_SHADE_SOURCE_ID]) {
      if (map.getSource(id)) map.removeSource?.(id);
    }
  } catch {
    /* 스타일 교체(setStyle) 중이면 이미 정리됐을 수 있다 */
  }
  appliedSunKeys.delete(map as object);
}

/**
 * 밤 레이어를 켜고 끈다.
 * `lights`가 false면 음영만, `lightsMaxZoom`은 야경 타일을 받는 줌 상한(초경량·약한 기기는 낮게).
 * `sun`이 바뀌면 타일만 갈아 끼운다.
 * 실패해도 지도는 그대로 동작해야 하므로 전부 try 안에서 처리한다.
 */
export function applyNightSide(
  map: NightLayerMap,
  options: { on: boolean; lights: boolean; sun: SubsolarPoint; lightsMaxZoom?: number },
): void {
  if (!options.on) {
    removeNightSide(map);
    return;
  }
  const key = nightSunKey(options.sun);
  const applied = appliedSunKeys.get(map as object);

  try {
    if (applied !== undefined && applied !== key) {
      /*
       * 태양이 움직였다 — 타일 주소만 갈아 끼운다. setTiles가 없는 빌드에서는
       * 음영·야경을 통째로 지우고 아래에서 같은 자리에 다시 얹는다(순서 유지).
       */
      if (hasSetTiles(map, NIGHT_SHADE_SOURCE_ID)) {
        (map.getSource(NIGHT_SHADE_SOURCE_ID) as TiledSource).setTiles?.([
          nightShadeTileUrl(options.sun),
        ]);
        const lightsSource = map.getSource(NIGHT_LIGHTS_SOURCE_ID) as TiledSource | undefined;
        if (typeof lightsSource?.setTiles === "function") {
          lightsSource.setTiles([nightLightsTileUrl(options.sun)]);
        }
      } else {
        removeNightSide(map);
      }
    }

    if (!map.getSource(NIGHT_SHADE_SOURCE_ID)) {
      map.addSource?.(NIGHT_SHADE_SOURCE_ID, {
        type: "raster",
        tiles: [nightShadeTileUrl(options.sun)],
        tileSize: NIGHT_TILE_PX,
        minzoom: 0,
        maxzoom: NIGHT_SHADE_MAX_ZOOM,
      });
    }
    const anchor = nightAnchorId(map);
    const lightsAnchor = nightLightsAnchorId(map);
    if (!map.getLayer(NIGHT_SHADE_LAYER_ID)) {
      map.addLayer?.(
        {
          id: NIGHT_SHADE_LAYER_ID,
          type: "raster",
          source: NIGHT_SHADE_SOURCE_ID,
          paint: {
            "raster-opacity": 1,
            "raster-resampling": "linear",
            "raster-fade-duration": 0,
          },
        },
        anchor,
      );
    } else if (anchor) {
      map.moveLayer?.(NIGHT_SHADE_LAYER_ID, anchor);
    }

    if (options.lights) {
      const lightsMaxZoom = options.lightsMaxZoom ?? NIGHT_LIGHTS_MAX_ZOOM;
      const existing = map.getSource(NIGHT_LIGHTS_SOURCE_ID) as { maxzoom?: number } | undefined;
      // 초경량 모드를 켜고 끌 때 상한이 달라지면 소스를 새로 만든다
      if (existing && existing.maxzoom !== undefined && existing.maxzoom !== lightsMaxZoom) {
        if (map.getLayer(NIGHT_LIGHTS_LAYER_ID)) map.removeLayer?.(NIGHT_LIGHTS_LAYER_ID);
        map.removeSource?.(NIGHT_LIGHTS_SOURCE_ID);
      }
      if (!map.getSource(NIGHT_LIGHTS_SOURCE_ID)) {
        map.addSource?.(NIGHT_LIGHTS_SOURCE_ID, {
          type: "raster",
          tiles: [nightLightsTileUrl(options.sun)],
          tileSize: NIGHT_TILE_PX,
          minzoom: 0,
          maxzoom: lightsMaxZoom,
          attribution: NIGHT_LIGHTS_ATTRIBUTION,
        });
      }
      if (!map.getLayer(NIGHT_LIGHTS_LAYER_ID)) {
        map.addLayer?.(
          {
            id: NIGHT_LIGHTS_LAYER_ID,
            type: "raster",
            source: NIGHT_LIGHTS_SOURCE_ID,
            paint: {
              "raster-opacity": NIGHT_LIGHTS_RASTER_OPACITY,
              "raster-resampling": "linear",
              "raster-fade-duration": 0,
            },
          },
          lightsAnchor,
        );
      } else {
        // 진영 면 위·경로·마커·전선·라벨 아래를 지킨다. React 레이어가 늦게 붙어 밀렸으면 여기서 되돌린다.
        map.moveLayer?.(NIGHT_LIGHTS_LAYER_ID, lightsAnchor);
      }
    } else if (map.getLayer(NIGHT_LIGHTS_LAYER_ID)) {
      map.removeLayer?.(NIGHT_LIGHTS_LAYER_ID);
      if (map.getSource(NIGHT_LIGHTS_SOURCE_ID)) map.removeSource?.(NIGHT_LIGHTS_SOURCE_ID);
    }

    appliedSunKeys.set(map as object, key);
  } catch {
    /* 소스·레이어 조작 실패 — 밤 레이어 없이 지도는 정상 동작 */
  }
}

/** 지금 지도에 올라간 태양 키 (프레임 갱신 판단용) */
export function nightSideAppliedKey(map: NightLayerMap): string | undefined {
  return appliedSunKeys.get(map as object);
}

type ProtocolHost = {
  addProtocol: (name: string, loadFn: NightProtocolHandler) => void;
};

let protocolsRegistered = false;

/** 프로토콜은 전역 한 번만 — 지도가 여러 번 떠도 재등록하지 않는다 */
export function registerNightTileProtocols(host: ProtocolHost): void {
  if (protocolsRegistered) return;
  protocolsRegistered = true;
  host.addProtocol(NIGHT_SHADE_PROTOCOL, loadNightShadeTile);
  host.addProtocol(NIGHT_LIGHTS_PROTOCOL, loadNightCityLightsTile);
}

/** 테스트용 — 등록 상태를 되돌린다 */
export function resetNightTileProtocolsForTests(): void {
  protocolsRegistered = false;
}
