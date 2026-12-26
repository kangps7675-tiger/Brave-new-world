import { describe, expect, it } from "vitest";
import {
  MARKET_FEAR_INSTRUMENTS,
  MARKET_FEAR_THRESHOLDS,
  detectMarketFearAxis,
  evaluateMarketFearAxis,
} from "./marketFearAxis";
import type { StockTickerItem } from "./stockTickers";

/**
 * 시장 공포 지표 독립 축(`market_fear`) — 순수 규칙.
 *  - ^VIX 전일 대비 +15% 이상 또는 절대 25 이상, ^OVX +20%, 원유 +4%, 금 +2.5%.
 *  - 자료가 없거나 값이 묵으면 0으로 꾸미지 않고 unavailable(null).
 *  - 투자 권유 표현(매수·매도·수혜주·추천 등)을 쓰지 않는다.
 */

function ticker(
  symbol: string,
  price: number | null,
  changePercent: number | null,
  over: Partial<StockTickerItem> = {},
): StockTickerItem {
  return { symbol, label: symbol, price, changePercent, sparkline: [], ...over };
}

/** 기준선 아래의 평온한 다섯 종목 */
function calmTickers(): StockTickerItem[] {
  return [
    ticker("^VIX", 14.8, 2.1, { asOf: "2026-12-25" }),
    ticker("^OVX", 38.2, -1.0, { asOf: "2026-12-25" }),
    ticker("CL=F", 71.2, 0.4, { asOf: "2026-12-25" }),
    ticker("BZ=F", 74.0, 0.1, { asOf: "2026-12-25" }),
    ticker("GC=F", 2651.0, 0.2, { asOf: "2026-12-24" }),
  ];
}

function withTicker(symbol: string, price: number | null, changePercent: number | null, over: Partial<StockTickerItem> = {}) {
  return calmTickers().map((item) =>
    item.symbol === symbol ? ticker(symbol, price, changePercent, { asOf: "2026-12-25", ...over }) : item,
  );
}

const BANNED = /매수|매도|수혜주|추천|buy|sell|recommend/i;

describe("evaluateMarketFearAxis — 문턱 판정", () => {
  it("자료가 없으면 unavailable 이고 detectMarketFearAxis 는 null 이다", () => {
    for (const empty of [null, undefined, [] as StockTickerItem[]]) {
      const result = evaluateMarketFearAxis(empty);
      expect(result.state).toBe("unavailable");
      expect(result.availableCount).toBe(0);
      expect(result.triggeredCount).toBe(0);
      expect(result.detailKo).toContain("자료 없음");
      expect(result.detailKo).toContain("판정하지 않았다");
      expect(detectMarketFearAxis(empty)).toBeNull();
    }
  });

  it("모두 기준 아래면 clear — 기준 초과 지표 없음", () => {
    const result = evaluateMarketFearAxis(calmTickers());
    expect(result.state).toBe("clear");
    expect(result.availableCount).toBe(5);
    expect(result.triggeredCount).toBe(0);
    expect(result.triggered).toEqual([]);
    expect(result.asOf).toBe("2026-12-25");
    expect(result.detailKo).toContain("기준 초과 지표 없음");
    expect(result.detailKo).toContain("^VIX +2.1% (14.80)");
    expect(result.detailKo).toContain("^VIX 전일 대비 +15% 또는 25 이상");
    expect(detectMarketFearAxis(calmTickers())?.state).toBe("clear");
  });

  it("^VIX 전일 대비 +15% 는 경계값에서 켜지고 +14.9% 는 꺼진다", () => {
    const at = evaluateMarketFearAxis(withTicker("^VIX", 20, 15));
    expect(at.state).toBe("active");
    expect(at.triggered.map((r) => r.id)).toEqual(["vix"]);
    expect(at.triggered[0]!.triggers).toEqual(["change_pct"]);
    expect(at.detailKo).toContain("전일 대비 +15% 이상");

    const below = evaluateMarketFearAxis(withTicker("^VIX", 20, 14.9));
    expect(below.state).toBe("clear");
    expect(below.triggeredCount).toBe(0);
  });

  it("^VIX 절대 수준 25 이상은 등락이 작아도 켜진다 (24.9 는 꺼짐)", () => {
    const level = evaluateMarketFearAxis(withTicker("^VIX", 25, 1.0));
    expect(level.state).toBe("active");
    expect(level.triggered[0]!.triggers).toEqual(["absolute_level"]);
    expect(level.detailKo).toContain("절대 25 이상");

    const below = evaluateMarketFearAxis(withTicker("^VIX", 24.9, 1.0));
    expect(below.state).toBe("clear");

    const both = evaluateMarketFearAxis(withTicker("^VIX", 31.4, 16.2));
    expect(both.triggered[0]!.triggers).toEqual(["change_pct", "absolute_level"]);
    expect(both.detailKo).toContain("^VIX +16.2% (31.40)");
  });

  it("^OVX +20%, 원유 +4%, 금 +2.5% 문턱이 각각 켜진다", () => {
    const ovx = evaluateMarketFearAxis(withTicker("^OVX", 38.2, 20));
    expect(ovx.state).toBe("active");
    expect(ovx.triggered.map((r) => r.id)).toEqual(["ovx"]);

    const wti = evaluateMarketFearAxis(withTicker("CL=F", 71.2, 4));
    expect(wti.state).toBe("active");
    expect(wti.triggered.map((r) => r.id)).toEqual(["wti"]);

    const brent = evaluateMarketFearAxis(withTicker("BZ=F", 74, 4.1));
    expect(brent.state).toBe("active");
    expect(brent.triggered.map((r) => r.id)).toEqual(["brent"]);

    const gold = evaluateMarketFearAxis(withTicker("GC=F", 2651, 2.5));
    expect(gold.state).toBe("active");
    expect(gold.triggered.map((r) => r.id)).toEqual(["gold"]);
    expect(gold.triggered[0]!.triggers).toEqual(["change_pct"]);
  });

  it("문턱 바로 아래와 하락(-)은 시장 공포 급등으로 세지 않는다", () => {
    expect(evaluateMarketFearAxis(withTicker("^OVX", 38.2, 19.9)).state).toBe("clear");
    expect(evaluateMarketFearAxis(withTicker("CL=F", 71.2, 3.9)).state).toBe("clear");
    expect(evaluateMarketFearAxis(withTicker("BZ=F", 74, 3.9)).state).toBe("clear");
    expect(evaluateMarketFearAxis(withTicker("GC=F", 2651, 2.4)).state).toBe("clear");
    // -4.5% 급락은 급등 문턱(+, 상승)이 아니다
    const fell = evaluateMarketFearAxis(withTicker("CL=F", 71.2, -4.5));
    expect(fell.state).toBe("clear");
    expect(fell.triggeredCount).toBe(0);
  });

  it("묵은 값(stale)은 등락률·절대 수준 모두 판정에서 뺀다", () => {
    const staleVix = withTicker("^VIX", 30, 16.2, { stale: true });
    const result = evaluateMarketFearAxis(staleVix);
    expect(result.state).toBe("clear");
    const vix = result.readings.find((r) => r.id === "vix")!;
    expect(vix.stale).toBe(true);
    expect(vix.available).toBe(false);
    expect(vix.changePercent).toBeNull();
    expect(vix.triggered).toBe(false);
    expect(result.availableCount).toBe(4);
    expect(result.detailKo).toContain("^VIX 묵음");

    // 전부 묵으면 판정 자체를 하지 않는다
    const allStale = calmTickers().map((item) => ({ ...item, stale: true, changePercent: null }));
    expect(evaluateMarketFearAxis(allStale).state).toBe("unavailable");
  });

  it("일부 종목이 빠져도 남은 종목으로 판정하고 빠진 종목은 값 없음으로 적는다", () => {
    const result = evaluateMarketFearAxis([
      ticker("^OVX", 38.2, 25),
      ticker("CL=F", 71.2, 0.4),
      ticker("GC=F", 2651, 0.2),
      ticker("BZ=F", null, null),
    ]);
    expect(result.state).toBe("active");
    expect(result.triggered.map((r) => r.id)).toEqual(["ovx"]);
    expect(result.availableCount).toBe(3);
    expect(result.readings.find((r) => r.id === "vix")!.available).toBe(false);
    expect(result.detailKo).toContain("^OVX +25.0% (38.20)");
  });

  it("문턱값 옵션을 바꾸면 기준이 바뀐다", () => {
    const result = evaluateMarketFearAxis(withTicker("GC=F", 2651, 1.5), {
      thresholds: { goldChangePct: 1 },
    });
    expect(result.state).toBe("active");
    expect(result.triggered.map((r) => r.id)).toEqual(["gold"]);
    expect(result.thresholds.goldChangePct).toBe(1);
    expect(result.thresholds.vixChangePct).toBe(MARKET_FEAR_THRESHOLDS.vixChangePct);
    const fallback = evaluateMarketFearAxis(calmTickers(), {
      thresholds: { vixChangePct: Number.NaN, oilChangePct: -1 },
    });
    expect(fallback.thresholds.vixChangePct).toBe(15);
    expect(fallback.thresholds.oilChangePct).toBe(4);
  });

  it("기준만 넘으면 활성이고 다른 값이 없어도 판정한다 — 관측 종목 라벨과 asOf 를 싣는다", () => {
    const result = evaluateMarketFearAxis([ticker("^VIX", 26.5, 3.0, { asOf: "2026-12-25" })]);
    expect(result.state).toBe("active");
    expect(result.availableCount).toBe(1);
    expect(result.totalCount).toBe(MARKET_FEAR_INSTRUMENTS.length);
    expect(result.asOf).toBe("2026-12-25");
    const vix = result.readings.find((r) => r.id === "vix")!;
    expect(vix.labelKo).toBe("VIX 공포지수");
    expect(vix.labelEn).toBe("VIX Fear Index");
    expect(vix.absoluteThreshold).toBe(25);
    expect(vix.changeThresholdPct).toBe(15);
    expect(result.detailEn).toContain("level 25 or higher");
  });

  it("잘못된 기준일(asOf)은 무시하고 유효한 기준일만 남긴다", () => {
    const result = evaluateMarketFearAxis([
      ticker("^VIX", 14.8, 2.1, { asOf: "not-a-date" }),
      ticker("^OVX", 38.2, -1, { asOf: "2026-12-24" }),
    ]);
    expect(result.asOf).toBe("2026-12-24");
    expect(result.readings.find((r) => r.id === "vix")!.asOf).toBeNull();
  });
});

describe("투자 권유 표현 금지", () => {
  it("모든 상태의 문구에 매수·매도·수혜주·추천 같은 표현이 없고 관측 사실만 적는다", () => {
    const cases = [
      evaluateMarketFearAxis(null),
      evaluateMarketFearAxis(calmTickers()),
      evaluateMarketFearAxis(withTicker("^VIX", 31.4, 16.2)),
      evaluateMarketFearAxis(withTicker("GC=F", 2651, 5)),
    ];
    for (const result of cases) {
      const text = [result.detailKo, result.detailEn, result.note.ko, result.note.en].join("\n");
      expect(text).not.toMatch(BANNED);
    }
    const active = evaluateMarketFearAxis(withTicker("^VIX", 31.4, 16.2));
    expect(active.detailKo).toContain("시장 가격 급변 관측");
    expect(active.detailEn).toContain("Market price spike observed");
    expect(active.note.ko).toContain("투자 권유나 방향 예측이 아니다");
  });
});
