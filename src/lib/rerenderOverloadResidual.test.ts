import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(join(process.cwd(), relative), "utf8");

/**
 * 2026-12-31 잔존 리렌더·과부하 감사 후속 — #1384~#1386 뒤에 남아 있던 것들.
 *
 *  1) 하단 뉴스 시트(IntelNewsSheet)는 닫혀 있어도 DOM에 남아 있어, memo 없이 두면 호버·폴링·타이머로
 *     부모(GlobeDashboard)가 다시 그려질 때마다 3,900줄 시트 본문이 통째로 재계산됐다.
 *  2) memo 자식에 인라인 화살표·객체를 넘기면 memo가 무의미해진다 — 시트·상단 크롬·속보 수신함.
 *  3) 늘 마운트된 감시자(watcher)들의 폴링이 배경 탭에서도 돌았다.
 *  4) 드래그 중 `move`마다 해·달 오버레이가 매 프레임 DOM을 다시 썼다.
 */
describe("하단 뉴스 시트는 memo 경계로 감싸고, 넘기는 콜백·객체는 고정 참조다", () => {
  const stack = read("src/components/BottomIntelStack.tsx");
  const dashboard = ((read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx")) + read("src/components/globe/DashboardWatchers.tsx"));

  it("IntelNewsSheet는 memo(forwardRef)로 감싼다", () => {
    expect(stack).toContain("export const IntelNewsSheet = memo(");
    expect(stack).toContain("forwardRef<BottomIntelStackHandle, IntelNewsSheetProps>(");
  });

  it("GlobeDashboard는 시트에 인라인 화살표·객체를 넘기지 않는다", () => {
    const sheetStart = dashboard.indexOf("<IntelNewsSheet");
    const sheetEnd = dashboard.indexOf("/>", sheetStart);
    expect(sheetStart).toBeGreaterThan(-1);
    const sheetJsx = dashboard.slice(sheetStart, sheetEnd);
    expect(sheetJsx).not.toMatch(/=\{\s*\(?[^)]*\)?\s*=>/);
    expect(sheetJsx).not.toMatch(/=\{\s*\{/);
    expect(sheetJsx).toContain("onClose={intelSheetCloseStable}");
    expect(sheetJsx).toContain("onOpen={intelSheetOpenStable}");
    expect(sheetJsx).toContain("onFlyToMap={handleIntelFlyTo}");
    expect(sheetJsx).toContain("onGdeltSelect={handleGdeltAlertSelect}");
    expect(sheetJsx).toContain("onOpenNewsInsight={intelSheetOpenNewsInsightStable}");
    expect(sheetJsx).toContain("onOpenNewsDossier={intelSheetOpenNewsDossierStable}");
    expect(sheetJsx).toContain("onOpenFeedStackItem={intelSheetOpenFeedStackItemStable}");
    expect(sheetJsx).toContain("onOpenTrust={intelSheetOpenTrustStable}");
    expect(sheetJsx).toContain("onSelectStackItem={intelSheetSelectStackItemStable}");
    expect(sheetJsx).toContain("backdropProbe={intelBackdropProbe}");
  });

  it("시트에 닿는 핸들러·자료 참조가 렌더마다 새로 만들어지지 않는다", () => {
    expect(dashboard).toContain("const handleIntelFlyTo = useStableCallback(");
    expect(dashboard).toContain("const handleGdeltAlertSelect = useStableCallback(");
    expect(dashboard).toContain("const intelSheetCloseStable = useStableCallback(");
    expect(dashboard).toContain("const rightDockEntries = useRightDockEntries({");
    expect(read("src/components/globe/hooks/useRightDockEntries.tsx")).toContain("useMemo<RightDockEntry[]>(() => [");
    expect(dashboard).toContain("const renderFeedTab = useCallback(");
    expect(dashboard).toContain("const openDeskItemFromEventLink = useStableCallback(");
  });
});

describe("memo 자식(상단 크롬·속보 수신함·트레이더 월)에 인라인 콜백을 넘기지 않는다", () => {
  const dashboard = ((read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx")) + read("src/components/globe/DashboardWatchers.tsx"));

  it("DashboardTopChrome — 투어 시작 콜백이 고정 참조다", () => {
    expect(dashboard).toContain("onStartFirstVisitTour={onStartFirstVisitTourStable}");
    expect(dashboard).not.toContain("onStartFirstVisitTour={() => {");
  });

  it("LiveFlashDesk — 원문 보기 콜백이 고정 참조다", () => {
    expect(dashboard).toContain("onOpenOriginal={deskOpenOriginalStable}");
    expect(dashboard).not.toContain("onOpenOriginal={(it) => {");
  });

  it("TraderSituationBoard — stateMediaFeed 빈 값은 모듈 상수를 쓴다", () => {
    expect(dashboard).toContain("stateMediaFeed={newsStreamPayload?.stateMedia ?? EMPTY_LIST}");
    expect(dashboard).not.toContain("stateMediaFeed={newsStreamPayload?.stateMedia ?? []}");
  });
});

describe("늘 마운트된 감시자는 배경 탭에서 폴링을 멈춘다(visibleInterval)", () => {
  const watchers = [
    "src/components/globe/ConditionalAlertsWatcher.tsx",
    "src/components/globe/PhysicalAnomalyFlashWatcher.tsx",
    "src/components/globe/GridBgpFlashWatcher.tsx",
    "src/components/globe/TheaterConvergenceFlashWatcher.tsx",
    "src/components/globe/MarketSessionFlashWatcher.tsx",
    "src/components/globe/AssetFlashWatcher.tsx",
    "src/components/globe/MarketSurgeWatcher.tsx",
    "src/components/globe/polymarket/MacroBannerWatcher.tsx",
  ];

  for (const relative of watchers) {
    it(`${relative} — setInterval 대신 visibleInterval`, () => {
      const src = read(relative);
      expect(src).toContain("visibleInterval(");
      expect(src).not.toContain("window.setInterval(");
    });
  }

  it("ConditionalAlertsWatcher — 판정 타이머까지 가시성 게이트를 쓴다", () => {
    const src = read("src/components/globe/ConditionalAlertsWatcher.tsx");
    expect(src).toContain("return visibleInterval(evaluate, EVALUATE_MS);");
    expect((src.match(/visibleInterval\(/g) ?? []).length).toBeGreaterThanOrEqual(8);
  });

  it("폴리마켓 뉴스 연결·공식 라이브 확인 타이머도 가시성 게이트", () => {
    expect(read("src/components/globe/polymarket/usePolymarketNewsLinks.ts")).not.toContain(
      "window.setInterval(",
    );
    // useFlashVideoPool.ts 는 동시에 진행 중인 ISS 지구 톤 PR이 손대는 파일이라 건드리지 않는다
    const liveTv = read("src/components/globe/traderWall/useTraderLiveTv.ts");
    expect(liveTv).toContain("visibleInterval(() => void check(), OFFICIAL_LIVE_POLL_MS)");
  });
});

describe("예측 시장 실시간 배치 — 숨은 탭에서는 화면 반영·폴링을 멈추고 돌아오면 한 번에 반영", () => {
  const src = read("src/components/globe/polymarket/usePolymarketBatchLive.ts");

  it("flush는 숨은 탭에서 publish하지 않는다(dirty 유지)", () => {
    expect(src).toContain("// 배경 탭에서는 화면을 그리지 않는다 — dirty만 남겨 두고 돌아왔을 때 한 번에 반영한다");
    expect(src).toMatch(/const flush = \(\) => \{\n\s+if \(disposed \|\| !dirty\) return;\n\s+\/\/[^\n]*\n\s+if \(typeof document !== "undefined" && document\.hidden\) return;/);
  });

  it("poll은 숨은 탭에서 서버를 부르지 않는다", () => {
    expect(src).toMatch(/const poll = async \(\) => \{\n\s+if \(disposed\) return;\n\s+\/\/[^\n]*\n\s+if \(typeof document !== "undefined" && document\.hidden\) return;/);
  });

  it("visibilitychange로 돌아오면 flush + 폴링 1회, 언마운트 시 해제", () => {
    expect(src).toContain('document.addEventListener("visibilitychange", onVisibility)');
    expect(src).toContain('document.removeEventListener("visibilitychange", onVisibility)');
  });
});

describe("해·달 오버레이 — 드래그 중 move는 트레일링 스로틀로만 다시 그린다", () => {
  const src = read("src/components/globe/CelestialOverlay.tsx");

  it("move는 스로틀, moveend는 즉시, 60초 갱신은 가시성 게이트", () => {
    expect(src).toContain("const MOVE_THROTTLE_MS = 150;");
    expect(src).toContain('map.on("move", onMove);');
    expect(src).toContain('map.on("moveend", onMoveEnd);');
    expect(src).toContain('map.on("resize", onResize);');
    expect(src).toContain("const stop = visibleInterval(refresh, REFRESH_MS);");
    expect(src).not.toContain("window.setInterval(refresh, REFRESH_MS)");
  });
});
