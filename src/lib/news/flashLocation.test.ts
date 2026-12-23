import { describe, expect, it, vi } from "vitest";
import type { BreakingFlashBriefing } from "@/lib/news/breakingFlash";
import { runBreakingFlashGoToLocation } from "@/lib/news/breakingFlashNavigate";
import { resolveWorldPlace } from "@/lib/geo/worldPlaceMatch";
import {
  resolveBreakingAlertLocation,
  resolveFlashLocationFromContent,
  stripWireDatelines,
} from "@/lib/news/flashLocation";

function briefing(over: Partial<BreakingFlashBriefing> = {}): BreakingFlashBriefing {
  return {
    id: "b1",
    title: "신무기 신속 속보\nNorth Korea test-fires missile",
    paragraphs: ["분류: 신무기 — 시험·발사.", "본문"],
    link: "https://example.com/a",
    mode: "conflict",
    theater: "korea",
    sourceAttribution: "Reuters · 12분 전\n속보 데스크",
    dispatchBed: "morse",
    flashSource: "rss",
    ...over,
  };
}

describe("Korean place names in article text", () => {
  it("finds a sea named with a particle attached", () => {
    expect(resolveWorldPlace(["북한이 동해에서 탄도미사일을 발사했다"])).toMatchObject({
      label: "Sea of Japan",
      precision: "landmark",
    });
    expect(resolveWorldPlace(["중국군이 남중국해에서 실사격 훈련"])).toMatchObject({
      label: "South China Sea",
    });
  });

  it("does not read a province name as the sea inside it", () => {
    // 황해북도 = Hwanghae-bukdo province — not the Yellow Sea
    expect(resolveWorldPlace(["황해북도 봉산군에 공장이 섰다"])).toBeNull();
  });
});

describe("stripWireDatelines", () => {
  it("removes Korean wire datelines", () => {
    const cleaned = stripWireDatelines("(서울=연합뉴스) 하채림 기자 = 북한 개성시에서 준공식");
    expect(cleaned).not.toContain("서울");
    expect(cleaned).toContain("개성시");
    expect(stripWireDatelines("【서울=뉴시스】 홍길동 기자 = 본문")).not.toContain("서울");
  });

  it("removes English wire datelines", () => {
    const cleaned = stripWireDatelines("SEOUL (Reuters) - North Korea held a ceremony on Tuesday");
    expect(cleaned).not.toContain("SEOUL");
    expect(cleaned).toContain("North Korea");
    expect(stripWireDatelines("BEIRUT, Dec 16 (Reuters) — A strike hit the port")).not.toContain("BEIRUT");
  });
});

describe("resolveFlashLocationFromContent", () => {
  it("resolves a city named in the headline", () => {
    const hit = resolveFlashLocationFromContent({
      title: "Missile barrage hits Kyiv",
      text: "Air defenses engaged across the country",
      world: resolveWorldPlace,
    });
    expect(hit).toMatchObject({ label: "Kyiv", precision: "city", from: "content" });
    expect(hit!.lat).toBeCloseTo(50.45, 1);
    expect(hit!.lng).toBeCloseTo(30.52, 1);
  });

  it("finds a city the theater gazetteer does not carry", () => {
    const hit = resolveFlashLocationFromContent({
      title: "Demonstrators march through the streets of Nairobi on Tuesday",
      world: resolveWorldPlace,
    });
    expect(hit).toMatchObject({ label: "Nairobi", precision: "city" });
    expect(hit!.lat).toBeCloseTo(-1.28, 1);
  });

  it("finds a named test site rather than the country capital", () => {
    const hit = resolveFlashLocationFromContent({
      title: "Missile launched from Sohae, lands in Sea of Japan",
      world: resolveWorldPlace,
    });
    expect(hit).toMatchObject({ label: "Sohae", precision: "landmark" });
    expect(hit!.lat).toBeCloseTo(39.66, 1);
  });

  it("does not fly to the dateline city in the article summary", () => {
    // Yonhap's Korea-language copy starts with (서울=연합뉴스); the story is about North Korea
    const hit = resolveFlashLocationFromContent({
      title: "北, 5개 지역서 지방공장 동시 준공…김정은표 정책 성과 강조(종합)",
      text:
        "(서울=연합뉴스) 하채림 김철선 기자 = 북한 개성시 판문구역을 비롯해 황해북도 봉산군, 평안북도 선천군 등 지방 5곳에서 공장이 섰다.",
      theater: "korea",
      world: resolveWorldPlace,
    });
    expect(hit).toBeNull();
  });

  it("does not turn a country-only story into its capital", () => {
    const hit = resolveFlashLocationFromContent({
      title: "Nationwide protests erupt in Kenya after tax bill",
      world: resolveWorldPlace,
    });
    expect(hit).toBeNull();
  });
});

describe("resolveBreakingAlertLocation", () => {
  it("replaces a mismatched derived coordinate with the place named in the breaking news", () => {
    const hit = resolveBreakingAlertLocation(
      {
        title: "Missile barrage hits Kyiv",
        text: "Air defenses engaged across the country",
        fallback: { lat: 37.5665, lng: 126.978 },
      },
      resolveWorldPlace,
    );
    expect(hit).toMatchObject({ label: "Kyiv", from: "content" });
    expect(hit!.lat).toBeCloseTo(50.45, 1);
  });

  it("keeps coordinates the source itself sent", () => {
    const hit = resolveBreakingAlertLocation(
      {
        title: "Missile barrage hits Kyiv",
        sourceCoords: { lat: 49.99, lng: 36.23 },
        fallback: { lat: 49.99, lng: 36.23 },
      },
      resolveWorldPlace,
    );
    expect(hit).toMatchObject({ from: "source", lat: 49.99, lng: 36.23 });
  });

  it("keeps the existing coordinate when the content names no place", () => {
    const hit = resolveBreakingAlertLocation(
      {
        title: "Markets slide as investors weigh rate outlook",
        fallback: { lat: 10, lng: 20 },
      },
      resolveWorldPlace,
    );
    expect(hit).toMatchObject({ from: "fallback", lat: 10, lng: 20 });
  });

  it("does not use a country capital when the content names only a country", () => {
    const hit = resolveBreakingAlertLocation(
      {
        title: "Nationwide protests erupt in Kenya after tax bill",
      },
      resolveWorldPlace,
    );
    expect(hit).toBeNull();
  });
});

describe("runBreakingFlashGoToLocation", () => {
  function deps(b: BreakingFlashBriefing) {
    const switchToObserveAndFly = vi.fn();
    return {
      switchToObserveAndFly,
      args: {
        breakingFlash: b,
        labelLanguage: "ko" as const,
        incidentEntryAltitude: 0.3,
        revealIncidentEnergyPipelines: vi.fn(),
        dismissBreakingFlash: vi.fn(),
        switchToObserveAndFly,
      },
    };
  }

  it("flies to the coordinates resolved from the whole article, not just the headline", () => {
    const d = deps(
      briefing({
        title: "신무기 신속 속보\nMissile test reported",
        coords: { lat: 39.66, lng: 124.71 },
        place: { label: "Sohae", precision: "landmark", from: "summary" },
      }),
    );
    runBreakingFlashGoToLocation(d.args);
    expect(d.switchToObserveAndFly).toHaveBeenCalledTimes(1);
    const [lat, lng, opts] = d.switchToObserveAndFly.mock.calls[0]!;
    expect(lat).toBeCloseTo(39.66, 2);
    expect(lng).toBeCloseTo(124.71, 2);
    // 이름 있는 지점은 도시보다 넓게
    expect(opts.altitude).toBeGreaterThanOrEqual(0.7);
  });

  it("flies wider still for an estimated representative city", () => {
    const d = deps(
      briefing({
        coords: { lat: 1.28, lng: 36.8 },
        place: { label: "Nairobi", precision: "country-rep", from: "title" },
      }),
    );
    runBreakingFlashGoToLocation(d.args);
    expect(d.switchToObserveAndFly.mock.calls[0]![2].altitude).toBeGreaterThanOrEqual(1.1);
  });

  it("keeps the close-in altitude for a named city", () => {
    const d = deps(
      briefing({
        coords: { lat: 1, lng: 2 },
        place: { label: "Lima", precision: "city", from: "title" },
      }),
    );
    runBreakingFlashGoToLocation(d.args);
    expect(d.switchToObserveAndFly.mock.calls[0]![2].altitude).toBe(0.3);
  });
});
