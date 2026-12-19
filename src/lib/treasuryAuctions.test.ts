import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildTreasuryAuctions,
  emptyTreasuryAuctionsPayload,
  loadTreasuryAuctions,
  parseTreasuryAuctionRows,
  termIdOf,
  treasuryAuctionsApiUrl,
  TREASURY_AUCTIONS_SOURCE_URL,
  TREASURY_TERM_IDS,
  WEAK_BID_TO_COVER,
  type TreasuryAuction,
} from "@/lib/treasuryAuctions";

/**
 * 미 국채 입찰(Fiscal Data auctions_query) 파서·응찰배율 약세 판정·직전 입찰 비교.
 * 픽스처 행은 2026-12-19에 api.fiscaldata.treasury.gov 에서 받은 값이다.
 */

function rawRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    auction_date: "2026-09-22",
    issue_date: "2026-09-30",
    security_type: "Note",
    security_term: "2-Year",
    original_security_term: "2-Year",
    cusip: "91282CRP8",
    high_yield: "4.7870",
    bid_to_cover_ratio: "2.630000",
    offering_amt: "69000000000",
    total_accepted: "79388014800",
    total_tendered: "191651805600",
    primary_dealer_accepted: "8928390000",
    indirect_bidder_accepted: "39116326000",
    direct_bidder_accepted: "19641219200",
    reopening: "No",
    floating_rate: "No",
    inflation_index_security: "No",
    ...over,
  };
}

const DATA = [
  // 30Y — 2026-10-08 (재발행)
  rawRow({
    auction_date: "2026-10-08",
    security_type: "Bond",
    security_term: "29-Year 10-Month",
    original_security_term: "30-Year",
    cusip: "912810UW6",
    high_yield: "5.6180",
    bid_to_cover_ratio: "2.540000",
    offering_amt: "22000000000",
    total_accepted: "22522535300",
    primary_dealer_accepted: "1490500000",
    indirect_bidder_accepted: "15866059500",
    direct_bidder_accepted: "4583044100",
    reopening: "Yes",
  }),
  // 10Y — 2026-10-07 (재발행)
  rawRow({
    auction_date: "2026-10-07",
    security_type: "Note",
    security_term: "9-Year 10-Month",
    original_security_term: "10-Year",
    cusip: "91282CRF0",
    high_yield: "5.3000",
    bid_to_cover_ratio: "2.770000",
    offering_amt: "39000000000",
    total_accepted: "39926321900",
    primary_dealer_accepted: "984000000",
    indirect_bidder_accepted: "31063238000",
    direct_bidder_accepted: "6618200000",
    reopening: "Yes",
  }),
  // 3Y — 대상 아님
  rawRow({
    auction_date: "2026-10-06",
    security_term: "3-Year",
    original_security_term: "3-Year",
    bid_to_cover_ratio: "2.620000",
  }),
  // 5Y — 2026-09-23 (약세: 2.21 < 2.35)
  rawRow({
    auction_date: "2026-09-23",
    security_term: "5-Year",
    original_security_term: "5-Year",
    cusip: "91282CRN3",
    high_yield: "5.0330",
    bid_to_cover_ratio: "2.210000",
    offering_amt: "70000000000",
    total_accepted: "80538513000",
    primary_dealer_accepted: "10990000000",
    indirect_bidder_accepted: "37837082000",
    direct_bidder_accepted: "20841600000",
  }),
  // 2Y — 2026-09-22
  rawRow(),
  // 30Y 직전 — 2026-09-10
  rawRow({
    auction_date: "2026-09-10",
    security_type: "Bond",
    security_term: "29-Year 11-Month",
    original_security_term: "30-Year",
    bid_to_cover_ratio: "2.610000",
    reopening: "Yes",
  }),
  // 10Y 직전 — 2026-09-09
  rawRow({
    auction_date: "2026-09-09",
    security_type: "Note",
    security_term: "9-Year 11-Month",
    original_security_term: "10-Year",
    bid_to_cover_ratio: "2.710000",
    reopening: "Yes",
  }),
  // 5Y 직전 — 2026-08-26
  rawRow({
    auction_date: "2026-08-26",
    security_term: "5-Year",
    original_security_term: "5-Year",
    bid_to_cover_ratio: "2.370000",
  }),
  // 2Y 직전 — 2026-08-25
  rawRow({
    auction_date: "2026-08-25",
    security_term: "2-Year",
    original_security_term: "2-Year",
    bid_to_cover_ratio: "2.600000",
  }),
  // 변동금리채(FRN) — 응찰배율은 있지만 뺀다
  rawRow({
    auction_date: "2026-09-23",
    security_term: "1-Year 10-Month",
    original_security_term: "2-Year",
    bid_to_cover_ratio: "2.630000",
    floating_rate: "Yes",
    high_yield: "null",
  }),
  // 물가연동채(TIPS) — 뺀다
  rawRow({
    auction_date: "2026-09-17",
    security_term: "9-Year 10-Month",
    original_security_term: "10-Year",
    bid_to_cover_ratio: "2.240000",
    inflation_index_security: "Yes",
  }),
  // 결과가 아직 없는 행 — bid_to_cover_ratio null
  rawRow({ auction_date: "2026-10-22", bid_to_cover_ratio: "null", high_yield: "null" }),
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("만기 정리와 응답 파싱", () => {
  it("원래 만기(original_security_term)로 재발행을 2Y·5Y·10Y·30Y에 묶는다", () => {
    expect(termIdOf("10-Year", "9-Year 10-Month")).toBe("10Y");
    expect(termIdOf("30-Year", "29-Year 10-Month")).toBe("30Y");
    expect(termIdOf("2-Year", "1-Year 10-Month")).toBe("2Y");
    expect(termIdOf(null, "9-Year 11-Month")).toBe("10Y");
    expect(termIdOf(null, "30-Year")).toBe("30Y");
  });

  it("대상이 아닌 만기(3Y·7Y·20Y)는 null이다", () => {
    expect(termIdOf("3-Year", "3-Year")).toBeNull();
    expect(termIdOf("7-Year", "7-Year")).toBeNull();
    expect(termIdOf("20-Year", "19-Year 11-Month")).toBeNull();
    expect(termIdOf(null, "9-Year 6-Month")).toBeNull();
  });

  it("FRN·TIPS·결과 없는 행·대상 아닌 만기를 빼고 최신순으로 읽는다", () => {
    const rows = parseTreasuryAuctionRows({ data: DATA });
    expect(rows.every((r) => TREASURY_TERM_IDS.includes(r.termId))).toBe(true);
    expect(rows).toHaveLength(8);
    expect(rows.map((r) => r.auctionDate)).toEqual([
      "2026-10-08",
      "2026-10-07",
      "2026-09-23",
      "2026-09-22",
      "2026-09-10",
      "2026-09-09",
      "2026-08-26",
      "2026-08-25",
    ]);
    expect(rows.some((r) => r.securityTerm === "1-Year 10-Month")).toBe(false);
    expect(rows.some((r) => r.reopening && r.termId === "10Y")).toBe(true);
  });
});

describe("buildTreasuryAuctions", () => {
  const built = buildTreasuryAuctions(parseTreasuryAuctionRows({ data: DATA }));
  const byTerm = (id: string): TreasuryAuction => built.auctions.find((a) => a.termId === id)!;

  it("만기별 최신 입찰 하나씩을 2Y·5Y·10Y·30Y 순으로 낸다", () => {
    expect(built.auctions.map((a) => a.termId)).toEqual(["2Y", "5Y", "10Y", "30Y"]);
    expect(built.missingTerms).toEqual([]);
    expect(byTerm("2Y").auctionDate).toBe("2026-09-22");
    expect(byTerm("5Y").auctionDate).toBe("2026-09-23");
    expect(byTerm("10Y").auctionDate).toBe("2026-10-07");
    expect(byTerm("30Y").auctionDate).toBe("2026-10-08");
  });

  it("응찰배율·고수익률·낙찰 비중·직전 대비를 계산한다", () => {
    const y2 = byTerm("2Y");
    expect(y2.bidToCover).toBe(2.63);
    expect(y2.highYieldPct).toBe(4.787);
    expect(y2.indirectPct).toBe(49.3);
    expect(y2.directPct).toBe(24.7);
    expect(y2.dealerPct).toBe(11.2);
    expect(y2.previousAuctionDate).toBe("2026-08-25");
    expect(y2.previousBidToCover).toBe(2.6);
    expect(y2.bidToCoverChange).toBe(0.03);
    expect(y2.offeringBn).toBe(69);
    expect(y2.totalAcceptedBn).toBe(79.4);
    expect(y2.weakDemand).toBe(false);

    const y10 = byTerm("10Y");
    expect(y10.reopening).toBe(true);
    expect(y10.securityTermRaw).toBe("9-Year 10-Month");
    expect(y10.bidToCover).toBe(2.77);
    expect(y10.highYieldPct).toBe(5.3);
    expect(y10.dealerPct).toBe(2.5);
    expect(y10.bidToCoverChange).toBe(0.06);
  });

  it("응찰배율이 2.35 미만이면 약세로 표시한다", () => {
    expect(WEAK_BID_TO_COVER).toBe(2.35);
    const y5 = byTerm("5Y");
    expect(y5.bidToCover).toBe(2.21);
    expect(y5.weakDemand).toBe(true);
    expect(y5.weakReasons).toEqual(["bid-to-cover"]);
    expect(y5.previousBidToCover).toBe(2.37);
    expect(y5.bidToCoverChange).toBe(-0.16);
    expect(byTerm("10Y").weakDemand).toBe(false);
    expect(byTerm("30Y").weakDemand).toBe(false);
    expect(built.auctions.filter((a) => a.weakDemand)).toHaveLength(1);
  });

  it("꼬리(tail)는 when-issued 수익률이 없어 null로 두고 만들지 않는다", () => {
    for (const auction of built.auctions) {
      expect(auction.tailBps).toBeNull();
      expect(auction.weakReasons).not.toContain("tail");
      expect(auction.sourceUrl).toBe(TREASURY_AUCTIONS_SOURCE_URL);
    }
  });

  it("직전 입찰이 없으면 비교값이 null이고, 빠진 만기는 missingTerms에 남긴다", () => {
    const only = buildTreasuryAuctions(
      parseTreasuryAuctionRows({ data: [rawRow({ bid_to_cover_ratio: "1.90" })] }),
    );
    expect(only.auctions).toHaveLength(1);
    const y2 = only.auctions[0]!;
    expect(y2.previousAuctionDate).toBeNull();
    expect(y2.bidToCoverChange).toBeNull();
    expect(y2.weakDemand).toBe(true);
    expect(only.missingTerms).toEqual(["5Y", "10Y", "30Y"]);
  });

  it("빈 응답 본보기는 값을 지어내지 않는다", () => {
    const empty = emptyTreasuryAuctionsPayload("boom");
    expect(empty.ok).toBe(false);
    expect(empty.available).toBe(false);
    expect(empty.auctions).toEqual([]);
    expect(empty.missingTerms).toEqual(["2Y", "5Y", "10Y", "30Y"]);
    expect(empty.error).toBe("boom");
  });
});

describe("loadTreasuryAuctions", () => {
  it("키 없이 Fiscal Data를 불러 2Y·5Y·10Y·30Y와 약세 수를 싣는다", async () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async () =>
        new Response(JSON.stringify({ data: DATA }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    const payload = await loadTreasuryAuctions({ fetchImpl: fetchMock as unknown as typeof fetch });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = String(fetchMock.mock.calls[0]![0]);
    expect(url).toContain("api.fiscaldata.treasury.gov");
    expect(url).toContain("bid_to_cover_ratio%3Agt%3A0");
    expect(payload.ok).toBe(true);
    expect(payload.available).toBe(true);
    expect(payload.auctions.map((a) => a.termId)).toEqual(["2Y", "5Y", "10Y", "30Y"]);
    expect(payload.weakCount).toBe(1);
    expect(payload.thresholds).toEqual({ weakBidToCover: 2.35, weakTailBps: 1.5 });
    expect(payload.notes.some((n) => n.includes("tailBps is null"))).toBe(true);
  });

  it("대상 입찰이 하나도 없으면 ok:false와 오류를 단다", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ data: [] }), { status: 200, headers: { "content-type": "application/json" } }),
    );
    const payload = await loadTreasuryAuctions({ fetchImpl: fetchMock as unknown as typeof fetch });
    expect(payload.ok).toBe(false);
    expect(payload.available).toBe(false);
    expect(payload.auctions).toEqual([]);
    expect(payload.error).toBeTruthy();
  });

  it("요청 주소는 2년·5년·10년·30년 명목 국채만 최신순으로 받는다", () => {
    const url = treasuryAuctionsApiUrl();
    expect(url).toContain("sort=-auction_date");
    expect(url).toContain("security_type%3Ain%3A%28Note%2CBond%29");
    expect(url).toContain("floating_rate%3Aeq%3ANo");
    expect(url).toContain("inflation_index_security%3Aeq%3ANo");
  });
});
