import { describe, expect, it } from "vitest";
import {
  allowsPredictionSurge,
  assessPredictionLiquidity,
  formatLiquidityUsd,
  isPredictionLiquidityUnverified,
  isThinPredictionMarket,
  kalshiSpreadCents,
  predictionLiquidityNotice,
  surgeWatchPrices,
  THIN_LIQUIDITY_MIN_USD,
  THIN_VOLUME_24H_MIN_USD,
} from "@/lib/predictionMarketLiquidity";

/**
 * 예측시장 유동성 필터 — 얇은 호가에서 튀는 확률 급등락은 허수라 Flash·급변 트리거에서 빼고,
 * 목록에서는 「유동성 얇음」 배지와 24h 거래대금·유동성(·스프레드)을 붙인다.
 */
describe("유동성 평가 — 기준값", () => {
  it("기준은 24h 거래대금 $2,000·유동성 $1,000이다", () => {
    expect(THIN_VOLUME_24H_MIN_USD).toBe(2_000);
    expect(THIN_LIQUIDITY_MIN_USD).toBe(1_000);
  });

  it("둘 다 기준 이상이면 충분(ok)하고 급변 트리거에 쓸 수 있다", () => {
    const a = assessPredictionLiquidity({ volume24h: 100_000, liquidity: 50_000 });
    expect(a.state).toBe("ok");
    expect(a.alertEligible).toBe(true);
    expect(isThinPredictionMarket({ volume24h: 100_000, liquidity: 50_000 })).toBe(false);
    expect(allowsPredictionSurge({ volume24h: 100_000, liquidity: 50_000 })).toBe(true);
  });

  it("경계값 — 거래대금 2,000·유동성 1,000은 ok, 그 아래는 thin이다", () => {
    expect(assessPredictionLiquidity({ volume24h: 2_000, liquidity: 1_000 }).state).toBe("ok");
    expect(assessPredictionLiquidity({ volume24h: 1_999, liquidity: 1_000 }).state).toBe("thin");
    expect(assessPredictionLiquidity({ volume24h: 2_000, liquidity: 999 }).state).toBe("thin");
    expect(assessPredictionLiquidity({ volume24h: 1_999, liquidity: 1_000 }).thinReasons).toEqual(["volume24h"]);
    expect(assessPredictionLiquidity({ volume24h: 50_000, liquidity: 999 }).thinReasons).toEqual(["liquidity"]);
  });

  it("얇은 마켓은 급변 트리거에서 빠진다 — ±15%p 급등락이 허수", () => {
    const thin = { volume24h: 5_000, liquidity: 500 };
    expect(assessPredictionLiquidity(thin).state).toBe("thin");
    expect(allowsPredictionSurge(thin)).toBe(false);
    // 한쪽만 얇아도 뺀다
    expect(allowsPredictionSurge({ volume24h: 500_000, liquidity: 200 })).toBe(false);
    expect(allowsPredictionSurge({ volume24h: 300, liquidity: 50_000 })).toBe(false);
  });

  it("거래대금·유동성 값이 둘 다 없으면 얇다고 하지 않고 확인 불가로 가른다", () => {
    const unknown = assessPredictionLiquidity({ volume24h: null, liquidity: null });
    expect(unknown.state).toBe("unverified");
    expect(unknown.alertEligible).toBe(false);
    expect(isPredictionLiquidityUnverified({ volume24h: null, liquidity: null })).toBe(true);
    expect(isThinPredictionMarket({ volume24h: null, liquidity: null })).toBe(false);
    expect(allowsPredictionSurge({})).toBe(false);
  });

  it("한쪽 값이라도 있으면 확인 불가가 아니다 — Kalshi는 유동성 칸이 없고 거래대금만 있다", () => {
    expect(assessPredictionLiquidity({ volume24h: 50_000, liquidity: null }).state).toBe("ok");
    expect(assessPredictionLiquidity({ volume24h: 1_000, liquidity: null }).state).toBe("thin");
  });
});

describe("급등 감시 가격 거르기 — surgeWatchPrices", () => {
  const market = (volume24h: number | null, liquidity: number | null) => ({ volume24h, liquidity });

  it("유동성이 충분한 마켓의 신선한 값만 감시에 넣는다", () => {
    const prices = new Map<string, { price: number; stale?: boolean }>([
      ["tok-ok", { price: 0.4 }],
      ["tok-thin", { price: 0.2 }],
      ["tok-thin-by-liq", { price: 0.3 }],
      ["tok-unknown", { price: 0.5 }],
      ["tok-stale", { price: 0.6, stale: true }],
      ["tok-no-market", { price: 0.7 }],
    ]);
    const byToken = new Map([
      ["tok-ok", market(100_000, 50_000)],
      ["tok-thin", market(500, 5_000)],
      ["tok-thin-by-liq", market(50_000, 500)],
      ["tok-unknown", market(null, null)],
      ["tok-stale", market(100_000, 50_000)],
    ]);
    const out = surgeWatchPrices(prices, byToken);
    expect(Array.from(out.keys())).toEqual(["tok-ok"]);
    expect(out.get("tok-ok")).toBe(0.4);
  });

  it("모든 값이 걸러지면 빈 지도 — 급변을 세지 않는다", () => {
    const out = surgeWatchPrices(
      new Map([["tok-thin", { price: 0.2 }]]),
      new Map([["tok-thin", market(100, 100)]]),
    );
    expect(out.size).toBe(0);
  });
});

describe("경고 문구 — 유동성 얇음 배지와 거래대금·스프레드", () => {
  it("얇은 마켓에 한국어·영어 배지와 24h 거래대금·유동성을 붙인다", () => {
    const ko = predictionLiquidityNotice({ volume24h: 1_200, liquidity: 800 }, "ko");
    expect(ko.state).toBe("thin");
    expect(ko.badge).toBe("유동성 얇음");
    expect(ko.detail).toBe("24h $1.2k · 유동성 $800");
    expect(ko.title).toContain("급변 알림에서 뺍니다");

    const en = predictionLiquidityNotice({ volume24h: 1_200, liquidity: 800 }, "en");
    expect(en.badge).toBe("Thin liquidity");
    expect(en.detail).toBe("24h $1.2k · liq $800");
  });

  it("Kalshi 스프레드(센트)를 있으면 함께 적는다", () => {
    const notice = predictionLiquidityNotice({ volume24h: 900, liquidity: null }, "ko", { spreadCents: 12 });
    expect(notice.badge).toBe("유동성 얇음");
    expect(notice.detail).toBe("24h $900 · 유동성 — · 스프레드 12¢");
  });

  it("값이 없으면 얇다고 하지 않고 확인 불가로 적는다", () => {
    const notice = predictionLiquidityNotice({ volume24h: null, liquidity: null }, "ko");
    expect(notice.state).toBe("unverified");
    expect(notice.badge).toBeNull();
    expect(notice.detail).toBe("거래대금·유동성 미확인");
  });

  it("충분한 마켓은 배지가 없고, 상세용 거래대금·유동성 줄만 남는다", () => {
    const ok = predictionLiquidityNotice({ volume24h: 150_000, liquidity: 30_000 }, "ko");
    expect(ok.state).toBe("ok");
    expect(ok.badge).toBeNull();
    expect(ok.detail).toBe("24h $150k · 유동성 $30k");
  });

  it("달러를 짧게 적는다", () => {
    expect(formatLiquidityUsd(800)).toBe("$800");
    expect(formatLiquidityUsd(1_200)).toBe("$1.2k");
    expect(formatLiquidityUsd(15_000)).toBe("$15k");
    expect(formatLiquidityUsd(1_100_000)).toBe("$1.1M");
    expect(formatLiquidityUsd(null)).toBe("—");
  });

  it("Kalshi 스프레드 — 호가가 둘 다 있고 ask가 bid 이상일 때만 센트로 적는다", () => {
    expect(kalshiSpreadCents({ yesBid: 0.42, yesAsk: 0.49 })).toBe(7);
    expect(kalshiSpreadCents({ yesBid: null, yesAsk: 0.49 })).toBeNull();
    expect(kalshiSpreadCents({ yesBid: 0.55, yesAsk: 0.49 })).toBeNull();
  });
});
