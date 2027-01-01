import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 「하단부 속보창 사건파일모드에서 목록으로 가기 → 속보 리스트로 복귀」(2026-12-23 제보).
 *
 * 하단 「속보 피드」 창(IntelNewsSheet / BreakingFeedRow)에서 「사건 파일」을 열면 창이 접히고
 * 양피지 사건 파일(ParchmentDossier)이 뜬다. 사건 파일의 「← 목록」이 오른쪽 수신함·지구본이
 * 아니라 그 하단 속보 리스트로 돌아가려면, 연 순간의 출처를 남기고 닫을 때 그 값으로 되돌려야 한다.
 * 다른 진입점에서 연 사건 파일의 닫기 동작은 그대로여야 한다.
 */
describe("하단 속보창 → 사건 파일 → 「목록」 복귀 배선", () => {
  const root = join(__dirname, "..", "..", "..");
  const dashboard = readFileSync(join(root, "src/components/GlobeDashboard.tsx"), "utf8");
  const sheet = readFileSync(join(root, "src/components/BottomIntelStack.tsx"), "utf8");
  const dossier = readFileSync(join(root, "src/components/globe/ParchmentDossier.tsx"), "utf8");
  const desk = readFileSync(join(root, "src/components/globe/LiveFlashDesk.tsx"), "utf8");

  it("하단 속보창의 사건 파일 버튼은 onOpenNewsDossier 로 사건 파일을 연다", () => {
    expect(sheet).toContain("data-breaking-feed-open-dossier");
    expect(sheet).toContain("onOpenNewsDossier?.(dossierItem)");
    expect(sheet).toContain("onOpenFeedStackItem?.(stackItem)");
  });

  it("사건 파일의 「← 목록」 버튼은 onBack 을 부른다", () => {
    expect(dossier).toContain('aria-label={en ? "Back to the inbox" : "목록으로 돌아가기"}');
    expect(dossier).toContain("{en ? \"Inbox\" : \"목록\"}");
    expect(dossier).toContain("onClick={onBack}");
    expect(desk).toContain("onBack={onBackToInbox}");
  });

  it("하단 속보창에서 연 사건 파일은 출처(fromBottomFeed)를 남긴다", () => {
    expect(dashboard).toContain(
      "const intelSheetOpenNewsDossierStable = useStableCallback((item: NewsStreamItem) =>",
    );
    expect(dashboard).toContain("openNewsDossier(item, { fromBottomFeed: true })");
    expect(dashboard).toContain("onOpenNewsDossier={intelSheetOpenNewsDossierStable}");
    expect(dashboard).toContain("bottomFeedDossierOriginRef.current = bottomFeedDossierOriginFor(item.id);");
    expect(dashboard).toContain("fromBottomFeed?: boolean;");
    expect(dashboard).toContain("bottomFeedDossierOriginRef.current = options.fromBottomFeed");
  });

  it("「목록」으로 돌아오면 하단 속보창을 다시 펴고 열기 전 상태로 되돌린다", () => {
    expect(dashboard).toContain("const action = resolveDossierBack({ isPhoneUi, origin });");
    expect(dashboard).toContain("if (action.reopenBottomFeed) setIntelSheetOpen(true);");
    expect(dashboard).toContain(
      "if (action.theaterFilter !== null) setIntelTheaterFilter(action.theaterFilter);",
    );
    expect(dashboard).toContain(
      "if (action.mobileAppTab !== null) setMobileAppTab(action.mobileAppTab);",
    );
    // 속보창을 다시 펼 때 탭·필터를 새로 여는 openIntelSheet 를 부르지 않는다 — 보던 탭이 초기화된다
    const backBlock = dashboard.slice(
      dashboard.indexOf("const deskBackToInboxStable"),
      dashboard.indexOf("const deskCloseStable"),
    );
    expect(backBlock).not.toContain("openIntelSheet");
    expect(backBlock).not.toContain("openNewsPanel");
  });

  it("다른 진입점에서 사건 파일을 열면 하단 속보창 출처를 지운다", () => {
    for (const anchor of [
      "const openDossierById = useCallback((id: string) => {",
      "const openDeskItemFromEventLink = useStableCallback((item: StackItem) => {",
      "const deskCloseStable = useStableCallback(() => {",
    ]) {
      const at = dashboard.indexOf(anchor);
      expect(at).toBeGreaterThan(-1);
      const around = dashboard.slice(at, at + 260);
      expect(around).toContain("bottomFeedDossierOriginRef.current = null;");
    }
  });

  it("사건 파일의 「지도에서 보기」는 사건 파일을 닫는 좁은 화면에서만 출처를 지운다(2026-12-25)", () => {
    const at = dashboard.indexOf("const goToLocationFromDossier = (item: StackItem) => {");
    const body = dashboard.slice(at, dashboard.indexOf("};", at));
    const early = body.indexOf("if (!isPhoneUi && !isMobileFeedViewport) return;");
    expect(early).toBeGreaterThan(-1);
    expect(body.indexOf("bottomFeedDossierOriginRef.current = null;")).toBeGreaterThan(early);
  });
});
