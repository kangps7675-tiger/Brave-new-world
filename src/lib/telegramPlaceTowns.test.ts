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

describe("키이우의 Дніпровський район은 드니프로 시가 아니다 (2026-12-23 점검)", () => {
  it("키이우 드니프로우스키 구 피격 경보를 키이우에 찍는다", () => {
    expect(resolveTelegramPlace("Влучання у Дніпровському районі Києва, пошкоджено багатоповерхівку", "ukraine")?.lat).toBeCloseTo(50.45, 0);
    expect(resolveTelegramPlace("Київ: Дніпровський район, вибухи", "ukraine")?.lat).toBeCloseTo(50.45, 0);
    expect(resolveTelegramPlace("Киев: удар по Днепровскому району", "ukraine")?.lat).toBeCloseTo(50.45, 0);
  });

  it("키이우가 없는 글의 Дніпр 어간은 예전처럼 드니프로로 읽는다", () => {
    expect(resolveTelegramPlace("Вибухи у Дніпрі, ракетна небезпека", "ukraine")?.lat).toBeCloseTo(48.46, 0);
    expect(resolveTelegramPlace("Drone attack on Dnipropetrovsk region overnight", "ukraine")?.lat).toBeCloseTo(48.46, 0);
  });
});

describe("키이우 드니프로 구 (2026-12-23)", () => {
  it("영어 「Kyiv's Dnipro district」는 키이우", async () => {
    const { resolveTelegramPlace } = await import("@/lib/telegramPlaceMatch");
    expect(resolveTelegramPlace("Explosions in Kyiv's Dnipro district, debris fell on a building", "ukraine")?.label).toBe("Kyiv");
    expect(resolveTelegramPlace("Kyiv: drone debris in Dnipro district", "ukraine")?.label).toBe("Kyiv");
    expect(resolveTelegramPlace("Russian missile hit Dnipro city", "ukraine")?.label).toBe("Dnipro");
  });
});
