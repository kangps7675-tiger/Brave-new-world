import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

describe("폴링 응답은 내용이 같으면 state를 덮어쓰지 않는다", () => {
  it("LiveUA 15초 폴링 — 내용 비교·가시성 게이트·visibleInterval", () => {
    const src = read("components/globe/hooks/useLiveuaObserveFeed.ts");
    expect(src).toContain("sameLiveuaFeedContent(prev, normalized)");
    expect(src).toContain("document.hidden");
    expect(src).toContain("visibleInterval(() => {");
  });

  it("Tzeva·NewFeeds 폴링 — 내용 비교·EMPTY 재사용·visibleInterval", () => {
    const src = read("components/globe/hooks/useLiveOsintPolling.ts");
    expect(src).toContain("sameContent(prev, nextActive)");
    expect(src).toContain("sameContent(prev, nextHistory)");
    expect(src).toContain("sameContent(prev, nextAttacks)");
    expect(src).toContain("reuseEmpty(payload.active)");
    expect(src).toContain("reuseEmpty(attacksPayload.attacks)");
    const visibleCalls = src.match(/visibleInterval\(/g) ?? [];
    expect(visibleCalls.length).toBeGreaterThanOrEqual(2);
  });

  it("Tzeva·NewFeeds 레이어가 꺼졌을 때 파생 점 목록 참조를 고정한다", () => {
    const src = read("components/globe/hooks/useFirmsTheaterDisplayModel.ts");
    expect(src).toContain("EMPTY_TZEVA_ADOM_POINTS");
    expect(src).toContain("EMPTY_NEWFEEDS_ATTACK_POINTS");
    expect(src).not.toContain("if (!showTzevaAdom) return [];");
    expect(src).not.toContain("if (conflictEventsReplaceLegacy() || !showNewfeedsIranAttacks) return [];");
  });

  it("news-stream 150초 폴링 — fetchedAt 제외 비교", () => {
    const src = read("components/BottomIntelStack.tsx");
    expect(src).toContain("sameNewsStreamPayload(lastPayloadRef.current, next)");
    expect(src).not.toContain("setPayload(next);\n      onPayloadChangeRef.current?.(next);");
  });

  it("FIRMS·UKMTO·NAVAREA·군사훈련 — 내용 비교와 초기 로딩에만 loading", () => {
    const src = read("components/globe/hooks/useLiveGeoFeedPolling.ts");
    expect(src).toContain("sameContent(prev, fires)");
    expect(src).toContain("sameContent(prev, next)");
    expect(src).toContain("if (initialLoad) setFirmsLoading(true)");
    expect(src).toContain("if (initialLoad) setFirmsLoading(false)");
    expect(src).toContain("layerViewStateRef");
    expect(src).not.toContain("    layerViewState,\n    setFirmsError,");
  });

  it("대시보드 인라인 폴러 — 내용 비교·숨은 탭 가드·통제면 가드", () => {
    const src = read("components/GlobeDashboard.tsx");
    expect(src).toContain("sameContent(prev, next)");
    expect(src).toContain("sameContent(prev, fc)");
    expect(src).toContain("document.hidden");
    expect(src).toContain("nextFreshExpiry(deskItems");
    expect(src).toContain("visibleInterval(pull, 10 * 60_000)");
    expect(src).toContain("visibleInterval(pull, 3 * 60_000)");
  });

  it("폴리마켓 뉴스 연결 목록 — 내용이 같으면 이전 배열 유지", () => {
    const src = read("components/globe/polymarket/usePolymarketNewsLinks.ts");
    expect(src).toContain("setMarkets((prev) => (sameContent(prev, next) ? prev : next))");
  });

  it("OSINT·선박·항공·에너지·공시·BGP·태세 오버레이 — 배경 탭 인터벌을 멈춘다(visibleInterval)", () => {
    const files = [
      "components/globe/hooks/useLiveOsintPolling.ts",
      "components/globe/hooks/useLiveVesselAirPolling.ts",
      "components/globe/hooks/useEnergyAnomalies.ts",
      "components/globe/hooks/useSecDscaLive.ts",
      "components/globe/BgpRoutingSection.tsx",
      "components/globe/hooks/useEpisodePostureOverlays.ts",
    ];
    for (const relative of files) {
      const src = read(relative);
      expect(src, relative).toContain("visibleInterval(");
      expect(src, relative).not.toContain("window.setInterval(");
    }
  });

  it("정찰위성 궤도 레이어 — 켜져 있고 탭이 보일 때만 시간이 흐르고, 꺼지면 같은 빈 배열을 돌려준다", () => {
    const src = read("components/globe/hooks/useReconSatelliteLayer.ts");
    expect(src).toContain("visibleInterval(");
    expect(src).not.toContain("window.setInterval(");
    expect(src).toContain("EMPTY_SATELLITES");
    expect(src).not.toContain("return [] as ReconSatelliteMarker[]");
  });
});
