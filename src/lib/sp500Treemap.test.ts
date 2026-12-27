import { describe, expect, it } from "vitest";
import { SP500_CONSTITUENTS } from "@/lib/sp500";
import {
  SP500_COLOR,
  buildSp500Breadth,
  buildSp500Treemap,
  quoteMapFromRows,
  sp500ColorForChange,
  sp500LabelMode,
} from "@/lib/sp500Treemap";

function capsFor(n = SP500_CONSTITUENTS.length): Map<string, number> {
  const caps = new Map<string, number>();
  SP500_CONSTITUENTS.slice(0, n).forEach((row, i) => caps.set(row.yahoo, 1e9 * (1 + (i % 37))));
  return caps;
}

describe("S&P 500 히트맵 — 색", () => {
  it("IBM Carbon 초록·빨강 세 단계, ±0.1% 미만은 보합, 값이 없으면 어두운 회색", () => {
    expect(sp500ColorForChange(null)).toMatchObject({ tone: "none", bg: SP500_COLOR.none });
    expect(sp500ColorForChange(0.05)).toMatchObject({ tone: "flat", level: 0, bg: SP500_COLOR.flat });
    expect(sp500ColorForChange(0.5)).toMatchObject({ tone: "up", level: 1, bg: SP500_COLOR.up[0] });
    expect(sp500ColorForChange(1.5)).toMatchObject({ tone: "up", level: 2 });
    expect(sp500ColorForChange(3)).toMatchObject({ tone: "up", level: 3, bg: SP500_COLOR.up[2] });
    expect(sp500ColorForChange(-2.5)).toMatchObject({ tone: "down", level: 3, bg: SP500_COLOR.down[2] });
  });
});

describe("S&P 500 히트맵 — 세 층 트리맵", () => {
  it("503종목이 모두 상자 안에 겹치지 않고 들어가고, 면적은 시총에 비례한다", () => {
    const caps = capsFor();
    const layout = buildSp500Treemap(caps, 1200, 500);
    expect(layout.knownCount).toBe(SP500_CONSTITUENTS.length);
    expect(layout.tiles).toHaveLength(SP500_CONSTITUENTS.length);
    expect(layout.sectors.length).toBe(11);
    for (const tile of layout.tiles) {
      expect(tile.x).toBeGreaterThanOrEqual(-1e-6);
      expect(tile.y).toBeGreaterThanOrEqual(-1e-6);
      expect(tile.x + tile.width).toBeLessThanOrEqual(1200 + 1e-6);
      expect(tile.y + tile.height).toBeLessThanOrEqual(500 + 1e-6);
    }
    // 같은 산업 안에서 시총이 두 배면 면적도 두 배
    const industry = layout.sectors.flatMap((s) => s.industries).find((i) => i.tiles.length >= 2)!;
    const [a, b] = industry.tiles;
    const ratioArea = (a!.width * a!.height) / (b!.width * b!.height);
    expect(ratioArea).toBeCloseTo(a!.marketCap / b!.marketCap, 3);
  });

  it("시총이 없는 종목은 면적을 주지 않고 unknown으로 센다", () => {
    const caps = capsFor(100);
    const layout = buildSp500Treemap(caps, 800, 400);
    expect(layout.knownCount).toBe(100);
    expect(layout.unknown.length).toBe(SP500_CONSTITUENTS.length - 100);
    expect(buildSp500Treemap(new Map(), 800, 400).sectors).toHaveLength(0);
  });

  it("같은 입력이면 같은 배치", () => {
    const caps = capsFor();
    expect(buildSp500Treemap(caps, 900, 420)).toEqual(buildSp500Treemap(caps, 900, 420));
  });

  it("글자 단계 — 작은 타일은 숨긴다", () => {
    expect(sp500LabelMode(60, 40)).toBe("full");
    expect(sp500LabelMode(30, 16)).toBe("symbol");
    expect(sp500LabelMode(10, 10)).toBe("none");
  });
});

describe("S&P 500 히트맵 — 시장 폭", () => {
  it("오른·내린·보합 수와 시총 가중 등락률, 지수 기여 상위", () => {
    const quotes = quoteMapFromRows([
      { s: "AAPL", p: 250, c: 1, m: 4e12, t: 1 },
      { s: "MSFT", p: 480, c: -2, m: 3e12, t: 1 },
      { s: "NVDA", p: 180, c: 0.05, m: 4.5e12, t: 1 },
      { s: "XOM", p: 110, c: null, m: 5e11, t: 1 },
    ]);
    const breadth = buildSp500Breadth(quotes);
    expect(breadth.up).toBe(1);
    expect(breadth.down).toBe(1);
    expect(breadth.flat).toBe(1);
    expect(breadth.missing).toBe(SP500_CONSTITUENTS.length - 3);
    // (4e12·1 − 3e12·2 + 4.5e12·0.05) / 11.5e12 = −0.15
    expect(breadth.capWeightedChange).toBeCloseTo(-0.15, 2);
    expect(breadth.leaders[0]!.symbol).toBe("AAPL");
    expect(breadth.laggards[0]!.symbol).toBe("MSFT");
    const tech = breadth.sectors.find((s) => s.id === "tech")!;
    expect(tech.up + tech.down + tech.flat).toBe(3);
  });
});
