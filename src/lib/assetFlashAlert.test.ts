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
      [ticker("TSM", -3.6, 180.5), ticker("NVDA", 1.2), ticker("KRW=X", 0.3)],
      [],
      NOW,
    );
    expect(candidate).toMatchObject({ symbol: "TSM", direction: "down", basis: "daily" });
    expect(candidate?.changePercent).toBe(-3.6);
    expect(candidate?.key).toBe(assetFlashShownKey("TSM", "down", NOW));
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
