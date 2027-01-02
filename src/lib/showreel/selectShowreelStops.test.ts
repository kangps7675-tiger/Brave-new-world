import { describe, expect, it } from "vitest";
import {
  SHOWREEL_INTERVAL_MS,
  SHOWREEL_MAX_STOPS,
  formatShowreelKst,
  selectShowreelStops,
} from "@/lib/showreel/selectShowreelStops";

const NOW = Date.UTC(2027, 0, 1, 12, 0, 0);

describe("selectShowreelStops — 라이브 쇼릴 정류장(실제 데이터만)", () => {
  it("간격은 12초, 상한은 3건", () => {
    expect(SHOWREEL_INTERVAL_MS).toBe(12_000);
    expect(SHOWREEL_MAX_STOPS).toBe(3);
  });

  it("최근 수렴 경보가 최상위 — 1줄 요약은 실제 필드만 쓴다", () => {
    const stops = selectShowreelStops({
      now: NOW,
      convergence: [
        {
          id: "conv-1",
          at: NOW - 10 * 60_000,
          lat: 24.5,
          lng: 119.5,
          nameKo: "대만해협",
          nameEn: "Taiwan Strait",
          tier: "critical",
          axisCount: 4,
          axesKo: ["항공·해상", "예측시장", "공식발표", "군수"],
          axesEn: ["Air·sea", "Prediction market", "Official", "Logistics"],
          titleKo: "[대만해협 · 수렴 경보] 4개 독립 축",
          titleEn: "[Taiwan Strait] 4 independent axes",
          factKo: "항공·해상 — 군용기 12대",
          factEn: "Air·sea — 12 military aircraft",
        },
      ],
      breaking: [
        {
          id: "b1",
          title: "Tanker seized near Hormuz",
          lat: 26.6,
          lng: 56.3,
          at: NOW - 3_600_000,
          source: "liveua",
          sourceLabel: "LiveUA",
          verdict: "confirmed",
          place: "Hormuz",
          detail: "Iranian forces boarded the tanker.",
        },
      ],
      events: [
        {
          id: "e1",
          title: "Clashes in Kharkiv region",
          lat: 49.99,
          lng: 36.23,
          country: "Ukraine",
          createdAt: new Date(NOW - 2 * 3_600_000).toISOString(),
          severity: 24,
          tensionScore: 80,
          category: "Battles",
          eventTier: "war",
        },
      ],
    });

    expect(stops.length).toBe(3);
    expect(stops[0]!.kind).toBe("convergence");
    expect(stops[0]!.nodeId).toBe("convergence:conv-1");
    expect(stops[0]!.summaryKo).toContain("항공·해상 — 군용기 12대");
    expect(stops[0]!.summaryKo).toContain("독립 축 4개");
    expect(stops[0]!.summaryEn).toContain("12 military aircraft");
    expect(stops[0]!.altitude).toBeGreaterThan(0);

    const breaking = stops.find((s) => s.id === "breaking:b1")!;
    expect(breaking.summaryKo).toContain("LiveUA");
    expect(breaking.summaryKo).toContain("확인");
    expect(breaking.summaryKo).toContain("Hormuz");
    expect(breaking.summaryKo).toContain("Iranian forces boarded the tanker.");
    expect(breaking.url).toBeUndefined();

    const clash = stops.find((s) => s.id === "event:e1")!;
    expect(clash.kind).toBe("clash");
    expect(clash.summaryKo).toContain("Battles");
    expect(clash.summaryKo).toContain("심각도 24");
    expect(clash.summaryKo).toContain("Ukraine");
  });

  it("48시간 밖·좌표 없음·교전 아닌 사건은 고르지 않는다", () => {
    const stops = selectShowreelStops({
      now: NOW,
      breaking: [
        { id: "old", title: "Old report", lat: 10, lng: 10, at: NOW - 72 * 3_600_000, source: "liveua" },
        { id: "nan", title: "Broken coords", lat: Number.NaN, lng: 10, at: NOW, source: "liveua" },
      ],
      events: [
        {
          id: "protests",
          title: "Protests in capital",
          lat: 10,
          lng: 20,
          createdAt: new Date(NOW - 3_600_000).toISOString(),
          severity: 5,
          tensionScore: 20,
          category: "Protests",
          eventTier: "protest",
        },
      ],
    });
    expect(stops).toEqual([]);
  });

  it("가까운 후보는 건너뛰어 서로 떨어진 정류장을 먼저 채운다", () => {
    const stops = selectShowreelStops({
      now: NOW,
      breaking: [
        { id: "a1", title: "First near Hormuz", lat: 26.6, lng: 56.3, at: NOW - 60_000, source: "liveua", verdict: "confirmed" },
        { id: "a2", title: "Second near Hormuz", lat: 26.61, lng: 56.31, at: NOW - 120_000, source: "liveua", verdict: "confirmed" },
        { id: "b1", title: "Far away event", lat: 49.99, lng: 36.23, at: NOW - 3_600_000, source: "reuters", verdict: "likely" },
      ],
    });
    const ids = stops.map((s) => s.id);
    expect(ids).toContain("breaking:a1");
    expect(ids).toContain("breaking:b1");
  });

  it("이란·에픽 퓨리 주제 정류장에만 확인된 공식 공개 영상을 붙인다", () => {
    const withVideo = selectShowreelStops({
      now: NOW,
      breaking: [
        {
          id: "b-iran",
          title: "Operation Epic Fury: U.S. destroyers launch Tomahawk missiles",
          lat: 26.6,
          lng: 56.3,
          at: NOW - 60_000,
          source: "liveua",
          sourceLabel: "LiveUA",
        },
      ],
    });
    expect(withVideo[0]!.officialVideo).toBeDefined();
    expect(withVideo[0]!.officialVideo!.dvidsId).toBe("1034785");
    expect(withVideo[0]!.officialVideo!.license).toBe("public-domain");
    expect(withVideo[0]!.officialVideo!.locationReleased).toBe(false);

    const withoutVideo = selectShowreelStops({
      now: NOW,
      breaking: [
        {
          id: "b-ua",
          title: "Russian strikes hit Kharkiv power grid",
          lat: 49.99,
          lng: 36.23,
          at: NOW - 60_000,
          source: "liveua",
        },
      ],
    });
    expect(withoutVideo[0]!.officialVideo).toBeUndefined();
  });

  it("결정론적 — 같은 입력이면 같은 순서", () => {
    const input = {
      now: NOW,
      breaking: [
        { id: "b", title: "Bravo", lat: 26.6, lng: 56.3, at: NOW - 3_600_000, source: "liveua" },
        { id: "a", title: "Alpha", lat: 49.0, lng: 36.0, at: NOW - 3_600_000, source: "liveua" },
      ],
    };
    expect(selectShowreelStops(input)).toEqual(selectShowreelStops(input));
  });

  it("한국 시간 표기는 실제 epoch에서 계산된다", () => {
    expect(formatShowreelKst(Date.UTC(2027, 0, 1, 3, 5))).toBe("01-01 12:05");
    expect(formatShowreelKst(null)).toBe("--");
  });
});
