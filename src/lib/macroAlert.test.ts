import { beforeEach, describe, expect, it } from "vitest";
import { checkMacroBanners } from "@/components/globe/polymarket/MacroBannerWatcher";
import {
  getFlashAlertState,
  pushFlashAlert,
  resetFlashAlert,
} from "@/lib/flashAlert";
import {
  isMacroBannerImminent,
  MACRO_SPIKE_THRESHOLD,
  rememberMacroPrices,
  selectMacroBannerCandidates,
} from "@/lib/macroAlert";
import type { MacroMarketEvent } from "@/lib/polymarket/macroMarkets";

/**
 * 매크로 위쪽 배너 — D-0·D-1 임박이나 연결된 시장 급변일 때만 선다.
 * D-2 이상은 시장이 붙어 있어도 배너를 띄우지 않는다(수신함의 그래프가 맡는다).
 */

function market(over: Partial<MacroMarketEvent> & {
  id: string;
  title: string;
  endDate: string;
  label: string;
  probability: number;
  tokenId: string;
}): MacroMarketEvent {
  return {
    slug: over.id,
    url: `https://polymarket.com/event/${over.id}`,
    volume24h: 1000,
    outcomes: [
      {
        label: over.label,
        probability: over.probability,
        tokenId: over.tokenId,
        question: `Will ${over.label} happen?`,
      },
    ],
    ...over,
  };
}

const ecb = market({
  id: "ecb-dec",
  title: "ECB Interest Rates: December 2026",
  endDate: "2026-12-17T11:59:00Z",
  label: "25 bps increase",
  probability: 0.9975,
  tokenId: "tok-ecb",
});
const boj = market({
  id: "boj-dec",
  title: "Bank of Japan Decision in December?",
  endDate: "2026-12-18T00:00:00Z",
  label: "25 bps increase",
  probability: 0.9965,
  tokenId: "tok-boj",
});
const pce = market({
  id: "core-pce",
  title: "Core PCE MoM - November 2026",
  endDate: "2026-12-23T13:30:00Z",
  label: "0.2%",
  probability: 0.6,
  tokenId: "tok-pce",
});
const fedJan = market({
  id: "fed-jan",
  title: "Fed Decision in January?",
  endDate: "2027-01-28T04:59:00Z",
  label: "25 bps increase",
  probability: 0.775,
  tokenId: "tok-fed",
});

const allMarkets = [ecb, boj, pce, fedJan];

describe("매크로 배너 임박 기준", () => {
  it("D-0과 D-1만 임박이다 — D-2부터는 아니다", () => {
    expect(isMacroBannerImminent(0)).toBe(true);
    expect(isMacroBannerImminent(1)).toBe(true);
    expect(isMacroBannerImminent(2)).toBe(false);
    expect(isMacroBannerImminent(34)).toBe(false);
    expect(isMacroBannerImminent(-1)).toBe(false);
    expect(isMacroBannerImminent(Number.NaN)).toBe(false);
  });

  it("2026-12-16(ECB D-1·BOJ D-2·PCE D-7)에는 ECB 한 줄만 배너 후보로 선다", () => {
    const rows = selectMacroBannerCandidates({
      now: new Date("2026-12-16T04:00:00Z"),
      lang: "ko",
      markets: allMarkets,
    });
    expect(rows.map((c) => [c.row.event.id, c.trigger])).toEqual([["ecb-2026-12", "imminent"]]);
    expect(rows[0]?.title).toBe("내일 ECB 금리 발표 · D-1");
    expect(rows[0]?.market).toEqual({
      question: "ECB 금리 · 25bp 인상",
      probability: 0.9975,
      change: null,
      url: "https://polymarket.com/event/ecb-dec",
    });
  });

  it("D-1인 날에는 오늘(D-0) 일정과 내일(D-1) 일정이 나란히 선다", () => {
    const rows = selectMacroBannerCandidates({
      now: new Date("2026-12-17T00:00:00Z"),
      lang: "ko",
      markets: allMarkets,
    });
    expect(rows.map((c) => [c.row.event.id, c.row.event.daysUntil, c.title])).toEqual([
      ["ecb-2026-12", 0, "오늘 ECB 금리 발표"],
      ["boj-2026-12", 1, "내일 BOJ 금리 발표 · D-1"],
    ]);
  });

  it("D-1인 다음 날(12-18)에는 BOJ만 D-0으로 선다 — 지난 ECB는 빠진다", () => {
    const rows = selectMacroBannerCandidates({
      now: new Date("2026-12-18T00:00:00Z"),
      lang: "ko",
      markets: allMarkets,
    });
    expect(rows.map((c) => [c.row.event.id, c.row.event.daysUntil, c.title])).toEqual([
      ["boj-2026-12", 0, "오늘 BOJ 금리 발표"],
    ]);
  });

  it("D-2 이상 남은 일정은 시장이 붙어 있어도 배너를 띄우지 않는다", () => {
    // 12-10: 다음 일정은 ECB(12-17, D-7)·BOJ(12-18, D-8)·PCE(12-23, D-13)
    const rows = selectMacroBannerCandidates({
      now: new Date("2026-12-10T00:00:00Z"),
      lang: "ko",
      markets: allMarkets,
    });
    expect(rows).toEqual([]);
  });

  it("D-2 이상이라도 연결된 시장이 5%p 넘게 움직이면 급변 배너 후보가 된다", () => {
    // 12-16 기준 BOJ는 D-2 — 직전 0.90에서 0.9965로 뛰었다
    const previous = new Map<string, number>([["tok-boj", 0.9]]);
    const rows = selectMacroBannerCandidates({
      now: new Date("2026-12-16T04:00:00Z"),
      lang: "ko",
      markets: allMarkets,
      previousPrices: previous,
    });
    const bojRow = rows.find((c) => c.row.event.id === "boj-2026-12");
    expect(bojRow?.trigger).toBe("spike");
    expect(bojRow?.title).toBe("BOJ 금리 예측 시장 급등");
    expect(bojRow?.move).toBeCloseTo(0.0965);
    expect(bojRow?.market?.change).toBeCloseTo(0.0965);
    // ECB는 그대로(변동 없음)라 임박 배너로 남는다
    expect(rows.find((c) => c.row.event.id === "ecb-2026-12")?.trigger).toBe("imminent");
  });

  it("급변 폭이 기준에 못 미치면 급변으로 보지 않는다", () => {
    expect(MACRO_SPIKE_THRESHOLD).toBe(0.05);
    const previous = new Map<string, number>([["tok-boj", 0.97]]); // +2.65%p
    const rows = selectMacroBannerCandidates({
      now: new Date("2026-12-16T04:00:00Z"),
      lang: "ko",
      markets: allMarkets,
      previousPrices: previous,
    });
    expect(rows.some((c) => c.row.event.id === "boj-2026-12")).toBe(false);
  });

  it("이미 띄운 배너는 shown에 든 키를 다시 내지 않는다", () => {
    const shown = new Set<string>(["imminent:ecb-2026-12"]);
    const rows = selectMacroBannerCandidates({
      now: new Date("2026-12-16T04:00:00Z"),
      lang: "ko",
      markets: allMarkets,
      shown,
    });
    expect(rows).toEqual([]);
  });

  it("영어 화면에서는 제목·시장 줄 모두 영어다", () => {
    const rows = selectMacroBannerCandidates({
      now: new Date("2026-12-16T04:00:00Z"),
      lang: "en",
      markets: allMarkets,
    });
    expect(rows[0]?.title).toBe("ECB rate tomorrow · D-1");
    expect(rows[0]?.market?.question).toBe("ECB rate · 25 bps increase");
    expect(rows[0]?.title).not.toMatch(/[가-힣]/);
    expect(rows[0]?.market?.question).not.toMatch(/[가-힣]/);
  });
});

describe("checkMacroBanners · 위쪽 배너 배출", () => {
  beforeEach(() => {
    resetFlashAlert();
  });

  it("첫 훑기에는 D-1 ECB 배너만 세우고, 같은 훑기를 다시 해도 두 번 세우지 않는다", () => {
    const previous = new Map<string, number>();
    const shown = new Set<string>();
    const pushed: Array<{ kind: string; title: string; trigger: string | null }> = [];
    const fakePush = ((input: Parameters<typeof pushFlashAlert>[0]) => {
      pushed.push({ kind: input.kind, title: input.title, trigger: input.macro?.trigger ?? null });
      return pushFlashAlert(input, 1_000);
    }) as typeof pushFlashAlert;

    const at = new Date("2026-12-16T04:00:00Z");
    const first = checkMacroBanners({ now: at, lang: "ko", markets: allMarkets, previousPrices: previous, shown, push: fakePush });
    expect(first).toBe(1);
    expect(pushed).toEqual([{ kind: "breaking", title: "내일 ECB 금리 발표 · D-1", trigger: "imminent" }]);
    // 배너가 매크로 자료 한 벌을 들고 선다 — 누르면 이 row로 양피지 리포트가 열린다
    const banner = getFlashAlertState().banner;
    expect(banner?.macro?.trigger).toBe("imminent");
    expect(banner?.macro?.row.event.id).toBe("ecb-2026-12");
    expect(banner?.macro?.row.match?.event.id).toBe("ecb-dec");
    expect(banner?.lat).toBeNull();
    // 임박 배너는 움직임이 없으니 스파크라인을 지어내지 않는다
    expect(banner?.sparkline).toBeNull();
    // 다음 비교를 기준 확률을 적어 둔다
    expect(previous.get("tok-ecb")).toBe(0.9975);
    expect(previous.get("tok-boj")).toBe(0.9965);

    const second = checkMacroBanners({ now: at, lang: "ko", markets: allMarkets, previousPrices: previous, shown, push: fakePush });
    expect(second).toBe(0);
    expect(pushed).toHaveLength(1);
  });

  it("다음 훑기에서 BOJ 시장이 뛰면 D-2여도 급변 배너가 선다", () => {
    const previous = new Map<string, number>();
    const shown = new Set<string>();
    const at = new Date("2026-12-16T04:00:00Z");
    checkMacroBanners({ now: at, lang: "ko", markets: allMarkets, previousPrices: previous, shown, push: pushFlashAlert });
    resetFlashAlert();

    const jumped = allMarkets.map((m) =>
      m.id === "boj-dec"
        ? { ...m, outcomes: [{ ...m.outcomes[0]!, probability: 0.9 }] }
        : m,
    );
    const count = checkMacroBanners({
      now: at,
      lang: "ko",
      markets: jumped,
      previousPrices: previous,
      shown,
      push: pushFlashAlert,
    });
    expect(count).toBe(1);
    const banner = getFlashAlertState().banner;
    expect(banner?.title).toBe("BOJ 금리 예측 시장 급락");
    expect(banner?.macro?.trigger).toBe("spike");
    expect(banner?.macro?.row.event.id).toBe("boj-2026-12");
    expect(banner?.market?.change).toBeCloseTo(0.9 - 0.9965);
    // 직전에 받아 둔 확률과 지금 확률, 실제 두 점만 그래프에 쓴다
    expect(banner?.sparkline).toEqual([0.9965, 0.9]);
  });

  it("rememberMacroPrices는 붙은 시장의 대표 토큰 확률만 적는다", () => {
    const prices = new Map<string, number>();
    rememberMacroPrices(prices, allMarkets, new Date("2026-12-16T04:00:00Z"));
    expect(prices.get("tok-ecb")).toBe(0.9975);
    expect(prices.get("tok-boj")).toBe(0.9965);
    expect(prices.get("tok-pce")).toBe(0.6);
  });
});
