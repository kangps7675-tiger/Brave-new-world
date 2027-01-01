import { describe, expect, it } from "vitest";
import { exposureSectorsInText, pickExposureGroups } from "./flashExposure";
import type { StockTickerItem } from "./stockTickers";

function t(symbol: string, changePercent: number | null): StockTickerItem {
  return {
    symbol,
    price: 100,
    changePercent,
    sparkline: [1, 2, 3],
  } as unknown as StockTickerItem;
}

const TICKERS = ["BZ=F", "CL=F", "XOM", "CVX", "ZIM", "FRO", "STNG", "ITA", "LMT", "RTX", "NOC"].map((s) => t(s, 1.2));

describe("exposureSectorsInText", () => {
  it("호르무즈 유조선 속보는 에너지·해운에 걸린다", () => {
    const ids = exposureSectorsInText("Tanker hit near Strait of Hormuz");
    expect(ids).toContain("energy");
    expect(ids).toContain("shipping");
  });
  it("미사일 공습은 방산에 걸리고 관련 없는 글은 아무 데도 안 걸린다", () => {
    expect(exposureSectorsInText("Missile strike on base")).toContain("defense");
    expect(exposureSectorsInText("Local bakery wins award")).toEqual([]);
    expect(exposureSectorsInText("")).toEqual([]);
  });
});

describe("pickExposureGroups", () => {
  it("원자재·에너지·해운·방산 순으로 묶고 시세가 있는 종목만 칩으로 만든다", () => {
    const groups = pickExposureGroups("Missile strike on tanker in Strait of Hormuz", TICKERS);
    expect(groups.map((g) => g.id)).toEqual(["commodity", "energy", "shipping", "defense"]);
    expect(groups.find((g) => g.id === "defense")?.chips.map((c) => c.symbol)).toEqual(["ITA", "LMT", "RTX"]);
  });
  it("시세·등락률이 없는 종목은 칩을 만들지 않고 빈 묶음은 뺀다", () => {
    const only = [t("LMT", null), t("XOM", 0.5)];
    const groups = pickExposureGroups("Missile strike on refinery", only);
    expect(groups.map((g) => g.id)).toEqual(["energy"]);
    expect(pickExposureGroups("Missile strike", [])).toEqual([]);
  });
  it("매수·매도 권유 낱말을 만들지 않는다", async () => {
    const src = await import("node:fs").then((fs) => fs.readFileSync("src/lib/flashExposure.ts", "utf8"));
    expect(src).not.toMatch(/사세요|팔아|buy now|sell now/i);
  });
});
