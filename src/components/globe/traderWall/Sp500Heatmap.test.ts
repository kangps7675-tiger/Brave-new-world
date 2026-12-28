import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Sp500Heatmap } from "@/components/globe/traderWall/Sp500Heatmap";
import type { Sp500HeatmapState } from "@/components/globe/traderWall/useSp500Heatmap";
import { NASDAQ100_CONSTITUENTS } from "@/lib/nasdaq100";
import { SP500_CONSTITUENTS, SP500_SECTORS, sp500ConstituentsInSector, type Sp500SectorId } from "@/lib/sp500";
import { buildSp500Treemap, type Sp500Quote } from "@/lib/sp500Treemap";

/**
 * 모바일(390×844) S&P 500 히트맵 — 503개 먼지 타일 대신 11개 섹터를 먼저 크게 보여 주고,
 * 섹터를 누르면 그 섹터 종목만으로 트리맵을 다시 그린다. PC(compact=false)는 그대로 503종목 한눈에.
 */

function quotesWithCaps(): Map<string, Sp500Quote> {
  const out = new Map<string, Sp500Quote>();
  SP500_CONSTITUENTS.forEach((row, index) => {
    out.set(row.yahoo, {
      price: 100 + (index % 50),
      changePercent: ((index % 21) - 10) / 10,
      // 시총을 실제처럼 들쭉날쭉하게 — 비례 배치가 고르게 퍼지게
      marketCap: 1e9 * (5 + ((index * 37) % 60)),
      time: null,
    });
  });
  return out;
}

function readyState(quotes: ReadonlyMap<string, Sp500Quote>): Sp500HeatmapState {
  return {
    quotes,
    status: "ready",
    updatedAt: Date.UTC(2026, 11, 27, 13, 30),
    fetchedAt: "2026-12-27T13:30:00.000Z",
    marketState: "REGULAR",
    count: quotes.size,
    total: SP500_CONSTITUENTS.length,
  };
}

const EMPTY_STATE: Sp500HeatmapState = {
  quotes: new Map(),
  status: "loading",
  updatedAt: null,
  fetchedAt: null,
  marketState: "UNKNOWN",
  count: 0,
  total: 0,
};

function render(state: Sp500HeatmapState, compact: boolean): string {
  return renderToStaticMarkup(
    createElement(Sp500Heatmap, {
      lang: "ko",
      state,
      selectedSymbol: null,
      onSelectSymbol: () => undefined,
      compact,
    }),
  );
}

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("Sp500Heatmap — 모바일 섹터 드릴다운", () => {
  const quotes = quotesWithCaps();

  it("PC(compact=false)는 503종목 트리맵 그대로 — 섹터 지도도, 복귀 단추도 없다", () => {
    const html = render(readyState(quotes), false);
    expect(html).toContain("data-sp500-heatmap");
    expect(html).toContain("503종목");
    expect(count(html, "data-sp500-tile=")).toBe(SP500_CONSTITUENTS.length);
    expect(html).not.toContain("data-sp500-sector-grid");
    expect(html).not.toContain("data-sp500-sector-tile=");
    expect(html).not.toContain("data-sp500-compact-sector-view");
    expect(html).not.toContain("data-sp500-back-sectors");
    // PC 배치는 늘이는 flex — compact 의 h-[26rem] 이 아니다
    expect(html).not.toContain("h-[26rem]");
  });

  it("모바일(compact=true)은 11개 섹터를 먼저 큼직한 타일로 보여 주고 1~2px 종목 타일은 그리지 않는다", () => {
    const html = render(readyState(quotes), true);
    expect(html).toContain('data-sp500-compact-sector-view="1"');
    expect(html).toContain("data-sp500-sector-grid");
    expect(html).toContain("h-[26rem]");
    expect(html).toContain("grid-cols-2");
    expect(count(html, "data-sp500-sector-tile=")).toBe(SP500_SECTORS.length);
    for (const sector of SP500_SECTORS) {
      expect(html).toContain(`data-sp500-sector-tile="${sector.id}"`);
    }
    // 섹터 이름과 시총 가중 등락률을 타일 안에 적는다 — 가짜 값 없음
    expect(html).toContain("정보기술");
    expect(html).toMatch(/data-sp500-sector-tile="tech"[\s\S]*?%[\s\S]*?▲\d+/);
    // 처음에는 종목 타일이 없다(섹터를 눌러야 열린다)
    expect(count(html, "data-sp500-tile=")).toBe(0);
    // 복귀 단추는 섹터를 고른 뒤에만 뜬다
    expect(html).not.toContain("data-sp500-back-sectors");
  });

  it("시세 전(빈 상태)에는 섹터 지도 대신 받는 중 문구 그대로", () => {
    const html = render(EMPTY_STATE, true);
    expect(html).toContain("503종목 시세 받는 중");
    expect(html).not.toContain("data-sp500-sector-grid");
  });

  it("섹터 확대로 그린 트리맵은 그 섹터 종목만 담고, 한 타일이 PC 배치보다 훨씬 크다", () => {
    const caps = new Map<string, number>();
    for (const [symbol, quote] of quotes) if (quote.marketCap != null) caps.set(symbol, quote.marketCap);
    const full = buildSp500Treemap(caps, 366, 416);
    const fullTech = full.tiles.filter((tile) => tile.sector === "tech");
    const drill = buildSp500Treemap(
      caps,
      366,
      416,
      { sectorHeaderPx: 14, industryHeaderPx: 12, sectorMinHeaderWidthPx: 72, industryMinHeaderWidthPx: 70, minInnerHeightPx: 22 },
      sp500ConstituentsInSector("tech"),
    );
    expect(drill.tiles.length).toBe(sp500ConstituentsInSector("tech").length);
    expect(drill.tiles.every((tile) => tile.sector === "tech")).toBe(true);
    expect(drill.sectors.map((sector) => sector.id)).toEqual(["tech"]);
    const median = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
    const fullMedian = median(fullTech.map((tile) => tile.width * tile.height));
    const drillMedian = median(drill.tiles.map((tile) => tile.width * tile.height));
    // 확대 보기 — 중간 타일 면적이 503종목 한눈에 배치의 3배를 넘는다
    expect(drillMedian).toBeGreaterThan(fullMedian * 3);
  });

  it("섹터 지도 헬퍼는 11개 섹터 모두 종목이 있고, 합치면 503종목이다", () => {
    let total = 0;
    for (const sector of SP500_SECTORS) {
      const rows = sp500ConstituentsInSector(sector.id as Sp500SectorId);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.sector === sector.id)).toBe(true);
      total += rows.length;
    }
    expect(total).toBe(SP500_CONSTITUENTS.length);
  });

  it("섹터 타일을 누르면 그 섹터로 확대하고 「전체 섹터」 단추로 돌아온다", () => {
    const src = readFileSync(join(process.cwd(), "src/components/globe/traderWall/Sp500Heatmap.tsx"), "utf8");
    expect(src).toContain("data-sp500-sector-tile={sector.id}");
    expect(src).toContain("onClick={() => setDrillSector(sector.id)}");
    expect(src).toContain("data-sp500-back-sectors");
    expect(src).toContain("onClick={() => setDrillSector(null)}");
    expect(src).toContain("constituents.filter((row) => row.sector === activeSector)");
    // compact 일 때만 섹터 지도 — PC 경로는 기존 buildSp500Treemap 그대로
    expect(src).toContain("const activeSector = compact ? drillSector : null;");
    expect(src).toContain("compact && !activeSector ?");
  });
});

/** 나스닥 100 시세 — 구성 종목 101개에 시총·등락률을 채운다 */
function nasdaqQuotesWithCaps(): Map<string, Sp500Quote> {
  const out = new Map<string, Sp500Quote>();
  NASDAQ100_CONSTITUENTS.forEach((row, index) => {
    out.set(row.yahoo, {
      price: 50 + (index % 40),
      changePercent: ((index % 17) - 8) / 10,
      marketCap: 1e9 * (20 + ((index * 53) % 80)),
      time: null,
    });
  });
  return out;
}

function nasdaqReadyState(quotes: ReadonlyMap<string, Sp500Quote>): Sp500HeatmapState {
  return {
    quotes,
    status: "ready",
    updatedAt: Date.UTC(2026, 11, 28, 13, 30),
    fetchedAt: "2026-12-28T13:30:00.000Z",
    marketState: "REGULAR",
    count: quotes.size,
    total: NASDAQ100_CONSTITUENTS.length,
  };
}

function renderNasdaq(state: Sp500HeatmapState, compact: boolean): string {
  return renderToStaticMarkup(
    createElement(Sp500Heatmap, {
      lang: "ko",
      state,
      selectedSymbol: null,
      onSelectSymbol: () => undefined,
      compact,
      universe: "nasdaq100",
      onUniverseChange: () => undefined,
    }),
  );
}

describe("Sp500Heatmap — 나스닥 100 전환", () => {
  const quotes = nasdaqQuotesWithCaps();

  it("기본(S&P 500) 렌더에도 지수 토글 알약(503 | 101)이 있고 S&P 500이 선택돼 있다", () => {
    const html = render(readyState(quotesWithCaps()), false);
    expect(html).toContain('data-heatmap-universe="sp500"');
    expect(html).toContain("data-heatmap-universe-tabs");
    expect(html).toContain('data-heatmap-universe-tab="sp500" aria-pressed="true"');
    expect(html).toContain('data-heatmap-universe-tab="nasdaq100" aria-pressed="false"');
    expect(html).toContain(`S&amp;P 500 (${SP500_CONSTITUENTS.length})`);
    expect(html).toContain(`나스닥 100 (${NASDAQ100_CONSTITUENTS.length})`);
    expect(count(html, "data-sp500-tile=")).toBe(SP500_CONSTITUENTS.length);
  });

  it("PC에서 나스닥 100을 고르면 101종목 타일이 모두 그려진다 — S&P 500에 없는 ASML·ARM·SPCX도 포함", () => {
    const html = renderNasdaq(nasdaqReadyState(quotes), false);
    expect(html).toContain('data-heatmap-universe="nasdaq100"');
    expect(html).toContain("나스닥 100 · 101종목");
    expect(html).toContain('data-heatmap-universe-tab="nasdaq100" aria-pressed="true"');
    expect(count(html, "data-sp500-tile=")).toBe(NASDAQ100_CONSTITUENTS.length);
    for (const symbol of ["ASML", "ARM", "SPCX", "PDD", "MELI", "SHOP", "MSTR"]) {
      expect(html).toContain(`data-sp500-tile="${symbol}"`);
    }
    // S&P 500 503종목 목록에만 있는 종목(BRK-B 등)은 나스닥 100 판에 없다
    expect(html).not.toContain('data-sp500-tile="BRK-B"');
    expect(html).toContain("data-sp500-search-input");
  });

  it("나스닥 100 모바일(compact)은 나스닥 100 섹터 빅 타일 먼저 — 10개 섹터, 종목 타일은 섹터를 누른 뒤", () => {
    const html = renderNasdaq(nasdaqReadyState(quotes), true);
    expect(html).toContain('data-sp500-compact-sector-view="1"');
    expect(html).toContain("data-sp500-sector-grid");
    const sectors = new Set(NASDAQ100_CONSTITUENTS.map((row) => row.sector));
    expect(sectors.size).toBe(10);
    expect(count(html, "data-sp500-sector-tile=")).toBe(sectors.size);
    expect(html).toContain('data-sp500-sector-tile="tech"');
    expect(html).not.toContain('data-sp500-sector-tile="realestate"');
    expect(html).toContain("나스닥 100 섹터 — 눌러서 열기");
    expect(count(html, "data-sp500-tile=")).toBe(0);
  });

  it("나스닥 100 시세 전(빈 상태)에는 101종목 받는 중 문구 — 503종목 문구가 아니다", () => {
    const html = renderNasdaq(EMPTY_STATE, true);
    expect(html).toContain("101종목 시세 받는 중");
    expect(html).not.toContain("503종목");
  });

  it("나스닥 100 트리맵·시장 폭은 S&P 500 503종목을 섞지 않는다 — 섹터 합이 101", () => {
    const caps = new Map<string, number>();
    for (const [symbol, quote] of quotes) if (quote.marketCap != null) caps.set(symbol, quote.marketCap);
    const layout = buildSp500Treemap(caps, 800, 400, {}, NASDAQ100_CONSTITUENTS);
    expect(layout.knownCount).toBe(NASDAQ100_CONSTITUENTS.length);
    expect(layout.tiles).toHaveLength(NASDAQ100_CONSTITUENTS.length);
    expect(layout.sectors.map((sector) => sector.id)).not.toContain("realestate");
    const tileCount = layout.sectors.reduce((sum, sector) => sum + sector.industries.reduce((n, ind) => n + ind.tiles.length, 0), 0);
    expect(tileCount).toBe(NASDAQ100_CONSTITUENTS.length);
  });

  it("지수 토글·모바일 드릴다운 전환 소스가 이어져 있다", () => {
    const src = readFileSync(join(process.cwd(), "src/components/globe/traderWall/Sp500Heatmap.tsx"), "utf8");
    expect(src).toContain("data-heatmap-universe-tab={tab.id}");
    expect(src).toContain("onClick={() => onUniverseChange?.(tab.id)}");
    expect(src).toContain("buildSp500Treemap(caps, box.width, box.height, TREEMAP_OPTIONS, constituents)");
    expect(src).toContain("buildSp500Breadth(state.quotes, constituents)");
    expect(src).toContain("setDrillSector(null);\n  }, [universe]);");
    expect(src).toContain("constituents={constituents}");
  });
});
