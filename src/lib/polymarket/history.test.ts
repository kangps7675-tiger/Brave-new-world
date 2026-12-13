import { describe, expect, it } from "vitest";
import {
  buildHistoryPayload,
  findInflections,
  matchPins,
  parsePriceHistory,
  thinSeries,
} from "@/lib/polymarket/history";
import type { EvidenceDocItem, EvidenceNewsItem, PolymarketHistoryPoint } from "@/lib/polymarket/types";

const STEP = 300;
const BASE_T = 1_797_000_000; // 2026-12-12 무렵

function series(values: number[]): PolymarketHistoryPoint[] {
  return values.map((p, i) => ({ t: BASE_T + i * STEP, p }));
}

describe("parsePriceHistory", () => {
  it("{data:[…]}와 배열을 모두 받고, 이상한 값은 버린다", () => {
    const points = parsePriceHistory({
      data: [
        { timestamp: BASE_T + 60, price: 0.4 },
        { timestamp: BASE_T, price: 0.35 },
        { timestamp: BASE_T, price: 0.36 },
        { timestamp: BASE_T + 120, price: 1.7 },
        { timestamp: "x", price: 0.5 },
      ],
    });
    expect(points).toEqual([
      { t: BASE_T, p: 0.36 },
      { t: BASE_T + 60, p: 0.4 },
    ]);
  });

  it("밀리초 타임스탬프를 초로 바꾼다", () => {
    expect(parsePriceHistory([{ timestamp: (BASE_T + 5) * 1000, price: 0.5 }])).toEqual([
      { t: BASE_T + 5, p: 0.5 },
    ]);
  });

  it("빈 응답은 빈 배열", () => {
    expect(parsePriceHistory(null)).toEqual([]);
    expect(parsePriceHistory({})).toEqual([]);
  });
});

describe("findInflections", () => {
  it("한 시간 안 3%p 넘는 움직임을 변곡점으로 잡는다", () => {
    const points = series([0.4, 0.4, 0.4, 0.4, 0.4, 0.46, 0.47, 0.47, 0.47, 0.47]);
    const found = findInflections(points, "1d");
    expect(found).toHaveLength(1);
    expect(found[0]?.direction).toBe("up");
    // 5분 뒤 0.47까지 간 움직임이 더 크므로 그 점이 남는다
    expect(found[0]?.to).toBeCloseTo(0.47, 5);
    expect(found[0]?.from).toBeCloseTo(0.4, 5);
    expect(found[0]?.delta).toBeCloseTo(0.07, 5);
  });

  it("작은 움직임은 잡지 않는다", () => {
    expect(findInflections(series([0.4, 0.41, 0.42, 0.41]), "1d")).toEqual([]);
  });

  it("몰린 후보는 큰 것 하나만, 시각 순으로 돌려준다", () => {
    const points = series([0.4, 0.4, 0.45, 0.45, 0.52, 0.52, 0.52, 0.52]);
    const found = findInflections(points, "1d");
    expect(found).toHaveLength(1);
    expect(found[0]?.to).toBeCloseTo(0.52, 5);
  });

  it("점이 하나면 변곡점이 없다", () => {
    expect(findInflections([{ t: BASE_T, p: 0.5 }], "1w")).toEqual([]);
  });
});

const inflection = { t: BASE_T, from: 0.4, to: 0.47, delta: 0.07, direction: "up" as const };
const market = {
  keywordIds: ["israel", "iran", "ceasefire"],
  subjectIds: ["israel", "iran"],
  theater: "middle-east" as const,
};

function newsItem(overrides: Partial<EvidenceNewsItem> = {}): EvidenceNewsItem {
  return {
    title: "Israel and Iran agree ceasefire after talks",
    titleKo: null,
    summary: "",
    source: "Reuters",
    url: "https://example.com/a",
    at: new Date((BASE_T + 3_600) * 1000).toISOString(),
    theater: "middle-east",
    ...overrides,
  };
}

function docItem(overrides: Partial<EvidenceDocItem> = {}): EvidenceDocItem {
  return {
    title: "Joint statement on Israel-Iran ceasefire",
    titleKo: null,
    summary: "",
    summaryKo: "",
    url: "https://example.com/doc",
    publishedAt: new Date(BASE_T * 1000).toISOString().slice(0, 10),
    issuerId: "us",
    ...overrides,
  };
}

describe("matchPins", () => {
  it("창 안에서 주체·행위가 맞는 기사만 붙인다", () => {
    const pins = matchPins({
      inflections: [inflection],
      news: [newsItem()],
      docs: [],
      market,
      interval: "1d",
    });
    expect(pins[0]?.items).toHaveLength(1);
    expect(pins[0]?.items[0]?.kind).toBe("news");
    expect(pins[0]?.items[0]?.matched).toContain("ceasefire");
  });

  it("무대가 다르거나 시간이 멀면 붙이지 않는다", () => {
    const pins = matchPins({
      inflections: [inflection],
      news: [
        newsItem({ theater: "china-taiwan" }),
        newsItem({ at: new Date((BASE_T + 20 * 3_600) * 1000).toISOString(), url: "https://example.com/b" }),
      ],
      docs: [],
      market,
      interval: "1d",
    });
    expect(pins[0]?.items).toEqual([]);
  });

  it("발행일만 있는 공식문서는 그날이 창에 겹치면 붙이고 표시를 남긴다", () => {
    const pins = matchPins({
      inflections: [inflection],
      news: [],
      docs: [docItem()],
      market,
      interval: "1w",
    });
    const item = pins[0]?.items[0];
    expect(item?.kind).toBe("official");
    expect(item?.timePrecision).toBe("date");
  });

  it("주체가 하나도 안 맞으면 핀을 비운다", () => {
    const pins = matchPins({
      inflections: [inflection],
      news: [newsItem({ title: "Israel strikes military site", url: "https://example.com/c" })],
      docs: [],
      market,
      interval: "1d",
    });
    expect(pins[0]?.items).toEqual([]);
  });
});

describe("thinSeries", () => {
  it("변곡점 시각은 남기고 점 수를 줄인다", () => {
    const points = series(Array.from({ length: 100 }, () => 0.5));
    const keep = points[57]!.t;
    const thinned = thinSeries(points, 20, [keep]);
    expect(thinned.length).toBeLessThan(points.length);
    expect(thinned.some((p) => p.t === keep)).toBe(true);
    expect(thinned[0]?.t).toBe(points[0]?.t);
    expect(thinned[thinned.length - 1]?.t).toBe(points[points.length - 1]?.t);
  });
});

describe("buildHistoryPayload", () => {
  it("점·변곡점·핀을 한 번에 만든다", () => {
    const payload = buildHistoryPayload({
      interval: "1d",
      tokenId: "111111111111111111111111",
      raw: { data: series([0.4, 0.4, 0.4, 0.4, 0.46, 0.47]).map((p) => ({ timestamp: p.t, price: p.p })) },
      market,
      news: [newsItem()],
      docs: [],
      source: "data-api",
    });
    expect(payload.ok).toBe(true);
    expect(payload.points.length).toBe(6);
    expect(payload.inflections.length).toBe(1);
    expect(payload.windowHours).toBe(3);
    expect(payload.pins[0]?.items.length).toBeGreaterThan(0);
  });

  it("응답이 비면 ok=false지만 모양은 유지한다", () => {
    const payload = buildHistoryPayload({
      interval: "1m",
      tokenId: "111111111111111111111111",
      raw: null,
      market,
      news: [],
      docs: [],
      source: "error",
      error: "history_unavailable",
    });
    expect(payload.ok).toBe(false);
    expect(payload.points).toEqual([]);
    expect(payload.error).toBe("history_unavailable");
  });
});
