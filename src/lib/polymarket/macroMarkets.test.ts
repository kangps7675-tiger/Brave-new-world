import { describe, expect, it } from "vitest";
import { ANNOUNCEMENT_CALENDAR, upcomingAnnouncements } from "@/lib/announcementCalendar";
import type { GammaEvent, GammaMarket } from "@/lib/polymarket/markets";
import {
  buildMacroCountdownRows,
  displayOutcomeLabel,
  isMacroMarketTitle,
  matchMacroMarket,
  toMacroEvents,
} from "@/lib/polymarket/macroMarkets";

/**
 * 매크로 일정 ↔ Polymarket 시장 짝짓기.
 *
 * 확률은 실제 Gamma 응답(2026-12-16 확인)에서 가져온 모양 그대로다. 날짜·제목·거래대금이
 * 맞지 않는 시장이 섞여도, 그날 그 발표에 붙는 시장 하나만 골라야 한다.
 */

function tokenId(seed: number): string {
  return String(seed).padStart(6, "0").padEnd(40, "7");
}

function gMarket(
  label: string,
  probability: number,
  seed: number,
  over: Partial<GammaMarket> = {},
): GammaMarket {
  return {
    id: `m-${seed}`,
    question: `Will ${label} happen?`,
    groupItemTitle: label,
    outcomes: JSON.stringify(["Yes", "No"]),
    outcomePrices: JSON.stringify([String(probability), String(1 - probability)]),
    clobTokenIds: JSON.stringify([tokenId(seed), tokenId(seed + 1000)]),
    active: true,
    closed: false,
    ...over,
  };
}

function gEvent(
  id: string,
  title: string,
  endDate: string,
  volume24hr: number,
  markets: GammaMarket[],
): GammaEvent {
  return { id, slug: `${id}-slug`, title, endDate, volume24hr, active: true, closed: false, markets };
}

const fedJanuary = gEvent("fed-jan", "Fed Decision in January?", "2027-01-28T04:59:00Z", 1_762_625, [
  gMarket("50+ bps decrease", 0.0075, 1),
  gMarket("25 bps decrease", 0.0045, 2),
  gMarket("No change", 0.195, 3),
  gMarket("25 bps increase", 0.775, 4),
  gMarket("50+ bps increase", 0.0155, 5),
  gMarket("닫힌 결과", 0.99, 6, { closed: true }),
]);

/** 같은 시기지만 제목에 달이 없고 거래도 적은 시장 — 1월 결정 시장으로 고르면 안 된다 */
const fedOctJan = gEvent("fed-oct-jan", "Fed decisions (Oct-Jan)", "2027-01-27T23:59:00Z", 7_364, [
  gMarket("No change", 0.3, 7),
  gMarket("25 bps increase", 0.7, 8),
]);

const fedApril = gEvent("fed-apr", "Fed Decision in April?", "2027-04-28T23:59:00Z", 4_337, [
  gMarket("No change", 0.6, 9),
  gMarket("25 bps decrease", 0.4, 10),
]);

const bojDecember = gEvent("boj-dec", "Bank of Japan Decision in December?", "2026-12-18T00:00:00Z", 143_372, [
  gMarket("50+ bps increase", 0.0025, 11),
  gMarket("25 bps increase", 0.9965, 12),
  gMarket("No change", 0.0035, 13),
]);

const ecbDecember = gEvent("ecb-dec", "ECB Interest Rates: December 2026", "2026-12-17T11:59:00Z", 78_371, [
  gMarket("25 bps increase", 0.9975, 14),
  gMarket("No change", 0.0045, 15),
]);

const pceCoreMom = gEvent("core-pce-mom-nov", "Core PCE MoM - November 2026", "2026-12-23T13:30:00Z", 2_154, [
  gMarket("≤0.0%", 0.0135, 16),
  gMarket("0.1%", 0.0475, 17),
  gMarket("0.2%", 0.6, 18),
  gMarket("0.3%", 0.24, 19),
]);

const pceHeadlineMom = gEvent("pce-mom-nov", "PCE MoM - November 2026", "2026-12-23T13:30:00Z", 127, [
  gMarket("≤0.0%", 0.505, 20),
  gMarket("0.1%", 0.38, 21),
  gMarket("0.2%", 0.12, 22),
]);

const usInflation = gEvent("dec-inflation-us", "December Inflation US - Annual", "2027-01-13T16:00:00Z", 4_003, [
  gMarket("3.2-3.4%", 0.42, 23),
  gMarket("3.5-3.7%", 0.31, 24),
]);

/** 미국 CPI와 같은 날 끝나지만 다른 나라 지표 — 제목만 보므로 걸리면 안 된다 */
const brazilInflation = gEvent("brazil-inflation", "Brazil Annual Inflation 2026", "2027-01-13T04:59:00Z", 2_306, [
  gMarket("4.7-5.0%", 0.64, 25),
  gMarket(">5.0%", 0.1, 26),
]);

const joblessRate = gEvent("dec-unemployment", "December Unemployment Rate", "2027-01-08T13:30:00Z", 0, [
  gMarket("3.9%", 0.22, 27),
  gMarket("4.0%", 0.4, 28),
  gMarket("4.1%", 0.255, 29),
]);

const jobsAdded = gEvent("jobs-added-dec", "How many jobs added in December?", "2027-01-09T13:30:00Z", 0, [
  gMarket("100k-150k", 0.4, 30),
  gMarket("150k-200k", 0.3, 31),
]);

const notMacro = gEvent("largest-co", "Largest Company end of December 2026?", "2027-01-01T04:59:00Z", 66_285, [
  gMarket("Company A", 0.5, 32),
]);

const gammaEvents = [
  fedJanuary,
  fedOctJan,
  fedApril,
  bojDecember,
  ecbDecember,
  pceCoreMom,
  pceHeadlineMom,
  usInflation,
  brazilInflation,
  joblessRate,
  jobsAdded,
  notMacro,
];

const markets = toMacroEvents(gammaEvents);

function calEvent(id: string) {
  const ev = ANNOUNCEMENT_CALENDAR.find((row) => row.id === id);
  if (!ev) throw new Error(`missing calendar event ${id}`);
  return ev;
}

describe("macroMarkets · toMacroEvents", () => {
  it("매크로 제목이 아닌 사건은 빼고, 결과는 확률 높은 순으로 세운다", () => {
    const titles = markets.map((m) => m.title);
    expect(titles).not.toContain("Largest Company end of December 2026?");
    const fed = markets.find((m) => m.id === "fed-jan");
    expect(fed).toBeDefined();
    expect(fed?.outcomes.map((o) => [o.label, o.probability])).toEqual([
      ["25 bps increase", 0.775],
      ["No change", 0.195],
      ["50+ bps increase", 0.0155],
      ["50+ bps decrease", 0.0075],
      ["25 bps decrease", 0.0045],
    ]);
    // 닫힌 결과(99%)는 대표로 서지 않는다
    expect(fed?.outcomes.some((o) => o.label === "닫힌 결과")).toBe(false);
    expect(fed?.url).toBe("https://polymarket.com/event/fed-jan-slug");
    expect(fed?.volume24h).toBe(1_762_625);
  });

  it("결과가 하나도 없거나 닫힌 사건은 통째로 빠진다", () => {
    const gone = toMacroEvents([
      gEvent("x", "Fed Decision in May?", "2027-05-05T00:00:00Z", 1, [gMarket("No change", 0.5, 40, { closed: true })]),
      gEvent("y", "ECB Interest Rates: May 2027", "2027-05-06T00:00:00Z", 1, []),
    ]);
    expect(gone).toEqual([]);
  });

  it("매크로 제목 판별 — 나라 이름만 붙은 CPI·영란은행은 매크로 제목이 아니다", () => {
    expect(isMacroMarketTitle("Fed Decision in January?")).toBe(true);
    expect(isMacroMarketTitle("Bank of Japan Decision in December?")).toBe(true);
    expect(isMacroMarketTitle("Core PCE MoM - November 2026")).toBe(true);
    expect(isMacroMarketTitle("December Inflation US - Annual")).toBe(true);
    expect(isMacroMarketTitle("US recession by end of 2027?")).toBe(true);
    expect(isMacroMarketTitle("Brazil Annual Inflation 2026")).toBe(false);
    expect(isMacroMarketTitle("Bank of England decision in December?")).toBe(false);
    expect(isMacroMarketTitle("OPEC dissolves in 2026?")).toBe(true);
  });
});

describe("macroMarkets · matchMacroMarket", () => {
  it("1월 FOMC는 «Fed Decision in January?»와 붙고, 대표 결과는 25bp 인상 77.5%", () => {
    const match = matchMacroMarket(calEvent("fomc-2027-01"), markets);
    expect(match?.event.id).toBe("fed-jan");
    expect(match?.outcome.label).toBe("25 bps increase");
    expect(match?.outcome.probability).toBe(0.775);
    expect(match?.outcome.tokenId).toBe(tokenId(4));
  });

  it("12월 ECB·BOJ는 그 달 결정 시장과 붙는다", () => {
    const ecb = matchMacroMarket(calEvent("ecb-2026-12"), markets);
    expect(ecb?.event.id).toBe("ecb-dec");
    expect(ecb?.outcome.probability).toBe(0.9975);
    const boj = matchMacroMarket(calEvent("boj-2026-12"), markets);
    expect(boj?.event.id).toBe("boj-dec");
    expect(boj?.outcome.label).toBe("25 bps increase");
    expect(boj?.outcome.probability).toBe(0.9965);
  });

  it("PCE는 같은 날 끝나는 시장 중 거래가 큰 «Core PCE MoM»을 대표로 고른다", () => {
    const match = matchMacroMarket(calEvent("pce-2026-12"), markets);
    expect(match?.event.id).toBe("core-pce-mom-nov");
    expect(match?.outcome.label).toBe("0.2%");
    expect(match?.outcome.probability).toBe(0.6);
  });

  it("미 CPI는 같은 날 브라질 인플레이션 시장이 아니라 미국 시장에만 붙는다", () => {
    const match = matchMacroMarket(calEvent("cpi-2027-01"), markets);
    expect(match?.event.id).toBe("dec-inflation-us");
  });

  it("미 고용은 같은 날 «Unemployment Rate» 시장을 고르고, 하루 늦는 «jobs added»에는 밀리지 않는다", () => {
    const match = matchMacroMarket(calEvent("nfp-2027-01"), markets);
    expect(match?.event.id).toBe("dec-unemployment");
    expect(match?.outcome.label).toBe("4.0%");
    expect(match?.outcome.probability).toBe(0.4);
  });

  it("맞는 시장이 없으면 null — OPEC+ 6월 일정과 4월 FOMC에는 붙을 시장이 없다", () => {
    expect(matchMacroMarket(calEvent("opec-2027-06"), markets)).toBeNull();
    expect(matchMacroMarket(calEvent("fomc-2027-04"), markets)?.event.id).toBe("fed-apr");
    // 4월 시장은 1월 일정과 90일 넘게 떨어져 있어 1월에 붙지 않는다
    const onlyApril = markets.filter((m) => m.id === "fed-apr");
    expect(matchMacroMarket(calEvent("fomc-2027-01"), onlyApril)).toBeNull();
  });
});

describe("macroMarkets · buildMacroCountdownRows", () => {
  it("2026-12-16 기준 세 일정에 시장을 붙이고, 실시간 호가가 있으면 그 값으로 덮는다", () => {
    const upcoming = upcomingAnnouncements(new Date("2026-12-16T04:00:00Z"), 3);
    const live = new Map([[tokenId(14), { price: 0.9123 }]]);
    const rows = buildMacroCountdownRows(upcoming, markets, live);
    expect(rows.map((r) => r.event.id)).toEqual(["ecb-2026-12", "boj-2026-12", "pce-2026-12"]);
    expect(rows.map((r) => r.match?.event.id ?? null)).toEqual(["ecb-dec", "boj-dec", "core-pce-mom-nov"]);
    expect(rows[0]?.liveProbability).toBeCloseTo(0.9123);
    expect(rows[1]?.liveProbability).toBeNull();
    expect(rows[2]?.match?.outcome.probability).toBe(0.6);
  });

  it("시장 목록이 비면 모든 줄이 match:null로 남는다", () => {
    const upcoming = upcomingAnnouncements(new Date("2026-12-16T04:00:00Z"), 3);
    const rows = buildMacroCountdownRows(upcoming, []);
    expect(rows.every((r) => r.match === null && r.liveProbability === null)).toBe(true);
  });
});

describe("macroMarkets · displayOutcomeLabel", () => {
  it("한국어에서는 중앙은행 결과를 짧은 말로 바꾸고, 모르는 이름은 그대로 둔다", () => {
    expect(displayOutcomeLabel("25 bps increase", "ko")).toBe("25bp 인상");
    expect(displayOutcomeLabel("50+ bps decrease", "ko")).toBe("50bp+ 인하");
    expect(displayOutcomeLabel("No change", "ko")).toBe("동결");
    expect(displayOutcomeLabel("0.2%", "ko")).toBe("0.2%");
  });

  it("영어에서는 Polymarket 원문 그대로 쓴다", () => {
    expect(displayOutcomeLabel("25 bps increase", "en")).toBe("25 bps increase");
    expect(displayOutcomeLabel("No change", "en")).toBe("No change");
  });
});
