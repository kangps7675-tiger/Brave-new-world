import { describe, expect, it, vi } from "vitest";
import {
  buildRrpApiUrl,
  computeLiquidityNet,
  fetchDollarLiquidity,
  parseRrpOperations,
  parseSofrRates,
  parseTgaRows,
  shiftIsoDate,
  SOFR_API_URL,
  summarizeLiquiditySeries,
  TGA_API_URL,
  type LiquidityPoint,
} from "@/lib/dollarLiquidity";

/**
 * 달러 유동성(TGA·ON RRP·SOFR) 파서·변화 계산·실패 처리.
 * 픽스처 수치는 2026-12-18에 실제 공식 API에서 받은 값이다.
 */

const TGA_FIXTURE = {
  data: [
    {
      record_date: "2026-12-16",
      account_type: "Treasury General Account (TGA) Closing Balance",
      close_today_bal: "null",
      open_today_bal: "924399",
    },
    {
      record_date: "2026-12-16",
      account_type: "Treasury General Account (TGA) Opening Balance",
      close_today_bal: "null",
      open_today_bal: "935705",
    },
    {
      record_date: "2026-12-16",
      account_type: "Total TGA Deposits (Table II)",
      close_today_bal: "null",
      open_today_bal: "40402",
    },
    {
      record_date: "2026-12-15",
      account_type: "Treasury General Account (TGA) Closing Balance",
      close_today_bal: "null",
      open_today_bal: "935705",
    },
    {
      record_date: "2026-12-09",
      account_type: "Treasury General Account (TGA) Closing Balance",
      close_today_bal: "null",
      open_today_bal: "823025",
    },
  ],
};

const RRP_FIXTURE = {
  repo: {
    operations: [
      { operationDate: "2026-12-17", operationType: "Reverse Repo", totalAmtAccepted: 19_502_000_000 },
      { operationDate: "2026-12-16", operationType: "Reverse Repo", totalAmtAccepted: 9_871_000_000 },
      { operationDate: "2026-12-10", operationType: "Reverse Repo", totalAmtAccepted: 2_645_000_000 },
      { operationDate: "2026-12-09", operationType: "Reverse Repo", totalAmtAccepted: 2_000_000_000 },
      { operationDate: "2026-12-09", operationType: "Repo", totalAmtAccepted: 1_000_000_000 },
    ],
  },
};

const SOFR_FIXTURE = {
  refRates: [
    { effectiveDate: "2026-12-17", type: "SOFR", percentRate: 4.17 },
    { effectiveDate: "2026-12-16", type: "SOFR", percentRate: 4.18 },
    { effectiveDate: "2026-12-10", type: "SOFR", percentRate: 4.15 },
    { effectiveDate: "2026-12-09", type: "SOFR", percentRate: 3.91 },
  ],
};

const NOW = new Date("2026-12-18T05:00:00.000Z");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stubFetch(handlers: Record<string, () => Response>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const handler = handlers[url];
    if (!handler) return new Response("not found", { status: 404 });
    return handler();
  });
}

function allOk(): Record<string, () => Response> {
  return {
    [TGA_API_URL]: () => jsonResponse(TGA_FIXTURE),
    [buildRrpApiUrl(NOW)]: () => jsonResponse(RRP_FIXTURE),
    [SOFR_API_URL]: () => jsonResponse(SOFR_FIXTURE),
  };
}

describe("TGA 파서", () => {
  it("종가 잔액 행만 읽고, close_today_bal이 null이면 open_today_bal을 쓴다", () => {
    const points = parseTgaRows(TGA_FIXTURE);
    expect(points).toEqual([
      { date: "2026-12-09", balanceMillion: 823025 },
      { date: "2026-12-15", balanceMillion: 935705 },
      { date: "2026-12-16", balanceMillion: 924399 },
    ]);
  });

  it("close_today_bal에 값이 있으면 그 값을 쓴다", () => {
    const points = parseTgaRows({
      data: [
        {
          record_date: "2026-12-20",
          account_type: "Treasury General Account (TGA) Closing Balance",
          close_today_bal: "900000",
          open_today_bal: "800000",
        },
      ],
    });
    expect(points).toEqual([{ date: "2026-12-20", balanceMillion: 900000 }]);
  });

  it("빈 응답이나 다른 계정만 있으면 빈 목록", () => {
    expect(parseTgaRows(null)).toEqual([]);
    expect(parseTgaRows({ data: [{ record_date: "2026-12-16", account_type: "Other", open_today_bal: "1" }] })).toEqual([]);
  });
});

describe("ON RRP·SOFR 파서", () => {
  it("역환매 운영만 읽어 운영일별 십억 달러로 합친다", () => {
    const points = parseRrpOperations(RRP_FIXTURE);
    expect(points).toEqual([
      { date: "2026-12-09", acceptedBn: 2.0 },
      { date: "2026-12-10", acceptedBn: 2.645 },
      { date: "2026-12-16", acceptedBn: 9.871 },
      { date: "2026-12-17", acceptedBn: 19.502 },
    ]);
  });

  it("SOFR 관측일별 금리를 오래된 순으로 읽는다", () => {
    const points = parseSofrRates(SOFR_FIXTURE);
    expect(points.map((p) => p.date)).toEqual(["2026-12-09", "2026-12-10", "2026-12-16", "2026-12-17"]);
    expect(points[points.length - 1]!.rate).toBe(4.17);
  });

  it("startDate·endDate를 날짜로 채운다", () => {
    expect(buildRrpApiUrl(NOW)).toBe(
      "https://markets.newyorkfed.org/api/rp/reverserepo/propositions/search.json?startDate=2026-11-03&endDate=2026-12-18",
    );
    expect(shiftIsoDate("2026-12-16", -7)).toBe("2026-12-09");
  });
});

describe("변화 계산", () => {
  const tgaPoints: LiquidityPoint[] = parseTgaRows(TGA_FIXTURE).map((p) => ({
    date: p.date,
    value: p.balanceMillion / 1000,
  }));
  const rrpPoints: LiquidityPoint[] = parseRrpOperations(RRP_FIXTURE).map((p) => ({
    date: p.date,
    value: p.acceptedBn,
  }));

  it("TGA: 최신 924.4B, 직전 대비 -11.3B, 1주 전(12-09) 대비 +101.4B", () => {
    const series = summarizeLiquiditySeries(tgaPoints, {
      unit: "usd_bn",
      sourceId: "treasury-tga",
      sourceUrl: "https://example.test/tga",
      digits: 3,
    });
    expect(series.ok).toBe(true);
    expect(series.value).toBe(924.399);
    expect(series.date).toBe("2026-12-16");
    expect(series.change).toBe(-11.306);
    expect(series.previousDate).toBe("2026-12-15");
    expect(series.weeklyChange).toBe(101.374);
    expect(series.weekAgoDate).toBe("2026-12-09");
  });

  it("ON RRP: 최신 19.5B, 직전 대비 +9.631B, 1주 전 대비 +16.857B", () => {
    const series = summarizeLiquiditySeries(rrpPoints, {
      unit: "usd_bn",
      sourceId: "nyfed-rrp",
      sourceUrl: "https://example.test/rrp",
      digits: 3,
    });
    expect(series.value).toBe(19.502);
    expect(series.change).toBe(9.631);
    expect(series.weeklyChange).toBe(16.857);
  });

  it("순유동성 방향: 주간 합이 양수면 흡수(drain), 둘 다 있어야 계산한다", () => {
    const tga = summarizeLiquiditySeries(tgaPoints, {
      unit: "usd_bn",
      sourceId: "treasury-tga",
      sourceUrl: "https://example.test/tga",
      digits: 3,
    });
    const rrp = summarizeLiquiditySeries(rrpPoints, {
      unit: "usd_bn",
      sourceId: "nyfed-rrp",
      sourceUrl: "https://example.test/rrp",
      digits: 3,
    });
    const net = computeLiquidityNet(tga, rrp);
    expect(net.ok).toBe(true);
    // 두 계열의 공통 영업일 12-16 기준 — TGA(-11.306 + 101.374) · RRP(+7.226 + 7.871)
    expect(net.date).toBe("2026-12-16");
    expect(net.dailyDrainBn).toBe(-4.08);
    expect(net.weeklyDrainBn).toBe(109.245);
    expect(net.direction).toBe("drain");

    const failed = summarizeLiquiditySeries([], {
      unit: "usd_bn",
      sourceId: "nyfed-rrp",
      sourceUrl: "https://example.test/rrp",
      digits: 3,
    });
    expect(failed.ok).toBe(false);
    expect(computeLiquidityNet(tga, failed)).toEqual({
      ok: false,
      date: null,
      reason: "missing_series",
      dailyDrainBn: null,
      weeklyDrainBn: null,
      direction: null,
    });
  });

  it("두 계열의 최신 날짜가 다르면 공통 영업일로 정렬한다 — 요약값을 그냥 더하지 않는다", () => {
    const meta = { unit: "usd_bn" as const, sourceId: "treasury-tga" as const, sourceUrl: "u", digits: 3 };
    // 감사 사례: TGA 최신 12-17, RRP 최신 12-18. 공통일 12-17로 정렬해야 한다
    const tga = summarizeLiquiditySeries(
      [
        { date: "2026-12-10", value: 671.142 },
        { date: "2026-12-16", value: 790 },
        { date: "2026-12-17", value: 768.531 },
      ],
      meta,
    );
    const rrp = summarizeLiquiditySeries(
      [
        { date: "2026-12-10", value: 2.645 },
        { date: "2026-12-16", value: 9.871 },
        { date: "2026-12-17", value: 19.502 },
        { date: "2026-12-18", value: 0.468 },
      ],
      { ...meta, sourceId: "nyfed-rrp" },
    );
    const net = computeLiquidityNet(tga, rrp);
    expect(net.ok).toBe(true);
    expect(net.date).toBe("2026-12-17");
    // TGA 일변동 -21.469 + RRP 12-17 일변동 +9.631 = -11.838 (12-18의 -19.034를 더하지 않는다)
    expect(net.dailyDrainBn).toBe(-11.838);
    // 주간: TGA +97.389(12-17 vs 12-10) + RRP +16.857(12-17 vs 12-10) = +114.246
    expect(net.weeklyDrainBn).toBe(114.246);
    expect(net.direction).toBe("drain");
  });

  it("공통 영업일이 없으면 합산하지 않고 date_mismatch를 명시한다", () => {
    const meta = { unit: "usd_bn" as const, sourceId: "treasury-tga" as const, sourceUrl: "u", digits: 3 };
    const tga = summarizeLiquiditySeries(
      [{ date: "2026-12-10", value: 800 }, { date: "2026-12-17", value: 780 }],
      meta,
    );
    const rrp = summarizeLiquiditySeries(
      [{ date: "2026-12-11", value: 2 }, { date: "2026-12-18", value: 1 }],
      { ...meta, sourceId: "nyfed-rrp" },
    );
    const net = computeLiquidityNet(tga, rrp);
    expect(net.ok).toBe(false);
    expect(net.reason).toBe("date_mismatch");
    expect(net.date).toBeNull();
    expect(net.dailyDrainBn).toBeNull();
    expect(net.weeklyDrainBn).toBeNull();
    expect(net.direction).toBeNull();
  });

  it("주간 합이 음수면 공급(supply)", () => {
    const week = (value: number): LiquidityPoint => ({ date: "2026-12-09", value });
    const latest = (value: number): LiquidityPoint => ({ date: "2026-12-16", value });
    const meta = { unit: "usd_bn" as const, sourceId: "treasury-tga" as const, sourceUrl: "u", digits: 3 };
    const tga = summarizeLiquiditySeries([week(1000), latest(900)], meta);
    const rrp = summarizeLiquiditySeries([week(100), latest(80)], { ...meta, sourceId: "nyfed-rrp" });
    expect(computeLiquidityNet(tga, rrp).direction).toBe("supply");
  });
});

describe("fetchDollarLiquidity", () => {
  it("세 원천이 답하면 최신값과 순유동성 방향을 준다", async () => {
    const fetchMock = stubFetch(allOk());
    const payload = await fetchDollarLiquidity({ fetchImpl: fetchMock as unknown as typeof fetch, now: NOW });
    expect(payload.ok).toBe(true);
    expect(payload.tga.value).toBe(924.399);
    expect(payload.rrp.value).toBe(19.502);
    expect(payload.sofr.value).toBe(4.17);
    expect(payload.sofr.change).toBe(-0.01);
    expect(payload.sofr.weeklyChange).toBe(0.02);
    expect(payload.net.direction).toBe("drain");
    expect(payload.sources.every((s) => s.ok)).toBe(true);
  });

  it("TGA가 실패하면 그 계열만 ok:false이고 순유동성은 계산하지 않는다", async () => {
    const handlers = allOk();
    handlers[TGA_API_URL] = () => new Response("boom", { status: 500 });
    const payload = await fetchDollarLiquidity({
      fetchImpl: stubFetch(handlers) as unknown as typeof fetch,
      now: NOW,
    });
    expect(payload.ok).toBe(true);
    expect(payload.tga.ok).toBe(false);
    expect(payload.tga.value).toBeNull();
    expect(payload.rrp.ok).toBe(true);
    expect(payload.net.ok).toBe(false);
    expect(payload.net.direction).toBeNull();
    expect(payload.sources.find((s) => s.id === "treasury-tga")?.ok).toBe(false);
  });

  it("셋 다 실패하면 ok:false이고 값을 지어내지 않는다", async () => {
    const handlers = allOk();
    handlers[TGA_API_URL] = () => {
      throw new Error("network down");
    };
    handlers[buildRrpApiUrl(NOW)] = () => {
      throw new Error("network down");
    };
    handlers[SOFR_API_URL] = () => {
      throw new Error("network down");
    };
    const payload = await fetchDollarLiquidity({
      fetchImpl: stubFetch(handlers) as unknown as typeof fetch,
      now: NOW,
    });
    expect(payload.ok).toBe(false);
    expect(payload.tga.value).toBeNull();
    expect(payload.rrp.value).toBeNull();
    expect(payload.sofr.value).toBeNull();
    expect(payload.net.ok).toBe(false);
    expect(payload.sources.every((s) => !s.ok)).toBe(true);
  });
});
