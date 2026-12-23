import { describe, expect, it } from "vitest";
import { resolveBreakingAlertLocation } from "@/lib/news/flashLocation";
import { pointFitsTitleCountries } from "@/lib/news/titleCountryBounds";

describe("제목의 나라 밖 본문 도시는 사건 자리가 아니다 (2026-12-23)", () => {
  it("이라크 공습 본문의 테헤란은 버린다", () => {
    const r = resolveBreakingAlertLocation({
      title: "Drone strike hits US base in Iraq",
      text: "Tehran denied involvement.",
      theater: "middle-east",
      sourceCoords: null,
    });
    expect(r?.label).not.toBe("Tehran");
  });

  it("제목 나라 안의 본문 도시는 쓴다", () => {
    const r = resolveBreakingAlertLocation({
      title: "Drone strike hits US base in Iraq",
      text: "The attack targeted Erbil airport overnight.",
      theater: "middle-east",
      sourceCoords: null,
    });
    expect(r?.label).toBe("Erbil");
  });

  it("「Iran-backed」는 이란을 가리키지 않는다", () => {
    expect(pointFitsTitleCountries("Iran-backed militia hits Iraq base", 35.69, 51.39)).toBe(false);
    expect(pointFitsTitleCountries("Explosions reported overnight", 35.69, 51.39)).toBe(true);
    expect(pointFitsTitleCountries("Israel strikes targets in Iran", 35.69, 51.39)).toBe(true);
  });
});
