import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Sp500Heatmap } from "@/components/globe/traderWall/Sp500Heatmap";
import type { Sp500HeatmapState } from "@/components/globe/traderWall/useSp500Heatmap";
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
    expect(src).toContain("sp500ConstituentsInSector(activeSector)");
    // compact 일 때만 섹터 지도 — PC 경로는 기존 buildSp500Treemap 그대로
    expect(src).toContain("const activeSector = compact ? drillSector : null;");
    expect(src).toContain("compact && !activeSector ?");
  });
});
