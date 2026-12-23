import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

/**
 * 폴리마켓 급변 알림 클릭 → 연관 지역 flyTo 배선(2026-12-23 필성 지시).
 *
 *  - PolymarketNavChip: 급변 카드의 onOpen 이 openSpikeAlert(alert.market) 로 가고,
 *    그 안에서 planPolymarketAlertOpen → executePolymarketAlertOpen 을 부른다.
 *  - GlobeDashboard: PolymarketNavChip 에 flyThenOpen(먼저 날아간 뒤 창)과 flyTo(즉시 이동)를 넘긴다.
 */
describe("폴리마켓 급변 알림 클릭 → 연관 지역 flyTo 배선", () => {
  const chip = read("./PolymarketNavChip.tsx");
  const dash = read("../GlobeDashboard.tsx");

  it("급변 카드 클릭 핸들러가 openSpikeAlert(alert.market) 를 부른다", () => {
    const call = chip.indexOf("openSpikeAlert(alert.market)");
    expect(call).toBeGreaterThan(-1);
    const around = chip.slice(Math.max(0, call - 260), call + 40);
    expect(around).toContain("dismissAll();");
    expect(around).toContain("onOpen={() => {");
  });

  it("openSpikeAlert 는 연관 지역 판단→실행을 거쳐 마켓 보고서를 연다", () => {
    const at = chip.indexOf("const openSpikeAlert = useCallback(");
    expect(at).toBeGreaterThan(-1);
    const body = chip.slice(at, at + 700);
    expect(body).toContain("planPolymarketAlertOpen(market");
    expect(body).toContain("reducedMotion: prefersReducedMotion()");
    expect(body).toContain("liteMode: ultraLite");
    expect(body).toContain("executePolymarketAlertOpen(plan");
    expect(body).toContain("setAlertMarketId(market.id)");
  });

  it("칩은 비행 도구를 받는다 — flyThenOpen(먼저 날아간 뒤 창)·flyTo(즉시 이동)", () => {
    expect(chip).toContain("flyThenOpen?: (req: SequenceRequest) => void;");
    expect(chip).toContain("flyTo?: (");
    expect(chip).toContain("flyThenOpen,\n  flyTo,\n}");
  });

  it("무거운 사전은 마운트 때 미리 불러 둔다", () => {
    expect(chip).toContain("preloadPolymarketAlertFocusDictionaries()");
  });

  it("GlobeDashboard 가 PolymarketNavChip 에 flyThenOpen·flyTo 를 넘긴다", () => {
    const start = dash.indexOf("<PolymarketNavChip");
    expect(start).toBeGreaterThan(-1);
    const block = dash.slice(start, start + 1200);
    expect(block).toContain("flyThenOpen={flyThenOpen}");
    expect(block).toContain("flyTo={flyTo}");
    expect(block).toContain("ultraLite={ultraLite}");
  });
});
