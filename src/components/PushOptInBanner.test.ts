import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 「상황이 바뀌면 알려드릴까요?」 배너 (2026-12-26).
 * - 랜딩 히어로를 보는 시간까지 체류 시간에 넣으면 입장 직후 뜨므로, 히어로가 걷힌 뒤부터 센다.
 * - 우측 하단 고정이라 시그널 데스크의 「매일 07:00 브리핑 받기」 버튼을 덮지 않게 그 버튼 위로 올린다.
 */
describe("상황 변화 알림 배너 — 노출 시점과 자리", () => {
  const src = readFileSync(new URL("./PushOptInBanner.tsx", import.meta.url), "utf8");

  it("랜딩 히어로가 덮고 있는 동안에는 체류 타이머를 걸지 않는다", () => {
    expect(src).toContain("useLandingCurtainActive");
    expect(src).toMatch(/if \(landingCurtainActive\) return;/);
    // 타이머 이펙트가 랜딩 상태를 의존성으로 받는다
    expect(src).toMatch(/\}, \[landingCurtainActive\]\);/);
  });

  it("브리핑 신청 버튼을 찾아 그 위로 올린다", () => {
    expect(src).toContain("[data-desk-briefing-signup]");
    expect(src).toContain("getBoundingClientRect");
    expect(src).toContain("data-push-optin-lift");
  });
});

describe("상황 변화 알림 배너 — 다른 안내와 겹치지 않는다 (2026-12-26)", () => {
  const src = readFileSync(new URL("./PushOptInBanner.tsx", import.meta.url), "utf8");
  const stack = readFileSync(new URL("./BottomIntelStack.tsx", import.meta.url), "utf8");
  const toast = readFileSync(new URL("./LayerCapToast.tsx", import.meta.url), "utf8");
  const modes = readFileSync(
    new URL("./globe/ModeSelectorDropdown.tsx", import.meta.url),
    "utf8",
  );

  it("타이머가 울리면 바로 띄우지 않고, 다른 안내가 비면 그때 띄운다", () => {
    expect(src).toContain("isOtherNonUrgentNoticeActive(\"pushOptIn\")");
    expect(src).toContain("subscribeNonUrgentNotices");
    expect(src).toContain('setWantShow("web")');
    expect(src).toContain('setWantShow("native")');
    expect(src).toContain("if (!wantShow || otherNoticeActive) return;");
  });

  it("다른 코치마크·토스트가 떠 있으면 배너를 감춘다", () => {
    expect(src).toContain("if (!visible || otherNoticeActive) return null;");
    expect(src).toContain('claimNonUrgentNotice("pushOptIn")');
  });

  it("「뉴스 창 내리기」 코치마크·자동 강등 토스트·모드 토스트가 자기 자리를 잡는다", () => {
    expect(stack).toContain('claimNonUrgentNotice("intelDragHint")');
    expect(toast).toContain('claimNonUrgentNotice("layerCapToast")');
    expect(modes).toContain('claimNonUrgentNotice("modeToast")');
  });
});
