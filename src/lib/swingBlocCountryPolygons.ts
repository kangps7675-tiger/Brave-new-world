import type { FeatureCollection, Geometry } from "geojson";

/**
 * 스윙 · BRICS+ 핵심국 국토 음영 — 「스윙 및 브릭스」 진영 모드 전용.
 *
 * 서방 / 반서방 모드의 파랑·보라·빨강(allied-bloc-countries)과 섞이지 않도록
 * 앰버/골드(#f59e0b) 한 색으로만 칠한다. 한 나라를 특정 진영으로 분류하려는 지도가 아니라
 * "어느 진영에도 붙지 않고 실리로 줄타기하는 한 묶음"임을 드러내는 표시다.
 *
 * 국경 자체는 `public/data/{lite,full}/swing-bloc-countries.json`(국가 베이스 폴리곤에서
 * 뽑은 8개국)을 쓴다. 정밀 국경 주장이 아니라 세계지도 배경색 용도다.
 */
export const SWING_BLOC_FILL = "#f59e0b";
export const SWING_BLOC_STROKE = "rgba(245, 158, 11, 0.92)";
export const SWING_BLOC_FILL_OPACITY = 0.2;

const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };

/** swing-bloc-countries.json → MapLibre fill/stroke 프로퍼티 페인트 */
export function paintSwingBlocCountriesGeoJson(
  source: FeatureCollection | null | undefined,
): FeatureCollection {
  if (!source?.features?.length) return EMPTY_FC;
  const features = source.features.flatMap((feature) => {
    const props = feature.properties ?? {};
    const iso = typeof props.iso === "string" ? props.iso : "";
    if (!iso || !feature.geometry) return [];
    const name = typeof props.name === "string" && props.name ? props.name : iso;
    return [
      {
        type: "Feature" as const,
        id: iso,
        geometry: feature.geometry as Geometry,
        properties: {
          iso,
          name,
          fill: SWING_BLOC_FILL,
          fillOpacity: SWING_BLOC_FILL_OPACITY,
          stroke: SWING_BLOC_STROKE,
        },
      },
    ];
  });
  return { type: "FeatureCollection", features };
}
