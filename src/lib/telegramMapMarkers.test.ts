import { describe, expect, it } from "vitest";
import { buildTelegramMapDots } from "@/lib/telegramMapMarkers";
import type { TelegramAlert, TelegramAlertRegion } from "@/lib/telegramAlerts";

function alert(partial: Partial<TelegramAlert> & { text: string }): TelegramAlert {
  return {
    id: partial.id ?? `ch/${Math.random().toString(36).slice(2)}`,
    channelUsername: partial.channelUsername ?? "channel",
    channelTitle: partial.channelTitle ?? "Channel",
    region: (partial.region ?? "middle-east") as TelegramAlertRegion,
    text: partial.text,
    receivedAt: partial.receivedAt ?? new Date().toISOString(),
    messageUrl: partial.messageUrl ?? null,
    mediaKind: partial.mediaKind ?? null,
    placeLabel: partial.placeLabel,
    placeLat: partial.placeLat,
    placeLng: partial.placeLng,
    placePrecision: partial.placePrecision,
  };
}

describe("상-8 텔레그램 지도 점 — 사건성 글만", () => {
  it("일반 종합 뉴스 글(대학 순위·정치·사회)은 지명이 걸려도 점이 되지 않는다", () => {
    const dots = buildTelegramMapDots([
      alert({ text: "Iran unveils new university ranking system, officials say" }),
      alert({ text: "Tehran to host annual book fair next week" }),
      alert({ text: "Lebanon marks independence day with parade" }),
      alert({ text: "France 24 exclusive: inside Tehran's new museum" }),
    ]);
    expect(dots).toHaveLength(0);
  });

  it("실제 공격·타격 글은 도시 좌표에 흰 점으로 남는다", () => {
    const dots = buildTelegramMapDots([
      alert({
        channelUsername: "france24",
        text: "Explosion reported in Tehran overnight, casualties feared",
      }),
      alert({
        channelUsername: "kyivindependent",
        text: "Russian missile strike hits Kharkiv apartments, 3 wounded",
        region: "ukraine",
      }),
    ]);
    expect(dots).toHaveLength(2);
    const tehran = dots.find((d) => d.label === "Tehran");
    expect(tehran).toBeDefined();
    expect(tehran!.lat).toBeCloseTo(35.6892, 1);
    expect(tehran!.evidenceTier).toBe("unverified");
    expect(tehran!.accent).toBe("white");
    const kharkiv = dots.find((d) => d.label === "Kharkiv");
    expect(kharkiv).toBeDefined();
  });

  it("공습·미사일 경보 글도 점으로 승격한다", () => {
    const dots = buildTelegramMapDots([
      alert({
        channelUsername: "ukraine_air_force",
        region: "ukraine",
        text: "Air raid alert across Kyiv. Take cover!",
      }),
    ]);
    expect(dots).toHaveLength(1);
    expect(dots[0].label).toBe("Kyiv");
  });

  it("나라 중심 좌표(precision=country)는 점으로 쓰지 않는다", () => {
    const dots = buildTelegramMapDots([
      alert({
        text: "Missiles fired across Iran overnight, casualties reported",
      }),
    ]);
    expect(dots).toHaveLength(0);
  });

  it("서버가 미리 잡은 국가 좌표도 거른다 — 도시로 다시 잡히면 도시만", () => {
    const countryOnly = buildTelegramMapDots([
      alert({
        text: "Explosion heard in Iran, state media says",
        placeLabel: "Iran",
        placeLat: 32.4279,
        placeLng: 53.688,
        placePrecision: "country",
      }),
    ]);
    expect(countryOnly).toHaveLength(0);

    const cityFallback = buildTelegramMapDots([
      alert({
        text: "Missile strike reported near Tehran, Israel says",
        placeLabel: "Iran",
        placeLat: 32.4279,
        placeLng: 53.688,
        placePrecision: "country",
      }),
    ]);
    expect(cityFallback).toHaveLength(1);
    expect(cityFallback[0].label).toBe("Tehran");

    const legacyCity = buildTelegramMapDots([
      alert({
        channelUsername: "timesofisrael",
        text: "Explosion reported in Tel Aviv, casualties feared",
        placeLabel: "Tel Aviv",
        placeLat: 32.0853,
        placeLng: 34.7818,
        // 구 페이로드 — placePrecision 없음: 라벨을 사전에 다시 물어 도시면 통과
      }),
    ]);
    expect(legacyCity).toHaveLength(1);
    expect(legacyCity[0].label).toBe("Tel Aviv");

    const legacyCountry = buildTelegramMapDots([
      alert({
        text: "Explosion reported in Iran, state media says",
        placeLabel: "Iran",
        placeLat: 32.4279,
        placeLng: 53.688,
      }),
    ]);
    expect(legacyCountry).toHaveLength(0);
  });

  it("내용(text)이 없는 페이로드는 사건성 판단 불가 — 점을 찍지 않는다", () => {
    const dots = buildTelegramMapDots([
      alert({
        text: "",
        placeLabel: "Tehran",
        placeLat: 35.6892,
        placeLng: 51.389,
        placePrecision: "city",
      }),
    ]);
    expect(dots).toHaveLength(0);
  });

  it("노동 strike는 tier3 'strike'에 걸리지 않는다", () => {
    const dots = buildTelegramMapDots([
      alert({ text: "Workers strike in Tehran enters second week, unions say" }),
    ]);
    expect(dots).toHaveLength(0);
  });

  it("한 채널이 여러 도시 사건을 쏟아도 채널당 상한(3)을 넘지 않는다", () => {
    const dots = buildTelegramMapDots([
      alert({ id: "c/1", channelUsername: "broadsheet", text: "Explosion reported in Tehran overnight" }),
      alert({ id: "c/2", channelUsername: "broadsheet", text: "Airstrike hits Beirut suburbs, witnesses say" }),
      alert({ id: "c/3", channelUsername: "broadsheet", text: "Missile strike on Damascus, casualties reported" }),
      alert({ id: "c/4", channelUsername: "broadsheet", text: "Drone attack near Baghdad airport" }),
    ]);
    expect(dots).toHaveLength(3);
    expect(dots.every((d) => d.title.startsWith("@broadsheet"))).toBe(true);
  });

  it("같은 지명은 한 번만 찍는다", () => {
    const dots = buildTelegramMapDots([
      alert({ id: "d/1", channelUsername: "a", text: "Explosion reported in Tehran" }),
      alert({ id: "d/2", channelUsername: "b", text: "Missile strike reported in Tehran" }),
    ]);
    expect(dots).toHaveLength(1);
    expect(dots[0].label).toBe("Tehran");
  });
});
