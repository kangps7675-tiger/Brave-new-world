import { describe, expect, it, vi } from "vitest";
import {
  buildCftcCotPayload,
  buildLegacyCotApiUrl,
  buildLeveragedCotApiUrl,
  cotExtremeZone,
  fetchCftcCot,
  parseLegacyCotRows,
  parseLeveragedCotRows,
  percentileRank,
  type CotObservation,
} from "@/lib/cftcCot";

/**
 * CFTC COT 파서·백분위·극단 판정·실패 처리.
 * 계약 코드는 실제 CFTC 보고서의 코드다(WTI 067651, 금 088691, 구리 085692,
 * 미 10년 국채 043602, 일본 엔 097741, S&P 500 E-mini 13874A).
 */

function weeklySeries(code: string, nets: number[], startLong = 100_000): Record<string, string>[] {
  return nets.map((net, index) => {
    const week = new Date(Date.UTC(2026, 11, 14) - (nets.length - 1 - index) * 7 * 86_400_000);
    const date = week.toISOString().slice(0, 10);
    const short = 50_000;
    return {
      report_date_as_yyyy_mm_dd: `${date}T00:00:00.000`,
      cftc_contract_market_code: code,
      open_interest_all: "500000",
      noncomm_positions_long_all: String(startLong + net - short),
      noncomm_positions_short_all: String(short),
    };
  });
}

function risingNets(count: number): number[] {
  // -count/2 … +count/2 까지 1씩 오르는 수열. 마지막이 최댓값이라 백분위가 99%대다.
  return Array.from({ length: count }, (_, i) => i - Math.floor(count / 2));
}

function managedMoneyRows(code: string, nets: number[]): Record<string, string>[] {
  return nets.map((net, index) => {
    const week = new Date(Date.UTC(2026, 11, 14) - (nets.length - 1 - index) * 7 * 86_400_000);
    const date = week.toISOString().slice(0, 10);
    const short = 30_000;
    return {
      report_date_as_yyyy_mm_dd: `${date}T00:00:00.000`,
      cftc_contract_market_code: code,
      m_money_positions_long_all: String(short + net),
      m_money_positions_short_all: String(short),
    };
  });
}

const LEGACY_ROWS = [
  ...weeklySeries("067651", Array.from({ length: 260 }, (_, i) => (i === 259 ? -50_000 : 0))), // 최솟값 → 숏 극단
  ...weeklySeries("088691", risingNets(260)), // 최댓값 → 롱 극단
  ...weeklySeries("085692", Array.from({ length: 260 }, () => 10_000)), // 모두 같음 → 중립(50)
  ...weeklySeries("043602", Array.from({ length: 60 }, (_, i) => i - 30)),
  ...weeklySeries("097741", Array.from({ length: 60 }, (_, i) => i - 30)),
  ...weeklySeries("13874A", Array.from({ length: 60 }, (_, i) => i - 30)),
  // 목록에 없는 계약은 무시한다
  ...weeklySeries("999999", [1, 2, 3]),
];

const LEVERAGED_ROWS = [
  ...managedMoneyRows("067651", Array.from({ length: 260 }, (_, i) => (i === 259 ? 5_000 : 0))),
  ...managedMoneyRows("088691", risingNets(260)),
];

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

describe("COT 파서", () => {
  it("비상업 롱·숏을 계약 코드별로 묶어 날짜 오름차순으로 정리한다", () => {
    const parsed = parseLegacyCotRows(LEGACY_ROWS);
    expect(parsed.has("067651")).toBe(true);
    const wti = parsed.get("067651")!;
    expect(wti).toHaveLength(260);
    expect(wti[0]!.date <= wti[wti.length - 1]!.date).toBe(true);
    expect(wti[wti.length - 1]!.openInterest).toBe(500000);
  });

  it("관리형 머니는 m_money 칸에서 읽는다", () => {
    const parsed = parseLeveragedCotRows(LEVERAGED_ROWS);
    expect(parsed.get("067651")!.at(-1)!.long - parsed.get("067651")!.at(-1)!.short).toBe(5_000);
  });

  it("목록에 없는 계약 코드는 결과에서 뺀다", () => {
    const payload = buildCftcCotPayload(
      [
        ...weeklySeries("999999", [1, 2, 3]),
        ...weeklySeries("067651", [1, 2, 3]),
      ],
      [],
    );
    expect(payload.markets.map((m) => m.id)).toEqual(["wti"]);
  });

  it("숫자 문자열과 null을 가려 읽는다", () => {
    const parsed = parseLegacyCotRows([
      {
        report_date_as_yyyy_mm_dd: "2026-12-14T00:00:00.000",
        cftc_contract_market_code: "067651",
        noncomm_positions_long_all: "null",
        noncomm_positions_short_all: "10",
      },
    ]);
    expect(parsed.size).toBe(0);
  });
});

describe("백분위와 극단 판정", () => {
  it("중위순위: 최댓값은 99%대, 최솟값은 0%대, 같은 값만 있으면 50", () => {
    const sample = [1, 2, 3, 4, 5];
    expect(percentileRank(sample, 5)).toBe(90);
    expect(percentileRank(sample, 1)).toBe(10);
    expect(percentileRank([7, 7, 7, 7], 7)).toBe(50);
    expect(percentileRank(sample, 99)).toBeNull();
    expect(percentileRank([], 1)).toBeNull();
  });

  it("90 이상 롱 극단, 10 이하 숏 극단, 75·25는 편중", () => {
    expect(cotExtremeZone(95)).toBe("long-extreme");
    expect(cotExtremeZone(90)).toBe("long-extreme");
    expect(cotExtremeZone(10)).toBe("short-extreme");
    expect(cotExtremeZone(75)).toBe("long-stretch");
    expect(cotExtremeZone(25)).toBe("short-stretch");
    expect(cotExtremeZone(50)).toBe("neutral");
    expect(cotExtremeZone(null)).toBe("neutral");
  });
});

describe("buildCftcCotPayload", () => {
  const payload = buildCftcCotPayload(LEGACY_ROWS, LEVERAGED_ROWS);

  it("여섯 계약을 정한 순서로 싣고, 최신 보고일과 표본 주 수를 적는다", () => {
    expect(payload.ok).toBe(true);
    expect(payload.markets.map((m) => m.id)).toEqual(["wti", "gold", "copper", "ust10y", "jpy", "spx"]);
    expect(payload.reportDate).toBe("2026-12-14");
    expect(payload.windowWeeks).toBe(260);
    expect(payload.sources.find((s) => s.id === "cftc-legacy")?.ok).toBe(true);
  });

  it("최솟값 WTI는 숏 극단, 최댓값 금은 롱 극단, 모두 같은 구리는 중립", () => {
    const wti = payload.markets.find((m) => m.id === "wti")!;
    const gold = payload.markets.find((m) => m.id === "gold")!;
    const copper = payload.markets.find((m) => m.id === "copper")!;
    expect(wti.nonCommercial.percentile).toBe(0.2);
    expect(wti.nonCommercial.zone).toBe("short-extreme");
    expect(wti.nonCommercial.net).toBe(-50_000);
    expect(gold.nonCommercial.zone).toBe("long-extreme");
    expect(gold.nonCommercial.percentile).toBe(99.8);
    expect(copper.nonCommercial.percentile).toBe(50);
    expect(copper.nonCommercial.zone).toBe("neutral");
  });

  it("관리형 머니는 상품 세 가지에만 붙는다", () => {
    expect(payload.markets.find((m) => m.id === "wti")!.leveraged?.net).toBe(5_000);
    expect(payload.markets.find((m) => m.id === "gold")!.leveraged?.zone).toBe("long-extreme");
    expect(payload.markets.find((m) => m.id === "copper")!.leveraged).toBeNull();
    expect(payload.markets.find((m) => m.id === "ust10y")!.leveraged).toBeNull();
    expect(payload.markets.find((m) => m.id === "spx")!.leveraged).toBeNull();
  });

  it("히스토리는 최근 52개만 싣고, 주간 변화는 직전 보고와의 차이다", () => {
    const gold = payload.markets.find((m) => m.id === "gold")!;
    expect(gold.nonCommercial.history).toHaveLength(52);
    expect(gold.nonCommercial.weeklyChange).toBe(1);
    expect(gold.nonCommercial.sampleSize).toBe(260);
  });

  it("비상업 데이터가 없으면 ok:false에 빈 목록이다", () => {
    const empty = buildCftcCotPayload([], []);
    expect(empty.ok).toBe(false);
    expect(empty.markets).toEqual([]);
    expect(empty.reportDate).toBeNull();
  });
});

describe("fetchCftcCot", () => {
  it("두 원천이 답하면 시장 목록과 관리형 머니를 준다", async () => {
    const fetchMock = stubFetch({
      [buildLegacyCotApiUrl()]: () => jsonResponse(LEGACY_ROWS),
      [buildLeveragedCotApiUrl()]: () => jsonResponse(LEVERAGED_ROWS),
    });
    const payload = await fetchCftcCot({ fetchImpl: fetchMock as unknown as typeof fetch });
    expect(payload.ok).toBe(true);
    expect(payload.markets).toHaveLength(6);
    expect(payload.sources.every((s) => s.ok)).toBe(true);
  });

  it("관리형 머니만 실패하면 시장 목록은 그대로 두고 그 원천만 ok:false다", async () => {
    const fetchMock = stubFetch({
      [buildLegacyCotApiUrl()]: () => jsonResponse(LEGACY_ROWS),
      [buildLeveragedCotApiUrl()]: () => new Response("boom", { status: 503 }),
    });
    const payload = await fetchCftcCot({ fetchImpl: fetchMock as unknown as typeof fetch });
    expect(payload.ok).toBe(true);
    expect(payload.markets).toHaveLength(6);
    expect(payload.markets.every((m) => m.leveraged == null)).toBe(true);
    expect(payload.sources.find((s) => s.id === "cftc-disaggregated")?.ok).toBe(false);
  });

  it("비상업 원천이 실패하면 ok:false에 빈 목록이다", async () => {
    const fetchMock = stubFetch({
      [buildLegacyCotApiUrl()]: () => {
        throw new Error("network down");
      },
      [buildLeveragedCotApiUrl()]: () => jsonResponse(LEVERAGED_ROWS),
    });
    const payload = await fetchCftcCot({ fetchImpl: fetchMock as unknown as typeof fetch });
    expect(payload.ok).toBe(false);
    expect(payload.markets).toEqual([]);
    expect(payload.sources.find((s) => s.id === "cftc-legacy")?.ok).toBe(false);
  });
});

describe("API URL", () => {
  it("여섯 계약 코드와 최신순 정렬을 쿼리에 넣는다", () => {
    const url = buildLegacyCotApiUrl();
    expect(url).toContain("publicreporting.cftc.gov/resource/6dca-aqww.json");
    for (const code of ["067651", "088691", "085692", "043602", "097741", "13874A"]) {
      expect(url).toContain(encodeURIComponent(`'${code}'`));
    }
    expect(url).toContain("report_date_as_yyyy_mm_dd%20DESC");
  });

  it("관리형 머니 URL은 상품 세 코드만 읽는다", () => {
    const url = buildLeveragedCotApiUrl();
    expect(url).toContain("72hh-3qpy.json");
    expect(url).toContain(encodeURIComponent("'067651'"));
    expect(url).not.toContain(encodeURIComponent("'043602'"));
  });
});

// 타입 확인용: 관측 자료 구조
const _obsCheck: CotObservation = { date: "2026-12-14", long: 1, short: 2, openInterest: null };
void _obsCheck;
