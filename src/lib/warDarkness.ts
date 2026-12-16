/**
 * 전쟁 피해 지역의 야경 어둠 막.
 *
 * ETH 취리히(Dietrich)의 Sentinel-1 기반 파괴 추정(CC BY 4.0)의 건물별 값을 약 1km 격자의 파손 비율로 줄여
 * 한 장의 이미지(`public/data/war-darkness/ukraine.png`)로 만든 것이다. 굽는 법은
 * `scripts/extract-war-grid.py`(큰 parquet을 격자로 줄임)와 `scripts/build-war-darkness-buildings.py`.
 * 읍면동 평균으로 굽던 옛 방식은 `scripts/build-war-darkness.py`에 남아 있다. 이미지의 알파가 «불이 얼마나 꺼졌나»이고, 밤 쪽 불빛 레이어 위에
 * 덮어 길·건물 불빛을 눌러 끈다. 낮에는 0이다.
 *
 * 말할 수 있는 것: 2021-02~2023-11 분기 값으로 읽은 누적 파손 추정이 큰 곳은 건물이 많이 부서졌을
 * 가능성이 높다. 말할 수 없는 것: 지금 정전인지, 그 뒤의 파괴, 건물 하나하나의 상태.
 * 건물별 값은 확률이 아니라 신호라서 격자마다 오탐·적중 비율로 보정한 추정이고, 약 2.5km로 번지게 해 경계가 부드럽다.
 * 순수 상수와 함수만 둔다.
 */

export const WAR_DARKNESS_URL = "/data/war-darkness/ukraine.png";
export const WAR_DARKNESS_SOURCE_ID = "war-darkness";
export const WAR_DARKNESS_LAYER_ID = "war-darkness";

/** [서, 남, 동, 북]. `ukraine.json`의 bbox와 같아야 한다(테스트가 맞춰 본다). */
export const WAR_DARKNESS_BBOX = [22.0, 44.3, 40.4, 52.5] as const;

/** MapLibre image 소스의 네 모서리: 왼위, 오른위, 오른아래, 왼아래 */
export const WAR_DARKNESS_COORDINATES: [[number, number], [number, number], [number, number], [number, number]] = [
  [WAR_DARKNESS_BBOX[0], WAR_DARKNESS_BBOX[3]],
  [WAR_DARKNESS_BBOX[2], WAR_DARKNESS_BBOX[3]],
  [WAR_DARKNESS_BBOX[2], WAR_DARKNESS_BBOX[1]],
  [WAR_DARKNESS_BBOX[0], WAR_DARKNESS_BBOX[1]],
];

/** 출처 표기는 `layerAttribution.ts`의 `showNightSide` 항목이 맡는다(이미지 소스는 출처 속성을 못 받는다) */

/** 파손 비율(%) → 어둠(0~1). 굽는 스크립트의 곡선과 같다 */
export const WAR_DARKNESS_RAMP = { from: 4, to: 35, gamma: 0.8, max: 0.85 } as const;

export function darknessFromPerc(perc: number): number {
  if (!Number.isFinite(perc)) return 0;
  const { from, to, gamma, max } = WAR_DARKNESS_RAMP;
  const t = Math.max(0, Math.min(1, (perc - from) / (to - from)));
  return Math.pow(t, gamma) * max;
}

/** 밤의 정도(0 낮 ~ 1 한밤)를 막의 불투명도로 옮긴다. 낮에는 막이 보이지 않는다 */
export function warDarknessOpacity(nightWeight: number): number {
  return Math.max(0, Math.min(1, nightWeight));
}
