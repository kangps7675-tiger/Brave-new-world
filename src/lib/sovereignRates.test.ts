import { describe, expect, it } from "vitest";
import { SOVEREIGN_RATE_COUNTRIES } from "@/lib/sovereignRates";
import { stubSovereignRates } from "@/lib/sovereignRatesFetch";

describe("sovereignRates", () => {
  it("covers major economies with long-yield series", () => {
    const ids = SOVEREIGN_RATE_COUNTRIES.map((c) => c.id);
    expect(ids).toEqual(["US", "EA", "DE", "JP", "GB", "KR", "CA", "AU"]);
    for (const c of SOVEREIGN_RATE_COUNTRIES) {
      expect(c.longSeries.length).toBeGreaterThan(3);
      expect(c.spreadLabelKo).toContain("년");
    }
  });

  it("US uses dedicated T10Y2Y spread series", () => {
    const us = SOVEREIGN_RATE_COUNTRIES.find((c) => c.id === "US");
    expect(us?.spreadSeries).toBe("T10Y2Y");
    expect(us?.policySeries).toBe("FEDFUNDS");
  });

  it("stub rows match country table", () => {
    const stub = stubSovereignRates();
    expect(stub).toHaveLength(SOVEREIGN_RATE_COUNTRIES.length);
    expect(stub.every((r) => r.spreadSparkline.length === 0)).toBe(true);
  });
});

describe("fetchSovereignRates — 키 없이 fredgraph.csv로 받는다 (2026-12-19)", () => {
  function csvFetch(seen: string[]): typeof fetch {
    return (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      seen.push(url.toString());
      const id = url.searchParams.get("id") ?? "";
      // 10년물은 4%대, 나머지는 3%대 — 장단기차가 양수로 나오게
      const base = /DGS10|IRLTLT/.test(id) ? 4 : 3;
      const body = [
        `observation_date,${id}`,
        "2026-09-01,.",
        `2026-10-01,${(base + 0.1).toFixed(2)}`,
        `2026-11-01,${(base + 0.2).toFixed(2)}`,
      ].join("\n");
      return new Response(body, { status: 200, headers: { "content-type": "text/csv" } });
    }) as typeof fetch;
  }

  it("FRED_API_KEY가 없어도 나라별 값을 채우고, 같은 계열은 한 번만 받는다", async () => {
    const prev = process.env.FRED_API_KEY;
    delete process.env.FRED_API_KEY;
    try {
      const { fetchSovereignRates } = await import("@/lib/sovereignRatesFetch");
      const seen: string[] = [];
      const rows = await fetchSovereignRates({ fetchImpl: csvFetch(seen), now: new Date("2026-12-19T00:00:00Z") });
      expect(rows).toHaveLength(SOVEREIGN_RATE_COUNTRIES.length);
      expect(seen.every((u) => u.startsWith("https://fred.stlouisfed.org/graph/fredgraph.csv"))).toBe(true);
      const ids = seen.map((u) => new URL(u).searchParams.get("id"));
      expect(new Set(ids).size).toBe(ids.length);
      const de = rows.find((r) => r.id === "DE")!;
      expect(de.longYield).toBeCloseTo(4.2);
      expect(de.longAsOf).toBe("2026-11-01");
      // 결측 `.`은 건너뛰고, 장단기차는 장기 − 단기로 계산한다
      expect(de.spread).toBeCloseTo(1.0);
      expect(de.spreadSparkline).toHaveLength(2);
    } finally {
      if (prev === undefined) delete process.env.FRED_API_KEY;
      else process.env.FRED_API_KEY = prev;
    }
  });

  it("FRED가 모두 실패하면 지어내지 않고 빈 목록이다", async () => {
    const { fetchSovereignRates } = await import("@/lib/sovereignRatesFetch");
    const failing = (async () => new Response("down", { status: 500 })) as unknown as typeof fetch;
    const rows = await fetchSovereignRates({ fetchImpl: failing, now: new Date("2026-12-19T00:00:00Z") });
    expect(rows).toEqual([]);
  });
});
