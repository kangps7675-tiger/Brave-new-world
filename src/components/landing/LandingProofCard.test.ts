import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LandingProofCard } from "@/components/landing/LandingProofCard";
import { EMAIL_CONSENT } from "@/lib/emailConsent";
import { exampleLandingCase, type LandingCaseCard } from "@/lib/landingLiveCase";

const root = process.cwd();

function liveCase(over: Partial<LandingCaseCard> = {}): LandingCaseCard {
  return {
    kind: "live",
    verdict: "confirmed",
    independentCount: 3,
    sourceNames: ["Reuters", "AP", "BBC"],
    title: "Iran closes Strait of Hormuz to tanker traffic",
    line: null,
    titleUntranslated: false,
    at: Date.UTC(2026, 11, 22, 10, 0, 0),
    todayKst: true,
    lat: 26.5,
    lng: 56.3,
    caseId: "c1",
    ...over,
  };
}

function html(card: LandingCaseCard, lang: "ko" | "en" = "ko"): string {
  return renderToStaticMarkup(createElement(LandingProofCard, { card, lang }));
}

describe("LandingProofCard", () => {
  it("확인된 실제 사건에는 이메일 칸과 동의 문구가 선다", () => {
    const out = html(liveCase());
    expect(out).toContain("data-landing-proof-email");
    expect(out).toContain(EMAIL_CONSENT.ko.label);
    expect(out).toContain('type="email"');
    expect(out).toContain('type="checkbox"');
  });

  it("시세를 받기 전에는 차트 칸 없이 서고 기사 시각 문구도 없다", () => {
    const out = html(liveCase());
    expect(out).toContain('data-with-chart="false"');
    expect(out).not.toContain("<svg");
  });

  it("영어 화면은 영어 동의 문구를 쓴다", () => {
    expect(html(liveCase(), "en")).toContain(EMAIL_CONSENT.en.label);
  });

  it("예시 카드와 단독 보도·자료 없음 사건에는 아무것도 그리지 않는다", () => {
    expect(html(exampleLandingCase("ko"))).toBe("");
    expect(html(liveCase({ verdict: "solo" }))).toBe("");
    expect(html(liveCase({ verdict: "nodata" }))).toBe("");
  });
});

describe("연결", () => {
  const card = readFileSync(join(root, "src/components/landing/LandingLiveCaseCard.tsx"), "utf8");
  const proof = readFileSync(join(root, "src/components/landing/LandingProofCard.tsx"), "utf8");

  it("히어로의 오늘 사건 줄 바로 아래에 증거 카드를 건다", () => {
    expect(card).toContain("<LandingProofCard");
    expect(card.indexOf("<LiveCaseRow")).toBeLessThan(card.indexOf("<LandingProofCard"));
  });

  it("기존 구독 API를 그대로 쓰고 숨은 칸 이름을 company로 되돌리지 않는다", () => {
    expect(proof).toContain('"/api/email/subscribe"');
    expect(proof).toContain("EMAIL_HONEYPOT_FIELD");
    expect(proof).not.toMatch(/name="company"/);
  });

  it("사라·팔라는 말과 원인 단정 문구를 쓰지 않는다", () => {
    // 설명 주석은 빼고 화면에 나가는 코드만 본다
    const code = proof.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/매수|매도|사라|팔라|때문에 올랐|때문에 내렸/);
  });

  it("랜딩 색 규칙을 지킨다 — hex 없이 cv 토큰만", () => {
    expect(proof).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
