import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  isA4AutoPopupOpen,
  resetA4AutoPopupGateForTests,
  setA4AutoPopupOpen,
  subscribeA4AutoPopupOpen,
} from "@/lib/officialDocs/a4AutoPopupGate";

/**
 * 공식 원문 A4 자동 팝업 — 데스크톱 전용, 모바일 0%, 한 번에 한 건·쿨다운·이미 본 문서 제외.
 * 컴포넌트/훅의 배선은 소스로 확인하고(기존 mobileFlashSuppression.test.ts와 같은 방식),
 * 순수 규칙은 a4AutoPopup.test.ts에서 확인한다.
 */

function src(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

afterEach(() => {
  resetA4AutoPopupGateForTests();
});

describe("A4 자동 팝업 훅의 모바일 차단·중복 방지", () => {
  it("모바일(mobileBlocked·isPhoneUi)에서는 폴링·트리거·렌더를 모두 멈춘다", () => {
    const hook = src("./useOfficialA4AutoPopup.ts");
    expect(hook).toContain("const blocked = mobileBlocked || isPhoneUi;");
    // 폴링 effect는 차단이면 아예 돌지 않는다
    expect(hook).toMatch(/useEffect\(\(\) => \{\s*if \(blocked\) return undefined;/);
    // 모바일로 바뀌면 열려 있던 팝업도 즉시 내린다
    expect(hook).toMatch(/if \(!blocked\) return;\s*queueRef\.current = \[\];\s*setRecord\(null\);\s*setA4AutoPopupOpen\(false\);/);
    // 여는 쪽도 차단이면 돌지 않는다
    expect(hook).toContain("if (blocked || record || suspended) return;");
    // 반환할 때도 차단이면 레코드를 내보내지 않는다
    expect(hook).toContain("return { record: blocked ? null : record, dismiss };");
  });

  it("한 번에 한 건만 열고, 닫으면 쿨다운·이미 본 열쇠로 거른다", () => {
    const hook = src("./useOfficialA4AutoPopup.ts");
    expect(hook).toContain("if (shownCountRef.current >= A4_AUTO_POPUP_MAX_PER_SESSION) return;");
    expect(hook).toContain("if (cooldownUntil > Date.now()) return;");
    expect(hook).toContain("if (!claimA4AutoPopup(next.key)) continue;");
    expect(hook).toContain("setRecord(next.record);");
    expect(hook).toContain("setCooldownUntil(Date.now() + A4_AUTO_POPUP_COOLDOWN_MS);");
    // 폴링에서 기준선에 없던 새 원문만 고른다
    expect(hook).toContain("if (baseline.has(c.key)) continue;");
    expect(hook).toContain("A4_AUTO_POPUP_FRESH_ON_CONNECT_MS");
    expect(hook).toContain("A4_AUTO_POPUP_MAX_AGE_MS");
  });

  it("A4 팝업이 열려 있는 동안 신속속보 양피지 컨트롤러는 겹쳐 열지 않는다", () => {
    const controller = src("./useBreakingFlashController.ts");
    expect(controller).toContain("subscribeA4AutoPopupOpen");
    expect(controller).toContain("if (a4AutoPopupOpen) return;");
    // #1067 모바일 차단은 그대로 남는다
    expect(controller).toContain("if (mobileBlocked) return;");
    expect(controller).toContain("mobileBlocked?: boolean;");
  });
});

describe("GlobeDashboard 배선", () => {
  it("자동 팝업 훅은 데스크톱 지구본 화면에서만 부르고, 다른 양피지가 뜨면 미룬다", () => {
    const page = (src("../../GlobeDashboard.tsx") + src("../../globe/DashboardWatchers.tsx"));
    expect(page).toContain("useOfficialA4AutoPopup({");
    expect(page).toContain("mobileBlocked: mobileFlashBlocked,");
    expect(page).toContain("isPhoneUi,");
    // 기존 신속속보 양피지·게이트·심층 보고 등과 겹치지 않는다
    expect(page).toMatch(/suspended:[\s\S]{0,900}Boolean\(breakingFlash\)/);
    expect(page).toMatch(/suspended:[\s\S]{0,900}Boolean\(periodicBriefing\)/);
    expect(page).toMatch(/suspended:[\s\S]{0,900}Boolean\(deepDiveSession\)/);
  });

  it("A4 자동 팝업은 기존 OfficialRecordA4Modal 양식 하나로만 그리고, 모바일에서는 렌더하지 않는다", () => {
    const page = (src("../../GlobeDashboard.tsx") + src("../../globe/DashboardWatchers.tsx"));
    expect(page).toContain("const officialA4PopupRecord = officialA4AutoPopup.record;");
    expect(page).toMatch(
      /officialA4PopupRecord && !mobileFlashBlocked && !isPhoneUi \? \(\s*<OfficialRecordA4Modal/,
    );
    expect(page).toContain("records={[officialA4PopupRecord]}");
    expect(page).toContain("onClose={officialA4AutoPopup.dismiss}");
    // 새 큰 모달을 따로 만들지 않는다 — A4 양식 하나로 통일
    expect(page).not.toContain("DefenseKaniuReportModal");
  });

  it("MobileHomeView에는 A4 자동 팝업이 없다", () => {
    const home = src("../../MobileHomeView.tsx");
    expect(home).not.toContain("useOfficialA4AutoPopup");
    expect(home).not.toContain("OfficialRecordA4Modal");
  });
});

describe("첫 진입 「무엇을 볼까요?」 안내와 자동 알림창 겹침 방지", () => {
  it("안내가 열려 있으면 A4 자동 팝업은 미루고, 안내 중에 처음 본 원문은 폭주로 열지 않는다", () => {
    const page = (src("../../GlobeDashboard.tsx") + src("../../globe/DashboardWatchers.tsx"));
    expect(page).toContain("const autoAlertGateOpen = showModePicker || showPurposeJobGate;");
    expect(page).toMatch(/useOfficialA4AutoPopup\(\{[\s\S]{0,400}showPurposeJobGate \|\|/);
    expect(page).toContain("onboardingActive: showPurposeJobGate,");
    const hook = src("./useOfficialA4AutoPopup.ts");
    expect(hook).toContain("onboardingActive?: boolean;");
    expect(hook).toContain("const onboarding = onboardingActiveRef.current;");
    expect(hook).toContain("if (!onboarding) {");
    expect(hook).toContain("if (onboarding) continue;");
  });

  it("UKMTO 경보 제안과 해상 자동 브리프는 안내·모드 선택기가 열려 있으면 멈춘다", () => {
    const page = (src("../../GlobeDashboard.tsx") + src("../../globe/DashboardWatchers.tsx"));
    expect(page).toMatch(/useMaritimeAlertBriefs\(\{[\s\S]{0,200}autoAlertGateOpen \|\|/);
    expect(page).toMatch(/useAdsbEmergencyAlert\(\{[\s\S]{0,200}autoAlertGateOpen \|\|/);
    expect(page).toMatch(/useLogisticsStressSiren\(\{[\s\S]{0,120}autoAlertGateOpen \|\|/);
    expect(page).toMatch(/useAirRaidAutoLayer\(\{[\s\S]{0,160}autoAlertGateOpen \|\|/);
  });

  it("오버레이 배너 호스트는 안내 중 자동 배너 후보를 모두 막는다", () => {
    const host = src("../DashboardOverlayHost.tsx");
    expect(host).toContain("onboardingOpen: showPurposeJobGate,");
  });

  it("신쇍속보 양피지는 안내 중 열지 않고, 안내 중 이미 떠 있던 속보를 닫힌 직후 다시 열지 않는다", () => {
    const page = (src("../../GlobeDashboard.tsx") + src("../../globe/DashboardWatchers.tsx"));
    expect(page).toMatch(/useBreakingFlashController\(\{[\s\S]{0,200}showPurposeJobGate,/);
    const controller = src("./useBreakingFlashController.ts");
    expect(controller).toContain("showPurposeJobGate = false,");
    expect(controller).toContain("if (entryGate !== null || showModePicker || showPurposeJobGate) {");
    expect(controller).toContain("onboardingSkippedIdsRef.current.add(h.id);");
    expect(controller).toContain("!onboardingSkippedIdsRef.current.has(h.id) &&");
  });
});

describe("A4 자동 팝업 공유 표지", () => {
  it("열림/닫힘이 바뀔 때만 구독자에게 알린다", () => {
    expect(isA4AutoPopupOpen()).toBe(false);
    let calls = 0;
    const unsubscribe = subscribeA4AutoPopupOpen(() => {
      calls += 1;
    });
    setA4AutoPopupOpen(true);
    setA4AutoPopupOpen(true);
    expect(isA4AutoPopupOpen()).toBe(true);
    expect(calls).toBe(1);
    setA4AutoPopupOpen(false);
    expect(isA4AutoPopupOpen()).toBe(false);
    expect(calls).toBe(2);
    unsubscribe();
    setA4AutoPopupOpen(true);
    expect(calls).toBe(2);
  });
});
