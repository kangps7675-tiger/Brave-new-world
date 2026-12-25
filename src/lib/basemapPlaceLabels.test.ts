import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  NIGHT_PLACE_LABEL_HALO_WIDTH,
  NIGHT_PLACE_LABEL_OPACITY,
  NIGHT_PLACE_LABEL_TEXT_SIZE,
  NIGHT_WATER_NAME_OPACITY_BY_ZOOM,
  applyBasemapPlaceLabelLanguage,
  isDualLanguagePlaceTextField,
  singleLanguagePlaceTextField,
} from "@/lib/basemapPlaceLabels";

/** OpenFreeMap Dark·Liberty 지명 라벨의 기본 표현(2026-12-26 실측) */
const DUAL_FIELD = [
  "case",
  ["has", "name:nonlatin"],
  ["concat", ["get", "name:latin"], "\n", ["get", "name:nonlatin"]],
  ["coalesce", ["get", "name_en"], ["get", "name"]],
];

function fakeMap(layers: Array<Record<string, unknown>>) {
  const layoutCalls: Array<[string, string, unknown]> = [];
  const paintCalls: Array<[string, string, unknown]> = [];
  return {
    layoutCalls,
    paintCalls,
    map: {
      getStyle: () => ({ layers }),
      setLayoutProperty: (id: string, name: string, value: unknown) => {
        layoutCalls.push([id, name, value]);
      },
      setPaintProperty: (id: string, name: string, value: unknown) => {
        paintCalls.push([id, name, value]);
      },
    },
  };
}

describe("singleLanguagePlaceTextField — UI 언어 하나만", () => {
  it("영어 모드는 name:en, 없으면 라틴 표기, 그다음 name", () => {
    expect(singleLanguagePlaceTextField("en")).toEqual([
      "coalesce",
      ["get", "name:en"],
      ["get", "name:latin"],
      ["get", "name"],
    ]);
  });

  it("한국어 모드는 name:ko, 없으면 영어·라틴, 그다음 name", () => {
    expect(singleLanguagePlaceTextField("ko")).toEqual([
      "coalesce",
      ["get", "name:ko"],
      ["get", "name:en"],
      ["get", "name:latin"],
      ["get", "name"],
    ]);
  });

  it("두 언어를 잇는 기본 표현만 지명 라벨로 본다", () => {
    expect(isDualLanguagePlaceTextField(DUAL_FIELD)).toBe(true);
    expect(isDualLanguagePlaceTextField(["to-string", ["get", "ref"]])).toBe(false);
    expect(isDualLanguagePlaceTextField(["get", "name"])).toBe(false);
    expect(isDualLanguagePlaceTextField(null)).toBe(false);
  });
});

describe("applyBasemapPlaceLabelLanguage", () => {
  it("이중 언어 지명 레이어를 한 언어로 바꾸고, 도로 번호 같은 다른 라벨은 그대로 둔다", () => {
    const { map, layoutCalls, paintCalls } = fakeMap([
      { id: "place_country_major", type: "symbol", layout: { "text-field": DUAL_FIELD } },
      { id: "water_name", type: "symbol", layout: { "text-field": DUAL_FIELD } },
      { id: "highway_name_motorway", type: "symbol", layout: { "text-field": ["to-string", ["get", "ref"]] } },
      { id: "boundary_country", type: "line" },
    ]);
    const changed = applyBasemapPlaceLabelLanguage(map, "ko");
    expect(changed).toBe(2);
    expect(layoutCalls).toEqual([
      ["place_country_major", "text-field", singleLanguagePlaceTextField("ko")],
      ["water_name", "text-field", singleLanguagePlaceTextField("ko")],
    ]);
    // 낮(지형) 바탕은 밝기·크기·헤일로를 건드리지 않는다
    expect(paintCalls).toEqual([]);
  });

  it("야경 바탕이면 불투명도 58%·얇은 헤일로·한 단계 작은 글자, 바다 이름은 저줌에서 더 옅다", () => {
    const { map, layoutCalls, paintCalls } = fakeMap([
      { id: "place_country_major", type: "symbol", layout: { "text-field": DUAL_FIELD } },
      { id: "water_name", type: "symbol", layout: { "text-field": DUAL_FIELD } },
    ]);
    applyBasemapPlaceLabelLanguage(map, "en", { night: true });

    expect(NIGHT_PLACE_LABEL_OPACITY).toBeGreaterThanOrEqual(0.5);
    expect(NIGHT_PLACE_LABEL_OPACITY).toBeLessThanOrEqual(0.65);
    expect(NIGHT_PLACE_LABEL_HALO_WIDTH).toBeLessThan(1);
    expect(paintCalls).toContainEqual(["place_country_major", "text-opacity", NIGHT_PLACE_LABEL_OPACITY]);
    expect(paintCalls).toContainEqual(["place_country_major", "text-halo-width", NIGHT_PLACE_LABEL_HALO_WIDTH]);
    expect(paintCalls).toContainEqual(["water_name", "text-opacity", NIGHT_WATER_NAME_OPACITY_BY_ZOOM]);
    expect(layoutCalls).toContainEqual([
      "place_country_major",
      "text-size",
      NIGHT_PLACE_LABEL_TEXT_SIZE.place_country_major,
    ]);
    expect(layoutCalls).toContainEqual(["water_name", "text-size", NIGHT_PLACE_LABEL_TEXT_SIZE.water_name]);
  });

  it("스타일을 못 읽으면 아무것도 하지 않는다", () => {
    expect(applyBasemapPlaceLabelLanguage({}, "ko")).toBe(0);
  });
});

describe("MapGlobeView 배선 — 스타일이 올라올 때마다·언어가 바뀔 때 지명 라벨을 다시 칠한다", () => {
  const view = readFileSync(new URL("../components/MapGlobeView.tsx", import.meta.url), "utf8");
  it("applyBasemapPlaceLabelLanguage를 style.load·컨텍스트 복구·베이스맵 전환·언어 변경에 건다", () => {
    expect(view).toContain('from "@/lib/basemapPlaceLabels"');
    const calls = view.match(/applyBasemapPlaceLabelLanguage\(/g) ?? [];
    // 배선 함수 4곳 + 언어 변경 effect 1곳 (import·정의 제외)
    expect(calls.length).toBeGreaterThanOrEqual(5);
    expect(view).toMatch(/useEffect\(\(\) => \{[\s\S]{0,400}applyBasemapPlaceLabelLanguage\([\s\S]{0,200}\[mapLoaded, uiLang\]\)/);
  });
});
