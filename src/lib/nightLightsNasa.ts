/**
 * 지구 전체가 보이는 줌의 야경 — NASA Black Marble 연간 합성(2025)을 구운 이미지 한 장.
 *
 * `scripts/build-night-lights-nasa.py`가 VNP46A4(연간, 달빛 보정, 눈 없는 합성)를 받아 경도 0.075도 격자의
 * 웹 메르카토르 RGBA 이미지로 굽는다. 알파가 불빛의 세기이고, 도시가 모인 곳은 하얗게 뭉치고 드문 곳은 어둡다.
 * 위성이 실제로 본 값이라 북한·분쟁지의 어둠, 도시별 밝기 차이가 따로 보정하지 않아도 들어 있다.
 *
 * 말할 수 있는 것: 2025년 한 해 평균으로 어디가 얼마나 밝았나. 말할 수 없는 것: 2026년의 정전·피격,
 * 눈 덮인 곳의 불빛(잡음이라 위도 72도 위·남위 56도 아래는 뺐다). 경도 8km 격자라 도시 안쪽은 번진다.
 * 줌 16까지 끄지 않고 켜 두되 줌이 오르면 세기를 낮춘다. 위에 벡터 야경(도시 점·면적·길)과 바탕지도 길·건물 불빛이 쌓이며 줌을 올릴수록
 * 디테일이 더해진다. 밤의 정도를 곱하므로 낮에는 0이다.
 * 순수 상수와 함수만 둔다.
 */

export const NIGHT_LIGHTS_NASA_URL = "/data/night-lights/nasa-global.png";
export const NIGHT_LIGHTS_NASA_SOURCE_ID = "night-lights-nasa";
export const NIGHT_LIGHTS_NASA_LAYER_ID = "night-lights-nasa";

/** [서, 남, 동, 북]. `nasa-global.json`의 bbox와 같아야 한다(테스트가 맞춰 본다). */
export const NIGHT_LIGHTS_NASA_BBOX = [-180, -56, 180, 72] as const;

/** MapLibre image 소스의 네 모서리: 왼위, 오른위, 오른아래, 왼아래 */
export const NIGHT_LIGHTS_NASA_COORDINATES: [[number, number], [number, number], [number, number], [number, number]] = [
  [NIGHT_LIGHTS_NASA_BBOX[0], NIGHT_LIGHTS_NASA_BBOX[3]],
  [NIGHT_LIGHTS_NASA_BBOX[2], NIGHT_LIGHTS_NASA_BBOX[3]],
  [NIGHT_LIGHTS_NASA_BBOX[2], NIGHT_LIGHTS_NASA_BBOX[1]],
  [NIGHT_LIGHTS_NASA_BBOX[0], NIGHT_LIGHTS_NASA_BBOX[1]],
];

/**
 * 줌별 세기 비율(0~1). 줌 6까지는 그대로 두고, 8km 칸이 한 덩어리 색으로 퍼지는 줌 10 위로는 서서히 낮춘다.
 * 끄지는 않는다(줌 16에서도 0.25). 숫자는 화면을 보고 잡은 게 아니라 시작값이다.
 */
export const NIGHT_LIGHTS_NASA_STOPS = [
  [0, 1],
  [6, 1],
  [10, 0.45],
  [16, 0.25],
] as const;
export const NIGHT_LIGHTS_NASA_MAX = 1;

/** 밤의 정도(0~1)를 받아 줌별 불투명도 식을 낸다. 낮에는 전부 0이다 */
export function nightLightsNasaOpacity(nightWeight: number): unknown {
  const w = Math.max(0, Math.min(1, nightWeight));
  const flat = NIGHT_LIGHTS_NASA_STOPS.flatMap(([zoom, ratio]) => [zoom, Number((NIGHT_LIGHTS_NASA_MAX * w * ratio).toFixed(3))]);
  return ["interpolate", ["linear"], ["zoom"], ...flat];
}
