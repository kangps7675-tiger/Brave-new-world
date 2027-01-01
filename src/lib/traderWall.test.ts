import { describe, expect, it } from "vitest";
import { STOCK_TICKER_SYMBOLS, TICKER_DISPLAY_NAMES, type StockTickerItem } from "@/lib/stockTickers";
import { isKnownStockHistorySymbol } from "@/lib/stockHistory";
import type { HeroBreakingItem, NewsStreamItem } from "@/lib/news/types";
import type { MarketMacroEntry } from "@/lib/news/marketMacroNews";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import {
  HEATMAP_FULL_SCALE_PCT,
  HEATMAP_MISSING_BG,
  HEATMAP_NEUTRAL_BG,
  TRADER_MARKET_HISTORY_FAIL_TTL_MS,
  TRADER_MARKET_HISTORY_INITIAL_BATCH,
  TRADER_MARKET_HISTORY_PER_TICK,
  TRADER_MARKET_HISTORY_TTL_MS,
  TRADER_WALL_CORE_PANELS,
  TRADER_WALL_GLOBAL_PANELS,
  TRADER_WALL_GROUPS,
  TRADER_WALL_HEATMAP_SECTORS,
  TRADER_WALL_HEATMAP_SYMBOLS,
  TRADER_WALL_MARKET_PANELS,
  TRADER_WALL_MINI_TICKERS,
  TRADER_WALL_POLL_MS,
  TRADER_WALL_POLL_LABEL,
  __resetDismissedTraderFlashForTests,
  buildHeatmapModel,
  buildTraderWallNewsModel,
  buildWallChartGeometry,
  changedTickerSymbols,
  classifyTraderWallNewsKind,
  flashHeroHeadline,
  formatWallChangePct,
  formatWallClock,
  formatWallNewsTime,
  formatWallPrice,
  formatWallUpdatedTime,
  heatmapColorForChange,
  mergeTickerSnapshot,
  pickTraderMarketHistoryDue,
  pickTraderWallTopBets,
  readDismissedTraderFlashIds,
  rememberDismissedTraderFlashId,
  sameHistoryPayload,
  sameTickerRow,
  selectTraderWallFlashHero,
  shouldPollTraderWall,
  sparklineToPoints,
  traderMarketWallSymbols,
  traderWallHistorySymbols,
  traderWallPanels,
  wallQuoteTone,
  withLivePrice,
  type WallHistoryPayload,
} from "@/lib/traderWall";

function ticker(symbol: string, price: number | null, changePercent: number | null, over: Partial<StockTickerItem> = {}): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    sparkline: [1, 2, 3],
    ...over,
  };
}

function news(partial: Partial<NewsStreamItem> & Pick<NewsStreamItem, "id" | "title">): NewsStreamItem {
  return {
    link: `https://example.com/${partial.id}`,
    source: "Reuters",
    pubDate: "2026-12-27T07:00:00.000Z",
    theater: "global",
    trustTier: 1,
    ...partial,
  };
}

function hero(partial: Partial<HeroBreakingItem> & Pick<HeroBreakingItem, "id" | "title">): HeroBreakingItem {
  return {
    link: `https://example.com/${partial.id}`,
    source: "Reuters",
    pubDate: "2026-12-27T07:30:00.000Z",
    theater: "russia-ukraine",
    trustTier: 1,
    heroStatus: "breaking",
    urgencyScore: 90,
    breakingGrade: 9,
    breakingRank: "S",
    ageMinutes: 10,
    ...partial,
  };
}

describe("트레이더 월 — 차트월·글로벌 지수 구성", () => {
  const knownHistory = new Set<string>([
    ...STOCK_TICKER_SYMBOLS.map((row) => row.symbol),
    ...Object.keys(TICKER_DISPLAY_NAMES),
  ]);

  it("핵심 묶음은 4개 묶음 12칸이고 나스닥100·SOX·VIX·달러·금·오일·미 국채·비트코인·이더리움을 담는다", () => {
    expect(TRADER_WALL_CORE_PANELS).toHaveLength(4);
    expect(traderWallPanels("core")).toBe(TRADER_WALL_CORE_PANELS);
    const ids = TRADER_WALL_CORE_PANELS.flatMap((panel) => panel.rows.map((row) => row.id));
    expect(ids).toHaveLength(12);
    for (const id of ["nasdaq100", "sox", "vix", "dxy", "gold", "wti", "brent", "us10y", "us2y", "us5y", "btc", "eth"]) {
      expect(ids, id).toContain(id);
    }
    const symbols = traderWallHistorySymbols("core");
    for (const s of ["NQ=F", "^SOX", "^VIX", "DX-Y.NYB", "GC=F", "CL=F", "BZ=F", "^TNX", "2YY=F", "^FVX", "BTC-USD", "ETH-USD"]) {
      expect(symbols, s).toContain(s);
    }
    // SOX는 지수 그대로(^SOX), 미 2년물은 CBOT 금리 선물(2YY=F)이라는 사실을 칸에 적는다
    const sox = TRADER_WALL_CORE_PANELS.flatMap((p) => p.rows).find((r) => r.id === "sox")!;
    expect(sox.symbol).toBe("^SOX");
    const us2y = TRADER_WALL_CORE_PANELS.flatMap((p) => p.rows).find((r) => r.id === "us2y")!;
    expect(us2y.symbol).toBe("2YY=F");
    expect(us2y.unit).toBe("%");
    expect(us2y.substituteKo).toContain("선물");
    expect(us2y.noteKo).toContain("2년 금리 선물");
  });

  it("글로벌 지수 묶음에 미국·한국·일본·중국·대만·유럽 지수가 모두 있다", () => {
    expect(TRADER_WALL_GROUPS.map((g) => g.id)).toEqual(["core", "global"]);
    expect(traderWallPanels("global")).toBe(TRADER_WALL_GLOBAL_PANELS);
    const symbols = traderWallHistorySymbols("global");
    for (const s of [
      "^GSPC",
      "^IXIC",
      "^DJI",
      "^KS11",
      "^N225",
      "000001.SS",
      "^TWII",
      "^STOXX50E",
      "^GDAXI",
      "^FTSE",
    ]) {
      expect(symbols, s).toContain(s);
    }
    expect(TRADER_WALL_GLOBAL_PANELS).toHaveLength(4);
  });

  it("모든 심볼이 기존 시세·이력 API가 아는 심볼이다(가짜 심볼 0)", () => {
    for (const panel of [...TRADER_WALL_CORE_PANELS, ...TRADER_WALL_GLOBAL_PANELS]) {
      for (const row of panel.rows) {
        if (row.symbol == null) continue;
        expect(knownHistory.has(row.symbol), `${row.id}:${row.symbol}`).toBe(true);
      }
    }
    for (const symbol of [...TRADER_WALL_MINI_TICKERS, ...TRADER_WALL_HEATMAP_SYMBOLS]) {
      expect(knownHistory.has(symbol), symbol).toBe(true);
    }
    expect(new Set(TRADER_WALL_HEATMAP_SYMBOLS).size).toBe(TRADER_WALL_HEATMAP_SYMBOLS.length);
    expect(TRADER_WALL_HEATMAP_SECTORS.length).toBeGreaterThanOrEqual(6);
  });

  it("행 id는 유일하고, 폴링 주기는 30초·문구와 맞다", () => {
    const ids = [...TRADER_WALL_CORE_PANELS, ...TRADER_WALL_GLOBAL_PANELS].flatMap((p) => p.rows.map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(TRADER_WALL_POLL_MS).toBe(30_000);
    expect(TRADER_WALL_POLL_LABEL.ko).toContain("30초");
  });
});

describe("트레이더 월 — 히트맵 색 규칙(상승 초록 · 하락 빨강)", () => {
  it("상승은 초록 계열, 하락은 빨강 계열, 0과 데이터 없음은 회색", () => {
    const up = heatmapColorForChange(1.5);
    const down = heatmapColorForChange(-1.5);
    const flat = heatmapColorForChange(0);
    const missing = heatmapColorForChange(null);
    expect(up.tone).toBe("up");
    expect(down.tone).toBe("down");
    expect(flat.tone).toBe("flat");
    expect(missing.tone).toBe("none");
    // rgb(r g b) — 상승은 초록 성분이, 하락은 빨강 성분이 더 크다
    const rgb = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
    expect(rgb(up.bg)[1]).toBeGreaterThan(rgb(up.bg)[0]!);
    expect(rgb(down.bg)[0]).toBeGreaterThan(rgb(down.bg)[1]!);
    expect(flat.bg).toBe(HEATMAP_NEUTRAL_BG);
    expect(missing.bg).toBe(HEATMAP_MISSING_BG);
    expect(Number.isNaN(heatmapColorForChange(Number.NaN).intensity)).toBe(false);
  });

  it("등락률이 클수록 진해진다(연속 스케일, 3% 이상은 최대)", () => {
    const small = heatmapColorForChange(0.5);
    const mid = heatmapColorForChange(1.5);
    const big = heatmapColorForChange(3);
    const bigger = heatmapColorForChange(9);
    expect(small.intensity).toBeGreaterThan(0);
    expect(mid.intensity).toBeGreaterThan(small.intensity);
    expect(big.intensity).toBe(1);
    expect(bigger.intensity).toBe(1);
    expect(bigger.bg).toBe(big.bg);
    expect(HEATMAP_FULL_SCALE_PCT).toBe(3);
    expect(small.intensity).toBeCloseTo(0.5 / 3, 5);
  });

  it("타일 모델은 실제 시세만 쓴다 — 없는 종목은 데이터 없음(—)이고 평균에서 빠진다", () => {
    const map = new Map<string, StockTickerItem>([
      ["AAPL", ticker("AAPL", 250, 1.2)],
      ["MSFT", ticker("MSFT", 480, -0.6)],
      ["NVDA", ticker("NVDA", 180, null)],
    ]);
    const model = buildHeatmapModel(map, "ko");
    expect(model.total).toBe(TRADER_WALL_HEATMAP_SYMBOLS.length);
    expect(model.okCount).toBe(2);
    expect(model.rows.length).toBe(2);
    const all = model.rows.flat().flatMap((sector) => sector.tiles);
    expect(all.find((t) => t.symbol === "AAPL")!.changePercent).toBe(1.2);
    expect(all.find((t) => t.symbol === "MSFT")!.tone).toBe("down");
    const nvda = all.find((t) => t.symbol === "NVDA")!;
    expect(nvda.hasData).toBe(false);
    expect(nvda.tone).toBe("none");
    const huge = all.find((t) => t.symbol === "LMT")!;
    expect(huge.hasData).toBe(false);
    expect(huge.changePercent).toBeNull();
    const tech = model.rows.flat().find((s) => s.id === "big-tech")!;
    expect(tech.okCount).toBe(2);
    expect(tech.avgChangePercent).toBeCloseTo((1.2 - 0.6) / 2, 5);
    const semis = model.rows.flat().find((s) => s.id === "semis")!;
    expect(semis.avgChangePercent).toBeNull();
  });
});

describe("트레이더 월 — 표시 포맷", () => {
  it("등락률·가격", () => {
    expect(formatWallChangePct(0.8234)).toBe("+0.82%");
    expect(formatWallChangePct(-0.0912)).toBe("-0.09%");
    expect(formatWallChangePct(0)).toBe("0.00%");
    expect(formatWallChangePct(null)).toBe("—");
    expect(formatWallChangePct(Number.NaN)).toBe("—");
    expect(formatWallPrice(28246.5)).toBe("28,246.50");
    expect(formatWallPrice(5.028, "%")).toBe("5.028%");
    expect(formatWallPrice(null)).toBe("—");
    expect(wallQuoteTone(0.2)).toBe("up");
    expect(wallQuoteTone(-0.2)).toBe("down");
    expect(wallQuoteTone(0)).toBe("flat");
    expect(wallQuoteTone(null)).toBe("none");
  });

  it("KST/ET 기준 시각 — 2026-12-27 07:46:05Z는 KST 16:46:05(일), ET 02:46:05", () => {
    const ms = Date.parse("2026-12-27T07:46:05.000Z");
    const clock = formatWallClock(ms);
    expect(clock.kstTime).toBe("16:46:05");
    expect(clock.etTime).toBe("02:46:05");
    expect(clock.kstLine).toContain("12월 27일 (일)");
    expect(clock.kstLine).toContain("KST");
    expect(clock.etLine).toContain("ET");
    expect(formatWallUpdatedTime(ms)).toBe("16:46:05");
    expect(formatWallUpdatedTime(null)).toBeNull();
    expect(formatWallNewsTime("2026-12-27T07:46:05.000Z")).toBe("12/27 16:46 KST");
    expect(formatWallNewsTime("bad")).toBeNull();
  });
});

describe("트레이더 월 — 값이 바뀐 것만 반영(재렌더 최소화)", () => {
  it("같은 값이면 이전 Map과 행 객체를 그대로 재사용한다", () => {
    const a = ticker("NQ=F", 28246.5, -0.0919, { quoteSource: "yahoo", marketState: "REGULAR", sparkline: [1, 2, 3] });
    const b = ticker("^VIX", 14.82, 0, { quoteSource: "yahoo", marketState: "CLOSED", sparkline: [4, 5] });
    const first = mergeTickerSnapshot(new Map(), [a, b]);
    expect(first.size).toBe(2);
    const sameRows = [ticker("NQ=F", 28246.5, -0.0919, { quoteSource: "yahoo", marketState: "REGULAR", sparkline: [1, 2, 3] }), ticker("^VIX", 14.82, 0, { quoteSource: "yahoo", marketState: "CLOSED", sparkline: [4, 5] })];
    const same = mergeTickerSnapshot(first, sameRows);
    expect(same).toBe(first);
    expect(same.get("NQ=F")).toBe(a);

    const changed = mergeTickerSnapshot(first, [ticker("NQ=F", 28250.0, -0.05, { quoteSource: "yahoo", marketState: "REGULAR", sparkline: [1, 2, 3] }), sameRows[1]!]);
    expect(changed).not.toBe(first);
    expect(changed.get("NQ=F")!.price).toBe(28250.0);
    expect(changed.get("^VIX")).toBe(b);
  });

  it("빈 응답은 이전 값을 지우지 않는다", () => {
    const prev = new Map([["^VIX", ticker("^VIX", 14.82, 0)]]);
    expect(mergeTickerSnapshot(prev, [])).toBe(prev);
  });

  it("changedTickerSymbols는 가격·등락률·stale이 바뀐 심볼만 돌려준다", () => {
    const prev = new Map<string, StockTickerItem>([
      ["NQ=F", ticker("NQ=F", 100, 1)],
      ["^VIX", ticker("^VIX", 14, 0)],
      ["AAPL", ticker("AAPL", 250, 1)],
    ]);
    const next = new Map<string, StockTickerItem>([
      ["NQ=F", ticker("NQ=F", 101, 1)],
      ["^VIX", ticker("^VIX", 14, 0)],
      ["AAPL", ticker("AAPL", 250, 1, { stale: true })],
    ]);
    expect(changedTickerSymbols(prev, next)).toEqual(["NQ=F", "AAPL"]);
    expect(sameTickerRow(prev.get("^VIX")!, next.get("^VIX")!)).toBe(true);
  });

  it("이력 응답 비교 — 점이 하나라도 다르면 다른 것으로 본다", () => {
    const base: WallHistoryPayload = {
      ok: true,
      symbol: "NQ=F",
      timeframe: "1D",
      granularity: "15m",
      points: [{ t: 1, c: 10 }, { t: 2, c: 11 }],
      from: 1,
      to: 2,
    };
    expect(sameHistoryPayload(base, { ...base, points: [{ t: 1, c: 10 }, { t: 2, c: 11 }] })).toBe(true);
    expect(sameHistoryPayload(base, { ...base, points: [{ t: 1, c: 10 }, { t: 2, c: 12 }] })).toBe(false);
    expect(sameHistoryPayload(base, { ...base, points: [{ t: 1, c: 10 }] })).toBe(false);
  });

  it("폴링 게이트는 active · hidden=false · visible일 때만 참이다", () => {
    expect(shouldPollTraderWall(true, false, "visible")).toBe(true);
    expect(shouldPollTraderWall(true, false, undefined)).toBe(true);
    expect(shouldPollTraderWall(true, false, "hidden")).toBe(false);
    expect(shouldPollTraderWall(false, false, "visible")).toBe(false);
    expect(shouldPollTraderWall(true, true, "visible")).toBe(false);
  });
});

describe("트레이더 월 — 차트 기하", () => {
  it("점이 2개 미만이면 그림을 만들지 않는다", () => {
    expect(buildWallChartGeometry([], 180, 44)).toBeNull();
    expect(buildWallChartGeometry([{ t: 1, c: 10 }], 180, 44)).toBeNull();
  });

  it("선은 왼쪽 끝에서 오른쪽 끝까지 그리고 값이 같아도 NaN이 없다", () => {
    const g = buildWallChartGeometry([{ t: 1, c: 10 }, { t: 2, c: 12 }, { t: 3, c: 11 }], 180, 44, 2);
    expect(g).not.toBeNull();
    expect(g!.linePath.startsWith("M2.00 ")).toBe(true);
    expect(g!.linePath).toContain("L178.00 ");
    expect(g!.areaPath.endsWith("Z")).toBe(true);
    expect(g!.min).toBe(10);
    expect(g!.max).toBe(12);
    expect(g!.last).toBe(11);

    const flat = buildWallChartGeometry([{ t: 1, c: 5 }, { t: 2, c: 5 }], 180, 44, 2);
    expect(flat).not.toBeNull();
    expect(flat!.linePath).not.toContain("NaN");
    expect(flat!.areaPath).not.toContain("NaN");
  });

  it("지금 시세를 마지막 점에 덧씌우고, 스파크라인은 점 배열로 바꾼다", () => {
    const points = [{ t: 1, c: 10 }, { t: 2, c: 11 }];
    const live = withLivePrice(points, 12.5);
    expect(live[1]!.c).toBe(12.5);
    expect(points[1]!.c).toBe(11);
    expect(withLivePrice(points, null)).toEqual(points);
    expect(withLivePrice(points, 11)).toEqual(points);
    expect(sparklineToPoints([1, 2, 3])).toHaveLength(3);
    expect(sparklineToPoints([1])).toEqual([]);
    expect(sparklineToPoints(null)).toEqual([]);
  });
});

describe("트레이더 월 — 좌측 속보 분류와 우측 주요 뉴스 TOP 3", () => {
  it("암호화폐·에너지·국제 뉴스로 나눈다", () => {
    expect(classifyTraderWallNewsKind({ title: "Bitcoin tops $50,000 as ETF inflows surge" })).toBe("crypto");
    expect(classifyTraderWallNewsKind({ title: "OPEC+ agrees to cut crude output by 500,000 bpd" })).toBe("energy");
    expect(classifyTraderWallNewsKind({ title: "내년 원유 공급 전망", econGenre: "energy" })).toBe("energy");
    expect(classifyTraderWallNewsKind({ title: "Russian missile strike on Kyiv kills 5" })).toBe("international");
  });

  it("뉴스 풀을 카테고리별 한도로 자르고, 주요 뉴스는 시장·거시 목록을 먼저 쓴다", () => {
    const pool: NewsStreamItem[] = [
      news({ id: "n1", title: "Russian missile strike on Kyiv kills 5", pubDate: "2026-12-27T06:50:00Z" }),
      news({ id: "n2", title: "Bitcoin rally lifts crypto stocks", pubDate: "2026-12-27T06:40:00Z" }),
      news({ id: "n3", title: "OPEC+ agrees to cut crude output", pubDate: "2026-12-27T06:30:00Z" }),
      news({ id: "n4", title: "Ethereum upgrade goes live", pubDate: "2026-12-27T06:20:00Z" }),
      news({ id: "n5", title: "Two killed in border clash", pubDate: "2026-12-27T06:10:00Z" }),
    ];
    const macro: MarketMacroEntry[] = [
      { item: news({ id: "m1", title: "Fed cuts rates by 25 basis points", pubDate: "2026-12-27T06:00:00Z" }), category: "central_bank", categories: ["central_bank"] },
    ];
    const model = buildTraderWallNewsModel(pool, macro, "ko");
    expect(model.received).toBe(6);
    expect(model.crypto.map((i) => i.id).sort()).toEqual(["n2", "n4"]);
    expect(model.energy.map((i) => i.id)).toEqual(["n3"]);
    expect(model.international.map((i) => i.id)).toContain("n1");
    expect(model.international.length).toBeLessThanOrEqual(6);
    expect(model.top).toHaveLength(3);
    expect(model.top[0]!.id).toBe("m1");
    expect(model.top[0]!.macroCategoryLabel).toBe("금리·중앙은행");
    expect(new Set(model.top.map((i) => i.id)).size).toBe(3);
  });

  it("같은 기사(id·링크)는 한 번만 싣고, 제목이 없으면 버린다", () => {
    const a = news({ id: "dup", title: "Bitcoin climbs on ETF flows" });
    const b = news({ id: "dup", title: "Bitcoin climbs on ETF flows" });
    const empty = news({ id: "empty", title: "   " });
    const model = buildTraderWallNewsModel([a, b, empty], [], "ko");
    expect(model.received).toBe(1);
    expect(model.crypto).toHaveLength(1);
  });

  it("영어 화면에서는 영어 제목을 쓰고, 한국어 화면에서는 titleKo를 우선한다", () => {
    const item = news({ id: "ko1", title: "Oil jumps", titleKo: "유가 급등", summary: "summary text" });
    const ko = buildTraderWallNewsModel([item], [], "ko");
    const en = buildTraderWallNewsModel([item], [], "en");
    expect(ko.energy[0]!.title).toBe("유가 급등");
    expect(en.energy[0]!.title).toBe("Oil jumps");
  });
});

describe("트레이더 월 — 좌측 속보 중요도 우선 정렬(규칙 기반 · 새 호출 0원)", () => {
  const NOW = Date.parse("2026-12-27T09:00:00Z");
  const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

  function polymarket(over: Partial<PolymarketMarket> & { id: string; question: string }): PolymarketMarket {
    return {
      eventId: `${over.id}-event`,
      eventSlug: `${over.id}-slug`,
      eventTitle: over.question,
      tags: "",
      topic: "conflict",
      probability: 0.42,
      change24h: 0.02,
      volume24h: 100_000,
      liquidity: 100_000,
      endDate: null,
      daysToClose: null,
      tokenId: `${over.id}-yes`,
      noTokenId: null,
      conditionId: null,
      url: `https://polymarket.com/event/${over.id}`,
      focus: null,
      theater: null,
      keywordIds: [],
      subjects: { ko: [], en: [] },
      evidence: null,
      resolution: null,
      ...over,
    };
  }

  it("중앙은행·전쟁·제재 고영향 기사가 더 최신인 일반 기사보다 위로 온다 — 좌측과 주요 뉴스 TOP 3 모두 같은 기준", () => {
    const pool: NewsStreamItem[] = [
      news({ id: "plain-new", title: "World headline number 1", pubDate: ago(1) }),
      news({ id: "plain-old", title: "World headline number 2", pubDate: ago(90) }),
      news({ id: "war", title: "Russian missile strike on Kyiv kills 5", pubDate: ago(150) }),
      news({ id: "sanction", title: "US imposes new sanctions on Russian oil exporters", pubDate: ago(180) }),
    ];
    const macro: MarketMacroEntry[] = [
      {
        item: news({ id: "central-bank", title: "Fed cuts rates by 25 basis points", pubDate: ago(120) }),
        category: "central_bank",
        categories: ["central_bank"],
      },
    ];
    const model = buildTraderWallNewsModel(pool, macro, "ko", { now: NOW });
    expect(model.international.map((i) => i.id)).toEqual([
      "central-bank",
      "war",
      "sanction",
      "plain-new",
      "plain-old",
    ]);
    expect(model.top.map((i) => i.id)).toEqual(["central-bank", "war", "sanction"]);
  });

  it("예측시장에 매칭된 기사는 더 최신인 일반 기사보다 위로 온다 — 마켓 목록이 있을 때만", () => {
    const markets = [
      polymarket({
        id: "ukraine-meeting",
        question: "Will Russia and Ukraine hold any diplomatic meeting by December 15, 2026?",
        eventTitle: "Russia x Ukraine diplomatic meeting",
        tags: "Russia Ukraine",
        probability: 0.905,
        volume24h: 120_000,
      }),
    ];
    const pool: NewsStreamItem[] = [
      news({ id: "plain", title: "World headline number 1", pubDate: ago(1) }),
      news({
        id: "linked",
        title: "Russia and Ukraine hold diplomatic meeting in Geneva",
        pubDate: ago(90),
      }),
    ];
    const withMarkets = buildTraderWallNewsModel(pool, [], "ko", { markets, now: NOW });
    expect(withMarkets.international.map((i) => i.id)).toEqual(["linked", "plain"]);
    expect(withMarkets.top[0]!.id).toBe("linked");
    // 마켓 목록이 없으면 매칭 가산이 없다 — 원래대로 최신순
    const withoutMarkets = buildTraderWallNewsModel(pool, [], "ko", { now: NOW });
    expect(withoutMarkets.international.map((i) => i.id)).toEqual(["plain", "linked"]);
    expect(withoutMarkets.top[0]!.id).toBe("plain");
  });

  it("최신성 감쇠 — 같은 중요도의 고영향 기사는 새 것이 위, 아주 오래된 고영향은 새 일반 기사 아래로 내려간다", () => {
    const pool: NewsStreamItem[] = [
      news({ id: "war-new", title: "Russian missile strike on Kharkiv kills 2", pubDate: ago(10) }),
      news({ id: "war-old", title: "Russian missile strike on Kyiv kills 5", pubDate: ago(6 * 60) }),
      news({ id: "war-ancient", title: "Russian missile strike on Odesa kills 3", pubDate: ago(60 * 60) }),
      news({ id: "plain-new", title: "World headline number 1", pubDate: ago(5) }),
    ];
    const model = buildTraderWallNewsModel(pool, [], "ko", { now: NOW });
    const ids = model.international.map((i) => i.id);
    expect(ids).toEqual(["war-new", "war-old", "plain-new", "war-ancient"]);
  });

  it("중요도가 같으면 최신순 — 같은 종류의 일반 기사 두 건은 새 것이 먼저다", () => {
    const pool: NewsStreamItem[] = [
      news({ id: "older", title: "World headline number 1", pubDate: ago(50) }),
      news({ id: "newer", title: "World headline number 2", pubDate: ago(5) }),
    ];
    const model = buildTraderWallNewsModel(pool, [], "ko", { now: NOW });
    expect(model.international.map((i) => i.id)).toEqual(["newer", "older"]);
  });

  it("복수 출처·공식 1차 기관 출처는 가산되지만, 같은 시각의 일반 단독 기사보다는 위라는 정도를 지킨다", () => {
    const pool: NewsStreamItem[] = [
      news({ id: "solo", title: "World headline number 1", pubDate: ago(30) }),
      news({
        id: "presser",
        title: "World headline number 2",
        pubDate: ago(30),
        link: "https://www.whitehouse.gov/briefing-room/statements-releases/",
      }),
      news({
        id: "shared",
        title: "World headline number 3",
        pubDate: ago(30),
        alsoBy: ["AP", "Bloomberg"],
      }),
    ];
    const model = buildTraderWallNewsModel(pool, [], "ko", { now: NOW });
    const ids = model.international.map((i) => i.id);
    expect(ids.slice(0, 2).sort()).not.toContain("solo");
    expect(ids[2]).toBe("solo");
  });

  it("한국어 제목만 있는 기사도 같은 기준으로 위로 온다 — 한국어·영어 화면 모두", () => {
    const pool: NewsStreamItem[] = [
      news({ id: "ko-plain", title: "지역 축제 소식", pubDate: ago(1) }),
      news({ id: "ko-cb", title: "", titleKo: "연준, 기준금리 25bp 인하", pubDate: ago(120) }),
    ];
    const ko = buildTraderWallNewsModel(pool, [], "ko", { now: NOW });
    const en = buildTraderWallNewsModel(pool, [], "en", { now: NOW });
    expect(ko.international.map((i) => i.id)).toEqual(["ko-cb", "ko-plain"]);
    expect(en.international.map((i) => i.id)).toEqual(["ko-cb", "ko-plain"]);
    expect(ko.international[0]!.title).toBe("연준, 기준금리 25bp 인하");
    expect(en.international[0]!.title).toBe("연준, 기준금리 25bp 인하");
  });

  it("중복(id·링크) 제거는 그대로, 빈 목록·잘못된 항목·시각 없음·마켓 null에서도 안전하다", () => {
    const dupA = news({ id: "dup", title: "Bitcoin climbs on ETF flows" });
    const dupB = news({ id: "dup", title: "Bitcoin climbs on ETF flows" });
    const sameLink = news({ id: "dup-by-link", title: "Bitcoin climbs on ETF flows", link: dupA.link });
    const emptyTitle = news({ id: "empty", title: "   " });
    const noDate = news({ id: "nodate", title: "World headline number 3", pubDate: "" });
    const model = buildTraderWallNewsModel(
      [dupA, dupB, sameLink, emptyTitle, noDate, null as unknown as NewsStreamItem, undefined as unknown as NewsStreamItem],
      [],
      "ko",
      { markets: null as unknown as PolymarketMarket[], now: NOW },
    );
    expect(model.received).toBe(2);
    expect(model.crypto.map((i) => i.id)).toEqual(["dup"]);
    expect(model.international.map((i) => i.id)).toEqual(["nodate"]);
    expect(model.top).toHaveLength(2);

    const empty = buildTraderWallNewsModel([], [], "ko", { now: NOW });
    expect(empty).toEqual({ international: [], energy: [], crypto: [], top: [], received: 0 });
    const junk = buildTraderWallNewsModel(
      null as unknown as NewsStreamItem[],
      null as unknown as MarketMacroEntry[],
      "ko",
      { now: NOW },
    );
    expect(junk.received).toBe(0);
    expect(junk.top).toEqual([]);
  });
});

describe("트레이더 월 — 폴리마켓 TOP · FLASH 판정 · 닫은 id", () => {
  function market(id: string, volume24h: number | null, probability: number, over: Partial<PolymarketMarket> = {}): PolymarketMarket {
    return {
      id,
      eventId: `e-${id}`,
      eventSlug: `s-${id}`,
      eventTitle: "event",
      question: `Question ${id}`,
      tags: "",
      topic: "conflict",
      probability,
      change24h: 0.02,
      volume24h,
      liquidity: null,
      endDate: null,
      daysToClose: null,
      tokenId: "t",
      noTokenId: null,
      conditionId: null,
      url: "https://polymarket.com",
      focus: null,
      theater: null,
      keywordIds: [],
      subjects: { ko: [], en: [] },
      evidence: null,
      resolution: null,
      ...over,
    };
  }

  it("거래대금 큰 순서로 상위 N개, 확률이 이상한 마켓은 뺀다", () => {
    const list = [
      market("a", 100, 0.2),
      market("b", 900, 0.4),
      market("c", null, 0.5),
      market("bad", 9999, 1.4),
      market("d", 500, 0.6),
    ];
    expect(pickTraderWallTopBets(list, 3).map((m) => m.id)).toEqual(["b", "d", "a"]);
    expect(pickTraderWallTopBets([], 3)).toEqual([]);
  });

  it("큰 속보는 기존 문턱을 통과한 것만 고르고, 닫은 id는 빼며, 등급이 높은 것부터 고른다", () => {
    const major = hero({ id: "major", title: "Russian missile strike on Kyiv kills 5" });
    const major2 = hero({ id: "major2", title: "North Korea conducts nuclear test", breakingGrade: 10 });
    const minor = hero({ id: "minor", title: "Foreign ministers meet in Geneva for ceasefire talks", breakingGrade: 5, breakingRank: "B", ageMinutes: 5 });
    const stale = hero({ id: "old", title: "Russian missile strike on Kyiv kills 5", ageMinutes: 90 });
    expect(selectTraderWallFlashHero([])).toBeNull();
    expect(selectTraderWallFlashHero([minor])).toBeNull();
    expect(selectTraderWallFlashHero([stale])).toBeNull();
    expect(selectTraderWallFlashHero([major, minor])!.id).toBe("major");
    expect(selectTraderWallFlashHero([major, major2])!.id).toBe("major2");
    expect(selectTraderWallFlashHero([major, major2], new Set(["major2"]))!.id).toBe("major");
    expect(selectTraderWallFlashHero([major], new Set(["major"]))).toBeNull();
  });

  it("financeOnly(3 시장) — 금융·거시·시장 큰 속보만 남기고 전선 교전·도시 함락은 빼며, 없으면 null이다", () => {
    const war = hero({ id: "war", title: "Russian missile strike on Kyiv kills 5", breakingGrade: 10 });
    const city = hero({ id: "city", title: "Pokrovsk falls to Russian forces", breakingGrade: 10 });
    const oil = hero({ id: "oil-fin", title: "Oil surges 8% after tanker attack in Strait of Hormuz", breakingGrade: 8 });
    const refinery = hero({ id: "refinery-fin", title: "Ukrainian drone strike sets Russian oil refinery ablaze", breakingGrade: 7 });
    // 금융 Flash가 없으면 null — 배너를 억지로 띄우지 않는다
    expect(selectTraderWallFlashHero([war, city], new Set(), { financeOnly: true })).toBeNull();
    // 금융 Flash가 있으면 등급이 더 낮아도 그것을 고른다
    expect(selectTraderWallFlashHero([war, oil], new Set(), { financeOnly: true })!.id).toBe("oil-fin");
    expect(selectTraderWallFlashHero([war, refinery], new Set(), { financeOnly: true })!.id).toBe("refinery-fin");
    // 예측시장 직접 연결(polymarketLinked)은 금융 낱말이 없어도 통과한다
    const israel = hero({ id: "israel-linked", title: "Israel launches missile strikes on Iran, killing 5", breakingGrade: 7 });
    const strikeMarket = market("israel-iran-strike", 50_000, 0.3, {
      question: "Will Israel strike Iran by December 31, 2026?",
      eventTitle: "Israel Iran strike",
      tags: "Iran Israel Middle East",
    });
    const now = Date.parse("2026-12-27T08:00:00.000Z");
    expect(
      selectTraderWallFlashHero([war, israel], new Set(), { financeOnly: true, markets: [strikeMarket], now })!.id,
    ).toBe("israel-linked");
    expect(selectTraderWallFlashHero([war, israel], new Set(), { financeOnly: true, now })).toBeNull();
  });

  it("financeOnly(3 시장) — 순수 거시·경제 속보가 전선 속보뿐인 풀에서도 배너 후보로 합류한다", () => {
    const now = Date.parse("2026-12-28T04:00:00.000Z");
    const fresh = new Date(now - 5 * 60_000).toISOString();
    const stale = new Date(now - 2 * 60 * 60_000).toISOString();
    const war = hero({ id: "war", title: "Russian missile strike on Kyiv kills 5", breakingGrade: 10 });
    const city = hero({ id: "city", title: "Pokrovsk falls to Russian forces", breakingGrade: 10 });
    const macro = (
      id: string,
      title: string,
      extra: Partial<NewsStreamItem> = {},
    ): MarketMacroEntry => ({
      item: news({ id, title, pubDate: fresh, feedTopic: "economy", outletVetted: true, ...extra }),
      category: "central_bank",
      categories: ["central_bank"],
    });

    // marketMacroItems의 CPI 서프라이즈 — breakingHeroes가 비어 있어도 뜬다
    const cpi = macro("cpi-hot", "US CPI comes in hotter than expected");
    const fed = macro("fed-cut", "Fed cuts interest rates by 50 basis points");
    const ko = macro("bok-cut", "연준, 기준금리 0.25%p 인하");
    expect(
      selectTraderWallFlashHero([war, city], new Set(), { financeOnly: true, now, macroItems: [cpi] })!.id,
    ).toBe("cpi-hot");
    expect(
      selectTraderWallFlashHero([], new Set(), { financeOnly: true, now, macroItems: [cpi] })!.id,
    ).toBe("cpi-hot");
    // macroFlashItems(서버가 경제 피드 풀에서 추린 후보)도 같은 통로다
    expect(
      selectTraderWallFlashHero([war], new Set(), {
        financeOnly: true,
        now,
        macroFlashItems: [ko.item],
      })!.id,
    ).toBe("bok-cut");

    // 국방 피드 hero에 feedTopic: economy 로 내려온 «Fed cuts…», feedTopic 없는 순수 거시 속보도 3키 전용 문턱으로 통과
    const fedHeroEconomy = hero({
      id: "fed-hero-economy",
      title: "Fed cuts interest rates by 50 basis points",
      feedTopic: "economy",
    });
    const fedHeroNoTopic = hero({ id: "fed-hero", title: "Fed cuts interest rates by 50 basis points" });
    expect(
      selectTraderWallFlashHero([war, fedHeroEconomy], new Set(), { financeOnly: true, now })!.id,
    ).toBe("fed-hero-economy");
    expect(
      selectTraderWallFlashHero([war, fedHeroNoTopic], new Set(), { financeOnly: true, now })!.id,
    ).toBe("fed-hero");

    // 등급이 높은 금리 결정(tier 3)이 CPI 서프라이즈(tier 2)보다 먼저, 닫으면 다음 후보
    expect(
      selectTraderWallFlashHero([war, city], new Set(), {
        financeOnly: true,
        now,
        macroItems: [cpi, fed],
      })!.id,
    ).toBe("fed-cut");
    expect(
      selectTraderWallFlashHero([war, city], new Set(["fed-cut"]), {
        financeOnly: true,
        now,
        macroItems: [cpi, fed],
      })!.id,
    ).toBe("cpi-hot");
    // 같은 링크로 breakingHeroes와 macroItems에 함께 와도 배너는 한 번만 — 닫으면 둘 다 빠진다
    const dupHero = hero({
      id: "fed-dup-hero",
      title: "Fed cuts interest rates by 50 basis points",
      link: fed.item.link,
      feedTopic: "economy",
    });
    expect(
      selectTraderWallFlashHero([dupHero], new Set(), {
        financeOnly: true,
        now,
        macroItems: [fed],
      })!.id,
    ).toBe("fed-dup-hero");

    // 단순 시황·오래된 기사·전선 단독 속보는 뜨지 않는다
    const chatter = macro("chatter", "Stocks edge higher as traders await Fed decision");
    const quiet = macro("quiet", "Oil prices steady as traders weigh demand outlook");
    const old = macro("old-fed", "Fed cuts interest rates by 50 basis points", { pubDate: stale });
    expect(
      selectTraderWallFlashHero([war, city], new Set(), {
        financeOnly: true,
        now,
        macroItems: [chatter, quiet, old],
      }),
    ).toBeNull();
    // 3키 전용 — financeOnly가 아니면(다른 화면) 예전 문턱 그대로라 macroItems가 끼어들지 않는다
    expect(
      selectTraderWallFlashHero([war], new Set(), { now, macroItems: [fed] })!.id,
    ).toBe("war");
  });

  it("배너 제목은 화면 언어를 따르고, 닫은 id는 기억한다", () => {
    const item = hero({ id: "ko-hero", title: "Russian missile strike on Kyiv kills 5", titleKo: "키이우 미사일 공습" });
    expect(flashHeroHeadline(item, "ko")).toBe("키이우 미사일 공습");
    expect(flashHeroHeadline(item, "en")).toBe("Russian missile strike on Kyiv kills 5");

    __resetDismissedTraderFlashForTests();
    expect(readDismissedTraderFlashIds().has("x")).toBe(false);
    rememberDismissedTraderFlashId("x");
    expect(readDismissedTraderFlashIds().has("x")).toBe(true);
    __resetDismissedTraderFlashForTests();
    expect(readDismissedTraderFlashIds().has("x")).toBe(false);
  });
});

/* ── 히어로 아래 「선물 · 옵션 · 중국주식」 호가창 (2026-12-28) ───────────────────── */

describe("히어로 아래 호가창 — 선물·옵션·중국주식 패널과 15분 봉 예산", () => {
  it("세 묶음(선물 19 · 옵션 6 · 중국주식 9)이고 행 id는 겹치지 않는다", () => {
    expect(TRADER_WALL_MARKET_PANELS.map((p) => p.id)).toEqual(["futures", "options", "china"]);
    expect(TRADER_WALL_MARKET_PANELS.map((p) => p.rows.length)).toEqual([19, 6, 9]);
    const rowIds = TRADER_WALL_MARKET_PANELS.flatMap((p) => p.rows.map((r) => r.id));
    expect(new Set(rowIds).size).toBe(rowIds.length);
    // 히어로 차트 월의 행 id와도 겹치지 않는다(타일 key·data-wall-row 구분)
    const heroIds = new Set([...TRADER_WALL_CORE_PANELS, ...TRADER_WALL_GLOBAL_PANELS].flatMap((p) => p.rows.map((r) => r.id)));
    for (const id of rowIds) expect(heroIds.has(id), id).toBe(false);
    // 모든 행에 심볼이 있고, 라벨이 한·영 모두 있다
    for (const row of TRADER_WALL_MARKET_PANELS.flatMap((p) => p.rows)) {
      expect(row.symbol, row.id).toBeTruthy();
      expect(row.labelKo.length).toBeGreaterThan(0);
      expect(row.labelEn.length).toBeGreaterThan(0);
    }
  });

  it("심볼은 전부 기존 시세·15분 봉 이력 API가 아는 심볼이다(가짜·미지원 심볼 0건)", () => {
    const known = new Set(STOCK_TICKER_SYMBOLS.map((s) => s.symbol));
    const symbols = traderMarketWallSymbols();
    expect(symbols.length).toBe(34);
    expect(new Set(symbols).size).toBe(symbols.length);
    for (const symbol of symbols) {
      expect(known.has(symbol), symbol).toBe(true);
      expect(isKnownStockHistorySymbol(symbol), symbol).toBe(true);
    }
  });

  it("15분 봉 예산 — 첫 틱 14건·그 뒤 틱당 8건으로 IP당 60건/분 한도 안에 나눠 받는다", () => {
    expect(TRADER_MARKET_HISTORY_INITIAL_BATCH).toBe(14);
    expect(TRADER_MARKET_HISTORY_PER_TICK).toBe(8);
    // 히어로 차트 월(12~14건/30초 = 24~28건/분) + 아래 호가창(8건/30초 = 16건/분) < 60건/분
    expect(28 + TRADER_MARKET_HISTORY_PER_TICK * 2).toBeLessThan(60);
    const symbols = traderMarketWallSymbols();
    const empty = new Map<string, { at: number; status: "loading" | "ready" | "failed" }>();
    const first = pickTraderMarketHistoryDue(empty, symbols, 1_000, TRADER_MARKET_HISTORY_INITIAL_BATCH);
    expect(first).toHaveLength(TRADER_MARKET_HISTORY_INITIAL_BATCH);
    expect(first[0]).toBe(symbols[0]);
  });

  it("pickTraderMarketHistoryDue — 새 심볼·묵은 심볼은 받고, 신선한 심볼은 건너뛴다", () => {
    const now = 1_000_000;
    const cache = new Map<string, { at: number; status: "loading" | "ready" | "failed" }>([
      ["A", { at: now - 1_000, status: "ready" }], // 신선
      ["B", { at: now - TRADER_MARKET_HISTORY_TTL_MS, status: "ready" }], // 3분 지나 묵음
      ["C", { at: now - 30_000, status: "failed" }], // 실패 직후(1분 안) → 건너뜀
      ["D", { at: now - TRADER_MARKET_HISTORY_FAIL_TTL_MS, status: "failed" }], // 실패 1분 지나 재시도
    ]);
    expect(pickTraderMarketHistoryDue(cache, ["A", "B", "C", "D", "E"], now, 10)).toEqual(["E", "B", "D"]);
    // 오래된 것부터, 예산만큼만
    expect(pickTraderMarketHistoryDue(cache, ["A", "B", "C", "D", "E"], now, 1)).toEqual(["E"]);
    expect(pickTraderMarketHistoryDue(cache, ["A"], now, 5)).toEqual([]);
    expect(pickTraderMarketHistoryDue(cache, ["E"], now, 0)).toEqual([]);
  });
});
