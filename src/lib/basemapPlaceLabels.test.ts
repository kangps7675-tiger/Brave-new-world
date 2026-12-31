import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  COUNTRY_LABEL_DARK_PAINT,
  COUNTRY_LABEL_TERRAIN_PAINT,
  NIGHT_PLACE_LABEL_HALO_WIDTH,
  NIGHT_PLACE_LABEL_OPACITY,
  NIGHT_PLACE_LABEL_TEXT_SIZE,
  NIGHT_WATER_NAME_OPACITY_BY_ZOOM,
  applyBasemapPlaceLabelLanguage,
  isCountryLabelLayerId,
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
    // 낯(지형) 바탕은 도시·바다 라벨의 밝기·크기·헤일로를 건드리지 않지만,
    // 국가명은 위성 사진 위에서 묻히지 않게 밝은 글자·두터운 halo 대비를 올린다
    expect(paintCalls.every(([id]) => id === "place_country_major")).toBe(true);
    expect(paintCalls).toContainEqual([
      "place_country_major",
      "text-color",
      COUNTRY_LABEL_TERRAIN_PAINT["text-color"],
    ]);
    expect(paintCalls).toContainEqual([
      "place_country_major",
      "text-halo-color",
      COUNTRY_LABEL_TERRAIN_PAINT["text-halo-color"],
    ]);
    expect(paintCalls).toContainEqual([
      "place_country_major",
      "text-halo-width",
      COUNTRY_LABEL_TERRAIN_PAINT["text-halo-width"],
    ]);
  });

  it("야경 바탕이면 일반 라벨은 불투명도 58%·얇은 헤일로·한 단계 작은 글자, 국가명은 밝게 반전한다", () => {
    const { map, layoutCalls, paintCalls } = fakeMap([
      { id: "place_country_major", type: "symbol", layout: { "text-field": DUAL_FIELD } },
      { id: "place_city", type: "symbol", layout: { "text-field": DUAL_FIELD } },
      { id: "water_name", type: "symbol", layout: { "text-field": DUAL_FIELD } },
    ]);
    applyBasemapPlaceLabelLanguage(map, "en", { night: true });

    expect(NIGHT_PLACE_LABEL_OPACITY).toBeGreaterThanOrEqual(0.5);
    expect(NIGHT_PLACE_LABEL_OPACITY).toBeLessThanOrEqual(0.65);
    expect(NIGHT_PLACE_LABEL_HALO_WIDTH).toBeLessThan(1);
    // 도시·바다 라벨은 야경에서 은은하게 낮춘다
    expect(paintCalls).toContainEqual(["place_city", "text-opacity", NIGHT_PLACE_LABEL_OPACITY]);
    expect(paintCalls).toContainEqual(["place_city", "text-halo-width", NIGHT_PLACE_LABEL_HALO_WIDTH]);
    expect(paintCalls).toContainEqual(["water_name", "text-opacity", NIGHT_WATER_NAME_OPACITY_BY_ZOOM]);
    // 국가명은 야경 디밍 대신 밝은 글자·높은 불투명도·두터운 halo로 읽히게 한다
    expect(paintCalls).toContainEqual([
      "place_country_major",
      "text-color",
      COUNTRY_LABEL_DARK_PAINT["text-color"],
    ]);
    expect(paintCalls).toContainEqual([
      "place_country_major",
      "text-opacity",
      COUNTRY_LABEL_DARK_PAINT["text-opacity"],
    ]);
    expect(paintCalls).toContainEqual([
      "place_country_major",
      "text-halo-width",
      COUNTRY_LABEL_DARK_PAINT["text-halo-width"],
    ]);
    expect(paintCalls).not.toContainEqual(["place_country_major", "text-opacity", NIGHT_PLACE_LABEL_OPACITY]);
    expect(layoutCalls).toContainEqual([
      "place_country_major",
      "text-size",
      NIGHT_PLACE_LABEL_TEXT_SIZE.place_country_major,
    ]);
    expect(layoutCalls).toContainEqual(["water_name", "text-size", NIGHT_PLACE_LABEL_TEXT_SIZE.water_name]);
  });

  it("국가명 라벨 판별과 대비 값 — 다크·지형 모두 기본 회색·검정보다 밝고 halo가 두텁다", () => {
    expect(isCountryLabelLayerId("place_country_major")).toBe(true);
    expect(isCountryLabelLayerId("place_country_minor")).toBe(true);
    expect(isCountryLabelLayerId("place_country_other")).toBe(true);
    expect(isCountryLabelLayerId("label_country_1")).toBe(true);
    expect(isCountryLabelLayerId("label_country_2")).toBe(true);
    expect(isCountryLabelLayerId("label_country_3")).toBe(true);
    expect(isCountryLabelLayerId("label_city")).toBe(false);
    expect(isCountryLabelLayerId("place_city")).toBe(false);
    expect(isCountryLabelLayerId("boundary_country")).toBe(false);

    const rgb = (css: string) => css.match(/\d+/g)!.slice(0, 3).map(Number);
    // 다크 기본 회색(101,101,101)보다 확실히 밝은 글자다
    const dark = rgb(COUNTRY_LABEL_DARK_PAINT["text-color"]);
    expect(dark.reduce((a, b) => a + b, 0)).toBeGreaterThan(3 * 180);
    expect(Number(COUNTRY_LABEL_DARK_PAINT["text-halo-width"])).toBeGreaterThanOrEqual(1.6);
    expect(Number(COUNTRY_LABEL_DARK_PAINT["text-opacity"])).toBeGreaterThanOrEqual(0.85);
    // 지형 기본 검정(0,0,0) 대신 밝은 아이보리 글자 + 어두운 halo, halo 폭도 1 → 1.9
    const terrain = rgb(COUNTRY_LABEL_TERRAIN_PAINT["text-color"]);
    expect(terrain.reduce((a, b) => a + b, 0)).toBeGreaterThan(3 * 220);
    expect(Number(COUNTRY_LABEL_TERRAIN_PAINT["text-halo-width"])).toBeGreaterThanOrEqual(1.6);
    expect(Number(COUNTRY_LABEL_TERRAIN_PAINT["text-opacity"])).toBeGreaterThanOrEqual(0.9);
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
