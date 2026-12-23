import { describe, expect, it } from "vitest";
import {
  classifyAisVessel,
  hidesAisSubmarineOnGlobe,
  matchesAisClassFilter,
  matchesStoredAisCategory,
} from "./aisVesselClass";

describe("classifyAisVessel", () => {
  it("marks named vessels without type as commercial", () => {
    expect(classifyAisVessel({ shipType: null, shipName: "ADVANTAGE SUGAR" })).toBe(
      "commercial",
    );
  });

  it("keeps empty/unknown as other", () => {
    expect(classifyAisVessel({ shipType: null, shipName: null })).toBe("other");
    expect(classifyAisVessel({ shipType: null, shipName: "AB" })).toBe("other");
  });

  it("detects military by name or type", () => {
    expect(classifyAisVessel({ shipType: 35, shipName: "X" })).toBe("military");
    expect(classifyAisVessel({ shipType: null, shipName: "USS DEMO" })).toBe("military");
  });
});

describe("hidesAisSubmarineOnGlobe — 지구본에는 미·중·러 3대 핵잠만 노출", () => {
  it("일반/국적 미상 AIS 잠수함은 숨긴다", () => {
    expect(
      hidesAisSubmarineOnGlobe({
        category: "military",
        militaryKind: "submarine",
        disguised: false,
      }),
    ).toBe(true);
  });

  it("다른 군함·상선·위장선은 숨기지 않는다", () => {
    expect(
      hidesAisSubmarineOnGlobe({ category: "military", militaryKind: "destroyer" }),
    ).toBe(false);
    expect(
      hidesAisSubmarineOnGlobe({ category: "military", militaryKind: "carrier" }),
    ).toBe(false);
    expect(hidesAisSubmarineOnGlobe({ category: "commercial", militaryKind: null })).toBe(false);
    expect(
      hidesAisSubmarineOnGlobe({
        category: "military",
        militaryKind: "submarine",
        disguised: true,
      }),
    ).toBe(false);
  });
});

describe("matchesStoredAisCategory / matchesAisClassFilter", () => {
  it("commercial filter includes other", () => {
    expect(matchesStoredAisCategory("other", "commercial")).toBe(true);
    expect(matchesStoredAisCategory("commercial", "commercial")).toBe(true);
    expect(matchesStoredAisCategory("military", "commercial")).toBe(false);
    expect(matchesAisClassFilter("other", "commercial")).toBe(true);
  });

  it("military stays strict", () => {
    expect(matchesStoredAisCategory("other", "military")).toBe(false);
    expect(matchesAisClassFilter("other", "military")).toBe(false);
  });
});
