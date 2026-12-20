import { describe, expect, it } from "vitest";
import { resolveImpactPlace, resolveTelegramPlace } from "@/lib/telegramPlaceMatch";
import { frontlinePlaceFor } from "@/lib/liveuamap/frontlineFallback";

describe("우크라이나 전선 도시는 주 이름보다 먼저 잡힌다", () => {
  it("니코폴 속보를 드니프로 시가 아니라 니코폴에 찍는다 (2026-12-20 점검)", () => {
    const text = "Russian forces attack Nikopol district, Dnipropetrovsk region";
    const hit = resolveImpactPlace(text, "ukraine");
    expect(hit?.label).toBe("Nikopol");
    expect(hit?.lat).toBeCloseTo(47.57, 1);
    expect(frontlinePlaceFor(text, "ukraine")?.label).toBe("Nikopol");
  });

  it("키릴 표기도 잡는다", () => {
    expect(resolveTelegramPlace("Обстріл: Нікополь, Дніпропетровщина", "ukraine")?.label).toBe("Nikopol");
  });

  it("도시 이름이 없으면 예전처럼 주 중심을 쓴다", () => {
    expect(resolveTelegramPlace("Drone attack on Dnipropetrovsk region overnight", "ukraine")?.lat).toBeCloseTo(48.46, 1);
  });
});
