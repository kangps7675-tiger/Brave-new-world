import { describe, expect, it } from "vitest";
import {
  CARD_REFERENCE_MAX,
  REFERENCE_INDICATOR_CAVEAT,
  formatReferenceChange,
  referenceChangeTone,
  referenceIndicatorsForFlash,
  tickerChangeMap,
} from "@/lib/liveDesk/cardReferenceIndicators";

describe("속보 카드 연관 참고 지표", () => {
  it("트레이더 선행 트리거·회색지대·국책투자 판별의 심볼을 먼저 쓴다", () => {
    expect(
      referenceIndicatorsForFlash({
        traderTrigger: { kind: "shipping_reroute_halt" },
        title: "Maersk halts Red Sea transits",
      }).symbols,
    ).toEqual(expect.arrayContaining(["BDRY", "ZIM", "CL=F", "BZ=F"]));

    expect(
      referenceIndicatorsForFlash({
        greyzone: { relatedSymbols: ["^VIX", "TTF", "BZ=F", "RHM.DE", "LMT"] },
        title: "NATO Article 4 invoked",
      }).symbols,
    ).toEqual(expect.arrayContaining(["^VIX", "TTF", "RHM.DE", "LMT"]));

    const capex = referenceIndicatorsForFlash({
      capex: { tickers: ["NVDA", "VRT", "ETN"] },
      title: "Meta data center",
    });
    expect(capex.symbols).toEqual(expect.arrayContaining(["NVDA", "VRT", "ETN"]));
  });

  it("제목 사안 낱말로 구조적으로 닿는 지표만 고르고 중복을 지운다", () => {
    const oil = referenceIndicatorsForFlash({ title: "Saudi refinery force majeure after drone attack" });
    expect(oil.symbols).toEqual(expect.arrayContaining(["CL=F", "BZ=F"]));
    expect(oil.energy).toBe(true);

    const chips = referenceIndicatorsForFlash({ title: "US imposes new export controls on AI chips" });
    expect(chips.symbols).toEqual(expect.arrayContaining(["SMH", "TSM"]));

    const gas = referenceIndicatorsForFlash({ title: "TTF natural gas jumps as pipeline outage halts flows" });
    expect(gas.symbols).toEqual(expect.arrayContaining(["NG=F", "TTF"]));
    expect(gas.energy).toBe(true);

    const none = referenceIndicatorsForFlash({ title: "Defense ministers meet to discuss aid package" });
    expect(none.symbols.length).toBeLessThanOrEqual(CARD_REFERENCE_MAX);
  });

  it("등락률은 받아 둔 시세 값만 — 없으면 심볼만 보여 준다", () => {
    expect(formatReferenceChange(2.43)).toBe("+2.4%");
    expect(formatReferenceChange(-1.05)).toBe("-1.1%");
    expect(formatReferenceChange(0)).toBe("0.0%");
    expect(formatReferenceChange(null)).toBeNull();
    expect(formatReferenceChange(Number.NaN)).toBeNull();
    expect(referenceChangeTone(2.4)).toBe("up");
    expect(referenceChangeTone(-0.4)).toBe("down");
    expect(referenceChangeTone(null)).toBe("flat");
    const map = tickerChangeMap([
      { symbol: "CL=F", changePercent: 2.43 },
      { symbol: "^VIX", changePercent: null },
    ]);
    expect(map.get("CL=F")).toBe(2.43);
    expect(map.get("^VIX")).toBeNull();
    expect(map.get("TTF")).toBeUndefined();
  });

  it("경계 문구에 투자 자문 표현이 없다", () => {
    expect(REFERENCE_INDICATOR_CAVEAT.ko).toContain("투자 권유 아님");
    expect(REFERENCE_INDICATOR_CAVEAT.ko).not.toMatch(/매수|매도|추천주|유망주|수혜주|목표주가/);
    expect(REFERENCE_INDICATOR_CAVEAT.en.toLowerCase()).toContain("not investment advice");
  });
});
