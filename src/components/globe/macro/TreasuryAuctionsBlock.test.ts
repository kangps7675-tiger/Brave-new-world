import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  formatAuctionYield,
  formatBidToCover,
  formatBidToCoverChange,
  formatSharePct,
  TreasuryAuctionsBlock,
} from "@/components/globe/macro/TreasuryAuctionsBlock";
import {
  TREASURY_AUCTIONS_SOURCE_URL,
  type TreasuryAuction,
  type TreasuryAuctionsPayload,
} from "@/lib/treasuryAuctions";

/** React SSR은 이웃한 텍스트 노드 사이에 <!-- --> 를 넣는다 — 문구를 찾을 땐 걷어 낸다 */
function text(html: string): string {
  return html.replace(/<!-- -->/g, "");
}

function auction(over: Partial<TreasuryAuction> & { termId: TreasuryAuction["termId"] }): TreasuryAuction {
  return {
    securityType: "Note",
    securityTermRaw: "2-Year",
    auctionDate: "2026-09-22",
    issueDate: "2026-09-30",
    cusip: "91282CRP8",
    reopening: false,
    highYieldPct: 4.787,
    bidToCover: 2.63,
    offeringBn: 69,
    totalAcceptedBn: 79.4,
    indirectPct: 49.3,
    directPct: 24.7,
    dealerPct: 11.2,
    tailBps: null,
    weakDemand: false,
    weakReasons: [],
    previousAuctionDate: "2026-08-25",
    previousBidToCover: 2.6,
    bidToCoverChange: 0.03,
    sourceUrl: TREASURY_AUCTIONS_SOURCE_URL,
    ...over,
  };
}

const PAYLOAD: TreasuryAuctionsPayload = {
  ok: true,
  available: true,
  fetchedAt: "2026-12-19T03:30:00.000Z",
  auctions: [
    auction({ termId: "2Y" }),
    auction({
      termId: "5Y",
      auctionDate: "2026-09-23",
      highYieldPct: 5.033,
      bidToCover: 2.21,
      indirectPct: 47,
      dealerPct: 13.6,
      weakDemand: true,
      weakReasons: ["bid-to-cover"],
      previousAuctionDate: "2026-08-26",
      previousBidToCover: 2.37,
      bidToCoverChange: -0.16,
    }),
    auction({
      termId: "10Y",
      auctionDate: "2026-10-07",
      securityTermRaw: "9-Year 10-Month",
      reopening: true,
      highYieldPct: 5.3,
      bidToCover: 2.77,
      indirectPct: 77.8,
      dealerPct: 2.5,
      previousAuctionDate: "2026-09-09",
      previousBidToCover: 2.71,
      bidToCoverChange: 0.06,
    }),
    auction({
      termId: "30Y",
      securityType: "Bond",
      auctionDate: "2026-10-08",
      securityTermRaw: "29-Year 10-Month",
      reopening: true,
      highYieldPct: 5.618,
      bidToCover: 2.54,
      indirectPct: 70.4,
      dealerPct: 6.6,
      previousAuctionDate: "2026-09-10",
      previousBidToCover: 2.61,
      bidToCoverChange: -0.07,
    }),
  ],
  missingTerms: [],
  weakCount: 1,
  thresholds: { weakBidToCover: 2.35, weakTailBps: 1.5 },
  notes: [],
};

function render(auctions: TreasuryAuctionsPayload | null, lang: "ko" | "en" = "ko"): string {
  return text(renderToStaticMarkup(createElement(TreasuryAuctionsBlock, { lang, auctions })));
}

describe("숫자 표기", () => {
  it("응찰배율·수익률·변화·비중을 약속한 꼴로 적는다", () => {
    expect(formatBidToCover(2.63)).toBe("2.63x");
    expect(formatAuctionYield(5.618)).toBe("5.618%");
    expect(formatAuctionYield(4.787)).toBe("4.787%");
    expect(formatBidToCoverChange(0.03)).toBe("+0.03");
    expect(formatBidToCoverChange(-0.16)).toBe("−0.16");
    expect(formatBidToCoverChange(0)).toBe("0.00");
    expect(formatSharePct(49.3)).toBe("49.3%");
    expect(formatSharePct(null)).toBe("—");
  });
});

describe("TreasuryAuctionsBlock (달러 유동성 몸통 안 미 국채 입찰)", () => {
  it("만기별 응찰배율·고수익률·낙찰 비중·직전 대비를 그린다", () => {
    const html = render(PAYLOAD);
    expect(html).toContain("data-treasury-block");
    expect(html).toContain("미 국채 입찰 · 최근");
    expect(html).toContain("2Y · 5Y · 10Y · 30Y");

    for (const term of ["2Y", "5Y", "10Y", "30Y"]) {
      expect(html).toContain(`data-treasury-auction="${term}"`);
    }

    const y2 = html.split('data-treasury-auction="2Y"')[1]!.split("</li>")[0]!;
    expect(y2).toContain("B/C 2.63x");
    expect(y2).toContain("4.787%");
    expect(y2).toContain("간접 49.3%");
    expect(y2).toContain("딜러 11.2%");
    expect(y2).toContain("직전 2.60x (+0.03)");
    expect(y2).toContain("2026-09-22");
    expect(y2).toContain('data-treasury-weak="0"');
    expect(y2).not.toContain("약세");

    const y10 = html.split('data-treasury-auction="10Y"')[1]!.split("</li>")[0]!;
    expect(y10).toContain("B/C 2.77x");
    expect(y10).toContain("재발행");
    expect(y10).toContain("5.300%");
    expect(y10).toContain("직전 2.71x (+0.06)");
  });

  it("응찰배율이 2.35 미만인 5년 입찰에 약세 딱지를 단다", () => {
    const html = render(PAYLOAD);
    const y5 = html.split('data-treasury-auction="5Y"')[1]!.split("</li>")[0]!;
    expect(y5).toContain('data-treasury-weak="1"');
    expect(y5).toContain("B/C 2.21x");
    expect(y5).toContain("약세");
    expect(y5).toContain("응찰배율 약세");
    expect(y5).toContain("직전 2.37x (−0.16)");
    expect(html).toContain("data-treasury-weak-badge");
  });

  it("꼬리를 만들지 않는다는 사실과 약세 기준을 각주에 적고 원문을 건다", () => {
    const html = render(PAYLOAD);
    expect(html).toContain("응찰배율 2.35x 미만");
    expect(html).toContain("꼬리 1.5bp 초과");
    expect(html).toContain("when-issued 수익률이 필요하지만 재무부 Fiscal Data에 없어 비워 둡니다");
    expect(html).toContain(`href="${TREASURY_AUCTIONS_SOURCE_URL}"`);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("원문");
  });

  it("영어 화면에는 영어 문구를 쓴다", () => {
    const html = render(PAYLOAD, "en");
    expect(html).toContain("US Treasury auctions · latest");
    expect(html).toContain("B/C 2.63x");
    expect(html).toContain("indirect 49.3%");
    expect(html).toContain("dealers 11.2%");
    expect(html).toContain("prior 2.60x (+0.03)");
    expect(html).toContain("Weak");
    expect(html).toContain("Low bid-to-cover");
    expect(html).toContain("reopening");
    expect(html).toContain("when-issued yield");
    expect(html).not.toContain("미 국채 입찰");
  });

  it("자료를 못 받으면 값을 지어내지 않고 비워 둔다", () => {
    const missing = render(null);
    expect(missing).toContain("data-treasury-missing");
    expect(missing).toContain("미 국채 입찰 자료를 받지 못했습니다 — 비워 둡니다.");
    expect(missing).not.toContain("data-treasury-auction");

    const failed = render({ ...PAYLOAD, ok: false, available: false, auctions: [], weakCount: 0 });
    expect(failed).toContain("data-treasury-missing");
    expect(failed).not.toContain("B/C");
  });

  it("직전 입찰이 없으면 없다고 적는다", () => {
    const html = render({
      ...PAYLOAD,
      auctions: [
        auction({
          termId: "2Y",
          previousAuctionDate: null,
          previousBidToCover: null,
          bidToCoverChange: null,
        }),
      ],
      weakCount: 0,
    });
    expect(html).toContain("직전 입찰 없음");
  });
});
