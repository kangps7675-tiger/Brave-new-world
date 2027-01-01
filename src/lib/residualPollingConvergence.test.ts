import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(join(process.cwd(), relative), "utf8");

/**
 * 2026-12-31 감사 §3-1 "남긴 것" · §1-5 · §2 후속 — 잔여 raw setInterval 가시성 게이트,
 * 수렴 관측 참조 안정화, 항모 마커 zoom 배율 같은 값 스킵, 미실행 `.test.tsx` 복구.
 */
describe("잔여 폴링 훅·컴포넌트는 배경 탭에서 멈춘다(visibleInterval)", () => {
  const files = [
    "src/hooks/useFlashVideoPool.ts",
    "src/components/intel/useIntelWatch.ts",
    "src/hooks/useLeadLagSignals.ts",
    "src/hooks/useGpsJamLayer.ts",
    "src/components/globe/kalshi/useKalshiFeed.ts",
    "src/lib/news/flashPhysicalStore.ts",
    "src/hooks/useNeptunStream.ts",
    "src/components/globe/hooks/useNatoPerimeterDroneAlert.ts",
    "src/hooks/useLeadPrices.ts",
    "src/hooks/useSafecastNearNuclear.ts",
    "src/hooks/useSeaBrief.ts",
    "src/hooks/useFleetWatch.ts",
    "src/hooks/useDailyRanksBrief.ts",
    "src/hooks/useWorldTensionSnapshot.ts",
    "src/hooks/useVolFuturesContrast.ts",
    "src/components/globe/hooks/useRetroactiveFollowup.ts",
    "src/components/globe/hooks/useIncidentVessels.ts",
    "src/hooks/useGevLiveTrack.ts",
    "src/hooks/useOfficialVideos.ts",
    "src/hooks/useSpaceWeather.ts",
    "src/hooks/useDataSync.ts",
    "src/components/globe/hooks/useLandActivityLayer.ts",
    "src/hooks/useBreakingCallout.ts",
    "src/hooks/useNuclearSubWatch.ts",
    "src/components/mobile/MobileMarketStrip.tsx",
    "src/components/mobile/MobileMapTab.tsx",
    "src/components/mobile/MobileFrontStrip.tsx",
    "src/components/SwpcStatusChip.tsx",
    "src/components/MarketSessionChip.tsx",
    "src/components/CaseComments.tsx",
    "src/components/globe/UnifiedPreEventTimelinePanel.tsx",
    "src/components/globe/InternetOutagePanel.tsx",
    "src/components/globe/ConditionalAlertsPanel.tsx",
  ];

  for (const relative of files) {
    it(`${relative} — visibleInterval로 전환, raw setInterval 없음`, () => {
      const src = read(relative);
      expect(src, relative).toContain("visibleInterval(");
      expect(src, relative).not.toMatch(/\bwindow\.setInterval\(/);
      expect(src, relative).not.toMatch(/(?<!window\.)\bsetInterval\(/);
    });
  }

  it("useLogisticsAssetTickers — 중앙 스트림 버스(가시성 게이트 내장) 구독, raw setInterval 없음", () => {
    const src = read("src/components/globe/hooks/useLogisticsAssetTickers.ts");
    expect(src).toContain("useStreamChannel(");
    expect(src).toContain("getStockTickersChannel");
    expect(src).not.toContain("setInterval(");
    expect(src).not.toContain("fetch(");
  });

  it("중앙 스트림 버스(streamBus) — 타이머는 visibleInterval 가시성 게이트를 쓴다", () => {
    const src = read("src/lib/realtime/streamBus.ts");
    expect(src).toContain("visibleInterval(");
    expect(src).not.toMatch(/\bwindow\.setInterval\(/);
  });

  it("useGevLiveTrack — 추적 중 2초 실시간은 그대로 유지한다", () => {
    const src = read("src/hooks/useGevLiveTrack.ts");
    expect(src).toContain("visibleInterval(tick, 2000)");
  });

  it("useNeptunStream — 세 가지 폴링 분기 모두 가시성 게이트", () => {
    const src = read("src/hooks/useNeptunStream.ts");
    expect((src.match(/visibleInterval\(\(\) => \{/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it("useNatoPerimeterDroneAlert — 뉴스 폴링·추적 틱 모두 가시성 게이트", () => {
    const src = read("src/components/globe/hooks/useNatoPerimeterDroneAlert.ts");
    expect(src).toContain("newsPollStopRef.current = visibleInterval(");
    expect(src).toContain("followStopRef.current = visibleInterval(tick, FOLLOW_TICK_MS)");
  });
});

describe("수렴 관측 훅 — 내용 서명이 같으면 직전 배열 참조를 유지한다", () => {
  const src = read("src/components/globe/hooks/useExerciseConvergenceObservations.ts");

  it("계산은 매번 지금 시각으로 하고, 결과 참조만 내용 비교로 고정한다", () => {
    expect(src).toContain("nowMs: Date.now(),");
    expect(src).toContain("stabilizeConvergenceObservations(stableRef.current, next)");
    expect(src).toContain("EMPTY_CONVERGENCE_OBSERVATIONS");
    expect(src).toContain("export function sameConvergenceObservations(");
  });
});

describe("항모 마커 zoom 배율 — 같은 값이면 CSS 변수 쓰기를 건너뛴다", () => {
  const src = read("src/lib/carrierMarkerScale.ts");

  it("대상별 직전 값을 WeakMap에 기억한다", () => {
    expect(src).toContain("const lastApplied = new WeakMap<CssVarTarget, string>();");
    expect(src).toContain("if (lastApplied.get(target) !== next) {");
  });
});

describe("vitest가 .test.tsx도 실행한다", () => {
  it("include에 src/**/*.test.tsx가 있다", () => {
    const src = read("vitest.config.ts");
    expect(src).toContain('"src/**/*.test.tsx"');
  });
});
