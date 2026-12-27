import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";

function desk(lang: "ko" | "en" = "ko", initialSignalCategory?: "all" | "macro" | "energy" | "trade" | "security") {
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
      initialSignalCategory,
    }),
  );
}

/**
 * 2026-12-26 대개편 — 우측 창은 「속보」 하나만 둔다.
 * 탭 네 칸(시그널·인물·예측시장·보고서함)은 사라지고, 그 내용은 하단 서랍으로 내려갔다.
 */
describe("속보 창 — 탭 하나", () => {
  it("옛 네 탭은 없고 속보·시그널 갈래 탭과 목록 패널이 선다", () => {
    const html = desk();
    expect(html).not.toContain("data-desk-tabs");
    expect(html).not.toContain('data-desk-tab="voices"');
    expect(html).not.toContain('data-desk-tab="market"');
    expect(html).not.toContain('data-desk-tab="reports"');
    expect(html).toContain('data-desk-panel="flash"');
    expect(html).toContain("data-desk-signal-tabs");
    expect(html).toContain('data-desk-cat-tab="all"');
    for (const label of ["전체", "거시·국채", "에너지·해운", "통상·제재", "안보·전보"]) {
      expect(html).toContain(label);
    }
    // 2026-12-28: 속보 / 시그널 두 갈래 탭이 목록 맨 위에 선다 (옛 인물·예측시장·보고서함 탭은 없다)
    expect(html).toContain("data-desk-kind-tabs");
    expect(html).toContain('data-desk-kind-tab="flash"');
    expect(html).toContain('data-desk-kind-tab="signal"');
    expect(html).not.toContain("<span>예측시장</span>");
    expect(html).not.toContain("<span>보고서함</span>");
  });

  it("머리말은 속보 / FLASHES다", () => {
    expect(desk("ko")).toContain(">속보<");
    expect(desk("en")).toContain(">FLASHES<");
  });

  it("영어 화면에서도 카테고리 이름이 영어로 나온다", () => {
    const html = desk("en");
    for (const label of ["All", "Macro · Rates", "Energy · Shipping", "Trade · Sanctions", "Security · Dispatches"]) {
      expect(html).toContain(label);
    }
  });

  it("메일 신청 줄은 카테고리 칩보다 아래에 선다", () => {
    const html = desk();
    expect(html.indexOf("data-desk-briefing-signup")).toBeGreaterThan(html.indexOf("data-desk-signal-tabs"));
  });

  it("속보가 없으면 판정 막대를 그리지 않고 숫자만 남긴다", () => {
    const html = desk();
    expect(html).toContain("data-flash-verdict-summary");
    expect(html).not.toContain("data-flash-verdict-bar");
  });
});
