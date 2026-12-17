/**
 * 야경 바닥층 — NASA Black Marble 연간 합성(2025)을 원본 해상도(약 900m)로 구운 타일.
 *
 * `scripts/build-night-lights-tiles.py`가 VNP46A4(연간, 달빛 보정, 눈 없는 합성)를 웹 메르카토르 512px 타일로 굽는다.
 * 줌 0~6이고(줌 6 한 칸이 적도에서 약 1.2km), 그 위 줌은 지도가 키워서 보인다. 8비트 팔레트 PNG라 전체가 약 25MB다.
 * 위성이 실제로 본 값이라 북한·분쟁지의 어둠, 도시별 밝기 차이가 따로 보정하지 않아도 들어 있다.
 *
 * 말할 수 있는 것: 2025년 한 해 평균으로 어디가 얼마나 밝았나. 말할 수 없는 것: 2026년의 정전·피격,
 * 눈 덮인 곳의 불빛(잡음이라 위도 72도 위·남위 56도 아래는 뺐다). 줌 6보다 가까이 가면 원본 격자(약 900m)가 보인다.
 * 줌 16까지 끄지 않고 켜 두되 줌이 오르면 세기를 낮춘다. 위에 벡터 야경(도시 점·면적·길)과 바탕지도 길·건물 불빛이 쌓인다.
 * 밤의 정도를 곱하므로 낮에는 0이다. 타일은 `public/`에 두며, 주소를 R2 등으로 옮길 때는 `NEXT_PUBLIC_NIGHT_TILES_URL`만 바꾼다.
 * 순수 상수와 함수만 둔다.
 */

const TILE_BASE = (process.env.NEXT_PUBLIC_NIGHT_TILES_URL ?? "").replace(/\/$/, "") || "/data/night-lights/nasa-tiles";
export const NIGHT_LIGHTS_NASA_TILE_URL = `${TILE_BASE}/{z}/{x}/{y}.png`;
export const NIGHT_LIGHTS_NASA_TILE_SIZE = 512;
export const NIGHT_LIGHTS_NASA_MAX_TILE_ZOOM = 6;
export const NIGHT_LIGHTS_NASA_SOURCE_ID = "night-lights-nasa";
export const NIGHT_LIGHTS_NASA_LAYER_ID = "night-lights-nasa";

/** [서, 남, 동, 북]. `nasa-tiles/meta.json`의 bbox와 같아야 한다(테스트가 맞춰 본다). */
export const NIGHT_LIGHTS_NASA_BBOX = [-180, -56, 180, 72] as const;

/**
 * 줌별 세기 비율(0~1). 줌 8까지는 그대로 두고 그 위로 서서히 낮춰 위에 쌓이는 벡터 불빛에 자리를 준다.
 * 끄지는 않는다(줌 16에서도 0.5). 숫자는 화면을 보고 잡은 게 아니라 시작값이다.
 */
export const NIGHT_LIGHTS_NASA_STOPS = [
  [0, 1],
  [8, 1],
  [12, 0.7],
  [16, 0.5],
] as const;
export const NIGHT_LIGHTS_NASA_MAX = 1;

/** 밤의 정도(0~1)를 받아 줌별 불투명도 식을 낸다. 낮에는 전부 0이다 */
export function nightLightsNasaOpacity(nightWeight: number): unknown {
  const w = Math.max(0, Math.min(1, nightWeight));
  const flat = NIGHT_LIGHTS_NASA_STOPS.flatMap(([zoom, ratio]) => [zoom, Number((NIGHT_LIGHTS_NASA_MAX * w * ratio).toFixed(3))]);
  return ["interpolate", ["linear"], ["zoom"], ...flat];
}
