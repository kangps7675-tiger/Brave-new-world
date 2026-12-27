import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TraderHeatmap, TraderHeatmapTileView } from "@/components/globe/traderWall/TraderHeatmap";
import type { StockTickerItem } from "@/lib/stockTickers";
import { TRADER_WALL_HEATMAP_SYMBOLS, buildHeatmapModel } from "@/lib/traderWall";

function ticker(
  symbol: string,
  price: number | null,
  changePercent: number | null,
  over: Partial<StockTickerItem> = {},
): StockTickerItem {
  return { symbol, label: symbol, price, changePercent, sparkline: [1, 2, 3], ...over };
}

/** 마크업에서 한 타일(button/div)의 여는 태그만 꺼낸다 */
function openTag(html: string, symbol: string): string {
  const at = html.indexOf(`data-heatmap-tile="${symbol}"`);
  if (at < 0) throw new Error(`tile ${symbol} not found`);
  const start = html.lastIndexOf("<", at);
  const end = html.indexOf(">", at);
  return html.slice(start, end + 1);
}

function styleNumber(tag: string, prop: string): number {
  const m = new RegExp(`(?:^|[;"\\s])${prop}:([-0-9.]+)%`).exec(tag);
  if (!m) throw new Error(`style ${prop}% not found in ${tag.slice(0, 200)}`);
  return Number(m[1]);
}

function tileAreaPct(html: string, symbol: string): number {
  const tag = openTag(html, symbol);
  return (styleNumber(tag, "width") * styleNumber(tag, "height")) / 100;
}

const CAP_HTML = new Map<string, StockTickerItem>([
  [
    "AAPL",
    ticker("AAPL", 250.1, 1.2, {
      label: "Apple Inc.",
      marketCap: 5_000_000_000_000,
      quoteTime: "2026-12-26T21:00:00.000Z",
      asOf: "2026-12-26",
    }),
  ],
  ["MSFT", ticker("MSFT", 480.2, -0.6, { label: "Microsoft Corporation", marketCap: 3_400_000_000_000 })],
  ["NVDA", ticker("NVDA", 180.4, 2.1, { label: "NVIDIA Corporation", marketCap: 3_400_000_000_000 })],
  ["TSM", ticker("TSM", 190.2, 0.4, { label: "TSMC ADR", marketCap: 1_800_000_000_000 })],
  ["XOM", ticker("XOM", 110.5, -0.2, { label: "ExxonMobil", marketCap: 650_000_000_000 })],
  // 시총이 있지만 시세가 없는 종목 — 시총 자리는 받되 타일은 「데이터 없음」
  ["SMR", ticker("SMR", null, null, { label: "NuScale Power", marketCap: 1_200_000_000 })],
  // 시총이 없는 종목 — 면적 비례에서 빼고 「시총 미확인」 별도 구역
  ["LMT", ticker("LMT", 450.3, 0.9, { label: "Lockheed Martin" })],
]);

describe("S&P 500 히트맵 — 실제 시가총액 비례 트리맵(Finviz 스타일)", () => {
  const html = renderToStaticMarkup(
    createElement(TraderHeatmap, {
      lang: "ko",
      tickers: CAP_HTML,
      selectedSymbol: null,
      onSelectSymbol: () => {},
    }),
  );

  it("시총이 실제로 있으면 트리맵 모드 — 시총 확인 수와 안내 문구를 정직하게 적는다", () => {
    expect(html).toContain("data-trader-heatmap");
    expect(html).toContain('data-heatmap-mode="marketcap-treemap"');
    expect(html).toContain("data-heatmap-treemap");
    expect(html).toContain("data-heatmap-cap-count");
    expect(html).toContain("시총 6/56");
    expect(html).toContain("6/56 시세 있음");
    expect(html).toContain("타일 면적 = 실제 시가총액 비례(Yahoo Finance marketCap)");
    expect(html).not.toContain("data-heatmap-cap-missing");
  });

  it("같은 섹터 안 종목 타일 면적이 실제 시가총액에 비례한다 (AAPL 5.0T : MSFT 3.4T)", () => {
    const aapl = tileAreaPct(html, "AAPL");
    const msft = tileAreaPct(html, "MSFT");
    expect(aapl).toBeGreaterThan(0);
    expect(msft).toBeGreaterThan(0);
    expect(aapl / msft).toBeCloseTo(5_000 / 3_400, 3);
    // 반도체: NVDA 3.4T : TSM 1.8T
    const nvda = tileAreaPct(html, "NVDA");
    const tsm = tileAreaPct(html, "TSM");
    expect(nvda / tsm).toBeCloseTo(3_400 / 1_800, 3);
  });

  it("섹터 사각형 면적이 섹터 시총 합에 비례한다 (big-tech 8.4T : semis 5.2012T : energy 0.65T)", () => {
    const sectorArea = (id: string) => {
      const at = html.indexOf(`data-heatmap-sector="${id}"`);
      const start = html.lastIndexOf("<", at);
      const tag = html.slice(start, html.indexOf(">", at) + 1);
      return (styleNumber(tag, "width") * styleNumber(tag, "height")) / 100;
    };
    const big = sectorArea("big-tech");
    const semis = sectorArea("semis");
    const energy = sectorArea("energy");
    expect(big / semis).toBeCloseTo(8_400 / 5_201.2, 2);
    expect(semis / energy).toBeCloseTo(5_201.2 / 650, 2);
    expect(big + semis + energy).toBeCloseTo(100, 1);
  });

  it("호버/포커스 툴팁용 내용 — 티커·종목명·섹터·실제 시총($T/$B)·등락률·기준 시각", () => {
    const aaplTag = openTag(html, "AAPL");
    expect(aaplTag).toContain("AAPL — Apple Inc.");
    expect(aaplTag).toContain("빅테크 · 소프트웨어");
    expect(aaplTag).toContain("시총 $5.00T");
    expect(aaplTag).toContain("+1.20%");
    expect(aaplTag).toContain("기준 12/27 06:00 KST");
    expect(aaplTag).toContain("250.10");
    // 시총은 원 단위로도 데이터 속성에 남는다(숫자를 지어내지 않은 실제 응답 값)
    expect(aaplTag).toContain('data-heatmap-cap="5000000000000"');
    const xomTag = openTag(html, "XOM");
    expect(xomTag).toContain("시총 $650.0B");
    expect(xomTag).toContain("에너지");
  });

  it("시총이 없는 종목은 면적 비례에서 빼고 「시총 미확인」 별도 구역에 같은 크기 칩으로 둔다", () => {
    expect(html).toContain("data-heatmap-unknown");
    expect(html).toContain("시총 미확인 · 50종목 (면적 비례 아님)");
    const lmtTag = openTag(html, "LMT");
    expect(lmtTag).toContain("시총 미확인");
    expect(lmtTag).not.toContain("min-width:6px"); // 트리맵 절대 위치 타일이 아니다(칩)
    expect(lmtTag).toContain("+0.90%");
  });

  it("시총은 있고 시세가 없으면 누를 수 없는 「데이터 없음」 타일, 매우 작은 타일은 글자를 숨긴다", () => {
    const smrTag = openTag(html, "SMR");
    expect(smrTag).toContain('data-heatmap-missing="1"');
    expect(smrTag).toContain('data-heatmap-cap="1200000000"');
    expect(smrTag).toContain("시총 $1.2B");
    expect(smrTag).toContain('data-heatmap-label="none"');
    // 글자를 숨긴 타일은 열고 닫는 태그 사이에 보이는 글자가 없다
    const at = html.indexOf(`data-heatmap-tile="SMR"`);
    const innerStart = html.indexOf(">", at) + 1;
    const innerEnd = html.indexOf("</div>", innerStart);
    expect(html.slice(innerStart, innerEnd).trim()).toBe("");
    // 큰 타일은 티커·등락률·시총을 글자로 보여 준다
    const aaplAt = html.indexOf(`data-heatmap-tile="AAPL"`);
    const aaplInner = html.slice(html.indexOf(">", aaplAt) + 1, html.indexOf("</button>", aaplAt));
    expect(aaplInner).toContain("AAPL");
    expect(aaplInner).toContain("+1.20%");
    expect(aaplInner).toContain("$5.00T");
  });

  it("섹터가 충분히 크면 섹터 이름·평균 줄이 있고, 타일은 그 아래에서 시작한다", () => {
    expect(html).toContain("data-heatmap-sector-header");
    expect(html).toContain("data-heatmap-sector-avg");
    // big-tech 헤더 아래로 AAPL 타일이 놓인다(top > 0)
    expect(styleNumber(openTag(html, "AAPL"), "top")).toBeGreaterThan(0);
  });
});

describe("S&P 500 히트맵 — 시총이 하나도 없으면 동일 크기 격자(정직 표기)", () => {
  const noCaps = new Map<string, StockTickerItem>([
    ["AAPL", ticker("AAPL", 250.1, 1.2)],
    ["MSFT", ticker("MSFT", 480.2, -0.6)],
  ]);
  const html = renderToStaticMarkup(
    createElement(TraderHeatmap, {
      lang: "ko",
      tickers: noCaps,
      selectedSymbol: null,
      onSelectSymbol: () => {},
    }),
  );

  it("트리맵을 지어내지 않고 같은 크기 격자 + 「시총 미확인」 문구로 그린다", () => {
    expect(html).toContain('data-heatmap-mode="equal-weight"');
    expect(html).not.toContain("data-heatmap-treemap");
    expect(html).not.toContain("data-heatmap-cap-count");
    expect(html).toContain("data-heatmap-cap-missing");
    expect(html).toContain("시총 미확인 — 타일 크기는 종목 수 기준 같은 크기(면적 비례 아님)");
    expect(html).toContain("타일 크기 = 종목 수 기준 동일 비중");
    expect(html).toContain("2/56 시세 있음");
    for (const symbol of TRADER_WALL_HEATMAP_SYMBOLS) {
      expect(html).toContain(`data-heatmap-tile="${symbol}"`);
    }
    // 기존 타일 색·숫자 규칙 유지
    expect(openTag(html, "AAPL")).toContain('data-heatmap-tone="up"');
    expect(openTag(html, "MSFT")).toContain('data-heatmap-tone="down"');
    expect(html).toContain("+0.30%");
  });
});

describe("타일 조각 — 글자 단계와 툴팁 내용", () => {
  const map = new Map<string, StockTickerItem>([
    ["AAPL", ticker("AAPL", 250.1, 1.2, { label: "Apple Inc.", marketCap: 5_000_000_000_000, asOf: "2026-12-26" })],
  ]);
  const tile = buildHeatmapModel(map, "ko").rows.flat().flatMap((s) => s.tiles).find((t) => t.symbol === "AAPL")!;

  it("labelMode none이면 보이는 글자 없이 aria-label·title에만 내용을 담는다", () => {
    const html = renderToStaticMarkup(
      createElement(TraderHeatmapTileView, {
        lang: "ko",
        tile,
        selected: false,
        onSelectSymbol: () => {},
        frame: { left: 0, top: 0, width: 2, height: 1 },
        labelMode: "none",
        sectorLabel: "빅테크 · 소프트웨어",
      }),
    );
    expect(html).toContain("<button");
    expect(html).toContain('data-heatmap-label="none"');
    const inner = html.slice(html.indexOf(">") + 1, html.indexOf("</button>"));
    expect(inner.trim()).toBe("");
    expect(html).toContain("시총 $5.00T");
    expect(html).toContain("기준 2026-12-26");
    expect(html).toContain("min-width:6px");
  });

  it("labelMode symbol은 티커만, full은 시총까지 보여 준다", () => {
    const symbolHtml = renderToStaticMarkup(
      createElement(TraderHeatmapTileView, {
        lang: "ko",
        tile,
        selected: false,
        onSelectSymbol: () => {},
        frame: { left: 0, top: 0, width: 5, height: 3 },
        labelMode: "symbol",
      }),
    );
    const symbolInner = symbolHtml.slice(symbolHtml.indexOf(">") + 1, symbolHtml.indexOf("</button>"));
    expect(symbolInner).toContain("AAPL");
    expect(symbolInner).not.toContain("+1.20%");
    expect(symbolInner).not.toContain("$5.00T");

    const fullHtml = renderToStaticMarkup(
      createElement(TraderHeatmapTileView, {
        lang: "ko",
        tile,
        selected: false,
        onSelectSymbol: () => {},
        frame: { left: 0, top: 0, width: 20, height: 20 },
        labelMode: "full",
      }),
    );
    const fullInner = fullHtml.slice(fullHtml.indexOf(">") + 1, fullHtml.indexOf("</button>"));
    expect(fullInner).toContain("AAPL");
    expect(fullInner).toContain("+1.20%");
    expect(fullInner).toContain("$5.00T");
  });
});

describe("히트맵 소스 — 폴링에 배치가 흔들리지 않게 시총 스냅샷을 고정한다", () => {
  const src = readFileSync(new URL("./TraderHeatmap.tsx", import.meta.url), "utf8");
  it("실제 marketCap만 쓰고 안정화한 배치용 시총으로 트리맵을 만든다", () => {
    expect(src).toContain("stabilizeLayoutCaps");
    expect(src).toContain("buildMarketCapTreemap");
    expect(src).toContain("tileLabelMode");
    expect(src).not.toContain("Math.random");
    expect(src).toContain("ResizeObserver");
    // 등락률이 바뀌어도 시총 스냅샷(layoutCaps)은 시세 폴링마다 다시 만들지 않는다
    expect(src).toContain("stabilizeLayoutCaps(stableCapsRef.current, liveCaps)");
  });
});
