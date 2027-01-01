import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 바탕지도 지명 라벨 — 한 언어만, 야경(인텔 다크)에서는 은은하게 (2026-12-26, 필성 지시).
 *
 * OpenFreeMap Dark·Liberty 스타일의 지명 라벨(`place_*`·`water_name`·`label_*`)은 기본으로
 * 두 언어를 함께 그린다.
 *   ["case", ["has", "name:nonlatin"],
 *     ["concat", ["get", "name:latin"], "\n", ["get", "name:nonlatin"]],
 *     ["coalesce", ["get", "name_en"], ["get", "name"]]]
 * 그래서 야경 불빛 위에 `Saudi Arabia / السعودية`·`Laptev Sea / Море` 같은 두 줄 라벨이
 * 빽빽하게 깔렸다. 현재 UI 언어 하나만 남기고, 야경 바탕에서는 글자 크기·불투명도·헤일로를
 * 한 단계 낮춘다. 바다 이름(`water_name`)은 저줌에서 더 옅게 시작해 확대하면 조금 올라온다.
 *
 * 바뀌는 것은 그리는 글자뿐이다 — 원천 데이터·지명 자체는 그대로다.
 */

type StyleLayerLike = {
  id?: string;
  type?: string;
  source?: string;
  "source-layer"?: string;
  layout?: Record<string, unknown>;
};

export type PlaceLabelMapLike = {
  getStyle?: () => unknown;
  setLayoutProperty?: (id: string, name: string, value: unknown) => void;
  setPaintProperty?: (id: string, name: string, value: unknown) => void;
};

/** 한 언어 라벨의 후보 이름 — 앞에서부터 있는 것을 쓴다 */
export function singleLanguagePlaceTextField(lang: LabelLanguage): unknown[] {
  return lang === "en"
    ? ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]]
    : ["coalesce", ["get", "name:ko"], ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
}

/**
 * 두 언어를 이어 붙이는 기본 `text-field`인가.
 * OpenFreeMap 스타일은 비라틴 이름이 있을 때만 `name:latin\nname:nonlatin`으로 그린다 —
 * 이 표현이 들어 있으면 지명 라벨로 보고 한 언어로 바꾼다.
 */
export function isDualLanguagePlaceTextField(expr: unknown): boolean {
  if (expr == null || typeof expr === "string") return false;
  try {
    return JSON.stringify(expr).includes("name:nonlatin");
  } catch {
    return false;
  }
}

/** 야경 바탕에서 지명 라벨 불투명도 — 원래 밝기 그대로면 불빛을 덮는다 (50~65% 안) */
export const NIGHT_PLACE_LABEL_OPACITY = 0.58;

/**
 * 바다 이름 등 2차 라벨 — 저줌(전역)에서는 더 옅게, 확대하면 조금 올라온다.
 * 최상위 `interpolate`의 직접 입력이 `["zoom"]`이라 MapLibre 표현식 규칙을 지킨다.
 */
export const NIGHT_WATER_NAME_OPACITY_BY_ZOOM: unknown[] = [
  "interpolate",
  ["linear"],
  ["zoom"],
  1.5, 0.2,
  3.4, 0.3,
  5, 0.42,
  7, 0.5,
];

/** 야경 바탕 헤일로 폭 — 기본 1.0~1.4보다 얇게 둬 대비를 낮춘다 */
export const NIGHT_PLACE_LABEL_HALO_WIDTH = 0.7;

/**
 * 국가명 라벨 레이어 id — OpenFreeMap Dark의 `place_country_*`, Liberty의 `label_country_*`.
 * 2026-12-31 후속: 이집트·수단·카자흐스탄처럼 큰 나라 이름이 다크·지형 지도 양쪽에서 묻혔다.
 *  - 다크(Dark): 기본 회색(101,101,101)에 어두운 halo라 어두운 바탕 위에서 거의 보이지 않고,
 *    야경 모드에서는 불투명도 58%·halo 폭 0.7로 더 흐려져 있었다.
 *  - 지형(Liberty): 기본 검정 글자 + 흰 halo 폭 1이라 위성 사진의 어두운 바다·야간 지역에서 묻혔다.
 * 그래서 국가명만은 모드별로 밝은 글자·두터운 대비 halo·높은 불투명도로 따로 칠한다.
 */
export const COUNTRY_LABEL_LAYER_RE = /^(?:place_country|label_country)/;

export function isCountryLabelLayerId(id: string): boolean {
  return COUNTRY_LABEL_LAYER_RE.test(id);
}

/** 다크(인텔) 국가명 — 밝은 청회색 글자 + 짙은 남색 halo로 어두운 지구본·야경 불빛 위에서도 읽힌다 */
export const COUNTRY_LABEL_DARK_PAINT = {
  "text-color": "rgb(209, 220, 235)",
  "text-halo-color": "rgba(2, 5, 10, 0.92)",
  "text-halo-width": 1.9,
  "text-halo-blur": 0.35,
  "text-opacity": 0.92,
} as const;

/** 지형(위성) 국가명 — 사진 위에서 읽히게 밝은 아이보리 글자 + 어두운 halo */
export const COUNTRY_LABEL_TERRAIN_PAINT = {
  "text-color": "rgb(248, 246, 240)",
  "text-halo-color": "rgba(3, 7, 13, 0.9)",
  "text-halo-width": 1.9,
  "text-halo-blur": 0.35,
  "text-opacity": 0.96,
} as const;

/** 야경 바탕에서 글자 크기를 한 단계 낮춘다 (OpenFreeMap Dark 레이어 id 기준) */
export const NIGHT_PLACE_LABEL_TEXT_SIZE: Record<string, unknown> = {
  place_country_major: ["interpolate", ["exponential", 1.4], ["zoom"], 0, 8.5, 3, 10, 4, 11.5],
  place_country_minor: ["interpolate", ["linear"], ["zoom"], 0, 8.5, 6, 10.5],
  place_country_other: ["interpolate", ["linear"], ["zoom"], 0, 8, 1, 9.5],
  place_state: 9,
  place_city_large: 12,
  place_city: 9,
  place_town: 9,
  place_village: 9,
  place_suburb: 9,
  place_other: 9,
  water_name: 10.5,
  highway_name_other: 9,
  highway_name_motorway: 9,
};

type ApplyOptions = {
  /** 야경(인텔 다크) 바탕이면 불투명도·크기·헤일로를 낮춘다 */
  night?: boolean;
};

/**
 * 지명 라벨을 UI 언어 한 가지로 바꾸고(야경이면 은은하게), 바꾼 레이어 수를 돌려준다.
 * 스타일이 새로 올라올 때마다 다시 불러도 같은 결과다(멱등).
 */
export function applyBasemapPlaceLabelLanguage(
  map: PlaceLabelMapLike,
  lang: LabelLanguage,
  opts: ApplyOptions = {},
): number {
  let layers: StyleLayerLike[];
  try {
    const style = map.getStyle?.() as { layers?: unknown } | undefined;
    layers = Array.isArray(style?.layers) ? (style?.layers as StyleLayerLike[]) : [];
  } catch {
    return 0;
  }
  if (layers.length === 0 || typeof map.setLayoutProperty !== "function") return 0;

  const field = singleLanguagePlaceTextField(lang);
  let changed = 0;
  for (const layer of layers) {
    if (!layer || layer.type !== "symbol" || typeof layer.id !== "string") continue;
    const layout = layer.layout;
    if (!layout || typeof layout !== "object") continue;
    if (!isDualLanguagePlaceTextField(layout["text-field"])) continue;

    try {
      map.setLayoutProperty(layer.id, "text-field", field);
      changed += 1;

      const country = isCountryLabelLayerId(layer.id);
      if (opts.night) {
        if (country) {
          // 국가명은 야경 디밍에서 빼고 밝기·halo 대비를 살린 전용 페인트를 쓴다
          for (const [name, value] of Object.entries(COUNTRY_LABEL_DARK_PAINT)) {
            map.setPaintProperty?.(layer.id, name, value);
          }
        } else {
          const opacity = layer.id === "water_name" ? NIGHT_WATER_NAME_OPACITY_BY_ZOOM : NIGHT_PLACE_LABEL_OPACITY;
          map.setPaintProperty?.(layer.id, "text-opacity", opacity);
          map.setPaintProperty?.(layer.id, "text-halo-width", NIGHT_PLACE_LABEL_HALO_WIDTH);
        }
        const size = NIGHT_PLACE_LABEL_TEXT_SIZE[layer.id];
        if (size !== undefined) map.setLayoutProperty(layer.id, "text-size", size);
      } else if (country) {
        for (const [name, value] of Object.entries(COUNTRY_LABEL_TERRAIN_PAINT)) {
          map.setPaintProperty?.(layer.id, name, value);
        }
      }
    } catch {
      /* 스타일 교체 중이면 다음 style.load에서 다시 */
    }
  }
  return changed;
}
