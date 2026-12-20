import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FACTION_MODE,
  FACTION_MODES,
  FACTION_MODE_META,
  factionModeOptions,
  parseFactionMode,
} from "./factionModes";
import { DEFAULT_LAYER_PREFS } from "./layerPrefs";

describe("진영 모드 2분리 — 서방/반서방 vs 스윙·BRICS+", () => {
  it("기본은 ① 서방 / 반서방이고 모르는 값도 서방/반서방으로 돌아간다", () => {
    expect(DEFAULT_FACTION_MODE).toBe("west");
    expect(DEFAULT_LAYER_PREFS.factionMode).toBe("west");
    expect(parseFactionMode(undefined)).toBe("west");
    expect(parseFactionMode("아무값")).toBe("west");
    expect(parseFactionMode("west")).toBe("west");
    expect(parseFactionMode("swing")).toBe("swing");
  });

  it("저장값을 읽을 때도 두 모드 가운데 하나로 좁힌다", () => {
    const source = readFileSync(new URL("./layerPrefs.ts", import.meta.url), "utf8");
    expect(source).toContain("factionMode: parseFactionMode(rest.factionMode)");
  });

  it("두 모드는 순서가 고정이고 서로 다른 성격(대항 구도 ↔ 실리 한 묶음)을 글로 적는다", () => {
    expect([...FACTION_MODES]).toEqual(["west", "swing"]);
    expect(factionModeOptions().map((m) => m.id)).toEqual(["west", "swing"]);
    expect(FACTION_MODE_META.west.legendKo).toMatch(/대항 구도/);
    expect(FACTION_MODE_META.west.legendEn).toMatch(/adversarial/i);
    expect(FACTION_MODE_META.swing.legendKo).toMatch(/실리·줄타기 한 묶음/);
    expect(FACTION_MODE_META.swing.legendEn).toMatch(/hedging basket/i);
    expect(FACTION_MODE_META.swing.legendKo).toMatch(/앰버/);
    expect(FACTION_MODE_META.swing.hintKo).toMatch(/캐스팅보트|제재 우회/);
    expect(FACTION_MODE_META.swing.panelKo).toMatch(/인도·사우디·UAE/);
  });
});
