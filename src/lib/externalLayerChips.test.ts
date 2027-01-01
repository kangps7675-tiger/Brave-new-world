import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EXTERNAL_CHIP_LAYER_IDS,
  EXTERNAL_LAYER_CHIPS,
  chipsForMode,
  isChipOn,
} from "@/lib/externalLayerChips";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";
import { PREF_TO_LAYER_META } from "@/lib/layerOnboarding";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

/**
 * 2026-12-15 — 레이어 서랍의 체크박스 목록 대신 지구본 위에 꺼내 둔 칩.
 * 2026-12-19 — 선박·민항기·군용기·진영색 순으로 맞추고 전선·구름을 뒤에 붙였다.
 * 여기서 지키려는 것:
 *  ① 일곱 개, 정한 순서(선박·민항기·군용기·진영색·전선·구름·야경)
 *  ② 각 칩이 실제로 존재하는 프리퍼런스를 켠다 (오타·없는 키 → 눌러도 아무 일 없음)
 *  ③ 켤 때 설명 코치가 이 칩을 가리킨다 (레이어 id가 패널과 같은 이름)
 *  ④ 좁은 화면에서도 한 줄에 들어가는 길이
 */
describe("지구본 위 레이어 칩", () => {
  it("일곱 개, 정한 순서대로", () => {
    expect(EXTERNAL_LAYER_CHIPS.map((chip) => chip.id)).toEqual([
      "vessels",
      "civair",
      "milair",
      "factions",
      "frontline",
      "clouds",
      "nightside",
    ]);
    expect(EXTERNAL_LAYER_CHIPS.map((chip) => chip.ko)).toEqual([
      "선박",
      "민항기",
      "군용기",
      "진영색",
      "전선",
      "구름",
      "야경",
    ]);
  });

  it("진영색은 지정학 모드에서만 보인다", () => {
    expect(chipsForMode("conflict").map((chip) => chip.id)).toContain("factions");
    expect(chipsForMode("economy").map((chip) => chip.id)).not.toContain("factions");
    expect(chipsForMode("live").map((chip) => chip.id)).not.toContain("factions");
    expect(chipsForMode("economy").map((chip) => chip.id)).toEqual([
      "vessels",
      "civair",
      "milair",
      "frontline",
      "clouds",
      "nightside",
    ]);
  });

  it("진영색은 저장값에 키가 없으면 켜진 것으로 본다", () => {
    const factions = EXTERNAL_LAYER_CHIPS.find((chip) => chip.id === "factions")!;
    const missing = { ...DEFAULT_LAYER_PREFS } as Partial<LayerPrefs>;
    delete missing.showFactionColors;
    expect(isChipOn(missing, factions)).toBe(true);
    expect(isChipOn({ ...DEFAULT_LAYER_PREFS, showFactionColors: false }, factions)).toBe(false);
    expect(isChipOn({ ...DEFAULT_LAYER_PREFS, showFactionColors: true }, factions)).toBe(true);
  });

  it("누르는 프리퍼런스가 실제로 있다 — 없는 키를 켜면 눌러도 아무 일이 없다", () => {
    for (const chip of EXTERNAL_LAYER_CHIPS) {
      expect(Object.hasOwn(DEFAULT_LAYER_PREFS, chip.prefKey)).toBe(true);
    }
    // 기본값은 일곱 다 boolean 이어야 한다 (칩의 켜짐/꺼짐이 곧 지도 상태)
    for (const chip of EXTERNAL_LAYER_CHIPS) {
      expect(typeof DEFAULT_LAYER_PREFS[chip.prefKey]).toBe("boolean");
    }
  });

  it("구름은 기본 OFF — 켜기 전에는 지구본에 얹히지 않는다", () => {
    expect(DEFAULT_LAYER_PREFS.showClouds).toBe(false);
    expect(DEFAULT_LAYER_PREFS.showUkraineControl).toBe(true);
    expect(DEFAULT_LAYER_PREFS.showMilitaryActivity).toBe(true);
    expect(DEFAULT_LAYER_PREFS.showAirTraffic).toBe(true);
    expect(DEFAULT_LAYER_PREFS.showAis).toBe(true);
  });

  it("설명 코치는 서랍이 아니라 이 칩을 가리킨다", () => {
    // 레이어를 하나 켰을 때 코치는 [data-layer-toggle="…"] 를 찾는다
    for (const chip of EXTERNAL_LAYER_CHIPS) {
      const panelLayerId = PREF_TO_LAYER_META[chip.prefKey]?.layerId;
      if (panelLayerId) expect(chip.layerId).toBe(panelLayerId);
      expect(EXTERNAL_CHIP_LAYER_IDS.has(chip.layerId)).toBe(true);
    }
  });

  it("좁은 화면 한 줄에 들어가는 길이 — 한국어는 네 자, 영어는 여덟 자까지", () => {
    for (const chip of EXTERNAL_LAYER_CHIPS) {
      expect(chip.ko.length).toBeLessThanOrEqual(4);
      expect(chip.en.length).toBeLessThanOrEqual(8);
    }
  });

  it("켜짐 판정은 값이 true 일 때만 — 저장값에 키가 없으면 꺼짐", () => {
    const on = { ...DEFAULT_LAYER_PREFS, showClouds: true };
    const off = { ...DEFAULT_LAYER_PREFS, showClouds: false, showAis: false };
    const cloud = EXTERNAL_LAYER_CHIPS.find((chip) => chip.id === "clouds")!;
    const ship = EXTERNAL_LAYER_CHIPS.find((chip) => chip.id === "vessels")!;
    expect(isChipOn(on, cloud)).toBe(true);
    expect(isChipOn(off, cloud)).toBe(false);
    expect(isChipOn(off, ship)).toBe(false);
    const missing = { ...DEFAULT_LAYER_PREFS } as Partial<LayerPrefs>;
    delete missing.showAirTraffic;
    const civ = EXTERNAL_LAYER_CHIPS.find((chip) => chip.id === "civair")!;
    expect(isChipOn(missing, civ)).toBe(false);
  });
});

describe("칩 줄의 화면 계약", () => {
  it("칩은 지구본 아래 한 줄에 서고, 상태를 색 말고도 알린다", () => {
    const src = read("../components/globe/ExternalLayerChips.tsx");
    expect(src).toContain('id="external-layer-chips"');
    expect(src).toContain("data-external-layer-chips");
    expect(src).toContain('data-layer-toggle={chip.layerId}');
    // 색 구분이 어려운 화면에서도 상태를 읽을 수 있게
    expect(src).toContain("aria-pressed={on}");
    // 네모 체크 표시와 맨 오른쪽 UI 숨김 단추
    expect(src).toContain("data-chip-box");
    expect(src).toContain("data-hud-hide-in-bar");
    // 두 언어 라벨
    expect(src).toContain("en ? chip.en : chip.ko");
  });

  it("칩 줄은 각진 IBM Carbon 터미널 면을 쓰고 색은 블룸버그 호박 팔레트다", () => {
    const src = read("../components/globe/ExternalLayerChips.tsx");
    expect(src).toContain("rounded-[2px]");
    expect(src).toContain("rounded-[1px]");
    expect(src).toContain("border border-cv-termLine bg-cv-termBg");
    expect(src).toContain("divide-x divide-cv-termLine");
    expect(src).toContain("font-mono text-micro");
    expect(src).toContain("tracking-wider");
    expect(src).toContain("border-cv-amber/60 bg-cv-amber/15 text-cv-amberText");
    expect(src).not.toContain("rounded-2xl");
    expect(src).not.toContain("rounded-xl");
    expect(src).not.toContain("backdrop-blur");
    expect(src).not.toMatch(/bg-cv-bg\/\d+/);
    expect(src).not.toContain("bg-cv-layer/92");
  });

  it("선박·항공기 스위치는 오른쪽 도크에서 지구본 칩으로 옮겨 갔다 — 두 곳에 서지 않는다", () => {
    const shell = (read("../components/GlobeDashboard.tsx") + read("../components/globe/DashboardMapOverlays.tsx"));
    const tracking = shell.slice(
      shell.indexOf("<TrackingToggles"),
      shell.indexOf("/>", shell.indexOf("<TrackingToggles")),
    );
    expect(tracking).not.toContain("onVesselsChange");
    expect(tracking).not.toContain("onAircraftChange");
    expect(tracking).toContain("onBreakingChange");
  });
});
