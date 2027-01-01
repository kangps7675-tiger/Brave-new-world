/**
 * 밤의 지구 — 실시간 낮/밤 경계 음영과 바탕지도 벡터 불빛.
 *
 * ── 무엇을 그리나 ────────────────────────────────────────────────
 * ① `night-side-shade` — 태양 고도로 계산한 밤 반구 음영. 경계가 아니라 넓게 번지는
 *    그라디언트다(태양 고도 +1.7° → −11°). 깊은 밤은 짙은 남색(알파 0.94)으로 지형을
 *    눌러 버리고, 경계 쪽으로 갈수록 따뜻한 호박색 안개가 옅게 남는다. 지구본 위에서
 *    경계가 칼로 자른 띠로 보이지 않게 하려는 것이고, 극점을 감싸는 링을 그리고 있지
 *    않으므로 그린란드·남극이 대낮 색으로 남는 감김 사고도 없다.
 * ② 낮 쪽 햇빛 — ①과 같은 타일에 같은 태양 고도 값으로 칠한다. 태양이 높은 곳이 환하게
 *    밝고 경계 쪽은 호박빛이 옅게 낀다. 알파는 경계 쪽 10%, 직하점 18%까지다. 밤 음영과 한 장이라
 *    낮/밤 경계가 어긋날 수 없다.
 * ③ 도시 불빛 — 위성 야경 타일은 쓰지 않는다. 줌 10까지는 `nightLightsGlobal.ts`의 Natural Earth
 *    벡터(도시 점·도시 면적·고속도로)가, 줌 7.5부터는 이 파일의 `CITY_GLOW_SPECS`(바탕지도 타일의
 *    길·건물·가로등 점)가 맡는다. 둘 다 지도 컴포넌트가 직접 레이어로 올리고, 세기는 밤의 정도로 맞춘다.
 *
 * ── 갱신 ────────────────────────────────────────────────────────
 * 태양 위치는 1분에 0.25° 움직인다. 타일 URL에 태양 위치를 0.5° 단위로 박아 두고,
 * 그 값이 바뀔 때만 소스를 갈아 끼운다(2분에 한 번). 경계 페이드 폭이 12°라 0.5°
 * 점프는 보이지 않는다. 카메라 이동과는 무관하게 도는 타이머라 드래그·줌 중 재렌더는 없다.
 */

import {
  NIGHT_FADE_DEEP_SIN,
  NIGHT_FADE_DAY_SIN,
  latitudeForTileRow,
  longitudeForTileCol,
  nightWeightsFromSines,
  sinElevationForTile,
  solarSinElevation,
  type SubsolarPoint,
} from "@/lib/solarTerminator";

/** MapLibre 커스텀 프로토콜 — 밤 음영과 야경 타일 */
export const NIGHT_SHADE_PROTOCOL = "nightshade";

export const NIGHT_SHADE_SOURCE_ID = "night-side-shade-source";
export const NIGHT_SHADE_LAYER_ID = "night-side-shade";

/**
 * 진영 면 레이어 — 도시 불빛은 이 묶음 위에 올라가야 은은한 진영 빛깔에 가리지 않는다(`placeNightLightsAboveBlocs`).
 * MapGlobeView가 그리는 순서(축 위성국 → 축 허브 → 동맹 → 지경학)의 면·경계 쌍이다.
 */
export const BLOC_COUNTRY_LAYER_IDS: readonly string[] = [
  "axis-satellite-countries-fill",
  "axis-satellite-countries-outline",
  "axis-hub-countries-fill",
  "axis-hub-countries-outline",
  "allied-bloc-countries-fill",
  "allied-bloc-countries-outline",
  "swing-bloc-countries-fill",
  "swing-bloc-countries-outline",
];

/** 타일 한 장의 픽셀 크기 — GIBS Level8 행렬과 같은 256 */
export const NIGHT_TILE_PX = 256;
/** 음영은 매끄러운 스칼라 장이라 줌 5 위로는 타일을 더 받을 이유가 없다 */
export const NIGHT_SHADE_MAX_ZOOM = 5;
/** 깊은 밤 음영 알파 — 지형을 눌러 도시 불빛이 떠 보이게 하는 값(낮 지형이 밝아진 만큼 더 깊게 누른다) */
export const NIGHT_SHADE_ALPHA = 0.94;
/** 시가지 바탕 면 불빛 레이어 id (기존) */
export const CITY_GLOW_LAYER_ID = "night-city-glow";
/** 시가지 불빛의 따뜻한 색 — 야경 위성 사진의 나트륨등 색에 맞춘다 */
export const CITY_GLOW_COLOR = "#ffc66e";
/** 한밤의 시가지 바탕 면 불투명도 상한. 길·건물 불빛이 주인공이라 옅게 깐다(2026-12-19 23:05 확대 광도 상향: 0.08→0.16) */
export const CITY_GLOW_MAX_OPACITY = 0.16;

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
  /** 있으면 이 줌 구간에서 max에서 0으로 다시 꺼진다(면 칠처럼 확대하면 빠져야 하는 층) */
  fadeOutFrom?: number;
  fadeOutTo?: number;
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
 * 약한 기기·초경량 모드의 한도. 길 선 세 종류와 큰 길 가로등만 올린다.
 * 지도 줌 상한(`MAPLIBRE_LITE_MAX_ZOOM`, 20)과 같은 값이다 — 줌 14에서 멈추면 저사양 모드로
 * 더 들어갔을 때 바탕지도 도로망(숨김)을 대신하던 불빛 길이 끊긴다. 소스의 타일 원본 줌(14)은
 * 그대로라 줌 14 위는 MapLibre overzoom이고 새 타일을 받지 않는다.
 */
export const CITY_GLOW_LITE_MAX_ZOOM = 20;

/** 레이어의 `maxzoom`. MapLibre는 이 줌 이상에서 레이어를 숨기므로 상한 줌(20)과 같게 두면 맨 끝 줌에서 불빛이 꺼진다. */
export const CITY_GLOW_LITE_LAYER_MAXZOOM = CITY_GLOW_LITE_MAX_ZOOM + 0.5;

/** 기기 등급에 맞는 불빛 레이어 목록 */
export function cityGlowSpecsFor(lite: boolean): readonly CityGlowSpec[] {
  return lite ? CITY_GLOW_SPECS.filter((s) => s.lite) : CITY_GLOW_SPECS;
}

/**
 * 전 세계 야경(Natural Earth `night-lights-*`)의 레이어 id 앞자리. 두 파일이 서로를 import하면
 * 순환 참조가 되므로 `nightSideLayer`는 id를 직접 알지 않고 이 앞자리로만 알아본다.
 */
export const NIGHT_LIGHTS_LAYER_ID_PREFIXES: readonly string[] = ["night-places-", "night-urban-", "night-roads-"];

export const CITY_GLOW_SPECS: readonly CityGlowSpec[] = [
  {
    id: CITY_GLOW_LAYER_ID,
    type: "fill",
    sourceLayer: "landuse",
    filter: ["in", ["get", "class"], ["literal", ["residential", "commercial", "retail", "industrial"]]],
    minzoom: 6.5,
    fadeFrom: 6.5,
    fadeTo: 8,
    fadeOutFrom: 11.5,
    fadeOutTo: 13.5,
    // 2026-12-19 23:05 "야경 확대해도 밝게 보였으면 해": 0.08→0.16. 바탕 시가지 면이 밤에 꺼진 검정으로 남지 않게 두 배로 올렸다.
    // 2026-12-31 ISS 톤 — 상업·유통(푸른 흰빛 #d9ebff)·공업(푸른 연두 #e4ffbf)을 빼고 전부 따뜻한 앰버·골드로 정돈했다
    // (ISS 야간 사진의 도시 불빛은 나트륨등의 호박색 하나로 보인다).
    max: CITY_GLOW_MAX_OPACITY,
    color: ["match", ["get", "class"], "residential", "#ffb15c", ["commercial", "retail"], "#ffd79a", "industrial", "#ffc98a", "#ffc66e"],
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
    minzoom: 7.2,
    fadeFrom: 7.2,
    fadeTo: 9.4,
    // 2026-12-19 23:05 확대 광도 상향: 0.28→0.5, 줌 12 폭 6→8·번짐 6→8로 시가지가 한 덩어리로 밝게 보이게
    max: 0.42,
    color: ["match", ["get", "class"], ["motorway", "trunk"], "#ff9a3c", "primary", "#ffab55", "#ffb86a"],
    width: ["interpolate", ["linear"], ["zoom"], 9, 3.2, 12, 8, 15, 14, 18, 24],
    blur: ["interpolate", ["linear"], ["zoom"], 9, 4, 12, 6.5, 15, 9],
  },
  {
    id: "night-road-glow-major",
    type: "line",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
    minzoom: 7.2,
    fadeFrom: 7.2,
    fadeTo: 8.2,
    // 2026-12-19 23:05 확대 광도 상향: 0.9→1.0, 줌 12 폭 2.1→2.9·줌 16 4.9→5.8, 번짐도 함께 올려 확대해도 간선도로가 굵고 밝게 남는다
    max: 1,
    color: ["match", ["get", "class"], ["motorway", "trunk"], "#ffc061", "primary", "#ffe3a6", "#fff0cf"],
    lite: true,
    width: ["interpolate", ["linear"], ["zoom"], 8, 1.2, 12, 2.9, 16, 5.8, 20, 10],
    blur: ["interpolate", ["linear"], ["zoom"], 8, 0.8, 14, 2.4, 20, 3.6],
  },
  {
    id: "night-road-glow-mid",
    type: "line",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["secondary", "tertiary"]]],
    minzoom: 8.2,
    fadeFrom: 8.2,
    fadeTo: 9.6,
    // 2026-12-19 23:05 확대 광도 상향: 0.85→1.0, 폭·번짐을 30~40% 올렸다
    max: 1,
    color: ["match", ["get", "class"], "secondary", "#ffe9bd", "#fff6e2"],
    lite: true,
    width: ["interpolate", ["linear"], ["zoom"], 10, 0.95, 14, 2.2, 17, 3.8, 20, 6],
    blur: ["interpolate", ["linear"], ["zoom"], 10, 0.7, 16, 2, 20, 2.8],
  },
  {
    id: "night-road-glow-minor",
    type: "line",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["minor", "service"]]],
    minzoom: 8.6,
    fadeFrom: 8.6,
    fadeTo: 10,
    // 2026-12-19 23:05 확대 광도 상향: 0.8→1.0, 폭·번짐을 30~40% 올렸다(골목 길이 확대 중에 실오라기처럼 얇아지지 않게)
    max: 1,
    color: ["match", ["get", "class"], "service", "#eef6ff", "#ffe3b8"],
    width: ["interpolate", ["linear"], ["zoom"], 10, 0.8, 13, 1.4, 15, 2.2, 18, 4, 20, 6],
    blur: ["interpolate", ["linear"], ["zoom"], 10, 0.6, 17, 1.9, 20, 2.6],
    lite: true,
  },
  {
    // 점묘 — 가로등. 간격은 화면 px가 아니라 거의 미터로 고정한다(줌이 하나 오르면 px 간격이 두 배).
    // 줌 14에서 3px, 17에서 24px이면 지표면 약 30m 간격이다. 숫자는 실측이 아니라 시작값이다.
    id: "night-lamps-a",
    type: "symbol",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["secondary", "tertiary", "minor", "service"]]],
    minzoom: 10,
    fadeFrom: 10,
    fadeTo: 11.5,
    // 2026-12-19 23:05 확대 광도 상향: 0.8→0.92, 점 크기를 30% 올려(줌 12 0.48→0.6·줌 15 0.84→1.05) 가로등 점줄이 밝게 이어지게
    max: 0.92,
    symbol: {
      placement: "line",
      // 줌 14 아래는 한 칸이 너무 넓어 미터 간격을 지킬 수 없으니 px 간격을 조금씩 줄여 확대할수록 촘촘해지게 한다.
      spacing: ["interpolate", ["linear"], ["zoom"], 11, 5, 12, 4.2, 13, 3.6, 14, 3, 15, 6, 16, 12, 17, 24],
      size: ["interpolate", ["linear"], ["zoom"], 11, 0.42, 12, 0.6, 13.8, 0.85, 15, 1.05, 17, 1.4, 19, 1.9, 20, 2.2],
      image: ["match", ["get", "class"], ["motorway", "trunk"], "night-lamp-sodium", "primary", "night-lamp-amber", "secondary", "night-lamp-amber", "tertiary", "night-lamp-warm", "minor", "night-lamp-warm", "night-lamp-cool"],
    },
  },
  {
    // 같은 길에 간격이 다른 점줄을 한 겹 더 얹는다(약 43m). 주기가 달라 자로 잰 듯 서지 않는다.
    id: "night-lamps-b",
    type: "symbol",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["secondary", "tertiary", "minor", "service"]]],
    minzoom: 11.5,
    fadeFrom: 11.5,
    fadeTo: 12.5,
    // 2026-12-19 23:05 확대 광도 상향: 0.55→0.8, 점 크기 30% 상향
    max: 0.8,
    symbol: {
      placement: "line",
      spacing: ["interpolate", ["linear"], ["zoom"], 12.5, 6.5, 13, 5.6, 14, 4.3, 15, 8.6, 16, 17.2, 17, 34.4],
      size: ["interpolate", ["linear"], ["zoom"], 12.5, 0.42, 13.8, 0.72, 15, 0.9, 17, 1.2, 19, 1.7, 20, 2],
      image: ["match", ["get", "class"], ["secondary", "tertiary"], "night-lamp-warm", "minor", "night-lamp-cool", "night-lamp-green"],
    },
  },
  {
    // 큰 길은 간격이 넓고 점이 크다(약 50m).
    id: "night-lamps-major",
    type: "symbol",
    sourceLayer: "transportation",
    filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
    minzoom: 9.5,
    fadeFrom: 9.5,
    fadeTo: 11,
    // 2026-12-19 23:05 확대 광도 상향: 0.8→0.94, 점 크기를 30% 올려(줌 13.5 0.68→0.88) 큰 길 가로등이 먼저 밝게 들어온다
    max: 0.94,
    symbol: {
      placement: "line",
      spacing: ["interpolate", ["linear"], ["zoom"], 10.5, 7, 12, 6, 14, 5, 15, 10, 16, 20, 17, 40],
      size: ["interpolate", ["linear"], ["zoom"], 10.5, 0.5, 13.5, 0.88, 17, 1.45, 19, 2, 20, 2.3],
      image: ["match", ["get", "class"], ["motorway", "trunk"], "night-lamp-sodium", "night-lamp-amber"],
    },
    lite: true,
  },
  {
    // 건물마다 불 켜진 창 하나. 다각형 위의 점 배치는 건물당 한 점을 찍는다.
    id: "night-building-dots",
    type: "symbol",
    sourceLayer: "building",
    filter: null,
    minzoom: 12.5,
    fadeFrom: 12.5,
    fadeTo: 13.5,
    // 2026-12-19 23:05 확대 광도 상향: 0.85→0.9, 점 크기 30% 상향
    max: 0.9,
    symbol: {
      placement: "point",
      size: ["interpolate", ["linear"], ["zoom"], 12.5, 0.46, 13.8, 0.8, 15, 1.22, 16, 1.65, 19, 2.6, 20, 2.9],
      image: ["match", ["%", ["round", ["+", ["coalesce", ["id"], 0], ["*", ["coalesce", ["get", "render_height"], 0], 13]]], 8], [0, 1], "night-lamp-sodium", [2, 3], "night-lamp-amber", [4, 5], "night-lamp-warm", 6, "night-lamp-cool", "night-lamp-green"],
    },
  },
  {
    id: "night-building-glow",
    type: "fill",
    sourceLayer: "building",
    filter: null,
    minzoom: 12.5,
    fadeFrom: 12.5,
    fadeTo: 13.6,
    // 2026-12-19 23:05 확대 광도 상향: 0.1→0.24, 바탕 건물 면도 따뜻한 빛을 받게 한다
    max: 0.24,
    color: "#d69a4a",
  },
];

/** 이 묶음에 속한 레이어 id — 순서(아래→위)도 `CITY_GLOW_SPECS`와 같다 */
export const CITY_GLOW_LAYER_IDS: readonly string[] = CITY_GLOW_SPECS.map((s) => s.id);

/** 불빛 점 이미지 이름 — 색마다 하나. 실제 야경처럼 가로등·창의 색이 한 가지가 아니다 */
export const NIGHT_LAMP_SPRITE_SIZE = 12;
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
      // 2026-12-19 23:05 확대 광도 상향: 심지 0.2→0.24, 번짐 0.55→0.6·0.55→0.62로 점 하나하나의 광도를 올려 가로등 점줄이 확대해도 밝게 읽힌다
      const core = Math.exp(-((d / 0.24) ** 2)); // 밝은 심지
      const bloom = Math.exp(-((d / 0.6) ** 2)) * 0.62; // 번짐
      const alpha = Math.max(0, Math.min(1, core + bloom)) * (d >= 1 ? 0 : 1);
      const t = Math.min(1, core * 1.6); // 심지일수록 core 색에 가깝다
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
export function cityGlowOpacity(spec: CityGlowSpec, nightWeight: number, scale = 1): unknown {
  const w = Math.max(0, Math.min(1, nightWeight));
  const peak = Number((spec.max * w * (Number.isFinite(scale) ? scale : 1)).toFixed(3));
  if (spec.fadeOutFrom != null && spec.fadeOutTo != null) {
    return ["interpolate", ["linear"], ["zoom"], spec.fadeFrom, 0, spec.fadeTo, peak, spec.fadeOutFrom, peak, spec.fadeOutTo, 0];
  }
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
export const DAY_LIGHT_LOW_ALPHA = 0.09;
/** 높은 해가 가장 밝은 쪽(직하점)에서의 알파와 곡선 지수 — 낮은 해 구간도 빠르게 밝아지게 1.3 */
export const DAY_LIGHT_HIGH_ALPHA = 0.13;
export const DAY_LIGHT_HIGH_GAMMA = 1.3;

/**
 * 베이스맵 톤별 낮/밤 음영.
 * - terrain: 위성 지형이 대낮 색으로 밝아지도록 따뜻한 흰빛을 얹는다(기본값, 기존 그대로).
 * - intel: 시커먼 다크 지구본 톤을 지키면서도 실시간 낮/밤이 보이게 한다.
 *   낮 쪽은 위성색 없이 짙은 다크 슬레이트·네이비로만 살짝 들고, 밤 쪽은 더 깊은 블랙으로 눌러
 *   야경 불빛이 선명하게 대비된다.
 */
export type NightShadeTone = "terrain" | "intel";

/** 인텔 밤 바탕 — 위성 모드의 짙은 남색([3,6,15])보다 더 깊은 블랙. 2026-12-19 23:05 "인텔모드도 야경 지형모드 급"으로 한 단계 올렸다(합 21) */
export const INTEL_NIGHT_NAVY_RGB: readonly [number, number, number] = [3, 6, 12];
/** 인텔 한밤 음영 알파 — 지형(0.94)보다 더 눌러 야경 불빛이 또렷하게 뜬다 */
export const INTEL_NIGHT_SHADE_ALPHA = 0.95;
/** 인텔 낮 햇빛 — 다크 슬레이트·네이비(따뜻한 흰빛을 쓰지 않는다) */
export const INTEL_DAY_LIGHT_LOW_RGB: readonly [number, number, number] = [72, 96, 128];
export const INTEL_DAY_LIGHT_HIGH_RGB: readonly [number, number, number] = [96, 128, 172];
export const INTEL_DAY_LIGHT_LOW_ALPHA = 0.1;
export const INTEL_DAY_LIGHT_HIGH_ALPHA = 0.2;

/** 태양 위치를 URL에 박는 단위(도) — 0.5°면 2분마다 한 번 갈아 끼운다 */
export const NIGHT_SUN_STEP_DEG = 0.5;
/** 부드러운 이동(일반 기기·모션 줄이기 아님)에서 쓰는 촘촘한 단위 — 0.125°면 약 30초마다 */
export const NIGHT_SUN_SMOOTH_STEP_DEG = 0.125;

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

/** layerId 바로 다음 자리에 beforeId가 있는지 — 이미 있으면 moveLayer를 부를 이유가 없다 */
function layerAlreadyBefore(map: NightLayerMap, layerId: string, beforeId: string): boolean {
  try {
    const layers = map.getStyle()?.layers ?? [];
    const layerIndex = layers.findIndex((layer) => layer.id === layerId);
    if (layerIndex < 0) return false;
    const beforeIndex = layers.findIndex((layer) => layer.id === beforeId);
    return beforeIndex >= 0 && layerIndex + 1 === beforeIndex;
  } catch {
    return false;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 밤 정도 → 음영 한 픽셀의 색과 알파. 순수 함수(테스트 대상) */
export function nightShadeColor(
  weight: number,
  tone: NightShadeTone = "terrain",
): {
  r: number;
  g: number;
  b: number;
  a: number;
} {
  const w = clamp(weight, 0, 1);
  const nightRgb = tone === "intel" ? INTEL_NIGHT_NAVY_RGB : NIGHT_NAVY_RGB;
  const maxAlpha = tone === "intel" ? INTEL_NIGHT_SHADE_ALPHA : NIGHT_SHADE_ALPHA;

  /** 종 모양 가중치 — center에서 1, width만큼 벗어나면 0 */
  const bell = (center: number, width: number) =>
    smoothstep(1, 0, Math.abs(w - center) / width);

  // 바탕은 짙은 남색. 밤의 정도가 그대로 불투명도가 된다(지형을 눌러 버리는 부분)
  let r = nightRgb[0];
  let g = nightRgb[1];
  let b = nightRgb[2];
  let a = w * maxAlpha;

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
export function daySunlightColor(
  sinElevation: number,
  tone: NightShadeTone = "terrain",
): {
  r: number;
  g: number;
  b: number;
  a: number;
} {
  if (sinElevation <= NIGHT_FADE_DAY_SIN) return { r: 0, g: 0, b: 0, a: 0 };
  const lowRgb = tone === "intel" ? INTEL_DAY_LIGHT_LOW_RGB : DAY_LIGHT_LOW_RGB;
  const highRgb = tone === "intel" ? INTEL_DAY_LIGHT_HIGH_RGB : DAY_LIGHT_HIGH_RGB;
  const maxLowAlpha = tone === "intel" ? INTEL_DAY_LIGHT_LOW_ALPHA : DAY_LIGHT_LOW_ALPHA;
  const maxHighAlpha = tone === "intel" ? INTEL_DAY_LIGHT_HIGH_ALPHA : DAY_LIGHT_HIGH_ALPHA;
  // 경계에서 알파 0으로 시작해 밤 음영과 이어진다
  const rise = smoothstep(NIGHT_FADE_DAY_SIN, NIGHT_FADE_DAY_SIN + 0.1, sinElevation);
  const lowBell = smoothstep(
    1,
    0,
    Math.abs(sinElevation - DAY_LIGHT_LOW_CENTER_SIN) / DAY_LIGHT_LOW_WIDTH_SIN,
  );
  const lowA = lowBell * maxLowAlpha;
  const high = Math.pow(clamp((sinElevation - 0.1) / 0.9, 0, 1), DAY_LIGHT_HIGH_GAMMA);
  const highA = high * maxHighAlpha;
  const a = clamp((lowA + highA * (1 - lowA)) * rise, 0, 1);
  if (a <= 0.0001) return { r: 0, g: 0, b: 0, a: 0 };
  // 두 빛을 알파 비율로 섞는다: 낮은 해일수록 호박색, 높을수록 흰색
  const mix = lowA + highA <= 0 ? 0 : highA / (lowA + highA);
  return {
    r: Math.round(lowRgb[0] * (1 - mix) + highRgb[0] * mix),
    g: Math.round(lowRgb[1] * (1 - mix) + highRgb[1] * mix),
    b: Math.round(lowRgb[2] * (1 - mix) + highRgb[2] * mix),
    a: Math.round(a * 255),
  };
}

type ShadeColor = { r: number; g: number; b: number; a: number };
const DAY_LUT_STEPS = 512;
const DAY_LUT_SPAN = 1 - NIGHT_FADE_DAY_SIN;

/** 알파를 0~255로 양자화한 조회표 — 모듈 로드 때 한 번만 만든다(타일마다 다시 만들지 않는다) */
function buildNightShadeLut(tone: NightShadeTone): readonly ShadeColor[] {
  const lut: ShadeColor[] = [];
  for (let step = 0; step <= 256; step += 1) lut.push(nightShadeColor(step / 256, tone));
  return lut;
}

/** 낮 햇빛 조회표 — 고도 sin을 0.03~1에서 512단계로 나눈다. 역시 모듈 상수로 한 번만 만든다 */
function buildDayLightLut(tone: NightShadeTone): readonly ShadeColor[] {
  const lut: ShadeColor[] = [];
  for (let step = 0; step <= DAY_LUT_STEPS; step += 1) {
    lut.push(daySunlightColor(NIGHT_FADE_DAY_SIN + (step / DAY_LUT_STEPS) * DAY_LUT_SPAN, tone));
  }
  return lut;
}

const NIGHT_SHADE_LUT: readonly ShadeColor[] = buildNightShadeLut("terrain");
const NIGHT_SHADE_INTEL_LUT: readonly ShadeColor[] = buildNightShadeLut("intel");
const DAY_LIGHT_LUT: readonly ShadeColor[] = buildDayLightLut("terrain");
const DAY_LIGHT_INTEL_LUT: readonly ShadeColor[] = buildDayLightLut("intel");

/** 밤 정도 배열 → RGBA 버퍼. 캔버스 없이 돌아 vitest에서 그대로 검증한다 */
export function paintNightShadePixels(
  weights: Float32Array | number[],
  out?: Uint8ClampedArray,
  /** 태양 고도 sin 배열 — 주면 낮 쪽에 햇빛을 얹는다. 없으면 밤 음영만 */
  sines?: Float32Array | number[],
  tone: NightShadeTone = "terrain",
): Uint8ClampedArray {
  const count = weights.length;
  const data = out ?? new Uint8ClampedArray(count * 4);
  const nightLut = tone === "intel" ? NIGHT_SHADE_INTEL_LUT : NIGHT_SHADE_LUT;
  const dayLut = tone === "intel" ? DAY_LIGHT_INTEL_LUT : DAY_LIGHT_LUT;
  for (let i = 0; i < count; i += 1) {
    let color = nightLut[Math.round(clamp(weights[i], 0, 1) * 256)] ?? nightLut[0];
    if (sines && weights[i] <= 0) {
      const sin = sines[i] ?? 0;
      if (sin > NIGHT_FADE_DAY_SIN) {
        const idx = Math.round(clamp((sin - NIGHT_FADE_DAY_SIN) / DAY_LUT_SPAN, 0, 1) * DAY_LUT_STEPS);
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

/**
 * 밤 음영 타일을 굽는 해상도 — 256×256 대신 64×64로 굽고 캔버스 선형 보간으로 늘린다.
 * 밤 음영은 "박명이 넓게 번지는 느낌"만 주면 되므로 픽셀 연산이 16배(65,536→4,096) 준다.
 * 타일 주소·소스 tileSize는 그대로 256을 쓴다 — 결과 ImageBitmap만 256으로 늘려 돌려준다.
 */
export const NIGHT_SHADE_BAKE_PX = 64;
export type NightShadeTileMode = "day" | "night" | "blend";
const TILE_MODE_SAMPLES = 5;

/**
 * 타일 전체가 완전한 낮/밤인지 5×5 표본(모서리·변·가운데)으로 먼저 판정한다.
 * 완전한 밤이면 단색 1×1, 완전한 낮이면 2×2 낮 햇빛 타일로 64×64 루프를 건너뛴다.
 */
export function nightShadeTileMode(
  z: number,
  x: number,
  y: number,
  sun: SubsolarPoint,
): NightShadeTileMode {
  let minSin = Infinity;
  let maxSin = -Infinity;
  const last = NIGHT_TILE_PX - 1;
  for (let sy = 0; sy < TILE_MODE_SAMPLES; sy += 1) {
    const row = Math.round((sy / (TILE_MODE_SAMPLES - 1)) * last);
    const lat = latitudeForTileRow(z, y, row, NIGHT_TILE_PX);
    for (let sx = 0; sx < TILE_MODE_SAMPLES; sx += 1) {
      const col = Math.round((sx / (TILE_MODE_SAMPLES - 1)) * last);
      const lon = longitudeForTileCol(z, x, col, NIGHT_TILE_PX);
      const sin = solarSinElevation(lat, lon, sun);
      if (sin < minSin) minSin = sin;
      if (sin > maxSin) maxSin = sin;
    }
  }
  if (maxSin <= NIGHT_FADE_DEEP_SIN) return "night";
  if (minSin >= NIGHT_FADE_DAY_SIN) return "day";
  return "blend";
}

/** 박명·경계 타일 한 장을 저해상도(기본 64×64)로 굽는다 — 순수 함수(테스트 대상) */
export function paintNightShadeTilePixels(
  z: number,
  x: number,
  y: number,
  sun: SubsolarPoint,
  size: number = NIGHT_SHADE_BAKE_PX,
  tone: NightShadeTone = "terrain",
): Uint8ClampedArray {
  const sines = sinElevationForTile(z, x, y, size, size, sun);
  const weights = nightWeightsFromSines(sines);
  return paintNightShadePixels(weights, undefined, sines, tone);
}

/**
 * 완전한 낮 타일의 2×2 햇빛 색(왼위·오른위·왼아래·오른아래). 낮에는 밤 음영이 0이라
 * 낮 햇빛만 남는다 — 네 모서리 값이면 나머지는 GPU 선형 보간에 맡긴다.
 */
export function paintDayLightCorners(
  z: number,
  x: number,
  y: number,
  sun: SubsolarPoint,
  tone: NightShadeTone = "terrain",
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(2 * 2 * 4);
  const last = NIGHT_TILE_PX - 1;
  const lats = [
    latitudeForTileRow(z, y, 0, NIGHT_TILE_PX),
    latitudeForTileRow(z, y, last, NIGHT_TILE_PX),
  ];
  const lons = [
    longitudeForTileCol(z, x, 0, NIGHT_TILE_PX),
    longitudeForTileCol(z, x, last, NIGHT_TILE_PX),
  ];
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const c = daySunlightColor(solarSinElevation(lats[row], lons[col], sun), tone);
      const o = (row * 2 + col) * 4;
      out[o] = c.r;
      out[o + 1] = c.g;
      out[o + 2] = c.b;
      out[o + 3] = c.a;
    }
  }
  return out;
}

/** 태양 위치 → 타일 URL 키 (기본 0.5° 양자화). 같은 키면 같은 타일이라 캐시가 산다 */
export function nightSunKey(sun: SubsolarPoint, stepDeg: number = NIGHT_SUN_STEP_DEG): string {
  const step = Number.isFinite(stepDeg) && stepDeg > 0 ? stepDeg : NIGHT_SUN_STEP_DEG;
  return `${Math.round(sun.lat / step)}_${Math.round(sun.lon / step)}`;
}

/** 타일 URL 키 → 태양 위치 (양자화된 값 그대로) */
export function sunFromNightKey(key: string, stepDeg: number = NIGHT_SUN_STEP_DEG): SubsolarPoint | null {
  const match = /^(-?\d+)_(-?\d+)$/.exec(key ?? "");
  if (!match) return null;
  const step = Number.isFinite(stepDeg) && stepDeg > 0 ? stepDeg : NIGHT_SUN_STEP_DEG;
  const lat = Number(match[1]) * step;
  const lon = Number(match[2]) * step;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

/** 타일 주소 호스트 — terrain은 예전 주소 그대로 두고, 인텔은 intel-sun으로 톤을 싣는다 */
const NIGHT_SHADE_TONE_HOST: Record<NightShadeTone, string> = {
  terrain: "sun",
  intel: "intel-sun",
};

export function nightShadeTileUrl(
  sun: SubsolarPoint,
  tone: NightShadeTone = "terrain",
  smooth = false,
): string {
  const host = `${NIGHT_SHADE_TONE_HOST[tone]}${smooth ? "-s" : ""}`;
  const step = smooth ? NIGHT_SUN_SMOOTH_STEP_DEG : NIGHT_SUN_STEP_DEG;
  return `${NIGHT_SHADE_PROTOCOL}://${host}/${nightSunKey(sun, step)}/{z}/{x}/{y}`;
}

export type NightTileRef = {
  sun: SubsolarPoint;
  tone: NightShadeTone;
  z: number;
  x: number;
  y: number;
};

export function parseNightTileUrl(url: string, protocol: string): NightTileRef | null {
  const pattern = new RegExp(
    `^${protocol}:\\/\\/(sun|intel-sun|sun-s|intel-sun-s)\\/(-?\\d+_-?\\d+)\\/(\\d+)\\/(\\d+)\\/(\\d+)$`,
  );
  const match = pattern.exec(url ?? "");
  if (!match) return null;
  const host = match[1];
  const smooth = host.endsWith("-s");
  const sun = sunFromNightKey(match[2], smooth ? NIGHT_SUN_SMOOTH_STEP_DEG : NIGHT_SUN_STEP_DEG);
  if (!sun) return null;
  const z = Number(match[3]);
  const x = Number(match[4]);
  const y = Number(match[5]);
  if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { sun, tone: host.startsWith("intel") ? "intel" : "terrain", z, x, y };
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

async function bitmapFromPixels(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
): Promise<ImageBitmap> {
  const scratch = createScratchCanvas(width, height);
  if (!scratch) throw new Error("night shade tile: 캔버스를 만들 수 없습니다");
  const image = scratch.ctx.createImageData(width, height);
  image.data.set(pixels);
  scratch.ctx.putImageData(image, 0, 0);
  return createImageBitmap(scratch.canvas);
}

/** 밤 음영 타일 — 네트워크 없이 태양 고도만으로 칠한다 */
export const loadNightShadeTile: NightProtocolHandler = async (params) => {
  const tile = parseNightTileUrl(params.url, NIGHT_SHADE_PROTOCOL);
  if (!tile) throw new Error(`night shade tile: 잘못된 주소 ${params.url}`);
  const mode = nightShadeTileMode(tile.z, tile.x, tile.y, tile.sun);
  if (mode === "night") {
    const c = nightShadeColor(1, tile.tone);
    return { data: await bitmapFromPixels(1, 1, new Uint8ClampedArray([c.r, c.g, c.b, c.a])) };
  }
  if (mode === "day") {
    return {
      data: await bitmapFromPixels(
        2,
        2,
        paintDayLightCorners(tile.z, tile.x, tile.y, tile.sun, tile.tone),
      ),
    };
  }
  const size = NIGHT_SHADE_BAKE_PX;
  const pixels = paintNightShadeTilePixels(tile.z, tile.x, tile.y, tile.sun, size, tile.tone);
  const low = createScratchCanvas(size, size);
  const out = createScratchCanvas(NIGHT_TILE_PX, NIGHT_TILE_PX);
  if (!low || !out) throw new Error("night shade tile: 캔버스를 만들 수 없습니다");
  const lowImage = low.ctx.createImageData(size, size);
  lowImage.data.set(pixels);
  low.ctx.putImageData(lowImage, 0, 0);
  out.ctx.imageSmoothingEnabled = true;
  out.ctx.imageSmoothingQuality = "high";
  out.ctx.drawImage(low.canvas, 0, 0, NIGHT_TILE_PX, NIGHT_TILE_PX);
  return { data: await createImageBitmap(out.canvas) };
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
    if (map.getLayer(NIGHT_SHADE_LAYER_ID)) map.removeLayer?.(NIGHT_SHADE_LAYER_ID);
    if (map.getSource(NIGHT_SHADE_SOURCE_ID)) map.removeSource?.(NIGHT_SHADE_SOURCE_ID);
  } catch {
    /* 스타일 교체(setStyle) 중이면 이미 정리됐을 수 있다 */
  }
  appliedSunKeys.delete(map as object);
}

/**
 * 밤 음영 레이어를 켜고 끈다. `sun`이 바뀌면 타일 주소만 갈아 끼운다.
 * 도시 불빛은 여기서 다루지 않는다. `nightLightsGlobal.ts`의 벡터 레이어를 지도 컴포넌트가 직접 올린다.
 * 실패해도 지도는 그대로 동작해야 하므로 전부 try 안에서 처리한다.
 */
export function applyNightSide(
  map: NightLayerMap,
  options: { on: boolean; sun: SubsolarPoint; tone?: NightShadeTone; smooth?: boolean },
): void {
  if (!options.on) {
    removeNightSide(map);
    return;
  }
  const tone: NightShadeTone = options.tone ?? "terrain";
  const smooth = options.smooth === true;
  const step = smooth ? NIGHT_SUN_SMOOTH_STEP_DEG : NIGHT_SUN_STEP_DEG;
  const key = nightSunKey(options.sun, step);
  // 지형(기본)은 예전 키 그대로, 인텔·부드러운 이동은 꼬리표를 붙여 같은 태양 위치에서도 타일을 갈아 끼우게 한다
  const appliedKey = `${key}${tone === "intel" ? "|intel" : ""}${smooth ? "|s" : ""}`;
  const applied = appliedSunKeys.get(map as object);

  try {
    if (applied !== undefined && applied !== appliedKey) {
      /*
       * 태양이 움직였거나 톤이 바뀌었다 — 타일 주소만 갈아 끼운다. setTiles가 없는 빌드에서는
       * 음영을 통째로 지우고 아래에서 같은 자리에 다시 얹는다(순서 유지).
       */
      if (hasSetTiles(map, NIGHT_SHADE_SOURCE_ID)) {
        (map.getSource(NIGHT_SHADE_SOURCE_ID) as TiledSource).setTiles?.([
          nightShadeTileUrl(options.sun, tone, smooth),
        ]);
      } else {
        removeNightSide(map);
      }
    }

    if (!map.getSource(NIGHT_SHADE_SOURCE_ID)) {
      map.addSource?.(NIGHT_SHADE_SOURCE_ID, {
        type: "raster",
        tiles: [nightShadeTileUrl(options.sun, tone, smooth)],
        tileSize: NIGHT_TILE_PX,
        minzoom: 0,
        maxzoom: NIGHT_SHADE_MAX_ZOOM,
      });
    }
    const anchor = nightAnchorId(map);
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
    } else if (anchor && !layerAlreadyBefore(map, NIGHT_SHADE_LAYER_ID, anchor)) {
      // moveLayer는 매번 스타일 변경과 전체 다시 그리기를 부른다 — 이미 자리에 있으면 건드리지 않는다
      map.moveLayer?.(NIGHT_SHADE_LAYER_ID, anchor);
    }

    appliedSunKeys.set(map as object, appliedKey);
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
}

/** 테스트용 — 등록 상태를 되돌린다 */
export function resetNightTileProtocolsForTests(): void {
  protocolsRegistered = false;
}
