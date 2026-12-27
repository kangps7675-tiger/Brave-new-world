import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import { PM_INK, PM_PAPER, PM_TERMINAL_VARS } from "@/components/globe/polymarket/paper";
import {
  PredictionCompareTable,
  sortCompareMatches,
  summarizeCompare,
} from "@/components/globe/kalshi/PredictionCompareTable";

function match(ticker: string, poly: number, kalshi: number, close: string | null): KalshiSpreadMatch {
  return {
    polymarketId: `pm-${ticker}`,
    polymarketQuestion: `Question ${ticker}?`,
    polymarketEndDate: null,
    polymarketProbability: poly,
    kalshiTicker: ticker,
    kalshiEventTicker: `EV-${ticker}`,
    kalshiQuestion: `Kalshi ${ticker}`,
    kalshiSubtitle: null,
    kalshiCloseTime: close,
    kalshiProbability: kalshi,
    spreadPp: Math.round((poly - kalshi) * 1000) / 10,
    url: `https://kalshi.com/markets/${ticker}`,
    basis: { similarity: 0.8, deadlineGapDays: 0 },
  };
}

const ROWS = [
  match("A", 0.42, 0.38, "2027-01-10T00:00:00Z"),
  match("B", 0.2, 0.31, "2027-01-03T00:00:00Z"),
  match("C", 0.7, 0.69, null),
];

describe("폴리마켓 ↔ 칼시 나란히 보기", () => {
  it("정렬 — 괴리 크기·마감·폴리 확률", () => {
    expect(sortCompareMatches(ROWS, "spread").map((r) => r.kalshiTicker)).toEqual(["B", "A", "C"]);
    expect(sortCompareMatches(ROWS, "close").map((r) => r.kalshiTicker)).toEqual(["B", "A", "C"]);
    expect(sortCompareMatches(ROWS, "poly").map((r) => r.kalshiTicker)).toEqual(["C", "A", "B"]);
  });

  it("요약 — 짝 수 · 평균 괴리 · 5%p 넘는 짝", () => {
    expect(summarizeCompare(ROWS)).toEqual({ count: 3, meanAbsPp: 5.3, wide: 1 });
    expect(summarizeCompare([])).toEqual({ count: 0, meanAbsPp: null, wide: 0 });
  });

  it("한 줄에 두 시장 확률·괴리·마감을 나란히 그리고, 어느 쪽이 맞는지는 말하지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(PredictionCompareTable, { matches: ROWS, en: false, loading: false, onOpenPolymarket: () => {} }),
    );
    expect(html).toContain("data-pm-compare");
    expect(html).toContain('data-spread-row="B"');
    expect(html).toContain("42%");
    expect(html).toContain("38%");
    expect(html).toContain("+4%p");
    expect(html).toContain("어느 쪽 값이 맞는지는 말하지 않습니다");
    const empty = renderToStaticMarkup(
      createElement(PredictionCompareTable, { matches: [], en: false, loading: true, onOpenPolymarket: () => {} }),
    );
    expect(empty).toContain("두 시장을 맞춰 보는 중");
  });

  it("색은 CSS 변수 — 큰 창은 IBM Carbon 먹색을 걸고, 다른 곳(보고서 창)은 종이로 떨어진다", () => {
    expect(PM_PAPER).toBe("var(--pm-paper, #F5EFE4)");
    expect(PM_INK).toBe("var(--pm-ink, #141310)");
    expect(PM_TERMINAL_VARS["--pm-paper"]).toBe("#161616");
    expect(PM_TERMINAL_VARS["--pm-ink"]).toBe("#f4f4f4");
    const chip = readFileSync(join(process.cwd(), "src/components/globe/PolymarketNavChip.tsx"), "utf8");
    expect(chip).toContain("style={PM_TERMINAL_VARS as CSSProperties}");
    expect(chip).toContain("const terminalChrome = true;");
    const panel = readFileSync(join(process.cwd(), "src/components/globe/PolymarketPanel.tsx"), "utf8");
    expect(panel).toContain("<PredictionCompareTable");
    expect(panel).toContain("data-pm-compare-strip");
  });
});
