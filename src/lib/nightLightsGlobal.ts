/**
 * 전 세계 야경 — 위성 사진 없이 벡터로 직접 깐다.
 *
 * 예전에는 NASA Black Marble 타일을 받아 다시 구웠다. 그 타일은 줌 8(한 칸 약 500m)에서 끝나서
 * 키우면 네모 칸이 깨져 보였다. 이제는 Natural Earth(퍼블릭 도메인)의 도시 면적·고속도로·도시 점을
 * `scripts/build-night-lights-vector.py`로 가볍게 줄여 `public/data/night-lights/`에 두고,
 * 지도 위에서 선과 점과 면으로 칠한다. 벡터라 어디까지 키워도 깨지지 않는다.
 *
 * 지구 전체가 보이는 줌(0~4.5)은 히트맵(`heat.json`)으로 뭉쳐 NASA 위성 야경처럼 보이게 하고, 점·도시 윤곽·선은 그 뒤에 올라온다.
 * `heat.json`의 점은 2026년 NASA GIBS VIIRS(Suomi NPP 계열 NOAA-20) 주야간 밴드 일일 복사휘도
 * (`VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance`) 0.05도 격자 한 칸에서 바로 뽑는다(2026-12-19).
 * 고립된 1~2칸 반점(잔여 구름·플레어)과 북위 60도 이상 도시 밖 유정·가스 플레어는 굽는 단계에서 뺐다.
 * 유정 화재는 이 히트맵이 아니라 전용 energyAnomalies(NASA FIRMS) 레이어에서 본다.
 * 약한 기기(lite)에서는 옅은 점 61%를 빼고 남은 가중치를 1.45배로 올려 점 39%만 그린다(NIGHT_HEAT_LITE_*).
 *
 * 줌 구간: 이 자료는 지구 전체~줌 13까지 맡고, 바탕지도 타일의 시가지·길·건물 불빛
 * (`CITY_GLOW_SPECS`, 줌 6.5부터)이 켜지는 동안 겹쳐 서서히 자리를 넘긴다. 도시 면 채우기는 2026-12-19
 * 필성 지시("면 채우기는 빼")로 뺐고, 도시 윤곽은 옅은 테두리 선만 남긴다.
 * 2026-12-19 23:05 "야경 확대해도 밝게 보였으면 해", "어느순간 밝은게 안보여": 줌 5~8에서 히트맵·도시 점·둘레 불빛이
 * 거의 사라지던 구멍을 세기·비율 상향과 페이드 끝(12→13) 연장으로 메우고, 가로등 점·건물 불빛은 그 전에 켜 둔다.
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
  glow: `${NIGHT_LIGHTS_DATA_BASE}/glow.json`,
  urban: `${NIGHT_LIGHTS_DATA_BASE}/urban.json`,
  roads: `${NIGHT_LIGHTS_DATA_BASE}/roads.json`,
  roadsMinor: `${NIGHT_LIGHTS_DATA_BASE}/roads-minor.json`,
} as const;

export type NightLightsSourceKey = keyof typeof NIGHT_LIGHTS_SOURCE_URLS;

export const NIGHT_LIGHTS_SOURCE_IDS: Record<NightLightsSourceKey, string> = {
  places: "night-lights-places",
  heat: "night-lights-heat",
  glow: "night-lights-glow",
  urban: "night-lights-urban",
  roads: "night-lights-roads",
  roadsMinor: "night-lights-roads-minor",
};

/**
 * 야경 GeoJSON 5개 파일(합계 약 17.4MB)은 첫 페인트와 지도 로드가 끝난 뒤 유휴 시간에
 * 한 파일씩 나눠 붙인다. 전부 한꺼번에 요청하면 메인 스레드에서 JSON 파싱이 길게 끊긴다.
 *
 * 순서는 «처음 보이는 줌이 낮은 레이어 → 높은 레이어»다.
 *  - glow(10.7MB, 압축 전송 약 2MB): NASA 2026 격자의 밝기 등고선 면. 일반 기기의 전역 야경 — 가장 먼저 보인다
 *  - heat(5.6MB): 약한 기기만 받는다. 줌 0~5.5 지구 전역 바닥칠
 *  - urban(4.1MB): 도시 테두리(줌 0~13) — 지구 전역부터 보인다
 *  - places(0.8MB): 작은 도시 점(줌 4.5~13)
 *  - roads(2.0MB): 큰 길(줌 7.5~13)
 *  - roadsMinor(4.9MB): 작은 길(줌 9.5~13) — 도시로 깊이 들어가야 보이므로 가장 뒤
 */
export const NIGHT_LIGHTS_DEFERRED_ORDER: readonly NightLightsSourceKey[] = [
  "glow",
  "heat",
  "urban",
  "places",
  "roads",
  "roadsMinor",
];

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
 * NASA 야경(등고선 면 `NIGHT_GLOW_BAND_COLORS`)과 같은 색감: 어두운 곳은 호박색(갈색·붉은 주황 없음), 중간은 호박색, 밝은 도심은 따뜻한 흰색으로 올라간다.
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
    "rgba(178,102,38,0)",
    0.12,
    `rgba(178,102,38,${a(0.5)})`,
    0.35,
    `rgba(232,148,64,${a(0.8)})`,
    0.65,
    `rgba(255,200,120,${a(0.92)})`,
    1,
    `rgba(255,240,205,${a(1)})`,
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
  /** 약한 기기에서만 올리는 레이어(일반 기기는 같은 자리를 다른 레이어가 맡는다) */
  liteOnly?: boolean;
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

/**
 * 약한 기기(lite) 히트맵 감량 — 가중치 0.3 미만의 옅은 점(전체 점의 약 61%)은 그리지 않고,
 * 남은 점의 가중치를 1.45배로 올려 전체 밀도를 맞춘다.
 * 2026-12-19 데이터 정리 후 점 319,379개 중 123,358개(38.6%)만 그려도 줌별 밝기 차이가
 * −0.85~−1.48% 안이었고 도시 벨트 밀도는 같은 것을 하네스 캡처로 확인했다(payload는 그대로 받고 GPU만 덜 쓴다).
 */
export const NIGHT_HEAT_LITE_MIN_W = 0.3;
export const NIGHT_HEAT_LITE_WEIGHT_SCALE = 1.45;
export const NIGHT_HEAT_LITE_FILTER = [">=", ["get", "w"], NIGHT_HEAT_LITE_MIN_W] as const;
export const NIGHT_HEAT_LITE_WEIGHT = [
  "min",
  1,
  ["*", ["get", "w"], NIGHT_HEAT_LITE_WEIGHT_SCALE],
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
export const HEAT_RADIUS_STOPS: readonly number[] = [0, 3, 4, 3, 5, Math.max(3, nightHeatRadiusPx(5)), 8, nightHeatRadiusPx(8), 10, 100];
/**
 * 히트맵(`night-places-heat`)은 지구 전역을 보는 저배율에서만 쓴다. 이 줌 이상에서는 레이어를 숨긴다.
 * 히트맵은 점 하나하나를 번짐(블러) 패스로 그려 고배율에서 점이 커질수록 GPU 부담이 커진다.
 * 그 위 구간의 도시 불빛은 점·도시 테두리·바탕지도 가로등 레이어가 이어받는다.
 */
export const NIGHT_HEAT_MAX_ZOOM = 5.5;

export const NIGHT_GLOW_BAND_COLORS = [
  "rgb(72,38,12)",
  "rgb(120,64,20)",
  "rgb(178,102,38)",
  "rgb(232,148,64)",
  "rgb(255,200,120)",
  "rgb(255,240,205)",
] as const;

/**
 * NASA 2026 VIIRS 격자의 밝기 등고선 면(`glow.json`, 6단계 띠). 점·히트맵 번짐 대신 위성 야경의 도시 모양을
 * 벡터 면으로 그대로 옮긴다. 띠는 서로 겹치지 않아 불투명도를 피처마다 밤낮 식으로 곱해도 쌓이지 않는다.
 * 줌 8~11에서 바탕지도 길·가로등 불빛(CITY_GLOW_SPECS)에 자리를 넘긴다. 숫자는 화면을 못 보고 잡은 시작값이다.
 */
const NIGHT_GLOW_SPEC: NightLightsGlobalSpec = {
  id: "night-glow-fill",
  kind: "fill",
  source: "glow",
  // 2026-12-26 필성 지시("야경이랑 확대해서 보이는 야경 자연스럽게"): 예전엔 줌 8까지 0.8을 쥐고 있다가 9.5~12에서 급히 빠져,
  // 5km 칸 모양 덩어리가 선명한 길 불빛과 같이 보이는 구간이 길었다. 줌 6부터 완만하게 내리고 12~13에 긴 꼬리를 둬서
  // 바탕지도 길·가로등이 올라오는 만큼 덩어리가 물러나게 한다(nightLightsGlobal.test.ts가 두 층 합이 줌 6~12에서 꺼지지 않는지 본다).
  stops: [
    [0, 1],
    [6, 1],
    [7, 0.9],
    [8, 0.7],
    [9, 0.48],
    [10, 0.28],
    [11, 0.12],
    [12, 0.04],
    [13, 0],
  ],
  max: 0.95,
  paint: {
    "fill-color": ["step", ["get", "b"], NIGHT_GLOW_BAND_COLORS[0], 2, NIGHT_GLOW_BAND_COLORS[1], 3, NIGHT_GLOW_BAND_COLORS[2], 4, NIGHT_GLOW_BAND_COLORS[3], 5, NIGHT_GLOW_BAND_COLORS[4], 6, NIGHT_GLOW_BAND_COLORS[5]],
    "fill-antialias": false,
  },
};

export const NIGHT_LIGHTS_GLOBAL_SPECS: readonly NightLightsGlobalSpec[] = [
  NIGHT_GLOW_SPEC,
  {
    // 옅은 바닥칠. 도시 테두리(`night-urban-edge`)와 도로 선이 지구 전체 줌부터 주인공이라, 이 층은 면이 1px도 안 되는 작은 도시와
    // 시골 불빛 자리를 메우는 정도로만 남긴다. 번져 보이던 광원은 여기서 왔다(2026-12-19, 필성 지시).
    // 같은 날 02:56 "광원 확실히 줄여야해"로 상한을 0.3→0.12, 세기·저밀도 알파·반경을 더 조였다.
    // 03:20 "광원 더 높여. nasa처럼 보이게 하되 막 번지지 않게": 번짐 억제는 반경·저밀도 알파·줌 페이드를 그대로 두고,
    // 상한 0.12→0.28, 세기 0.7→1.05, 고밀도 색 알파 0.52→0.78·0.8→1.0으로 올려 도심·도로만 NASA Black Marble처럼 밝게 만든다.
    // 면 채우기를 뺀 뒤로는 줌 5부터 12까지 바탕지도 길·건물 불빛(CITY_GLOW_SPECS 6.5~11+)과 겹치는 동안 서서히 옅어져 중간에 끊기지 않는다.
    // 2026-12-19 23:05 "야경 확대해도 밝게 보였으면 해", "어느순간 밝은게 안보여":
    // 줌 4→6에서 세기를 1.05→0.35로 떨어뜨리고 줌 5 이후 비율도 0.65→0.14→0으로 재빨리 줄여 도시로 당기는 동안
    // 히트맵이 거의 사라지던 구멍을 세기(줌 5~11 0.75~1.0 유지)와 비율(줌 5~11.5 완만)로 메운다. 반경·저밀도 알파는 그대로다.
    id: "night-places-heat",
    kind: "heatmap",
    source: "heat",
    liteOnly: true,
    stops: [
      [0, 1],
      [3, 1],
      [4.5, 0.95],
      [5.5, 0.9],
      [6.5, 0.82],
      [7.5, 0.72],
      [8.5, 0.58],
      [9.5, 0.42],
      [10.5, 0.24],
      [11.5, 0.08],
      [12, 0],
    ],
    max: 0.28,
    lite: true,
    paint: {
      // w는 heat.json이 2026 NASA VIIRS 복사휘도 0.05도 격자에서 칸마다 뽑은 값(0.1~1)이다. 위성이 본 밝기에서 바로 온다.
      "heatmap-weight": ["get", "w"],
      "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 0, 1.05, 4, 1.05, 5, 1.0, 6, 0.98, 8, 0.9, 10, 0.85, 11, 0.8, 12, 0.75],
      "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], ...HEAT_RADIUS_STOPS],
      "heatmap-color": [
        "interpolate",
        ["linear"],
        ["heatmap-density"],
        0,
        "rgba(255,200,120,0)",
        0.04,
        "rgba(160,105,50,0.06)",
        0.2,
        "rgba(240,172,98,0.28)",
        0.5,
        "rgba(255,216,152,0.78)",
        1,
        "rgba(255,246,225,1)",
      ],
    },
  },
  {
    // 면적이 없는 작은 도시·마을의 빛무리. 멀리서 볼 때 점으로 보이고(줌 3~4.5에서 서서히 켜짐), 줌 12에서 바탕지도 길·가로등에 자리를 넘긴다.
    // 2026-12-19 광원 축소: 상한 0.3→0.12, 번짐 0.7→0.4, 반경 약 1/3 줄여 넓은 주황 덩어리 대신 작은 점으로 남긴다.
    // 03:20 상향: 반경은 그대로 두고 상한 0.12→0.24, 번짐 0.4→0.35로 더 또렷하게 올린다(넓게 퍼지지 않는다).
    // 줌 6부터 13까지 촘촘히 줄어들며 바탕지도 CITY_GLOW_SPECS(6.5~11+)와 겹쳐 교대한다.
    // 2026-12-19 23:05 확대 광도 상향: 상한 0.24→0.26, 줌 7.5~12 비율을 올리고 끝을 12→13으로 늘려 가로등 점(줌 10~)과 겹쳐 끊김을 없앤다. 반경은 그대로.
    id: "night-places-halo",
    kind: "circle",
    source: "places",
    filter: NIGHT_DOT_FILTER,
    stops: [
      [0, 0],
      [3, 0],
      [4.5, 1],
      [6, 0.95],
      [7.5, 0.82],
      [9, 0.6],
      [10.5, 0.36],
      [12, 0.14],
      [13, 0],
    ],
    max: 0.26,
    lite: true,
    paint: {
      "circle-color": "#ffa63d",
      "circle-blur": 0.35,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        3,
        scaled(1.1),
        6.5,
        scaled(2.2),
        9,
        scaled(5),
        11,
        scaled(8.6),
      ],
    },
  },
  {
    // 작은 도시·마을 중심의 밝은 알맹이. 빛무리를 줄인 만큼 상한을 조금 올리고 번짐을 줄여 또렷하게 남긴다.
    // 2026-12-19 03:20 "nasa처럼": 상한 0.7→0.92, 번짐 0.45→0.35로 도심 알맹이를 밝고 선명하게 올린다.
    // 빛무리보다 오래(줌 8까지 거의 그대로) 남았다가 줌 13에서 바탕지도 불빛에 자리를 넘긴다.
    // 2026-12-19 23:05 확대 광도 상향: 상한 0.92→0.95, 줌 8~12 비율을 올리고 끝을 13으로 늘려 도시 불빛 알맹이가 확대 중에 사라지지 않는다. 반경은 그대로.
    id: "night-places-core",
    kind: "circle",
    source: "places",
    filter: NIGHT_DOT_FILTER,
    stops: [
      [0, 0],
      [3, 0],
      [4.5, 1],
      [6, 0.98],
      [7.5, 0.88],
      [9, 0.7],
      [10.5, 0.46],
      [12, 0.2],
      [13, 0],
    ],
    max: 0.95,
    lite: true,
    paint: {
      "circle-color": "#fff0c4",
      "circle-blur": 0.35,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        3,
        scaled(0.7),
        6.5,
        scaled(0.7),
        9,
        scaled(0.99),
        11,
        scaled(1.65),
      ],
    },
  },
  {
    // 도시 면 둘레의 번짐. 줌 4.5부터 면이 커진 뒤에만 깔아 광원이 퍼져 보이지 않게 한다.
    // 2026-12-19 광원 축소: 상한 0.3→0.15, 알파 0.9→0.5, 번짐 폭과 선 폭도 30~40% 줄였다.
    // 면 채우기(`night-urban-fill`)는 뺐다. 도시 윤곽은 이 번짐과 `night-urban-edge`가 받치고 줌 13에서 바탕지도에 넘긴다.
    // 2026-12-19 23:05 확대 광도 상향: 면이 없는 만큼 도시 덩어리가 확대 중에도 불빛으로 보이도록
    // 상한 0.15→0.4, 줌 5.5~12 비율을 올리고 끝을 12→13으로 늘렸다. 알파 배율(0.5)과 저줌 시작(4.5)은 그대로다.
    id: "night-urban-halo",
    kind: "line",
    source: "urban",
    stops: [
      [5, 0],
      [6.5, 0.2],
      [7.5, 0.6],
      [9, 0.75],
      [10.5, 0.5],
      [12, 0.2],
      [13, 0],
    ],
    max: 0.4,
    paint: {
      "line-color": nightRamp(0.5),
      "line-blur": ["interpolate", ["linear"], ["zoom"], 4, 0.6, 6, 2.2, 9, 6, 12, 9],
      "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.2, 6, 3.2, 9, 9, 12, 16],
    },
  },
  {
    // 도시 면 경계의 테두리. 면 채우기는 2026-12-19 필성 지시("면 채우기는 빼")로 뺐고, 주황 폴리곤 면이 뜨지 않게
    // 번짐 없는 가는 선으로 남긴다(알파 배율 0.7). 확대하면 바탕지도 도로·건물 불빛과 자연스레 섞이도록
    // 줌 7.5부터 13까지 촘촘히 옅어진다.
    // 2026-12-26 필성 지시("도시 경계라인 그려놓지 마라, 전역뷰에서는 너무 더러워보여"): 줌 5 아래는 0이고
    // 6.5~7.2에서 천천히 올라온다(시작값). 전역은 NASA 등고선 면이 빛을 맡고 윤곽선은 확대해야 나온다.
    // 2026-12-19 23:05 확대 광도 상향: 상한 0.35→0.6, 줌 9~12 비율과 선 굵기를 올려 도시 윤곽이 확대해도 밝게 읽히게 한다.
    id: "night-urban-edge",
    kind: "line",
    source: "urban",
    stops: [
      [0, 0],
      [5, 0],
      [6.5, 0.15],
      [7.2, 0.6],
      [9, 0.82],
      [10.5, 0.52],
      [12, 0.2],
      [13, 0],
    ],
    max: 0.6,
    lite: true,
    paint: {
      "line-color": nightRamp(0.7),
      "line-width": ["interpolate", ["linear"], ["zoom"], 0, 1.4, 4, 1.5, 8, 1.9, 12, 2.6],
    },
  },
  {
    // 큰 길. 2026-12-19 13:37 필성 지시("우주에서 야경으로 길이 보일리도 없고. 현실적으로")로
    // 우주·국가 줌(7.5 미만)에서는 아예 0이다. 도시권으로 다가가는 7.5~9.5에서만 스치기 시작해
    // 시내로 내려오면 간선도로 불빛이 살아나고, 줌 13에서 바탕지도 길 불빛(CITY_GLOW_SPECS)에 자리를 넘긴다.
    // 2026-12-19 23:05 확대 광도 상향: 최대 0.55→0.8, 줌 8.5~10.5 비율을 올리고 끝을 12→13으로 늘려 바탕지도 길 선과 겹쳐 끊김을 없앴다(굵기 상향).
    id: "night-roads-major",
    kind: "line",
    source: "roads",
    stops: [
      [0, 0],
      [7.5, 0],
      [8.5, 0.3],
      [9.5, 0.52],
      [10.5, 0.78],
      [11.25, 1],
      [11.75, 0.62],
      [12.5, 0.28],
      [13, 0],
    ],
    max: 0.8,
    lite: true,
    paint: {
      "line-color": lightByE("#ffbb55"),
      "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 0, 9, 1.2, 12, 1.8],
      "line-width": ["interpolate", ["linear"], ["zoom"], 1.5, 0.6, 3, 0.8, 6, 1.5, 9, 3.2, 12, 4.6],
    },
  },
  {
    // 작은 길. 2026-12-19 13:37 필성 지시로 도시 확대(줌 9.5 이상)에서만 켜진다.
    // 그 아래 줌(우주·국가·도시권 접근)에서는 0이라 도시 불빛 군집만 보인다.
    // 2026-12-19 23:05 확대 광도 상향: 최대 0.22→0.42, 줌 10.5~11.75 비율과 굵기를 올리고 끝을 12→13으로 늘려 도심 골목 불빛이 바탕지도 길 선과 겹쳐 이어진다.
    id: "night-roads-minor",
    kind: "line",
    source: "roadsMinor",
    stops: [
      [0, 0],
      [9.5, 0],
      [10.5, 0.6],
      [11.25, 1],
      [11.75, 0.62],
      [12.5, 0.3],
      [13, 0],
    ],
    max: 0.42,
    paint: {
      "line-color": lightByE("#ffcf82"),
      "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 0, 9, 1, 12, 1.5],
      "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.5, 5, 0.6, 8, 1.3, 10, 2.4, 12, 3.6],
    },
  },
];

/** 기기 등급에 맞는 레이어 목록 */
export function nightLightsGlobalSpecsFor(lite: boolean): readonly NightLightsGlobalSpec[] {
  return lite ? NIGHT_LIGHTS_GLOBAL_SPECS.filter((s) => s.lite) : NIGHT_LIGHTS_GLOBAL_SPECS.filter((s) => !s.liteOnly);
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
export function nightLightsHeatWeight(
  spec: NightLightsGlobalSpec,
  sun?: NightLightsSun | null,
  lite = false,
): unknown {
  const base = lite ? NIGHT_HEAT_LITE_WEIGHT : spec.paint?.["heatmap-weight"];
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
 * 전 세계 야경의 도시 면 둘레 빛(`night-urban-halo`·`night-urban-edge`)은 Natural Earth의 큰 덩어리여서
 * 줌 8~10에서 그 아래 길 선을 갈색 안개로 덮는다(2026-12-17: 확대했는데 점과 면만 보이고 길 선이
 * 묻혔다는 지적). 둘은 줌 12에서 꺼지므로 위로 올려도 그 구간에서 같이 보이고, 그 위에서 길 그물이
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

/**
 * 3D 건물(`openfreemap-buildings`)은 줌 13(인텔)·14(지형)부터 켜져 돌출된 건물 면으로 그 아래 길·가로등 불빛을 덮는다.
 * 2026-12-19 23:05 "야경 확대해도 밝게", "어느순간 밝은게 안보여": 불빛 레이어를 건물 레이어 바로 위로 올려
 * 확대해도 길·가로등·건물 불빛이 건물에 가리지 않게 한다. 이미 전부 건물 위에 있으면 건드리지 않는다.
 * 옮긴 레이어 수를 돌려준다.
 */
export function placeNightLightsAboveBuildings(
  map: NightLightsOrderMap,
  buildingLayerId: string,
): number {
  try {
    const layers = map.getStyle()?.layers ?? [];
    const buildingIndex = layers.findIndex((l) => l.id === buildingLayerId);
    if (buildingIndex < 0) return 0;
    const mine = [
      ...NIGHT_LIGHTS_GLOBAL_SPECS.map((s) => s.id),
      ...CITY_GLOW_LAYER_IDS,
    ].filter((id, i, list) => list.indexOf(id) === i && map.getLayer(id));
    if (mine.length === 0) return 0;
    const mineSet = new Set(mine);
    const indexOf = new Map(layers.map((l, i) => [l.id, i] as const));
    const below = mine.some((id) => (indexOf.get(id) ?? Infinity) < buildingIndex);
    if (!below) return 0;
    // 건물 아래에 있는 비-불빛 레이어 중 첫 레이어 앞에 두면 순서를 지키며 건물 바로 위로 모인다
    let anchor: string | undefined;
    for (let i = buildingIndex + 1; i < layers.length; i += 1) {
      if (!mineSet.has(layers[i].id)) {
        anchor = layers[i].id;
        break;
      }
    }
    let moved = 0;
    for (const id of mine) {
      if (id === anchor) continue;
      map.moveLayer(id, anchor);
      moved += 1;
    }
    return moved;
  } catch {
    return 0;
  }
}
