import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import {
  alignDailySeries,
  buildCommodityOverlay,
  buildDualAxis,
  closeCommodityOverlay,
  COMMODITY_OVERLAY_CONFIGS,
  commodityOverlayConfig,
  getCommodityOverlayFocus,
  normalizeToAxis,
  openCommodityOverlay,
  parsePolymarketHistory,
  parseYahooChart,
  resetCommodityOverlayFocus,
  selectLinkedMarket,
  seriesAxis,
  summarizeDivergence,
  type AlignedPoint,
  type CommodityOverlayPayload,
  type FetchJson,
} from "@/lib/commodityPolymarketOverlay";
import { CommodityOverlayBody } from "@/components/globe/CommodityPolymarketChart";

const DAY = 86_400;
const d = (monthDay: number): number => Date.UTC(2026, 11, monthDay) / 1000;

function yahooFixture(points: Array<[number, number | null]>) {
  return {
    chart: {
      result: [
        {
          timestamp: points.map(([t]) => t),
          indicators: { quote: [{ close: points.map(([, v]) => v) }] },
        },
      ],
    },
  };
}

function gammaFixture(slug: string, markets: Array<Record<string, unknown>>) {
  return [{ id: "evt", slug, markets }];
}

const WTI_TOKEN = "12345678901234567890123456789012345678901234567890123456789012345678901234567890";

function okFetch(): FetchJson {
  return async (url) => {
    if (url.includes("query1.finance.yahoo.com")) {
      return yahooFixture([
        [d(14), 80],
        [d(15), 82],
        [d(16), 83],
        [d(17), 81],
        [d(18), 84],
      ]);
    }
    if (url.includes("gamma-api.polymarket.com")) {
      return gammaFixture("what-price-will-wti-hit-in-december-2026", [
        { id: "1", groupItemTitle: "↓ $75", question: "Will WTI hit $75?", closed: false, clobTokenIds: WTI_TOKEN },
        { id: "2", groupItemTitle: "↑ $85", question: "Will WTI hit $85 in December?", closed: false, clobTokenIds: JSON.stringify([WTI_TOKEN, WTI_TOKEN]) },
      ]);
    }
    if (url.includes("prices-history")) {
      return {
        data: [
          // 같은 날 여러 점 — 그날 마지막 값이 남는다
          { timestamp: d(14) + 3600, price: 0.5 },
          { timestamp: d(14) + 7200, price: 0.48 },
          { timestamp: d(15) + 3600, price: 0.45 },
          { timestamp: d(16) + 3600, price: 0.42 },
          { timestamp: d(17) + 3600, price: 0.4 },
          { timestamp: d(18) + 3600, price: 0.37 },
          // 야후에 없는 날 — 정렬에서 빠진다
          { timestamp: d(13) + 3600, price: 0.51 },
        ],
      };
    }
    return null;
  };
}

describe("원자재 × 폴리마켓 설정", () => {
  it("다섯 심볼(WTI·브렌트·금·달러 인덱스·미 10년물)을 모두 덮는다", () => {
    const symbols = COMMODITY_OVERLAY_CONFIGS.map((c) => c.symbol);
    expect(symbols).toEqual(["CL=F", "BZ=F", "GC=F", "DX-Y.NYB", "^TNX"]);
    for (const config of COMMODITY_OVERLAY_CONFIGS) {
      expect(config.polymarket.eventSlug.length).toBeGreaterThan(0);
      expect(config.polymarket.marketTitle.length).toBeGreaterThan(0);
      expect([1, -1]).toContain(config.polymarket.polarity);
      expect(config.name.ko).not.toBe(config.name.en);
    }
    expect(commodityOverlayConfig("CL=F")?.name.en).toBe("WTI crude");
    expect(commodityOverlayConfig("NOPE")).toBeNull();
  });
});

describe("시계열 파싱", () => {
  it("Yahoo chart 응답 — 종가 null·0 이하는 버리고 시각 순으로 세운다", () => {
    const raw = yahooFixture([
      [d(16), 83],
      [d(14), 80],
      [d(15), null],
      [d(17), 0],
      [d(18), 84],
    ]);
    expect(parseYahooChart(raw)).toEqual([
      { t: d(14), v: 80 },
      { t: d(16), v: 83 },
      { t: d(18), v: 84 },
    ]);
  });

  it("Yahoo 응답이 깨졌으면 빈 배열 — 값을 지어내지 않는다", () => {
    expect(parseYahooChart(null)).toEqual([]);
    expect(parseYahooChart({ chart: { result: [] } })).toEqual([]);
    expect(parseYahooChart({ foo: "bar" })).toEqual([]);
  });

  it("Polymarket Data API 응답 — 0~1 밖의 확률과 이상한 점은 버린다", () => {
    const raw = {
      data: [
        { timestamp: d(16), price: 0.42 },
        { timestamp: d(14), price: 0.5 },
        { timestamp: d(15), price: 1.42 },
        { timestamp: d(15), price: -0.1 },
        { timestamp: "bad", price: 0.3 },
        { timestamp: d(17), price: 0.4 },
      ],
    };
    expect(parsePolymarketHistory(raw)).toEqual([
      { t: d(14), v: 0.5 },
      { t: d(16), v: 0.42 },
      { t: d(17), v: 0.4 },
    ]);
  });

  it("history 배열과 밀리초 시각도 읽는다", () => {
    const raw = { history: [{ t: d(14) * 1000, p: 0.25 }, { timestamp: d(15) * 1000, price: 0.3 }] };
    expect(parsePolymarketHistory(raw)).toEqual([
      { t: d(14), v: 0.25 },
      { t: d(15), v: 0.3 },
    ]);
  });
});

describe("같은 시간축 정렬", () => {
  it("UTC 일 단위로 맞추고 둘 다 있는 날만 남긴다 — 시각 순", () => {
    const commodity = [
      { t: d(14), v: 80 },
      { t: d(15), v: 82 },
      { t: d(16), v: 83 },
    ];
    const probability = [
      { t: d(13) + 100, v: 0.1 },
      { t: d(14) + 7200, v: 0.48 },
      { t: d(14) + 3600, v: 0.5 },
      { t: d(16) + 3600, v: 0.42 },
    ];
    expect(alignDailySeries(commodity, probability)).toEqual([
      { t: d(14), commodity: 80, probability: 0.48 },
      { t: d(16), commodity: 83, probability: 0.42 },
    ]);
  });

  it("겹치는 날이 없으면 빈 배열", () => {
    expect(alignDailySeries([{ t: d(14), v: 80 }], [{ t: d(15), v: 0.4 }])).toEqual([]);
  });
});

describe("이중축 정규화", () => {
  it("최솟값 0 · 최댓값 1, 범위가 0이면 가운데 0.5", () => {
    expect(seriesAxis([80, 82, 84])).toEqual({ min: 80, max: 84 });
    expect(seriesAxis([])).toBeNull();
    expect(normalizeToAxis(80, { min: 80, max: 84 })).toBe(0);
    expect(normalizeToAxis(82, { min: 80, max: 84 })).toBe(0.5);
    expect(normalizeToAxis(84, { min: 80, max: 84 })).toBe(1);
    expect(normalizeToAxis(0.5, { min: 0.5, max: 0.5 })).toBe(0.5);
    // 범위 밖은 0~1로 자른다
    expect(normalizeToAxis(90, { min: 80, max: 84 })).toBe(1);
    expect(normalizeToAxis(70, { min: 80, max: 84 })).toBe(0);
  });

  it("두 축을 따로 정규화해 같은 0~1 높이에 겹친다", () => {
    const aligned: AlignedPoint[] = [
      { t: d(14), commodity: 80, probability: 0.2 },
      { t: d(15), commodity: 82, probability: 0.3 },
      { t: d(16), commodity: 84, probability: 0.4 },
    ];
    const dual = buildDualAxis(aligned)!;
    expect(dual.commodityAxis).toEqual({ min: 80, max: 84 });
    expect(dual.probabilityAxis).toEqual({ min: 0.2, max: 0.4 });
    expect(dual.points.map((p) => p.commodityNorm)).toEqual([0, 0.5, 1]);
    expect(dual.points[0]!.probabilityNorm).toBe(0);
    expect(dual.points[1]!.probabilityNorm).toBeCloseTo(0.5, 6);
    expect(dual.points[2]!.probabilityNorm).toBe(1);
    expect(buildDualAxis([])).toBeNull();
  });
});

describe("최근 괴리 요약", () => {
  const pair = (c0: number, c1: number, p0: number, p1: number): AlignedPoint[] => [
    { t: d(14), commodity: c0, probability: p0 },
    { t: d(18), commodity: c1, probability: p1 },
  ];

  it("원자재는 올랐는데 확률이 내려가면 «방향이 엇갈립니다»", () => {
    const sum = summarizeDivergence(pair(100, 104.2, 0.5, 0.375), 1);
    expect(sum.kind).toBe("opposite");
    expect(sum.commodityChangePct).toBeCloseTo(4.2, 5);
    expect(sum.probabilityChangePp).toBeCloseTo(-12.5, 5);
    expect(sum.ko).toContain("+4.2%");
    expect(sum.ko).toContain("-12.5%p");
    expect(sum.en).toContain("opposite");
    expect(sum.en).not.toMatch(/[가-힣]/);
  });

  it("원자재는 급등했는데 확률은 정체 — commodity_only", () => {
    const sum = summarizeDivergence(pair(100, 104.2, 0.5, 0.503), 1);
    expect(sum.kind).toBe("commodity_only");
    expect(sum.ko).toContain("정체");
    expect(sum.en).toContain("near flat");
    expect(sum.en).not.toMatch(/[가-힣]/);
  });

  it("확률만 먼저 움직이면 probability_only", () => {
    const sum = summarizeDivergence(pair(100, 100.2, 0.4, 0.5), 1);
    expect(sum.kind).toBe("probability_only");
    expect(sum.en).not.toMatch(/[가-힣]/);
  });

  it("역방향 마켓(polarity -1)은 확률 상승을 원자재 하락과 같은 방향으로 읽는다", () => {
    // 금 ↓ $3,500 마켓: 금이 -5% 하락하고 하락 확률이 +10%p 상승 → 같은 방향
    const aligned = summarizeDivergence(pair(100, 95, 0.2, 0.3), -1);
    expect(aligned.kind).toBe("aligned");
    expect(aligned.impliedProbabilityChangePp).toBeCloseTo(-10, 5);
    // 금이 +5% 상승했는데 하락 확률이 오르면 방향이 엇갈린다
    const opposite = summarizeDivergence(pair(100, 105, 0.2, 0.3), -1);
    expect(opposite.kind).toBe("opposite");
    for (const sum of [aligned, opposite]) expect(sum.en).not.toMatch(/[가-힣]/);
  });

  it("둘 다 잠잠하면 flat", () => {
    const sum = summarizeDivergence(pair(100, 100.2, 0.5, 0.505), 1);
    expect(sum.kind).toBe("flat");
    expect(sum.en).not.toMatch(/[가-힣]/);
  });

  it("점이 두 개 미만이면 판단하지 않는다 — insufficient", () => {
    const sum = summarizeDivergence([{ t: d(14), commodity: 100, probability: 0.5 }], 1);
    expect(sum.kind).toBe("insufficient");
    expect(sum.commodityChangePct).toBeNull();
    expect(sum.probabilityChangePp).toBeNull();
    expect(sum.en).not.toMatch(/[가-힣]/);
  });
});

describe("Gamma 마켓 선택", () => {
  it("이름이 같은 열린 마켓의 첫 번째 Yes 토큰을 고른다", () => {
    const gamma = gammaFixture("slug", [
      { id: "1", groupItemTitle: "↑ $85", closed: true, clobTokenIds: JSON.stringify([WTI_TOKEN]) },
      { id: "2", groupItemTitle: "↑ $85", closed: false, question: "Will WTI hit $85?", clobTokenIds: JSON.stringify([WTI_TOKEN, "9".repeat(60)]) },
    ]);
    expect(selectLinkedMarket(gamma, "↑ $85")).toEqual({
      id: "2",
      question: "Will WTI hit $85?",
      tokenId: WTI_TOKEN,
    });
  });

  it("없거나 닫혔으면 null — 다른 마켓으로 대신 채우지 않는다", () => {
    const gamma = gammaFixture("slug", [
      { id: "1", groupItemTitle: "↑ $85", closed: true, clobTokenIds: JSON.stringify([WTI_TOKEN]) },
    ]);
    expect(selectLinkedMarket(gamma, "↑ $85")).toBeNull();
    expect(selectLinkedMarket(null, "↑ $85")).toBeNull();
  });
});

describe("겹침 페이로드 조립", () => {
  it("성공 — 실제 두 시계열을 같은 날짜로 정렬하고 괴리를 계산한다", async () => {
    const payload = await buildCommodityOverlay("CL=F", { fetchJson: okFetch(), now: d(18) * 1000 });
    expect(payload.ok).toBe(true);
    expect(payload.unavailable).toEqual([]);
    expect(payload.commodity?.source).toBe("yahoo");
    expect(payload.commodity?.points).toHaveLength(5);
    expect(payload.polymarket?.source).toBe("data-api");
    expect(payload.polymarket?.question).toBe("Will WTI hit $85 in December?");
    expect(payload.aligned).toHaveLength(5);
    expect(payload.aligned[0]).toEqual({ t: d(14), commodity: 80, probability: 0.48 });
    expect(payload.aligned[4]).toEqual({ t: d(18), commodity: 84, probability: 0.37 });
    expect(payload.alignedRange).toEqual({ from: "2026-12-14", to: "2026-12-18" });
    // 원계열의 실제 최신값 — 정렬 마지막의 12-14~18 마지막 점과 구분해 둔다
    expect(payload.latest?.polymarket?.probability).toBe(0.37);
    expect(payload.latest?.polymarket?.at).toBe(new Date((d(18) + 3600) * 1000).toISOString());
    expect(payload.latest?.commodity?.value).toBe(84);
    expect(payload.axes?.commodity).toEqual({ min: 80, max: 84 });
    expect(payload.axes?.probability.min).toBeCloseTo(0.37, 6);
    // 80→84(+5%) vs 0.48→0.37(-11%p) — 방향이 엇갈린다
    expect(payload.divergence?.kind).toBe("opposite");
  });

  it("주말처럼 원계열이 정렬 구간보다 최신이면 latest에 그 시각·값을 따로 남긴다", async () => {
    const base = okFetch();
    const payload = await buildCommodityOverlay("CL=F", {
      fetchJson: async (url) => {
        if (url.includes("prices-history")) {
          return {
            data: [
              { timestamp: d(18) + 3600, price: 0.43 },
              { timestamp: d(19) + 3600, price: 0.395 },
            ],
          };
        }
        return base(url);
      },
    });
    expect(payload.alignedRange).toEqual({ from: "2026-12-18", to: "2026-12-18" });
    expect(payload.latest?.polymarket?.probability).toBe(0.395);
    expect(payload.latest?.polymarket?.at.slice(0, 10)).toBe("2026-12-19");
  });

  it("Yahoo 실패 — 점을 지어내지 않고 미확인으로 돌려준다", async () => {
    const base = okFetch();
    const payload = await buildCommodityOverlay("CL=F", {
      fetchJson: async (url) => (url.includes("query1.finance.yahoo.com") ? null : base(url)),
    });
    expect(payload.ok).toBe(false);
    expect(payload.unavailable).toEqual(["yahoo"]);
    expect(payload.commodity).toBeNull();
    expect(payload.aligned).toEqual([]);
    expect(payload.axes).toBeNull();
    expect(payload.divergence).toBeNull();
    expect(payload.polymarket?.points.length).toBeGreaterThan(0);
  });

  it("Polymarket 실패 — 원자재 시계열만 남기고 괴리는 없다", async () => {
    const base = okFetch();
    const payload = await buildCommodityOverlay("CL=F", {
      fetchJson: async (url) => (url.includes("gamma-api.polymarket.com") ? null : base(url)),
    });
    expect(payload.ok).toBe(false);
    expect(payload.unavailable).toEqual(["polymarket"]);
    expect(payload.commodity?.points).toHaveLength(5);
    expect(payload.polymarket).toBeNull();
    expect(payload.aligned).toEqual([]);
    expect(payload.divergence).toBeNull();
  });

  it("둘 다 실패하거나 fetch가 던져도 빈 값만 돌려준다", async () => {
    const payload = await buildCommodityOverlay("GC=F", {
      fetchJson: async () => {
        throw new Error("network down");
      },
    });
    expect(payload.ok).toBe(false);
    expect(payload.unavailable).toEqual(["yahoo", "polymarket"]);
    expect(payload.aligned).toEqual([]);
    expect(payload.divergence).toBeNull();
  });

  it("두 시계열이 겹치는 날이 없으면 alignment 미확인", async () => {
    const base = okFetch();
    const payload = await buildCommodityOverlay("CL=F", {
      fetchJson: async (url) => {
        if (url.includes("prices-history")) {
          return { data: [{ timestamp: d(1), price: 0.4 }] };
        }
        return base(url);
      },
    });
    expect(payload.ok).toBe(false);
    expect(payload.unavailable).toEqual(["alignment"]);
    expect(payload.aligned).toEqual([]);
    expect(payload.divergence).toBeNull();
  });

  it("모르는 심볼은 400용 미확인 페이로드", async () => {
    const payload = await buildCommodityOverlay("NOPE", { fetchJson: okFetch() });
    expect(payload.ok).toBe(false);
    expect(payload.name).toBeNull();
    expect(payload.unavailable.length).toBeGreaterThan(0);
  });
});

describe("겹침 차트 본문 렌더", () => {
  async function okPayload(): Promise<CommodityOverlayPayload> {
    return buildCommodityOverlay("CL=F", { fetchJson: okFetch(), now: d(18) * 1000 });
  }

  it("한국어 — 이중축 SVG와 괴리 요약을 그린다", async () => {
    const payload = await okPayload();
    const html = renderToStaticMarkup(createElement(CommodityOverlayBody, { payload, en: false }));
    expect(html).toContain("data-commodity-overlay-chart");
    expect(html).toContain("data-commodity-line");
    expect(html).toContain("data-polymarket-line");
    expect(html).toContain("data-axis-left");
    expect(html).toContain("data-axis-right");
    expect(html).toContain("data-commodity-overlay-summary");
    expect(html).toContain("정렬 구간 괴리");
    expect(html).toContain("12/14~12/18");
    expect(html).toContain("원자재 (좌축)");
    expect(html).toContain("폴리마켓 확률 (우축)");
    expect(html).toContain("#a855f7");
    expect(html).toContain("방향이 엇갈립니다");
  });

  it("영어 — 한국어가 한 글자도 남지 않는다", async () => {
    const payload = await okPayload();
    const html = renderToStaticMarkup(createElement(CommodityOverlayBody, { payload, en: true }));
    expect(html).toContain("Gap over aligned window");
    expect(html).toContain("12/14~12/18");
    expect(html).toContain("Commodity (left)");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("API 실패 페이로드는 «미확인»만 띄우고 그래프를 그리지 않는다", async () => {
    const payload = await buildCommodityOverlay("CL=F", { fetchJson: async () => null });
    const html = renderToStaticMarkup(createElement(CommodityOverlayBody, { payload, en: false }));
    expect(html).toContain("data-commodity-overlay-unavailable");
    expect(html).toContain("미확인");
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("data-commodity-line");

    const en = renderToStaticMarkup(createElement(CommodityOverlayBody, { payload, en: true }));
    expect(en).toContain("Unconfirmed");
    expect(en).not.toMatch(/[가-힣]/);
  });
});

describe("겹침 차트 창 상태", () => {
  beforeEach(() => resetCommodityOverlayFocus());

  it("다섯 심볼만 열고, 모르는 심볼은 무시한다", () => {
    openCommodityOverlay("CL=F");
    expect(getCommodityOverlayFocus()).toMatchObject({ symbol: "CL=F" });
    const firstSeq = getCommodityOverlayFocus()!.seq;
    openCommodityOverlay("^TNX");
    expect(getCommodityOverlayFocus()!.symbol).toBe("^TNX");
    expect(getCommodityOverlayFocus()!.seq).toBeGreaterThan(firstSeq);
    openCommodityOverlay("AAPL");
    expect(getCommodityOverlayFocus()!.symbol).toBe("^TNX");
    closeCommodityOverlay();
    expect(getCommodityOverlayFocus()).toBeNull();
    void DAY;
  });
});
