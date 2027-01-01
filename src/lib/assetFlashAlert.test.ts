import { describe, expect, it } from "vitest";
import {
  ASSET_FLASH_COOLDOWN_MS,
  assetFlashRule,
  assetFlashShownKey,
  assetHasOverlayChart,
  buildAssetFlashInput,
  selectAssetFlashCandidate,
  type AssetFlashMemoryEntry,
} from "@/lib/assetFlashAlert";
import type { StockTickerItem } from "@/lib/stockTickers";

function ticker(
  symbol: string,
  changePercent: number | null,
  price: number | null = 100,
  sparkline: number[] = [95, 96, 97, 100],
): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    changeBasis: "prev-day",
    asOf: null,
    sparkline,
  };
}

const NOW = Date.UTC(2026, 11, 20, 1, 0, 0);

describe("개별 자산 급등락 후보", () => {
  it("자산 묶음마다 다른 문턱을 쓴다 — 환율 0.8%, 반도체 3%", () => {
    expect(assetFlashRule("KRW=X")?.dailyPct).toBe(0.8);
    expect(assetFlashRule("TSM")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("AAPL")).toBeNull(); // 감시 목록 밖
  });

  it("전일 대비 문턱을 넘은 개별 자산(TSMC)을 고른다", () => {
    const candidate = selectAssetFlashCandidate(
      [ticker("TSM", -4.3, 180.5), ticker("NVDA", 1.2), ticker("KRW=X", 0.3)],
      [],
      NOW,
    );
    expect(candidate).toMatchObject({ symbol: "TSM", direction: "down", basis: "daily" });
    expect(candidate?.changePercent).toBe(-4.3);
    expect(candidate?.key).toBe(assetFlashShownKey("TSM", "down", NOW));
  });

  it("핵심 기업 주식 23개사는 일간 4.0% 미만이면 알리지 않는다 — 단기 등락 신호 무시", () => {
    // TSM은 기존 묶음 문턱이 3%지만, 핵심 기업 주식은 |1d| ≥ 4.0%일 때만 발동한다
    expect(selectAssetFlashCandidate([ticker("TSM", -3.6, 180.5)], [], NOW)).toBeNull();
    expect(selectAssetFlashCandidate([ticker("TSM", 3.9, 180.5)], [], NOW)).toBeNull();
    expect(selectAssetFlashCandidate([ticker("LMT", 3.8, 520)], [], NOW)).toBeNull();
    expect(selectAssetFlashCandidate([ticker("TSM", 4.0, 180.5)], [], NOW)).toMatchObject({
      symbol: "TSM",
      basis: "daily",
    });
    expect(selectAssetFlashCandidate([ticker("LMT", -4.1, 520)], [], NOW)).toMatchObject({
      symbol: "LMT",
      direction: "down",
    });
    // 직전 관측 대비(short) 단기 변동은 핵심 기업 주식에는 쓰지 않는다
    expect(
      selectAssetFlashCandidate([ticker("NVDA", 0.8, 182)], [], NOW, { NVDA: 179.8 }),
    ).toBeNull();
    // 장기 추세만으로는 일간 알림을 울리지 않는다 — 그건 [기업] 탭 「주목 변동」 목록이 보여 준다
    const trendOnly = { ...ticker("NVDA", 2.0, 182), change1mPercent: 18.0, change3mPercent: 34.0 };
    expect(selectAssetFlashCandidate([trendOnly], [], NOW)).toBeNull();
  });

  it("원/달러는 0.8%만 넘어도 후보지만 주식 문턱을 쓰지 않는다", () => {
    expect(selectAssetFlashCandidate([ticker("KRW=X", 0.9, 1450)], [], NOW)?.symbol).toBe("KRW=X");
    expect(selectAssetFlashCandidate([ticker("KRW=X", 0.7, 1450)], [], NOW)).toBeNull();
  });

  it("직전 관측 대비 단기 변동폭이 문턱을 넘으면 short로 올린다", () => {
    const candidate = selectAssetFlashCandidate(
      [ticker("BZ=F", 1.2, 82.0)],
      [],
      NOW,
      { "BZ=F": 80.5 },
    );
    expect(candidate).toMatchObject({ symbol: "BZ=F", basis: "short", direction: "up" });
    expect(candidate?.changePercent).toBeCloseTo(1.86, 1);
    expect(candidate?.dailyChangePercent).toBe(1.2);
  });

  it("같은 날 같은 자산·방향은 한 번만, 같은 자산은 30분 쿨다운", () => {
    const key = assetFlashShownKey("TSM", "up", NOW);
    const shown: AssetFlashMemoryEntry[] = [{ key, symbol: "TSM", at: NOW - 1_000 }];
    expect(selectAssetFlashCandidate([ticker("TSM", 4.0)], shown, NOW)).toBeNull();

    // 방향이 달라도 쿨다운 안이면 막힌다
    const cooldown: AssetFlashMemoryEntry[] = [
      { key: assetFlashShownKey("BZ=F", "up", NOW - 600_000), symbol: "BZ=F", at: NOW - 600_000 },
    ];
    expect(selectAssetFlashCandidate([ticker("BZ=F", -2.4)], cooldown, NOW)).toBeNull();
    expect(
      selectAssetFlashCandidate([ticker("BZ=F", -2.4)], cooldown, NOW + ASSET_FLASH_COOLDOWN_MS),
    )?.toMatchObject({ symbol: "BZ=F", direction: "down" });
  });

  it("한 폴링에서 가장 센 후보 하나만 고른다", () => {
    const candidate = selectAssetFlashCandidate(
      [ticker("KRW=X", 1.0, 1450), ticker("GC=F", 2.8, 3700), ticker("LMT", 2.0)],
      [],
      NOW,
    );
    expect(candidate?.symbol).toBe("GC=F");
  });

  it("등락률이 없거나 0이면 후보가 아니다 — 없는 움직임을 만들지 않는다", () => {
    expect(selectAssetFlashCandidate([ticker("TSM", null), ticker("GC=F", 0)], [], NOW)).toBeNull();
  });

  it("알림 입력에 등락·기준·스파크라인을 싣는다", () => {
    const candidate = selectAssetFlashCandidate([ticker("BZ=F", 2.4, 82.1, [78, 80, 82.1])], [], NOW)!;
    const input = buildAssetFlashInput(candidate);
    expect(input.kind).toBe("market_surge");
    expect(input.marketSurge).toMatchObject({
      symbol: "BZ=F",
      changePercent: 2.4,
      basis: "daily",
      dailyChangePercent: 2.4,
    });
    expect(input.sparkline).toEqual([78, 80, 82.1]);
  });

  it("겹침 차트가 있는 심볼과 없는 심볼을 가른다", () => {
    expect(assetHasOverlayChart("CL=F")).toBe(true);
    expect(assetHasOverlayChart("TSM")).toBe(false);
    expect(assetHasOverlayChart("KRW=X")).toBe(false);
  });
});

describe("지정학·매크로 개별 자산 급등락 규칙", () => {
  it("산업군별 문턱을 다르게 둔다 — 드론 5%, 사이버·우라늄 4%, 채권 ETF 1.5% 이하", () => {
    expect(assetFlashRule("AVAV")?.dailyPct).toBe(5.0);
    expect(assetFlashRule("KTOS")?.dailyPct).toBe(5.0);
    expect(assetFlashRule("PLTR")?.dailyPct).toBe(5.0);
    expect(assetFlashRule("RKLB")?.dailyPct).toBe(5.0);
    expect(assetFlashRule("CRWD")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("PANW")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("CCJ")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("URA")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("MP")?.dailyPct).toBe(5.0);
    expect(assetFlashRule("MOS")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("LHX")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("TLT")?.dailyPct).toBe(1.5);
    expect(assetFlashRule("TIP")?.dailyPct).toBe(0.8);
    expect(assetFlashRule("HYG")?.dailyPct).toBe(1.2);
    expect(assetFlashRule("KRE")?.dailyPct).toBe(2.5);
    expect(assetFlashRule("GS")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("CHF=X")?.dailyPct).toBe(0.6);
  });

  it("사이버보안·채권 ETF 급등을 각자의 문턱으로 고른다", () => {
    expect(selectAssetFlashCandidate([ticker("CRWD", 4.4, 255)], [], NOW)).toMatchObject({
      symbol: "CRWD",
      direction: "up",
      basis: "daily",
    });
    expect(selectAssetFlashCandidate([ticker("CRWD", 3.5, 255)], [], NOW)).toBeNull();
    expect(selectAssetFlashCandidate([ticker("TLT", 1.6, 80.3)], [], NOW)?.symbol).toBe("TLT");
    expect(selectAssetFlashCandidate([ticker("TLT", 1.2, 80.3)], [], NOW)).toBeNull();
  });
});

describe("중국 전략기업·전략산업 급등락 규칙", () => {
  it("중국 ADR·홍콩·ETF와 원전·조선·전력망·통신 티커에 문턱을 둔다", () => {
    expect(assetFlashRule("BABA")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("BIDU")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("0700.HK")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("0981.HK")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("1211.HK")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("0883.HK")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("FXI")?.dailyPct).toBe(2.0);
    expect(assetFlashRule("CEG")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("VST")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("SMR")?.dailyPct).toBe(6.0);
    expect(assetFlashRule("BWXT")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("HII")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("329180.KS")?.dailyPct).toBe(3.5);
    expect(assetFlashRule("042660.KS")?.dailyPct).toBe(3.5);
    expect(assetFlashRule("GEV")?.dailyPct).toBe(3.5);
    expect(assetFlashRule("ETN")?.dailyPct).toBe(2.5);
    expect(assetFlashRule("PWR")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("VRT")?.dailyPct).toBe(4.0);
    expect(assetFlashRule("RHM.DE")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("BA.L")?.dailyPct).toBe(3.0);
    expect(assetFlashRule("LRCX")?.dailyPct).toBe(3.5);
    expect(assetFlashRule("LNG")?.dailyPct).toBe(2.5);
    expect(assetFlashRule("ALB")?.dailyPct).toBe(4.5);
    expect(assetFlashRule("FCX")?.dailyPct).toBe(3.5);
    expect(assetFlashRule("IRDM")?.dailyPct).toBe(3.5);
    expect(assetFlashRule("CIEN")?.dailyPct).toBe(4.0);
  });

  it("중국 전략기업 급등을 후보로 고른다", () => {
    expect(selectAssetFlashCandidate([ticker("0981.HK", 4.4, 50.1)], [], NOW)).toMatchObject({
      symbol: "0981.HK",
      direction: "up",
    });
    expect(selectAssetFlashCandidate([ticker("FXI", 1.5, 30.6)], [], NOW)).toBeNull();
  });
});

describe("환율 미세 변동 오탐 차단 — FX short 비활성 (2026-12-29)", () => {
  it("CNY·달러지수의 0.2~0.3% 직전 관측 대비 변동은 알리지 않는다", () => {
    // (7.1 - 7.085) / 7.085 = 0.21% — USD/CNY 폴링 사이 정상 변동
    expect(selectAssetFlashCandidate([ticker("CNY=X", 0.1, 7.1)], [], NOW, { "CNY=X": 7.085 })).toBeNull();
    // (104.0 - 103.7) / 103.7 = 0.29%
    expect(
      selectAssetFlashCandidate([ticker("DX-Y.NYB", 0.1, 104.0)], [], NOW, { "DX-Y.NYB": 103.7 }),
    ).toBeNull();
    // 원/달러도 직전 관측 대비만 큰 경우에는 울리지 않는다 — 전일 대비 문턱만 본다
    expect(selectAssetFlashCandidate([ticker("KRW=X", 0.1, 1450)], [], NOW, { "KRW=X": 1430 })).toBeNull();
  });

  it("전일 대비 문턱을 넘으면 환율도 그대로 후보다", () => {
    expect(selectAssetFlashCandidate([ticker("KRW=X", 0.9, 1450)], [], NOW)?.symbol).toBe("KRW=X");
    expect(selectAssetFlashCandidate([ticker("CNY=X", 0.6, 7.1)], [], NOW)?.symbol).toBe("CNY=X");
  });
});
