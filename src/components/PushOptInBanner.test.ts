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
