import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  DISCLAIMER_KO,
  DISCLAIMER_LINE_EN,
  DISCLAIMER_LINE_KO,
  LegalDisclaimerFooter,
} from "@/components/LegalDisclaimerFooter";

/**
 * 2026-12-19 — 실험실 플래그 뒤에 있던 트레이더용 화면을 일반 화면으로 올렸다(필성 지시).
 * 시장 반응 판정 카드, 해운 운임 띠, 확전 신호 배너, 상시 면책 한 줄이 다시 숨지 않게 지킨다.
 */
const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("시장 반응 판정 카드", () => {
  const src = read("./EventMarketReactionCard.tsx");

  it("실험실 플래그로 숨기지 않는다", () => {
    expect(src).not.toContain("SHOW_INVESTMENT_UI");
    expect(src).not.toContain("@/lib/investmentUi");
  });

  it("이름표는 「사건 ↔ 시장」이고 예전 「전쟁 ↔ 이익」은 없다", () => {
    expect(src).toContain('"사건 ↔ 시장"');
    expect(src).not.toContain("전쟁 ↔ 이익");
    expect(read("./MobileAlertFeed.tsx")).not.toContain("전쟁 ↔ 이익");
  });

  it("반응이 없으면 접어 두고, 영향·약한 반응일 때만 종목 표를 펼친다", () => {
    expect(src).toContain('setExpanded(data.verdict === "impact" || data.verdict === "mild");');
  });

  it("면 색은 디자인 토큰을 쓴다 — 그라데이션·임의 hex 없음", () => {
    expect(src).not.toMatch(/bg-gradient|from-black|amber-950/);
  });
});

describe("해운 운임 띠", () => {
  it("폰 시장 데스크에서도 실험실 플래그 없이 뜬다", () => {
    const src = read("./FinintTicker.tsx");
    expect(src).not.toContain("SHOW_INVESTMENT_UI");
  });
});

describe("확전 신호 배너", () => {
  it("속보 배너가 떠 있는 동안은 같은 자리에서 감춘다", () => {
    const host = read("./globe/DashboardOverlayHost.tsx");
    expect(host).toContain("cv-escalation-slot");
    const css = read("../app/globals.css");
    expect(css).toContain("body:has([data-flash-banner]) .cv-escalation-slot");
  });

  it("면은 불투명 토큰이고 예전 호박색 반투명 바탕은 없다", () => {
    const src = read("./EscalationSignalPanel.tsx");
    expect(src).toContain("bg-cv-bg");
    expect(src).not.toMatch(/bg-\[#12100a\]|amber-\d{2,3}/);
  });

  it("저장본에 남은 OFF를 한 번 ON으로 되돌린다", () => {
    const prefs = read("../lib/layerPrefs.ts");
    expect(prefs).toContain('"straitdesk-escalation-default-on-v1"');
    expect(prefs).toContain("settleEscalationDefaultOn(");
  });
});

describe("상시 면책 한 줄", () => {
  it("한 줄짜리 고지를 그리고, 예전 «실험 화면» 문구는 없다", () => {
    const ko = renderToStaticMarkup(createElement(LegalDisclaimerFooter, { lang: "ko" }));
    expect(ko).toContain("data-legal-disclaimer");
    expect(ko).toContain(DISCLAIMER_LINE_KO);
    expect(DISCLAIMER_LINE_KO).toContain("투자 조언 아님");
    expect(DISCLAIMER_LINE_EN).toContain("not investment advice");
    expect(DISCLAIMER_KO).not.toContain("실험");
    const en = renderToStaticMarkup(createElement(LegalDisclaimerFooter, { lang: "en" }));
    expect(en).not.toMatch(/[가-힣]/);
  });

  it("데스크톱은 지구본 아래 기둥 맨 아래, 폰은 시장 화면 맨 아래에 붙는다", () => {
    const host = read("./globe/DashboardOverlayHost.tsx");
    expect(host).toContain("<LegalDisclaimerFooter lang={labelLanguage} />");
    const mobile = read("./mobile/MobileMarketDesk.tsx");
    expect(mobile).toContain("<LegalDisclaimerFooter lang={lang} />");
  });
});
