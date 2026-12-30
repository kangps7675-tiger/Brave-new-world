import { describe, expect, it } from "vitest";
import { searchSp500 } from "@/lib/sp500Search";

describe("searchSp500", () => {
  it("returns nothing for an empty query", () => {
    expect(searchSp500("   ")).toEqual([]);
  });

  it("puts an exact ticker first, case-insensitive and with $", () => {
    expect(searchSp500("nvda")[0]?.yahoo).toBe("NVDA");
    expect(searchSp500("$aapl")[0]?.yahoo).toBe("AAPL");
  });

  it("matches class shares by dot or hyphen ticker", () => {
    expect(searchSp500("BRK.B")[0]?.yahoo).toBe("BRK-B");
    expect(searchSp500("brk-b")[0]?.yahoo).toBe("BRK-B");
  });

  it("finds companies by name prefix and by a word inside the name", () => {
    expect(searchSp500("micros").map((hit) => hit.yahoo)).toContain("MSFT");
    expect(searchSp500("airlines").map((hit) => hit.yahoo)).toEqual(expect.arrayContaining(["LUV", "UAL"]));
  });

  it("finds companies by Korean name and reports the alias that matched", () => {
    const [hit] = searchSp500("엔비디아");
    expect(hit?.yahoo).toBe("NVDA");
    expect(hit?.matchedAlias).toBe("엔비디아");
  });

  it("only returns S&P 500 constituents and respects the limit", () => {
    const hits = searchSp500("a", 5);
    expect(hits).toHaveLength(5);
    expect(searchSp500("코인베이스").every((hit) => hit.constituent.yahoo === hit.yahoo)).toBe(true);
  });
});
