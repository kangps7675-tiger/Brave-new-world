import { describe, expect, it } from "vitest";
import {
  buildFrontlineFallback,
  frontlinePlaceFor,
  mapaNightEvent,
  regionIdForPoint,
  FRONTLINE_MAPA_MAX_NIGHTS,
  FRONTLINE_TELEGRAM_MAX,
} from "@/lib/liveuamap/frontlineFallback";
import type { DroneNight } from "@/lib/droneAttacks";
import type { TelegramAlert } from "@/lib/telegramAlerts";

const NOW = Date.parse("2026-12-12T04:00:00Z");

function alert(over: Partial<TelegramAlert> & { text: string; receivedAt: string }): TelegramAlert {
  return {
    id: over.id ?? `ch/${Math.round(Math.random() * 1e9)}`,
    channelUsername: over.channelUsername ?? "kpszsu",
    channelTitle: over.channelTitle ?? "UA Air Force",
    region: over.region ?? "ukraine",
    text: over.text,
    receivedAt: over.receivedAt,
    messageUrl: over.messageUrl ?? "https://t.me/kpszsu/1",
    ...(over.placeLabel ? { placeLabel: over.placeLabel } : {}),
    ...(over.placeLat != null ? { placeLat: over.placeLat } : {}),
    ...(over.placeLng != null ? { placeLng: over.placeLng } : {}),
  };
}

const night = (over: Partial<DroneNight>): DroneNight => ({
  day: "2026-12-11",
  status: "ended",
  launched: null,
  shotDown: null,
  totalObjects: 297,
  drones: 427,
  missiles: 9,
  bombs: 43,
  ...over,
});

describe("frontlinePlaceFor", () => {
  it("우크라이나 주 이름 변화형에서 좌표를 찾는다", () => {
    const hit = frontlinePlaceFor("Реактивний БпЛА на межі Одеської та Миколаївської областей", "ukraine");
    expect(hit?.label).toBe("Odesa");
  });

  it("나라 이름만 걸리면 좌표를 주지 않는다", () => {
    expect(frontlinePlaceFor("North Korea fired a ballistic missile toward the sea", "global")).toBeNull();
  });

  it("동아시아 해역도 좌표가 있다", () => {
    expect(frontlinePlaceFor("Chinese jets crossed the Taiwan Strait median line", "global")?.label).toBe(
      "Taiwan Strait",
    );
  });
});

describe("buildFrontlineFallback", () => {
  it("좌표가 있는 드론 경보만 전선 속보로 만든다", () => {
    const { events, counts } = buildFrontlineFallback({
      now: NOW,
      alerts: [
        alert({
          text: "🏍 Запоріжжя — реактивний БпЛА над містом, курс північно-західний",
          receivedAt: "2026-12-12T03:30:00Z",
        }),
        // 지명이 없는 발표문 — 좌표를 못 붙이므로 올리지 않는다
        alert({
          text: "Загалом за ніч збито 40 ворожих БпЛА",
          receivedAt: "2026-12-12T03:40:00Z",
        }),
      ],
    });
    expect(counts.telegram).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0].origin).toBe("telegram");
    expect(events[0].regionId).toBe("ukraine");
    expect(events[0].placeLabel).toBe("Zaporizhzhia");
    expect(Number.isFinite(events[0].lat)).toBe(true);
    expect(events[0].sourceUrl).toContain("t.me");
    expect(events[0].viaSource).toBe("@kpszsu");
  });

  it("48시간이 지난 글과 같은 글의 중복은 뺀다", () => {
    const text = "Drone attack hit Kyiv, several districts damaged after the strike";
    const { counts } = buildFrontlineFallback({
      now: NOW,
      alerts: [
        alert({ text, receivedAt: "2026-12-12T03:00:00Z", channelUsername: "kpszsu" }),
        alert({ text, receivedAt: "2026-12-12T03:01:00Z", channelUsername: "UkraineNow" }),
        alert({ text, receivedAt: "2026-12-09T03:00:00Z" }),
      ],
    });
    expect(counts.telegram).toBe(1);
  });

  it("같은 지명에 몰리는 건수를 제한한다", () => {
    const alerts = Array.from({ length: 6 }, (_, i) =>
      alert({
        text: `Drone strike number ${i + 1} hit Kharkiv, infrastructure damaged in the attack`,
        receivedAt: `2026-12-12T0${i}:00:00Z`,
      }),
    );
    const { events } = buildFrontlineFallback({ now: NOW, alerts });
    expect(events.length).toBeLessThanOrEqual(3);
  });

  it("상한을 넘지 않는다", () => {
    const cities = ["Kyiv", "Kharkiv", "Odesa", "Sumy", "Poltava", "Chernihiv", "Kherson"];
    const alerts = Array.from({ length: 60 }, (_, i) =>
      alert({
        text: `Drone attack on ${cities[i % cities.length]}, building damaged in the strike ${i}`,
        receivedAt: new Date(NOW - i * 60_000).toISOString(),
      }),
    );
    const { events } = buildFrontlineFallback({ now: NOW, alerts });
    expect(events.length).toBeLessThanOrEqual(FRONTLINE_TELEGRAM_MAX);
  });

  it("mapa.ua 야간 집계는 좌표 없이 목록에만 올린다", () => {
    const { events, counts } = buildFrontlineFallback({
      now: NOW,
      nights: [
        night({ day: "2026-12-11" }),
        night({ day: "2026-12-10" }),
        night({ day: "2026-12-08" }),
      ],
    });
    expect(counts.mapa).toBe(FRONTLINE_MAPA_MAX_NIGHTS);
    expect(events.every((e) => e.origin === "mapa")).toBe(true);
    expect(events.every((e) => Number.isNaN(e.lat))).toBe(true);
    const latest = events[0];
    expect(latest.titleKo).toContain("드론 427대");
    expect(latest.bodyKo).toContain("미사일 9발");
    // 공식 발표가 없으면 발사·격추 수치를 만들지 않는다
    expect(latest.bodyKo).not.toContain("우크라이나 공군 발표");
  });

  it("공식 발표가 있는 밤은 발사·격추 수치를 원문 그대로 적는다", () => {
    const ev = mapaNightEvent(night({ launched: 120, shotDown: 100 }), NOW);
    expect(ev?.bodyKo).toContain("120대를 쏘았고 100대를 격추");
  });

  /**
   * 실서버에서 "드론 619대 · 미사일 32발 · 유도폭탄 70발. 모두 520발."이 나갔다.
   * 520은 mapa.ua의 `total_objects`(추적 표적 묶음 수)이고 탄 수 합계가 아니다(합은 721).
   * 합계 문구를 쓰지 않고 유형별 수치만 적는지 실응답 값으로 고정한다.
   */
  it("탄 수 합계가 아닌 total_objects를 '모두 N발'로 적지 않는다", () => {
    const ev = mapaNightEvent(
      night({ day: "2026-12-12", totalObjects: 520, drones: 619, missiles: 32, bombs: 70 }),
      NOW,
    );
    expect(ev?.titleKo).toBe("우크라이나 야간 공습 — 드론 619대 · 미사일 32발 · 유도폭탄 70발");
    expect(ev?.bodyKo).toContain("드론 619대 · 미사일 32발 · 유도폭탄 70발");
    expect(ev?.bodyKo).not.toContain("모두");
    expect(ev?.bodyKo).not.toContain("520");
    expect(ev?.body).not.toContain("520");
  });

  it("끝나지 않은 공습은 수치가 늘어날 수 있다고 밝힌다", () => {
    const ev = mapaNightEvent(night({ status: "active", totalObjects: 520, drones: 619, missiles: 32, bombs: 70 }), NOW);
    expect(ev?.bodyKo).toContain("아직 끝나지 않은 공습");
    expect(ev?.body).toContain("not over");
  });
});

describe("regionIdForPoint", () => {
  it("한반도·대만해협을 갈래로 나눈다", () => {
    expect(regionIdForPoint(37.56, 126.97, "gulf")).toBe("korea");
    expect(regionIdForPoint(24.5, 119.5, "gulf")).toBe("taiwan");
    expect(regionIdForPoint(32.0, 35.0, "gulf")).toBe("israel-palestine");
    expect(regionIdForPoint(48.5, 35.0, "gulf")).toBe("ukraine");
  });
});
