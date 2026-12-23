import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";

function desk(lang: "ko" | "en" = "ko") {
  return renderToString(
    createElement(LiveFlashDesk, {
      lang,
      items: [],
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => {},
      onClose: () => {},
      onBackToInbox: () => {},
      onGoToLocation: () => {},
      onOpenBriefingSignup: () => {},
    }),
  );
}

describe("속보 데스크 탭", () => {
  it("속보·인물·예측시장·보고서함 네 탭이 서고 첫 탭이 먼저 열린다", () => {
    const html = desk();
    expect(html).toContain("data-desk-tabs");
    expect(html).toContain("보고서함");
    expect(html).toContain("<span>시그널</span>");
    for (const id of ["flash", "voices", "market", "reports"]) {
      expect(html).toContain(`data-desk-tab="${id}"`);
    }
    expect(html).toContain('data-desk-panel="flash"');
    expect(html).not.toContain('data-desk-panel="voices"');
  });

  it("영어 화면에서도 탭 이름이 영어로 나온다", () => {
    const html = desk("en");
    expect(html).toContain("Signal");
    expect(html).toContain("People");
    expect(html).toContain("Markets");
    expect(html).toContain("Reports");
  });

  it("메일 신청 줄은 탭 줄보다 아래에 선다", () => {
    const html = desk();
    expect(html.indexOf("data-desk-briefing-signup")).toBeGreaterThan(html.indexOf("data-desk-tabs"));
  });

  it("속보가 없으면 판정 막대를 그리지 않고 숫자만 남긴다", () => {
    const html = desk();
    expect(html).toContain("data-flash-verdict-summary");
    expect(html).not.toContain("data-flash-verdict-bar");
  });
});
