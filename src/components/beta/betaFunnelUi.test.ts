import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type FC, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { ProFeatureGate } from "@/components/beta/ProFeatureGate";
import { ProEarlyBirdModal } from "@/components/beta/ProEarlyBirdModal";
import { EmailLeadModal } from "@/components/beta/EmailLeadModal";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

const PREV_POLAR = process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;

afterEach(() => {
  if (PREV_POLAR === undefined) delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
  else process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL = PREV_POLAR;
});

type GateProps = {
  lang: "ko" | "en";
  feature: string;
  preview: ReactNode;
  unlocked?: boolean;
};

function gate(opts: { en?: boolean; unlocked?: boolean } = {}): string {
  // children 이 필수 prop 인 컴포넌트는 createElement 3번째 인자와 타입이 겹치지 않아 FC 로 좁혀 그린다
  const Gate = ProFeatureGate as unknown as FC<GateProps>;
  return renderToStaticMarkup(
    createElement(
      Gate,
      {
        lang: opts.en ? "en" : "ko",
        feature: "demo-panel",
        preview: createElement("span", { "data-demo-preview": "1" }, "TOP METRIC 42"),
        unlocked: opts.unlocked,
      },
      createElement("span", { "data-demo-locked": "1" }, "FULL HISTORY"),
    ),
  );
}

function modal(opts: { open?: boolean; en?: boolean } = {}): string {
  return renderToStaticMarkup(
    createElement(ProEarlyBirdModal, {
      open: opts.open ?? true,
      lang: opts.en ? "en" : "ko",
      onClose: () => {},
    }),
  );
}

describe("ProFeatureGate — 베타 Pro 맛보기 잠금", () => {
  it("잠겨 있으면 실제 상단 지표(preview)는 보이고 전체 이력(children)은 잠금 줄 뒤로 간다", () => {
    const html = gate();
    expect(html).toContain('data-pro-gate="demo-panel"');
    expect(html).toContain('data-pro-gate-state="locked"');
    expect(html).toContain("data-demo-preview");
    expect(html).toContain("TOP METRIC 42");
    expect(html).not.toContain("data-demo-locked");
    expect(html).not.toContain("FULL HISTORY");
    expect(html).toContain('data-pro-lock-footer="demo-panel"');
    expect(html).toContain("전체 이력 · 상세 보기 잠금");
    expect(html).toContain("베타 Pro 미리보기");
  });

  it("열려 있으면 잠금 줄 없이 상단 지표와 전체 이력을 함께 그린다", () => {
    const html = gate({ unlocked: true });
    expect(html).toContain('data-pro-gate-state="open"');
    expect(html).toContain("TOP METRIC 42");
    expect(html).toContain("FULL HISTORY");
    expect(html).not.toContain("data-pro-lock-footer");
    expect(html).not.toContain("베타 테스터 무료 열기");
  });

  it("로컬 저장소가 없는 SSR 에서도 잠김이 기본값이다", () => {
    expect(gate()).toContain('data-pro-gate-state="locked"');
  });

  it("체크아웃 주소가 없으면 베타 테스터 무료 열기와 얼리버드 예약을 둘 다 보여 준다", () => {
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    const html = gate();
    expect(html).toContain("베타 테스터 무료 열기");
    expect(html).toContain("얼리버드 $29 예약");
    expect(html).toContain('data-pro-beta-unlock="demo-panel"');
    expect(html).toContain('data-pro-earlybird-open="demo-panel"');
  });

  it("체크아웃 주소가 있으면 EARLY BIRD $29/mo 단추만 연다", () => {
    process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL = "https://buy.polar.sh/polar_cl_early";
    const html = gate();
    expect(html).toContain("얼리버드 $29/월");
    expect(html).not.toContain("베타 테스터 무료 열기");
    expect(html).not.toContain("data-pro-beta-unlock");
  });

  it("영어 화면에는 한국어가 새지 않는다", () => {
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    const html = gate({ en: true });
    expect(html).toContain("Full history · drill-down locked");
    expect(html).toContain("Open free as a beta tester");
    expect(html).toContain("Reserve Early Bird $29");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("잠금 줄의 단추는 기기 저장소를 바꾸고 익명 Pro 이벤트만 남긴다 — 직접 fetch 는 없다", () => {
    const src = read("src/components/beta/ProFeatureGate.tsx");
    expect(src).toContain("unlockProPreview()");
    expect(src).toContain("openProEarlyBirdModal()");
    expect(src).toContain("trackProGateClick(feature, labelLang)");
    expect(src).toContain("trackProFreePreviewClick(feature, labelLang)");
    expect(src).not.toContain("fetch(");
  });
});

describe("ProEarlyBirdModal — $29 얼리버드 · FREE / PRO 2단 비교", () => {
  it("닫혀 있으면 아무것도 그리지 않는다", () => {
    expect(modal({ open: false })).toBe("");
  });

  it("확정 가격을 그대로 적는다 — 첫 2개월 $29/월 → 이후 $49/월", () => {
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    const html = modal();
    expect(html).toContain("data-pro-earlybird-modal");
    expect(html).toContain('data-earlybird-mode="waitlist"');
    expect(html).toContain("$29");
    expect(html).toContain("첫 2개월");
    expect(html).toContain("$49");
    expect(html).toContain("베타 얼리버드 — Pro 요금제");
    expect(html).toContain(">FREE<");
    expect(html).toContain(">PRO<");
  });

  it("FREE 5줄과 PRO 6줄을 줄로 적는다 — 무료 칸이 체크인 줄은 FREE 줄뿐이다", () => {
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    const html = modal();
    expect(html.match(/data-earlybird-row="free"/g)?.length).toBe(5);
    expect(html.match(/data-earlybird-row="pro"/g)?.length).toBe(6);
    expect(html).toContain("인프라");
    expect(html).toContain("LIVE");
    expect(html).toContain("속보 헤드라인");
    expect(html).toContain("원문 링크");
    expect(html).toContain("A4 브리프 3줄 요약");
    expect(html).toContain("풀스크린 시장 보드");
    expect(html).toContain("교차확인");
    expect(html).toContain("FLASH");
    expect(html).toContain("A4 심층 보고서");
    expect(html).toContain("72h");
    expect(html).toContain("연례·기획보고서");
  });

  it("베타 선공개는 beta-open · 예정은 planned — 각주로 솔직하게 밝힌다", () => {
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    const html = modal();
    expect(html.match(/data-earlybird-pro-state="beta-open"/g)?.length).toBe(4);
    expect(html.match(/data-earlybird-pro-state="planned"/g)?.length).toBe(2);
    expect(html).not.toContain('data-earlybird-pro-state="gated"');
    expect(html).not.toContain('data-earlybird-pro-state="limited"');
    expect(html).toContain("data-earlybird-beta-note");
    expect(html).toContain("data-earlybird-planned-note");
    expect(html).toContain("data-earlybird-pro-heading");
    expect(html).toContain("PRO에서 열리는 것");
    expect(html).toContain("† 베타 기간 중 먼저 공개 · ◇ 예정");
    expect(html).toContain("베타 기간 중 먼저 열어 둔 Pro 기능");
    expect(html).toContain("Polar.sh 결제가 열리면 Pro 전용으로 잠깁니다");
    expect(html).toContain("아직 앱에 없는 예정 기능");
    expect(html).toContain("정식 출시 때 Pro 전용으로 전환합니다");
    expect(html).toContain("◇");
    expect(html).toContain("지금은 예약만 · 청구 없음");
    // 결제는 아직 열리지 않았다 — 출시 준비 중 · Polar.sh 연동 대기
    expect(html).toContain("data-earlybird-payment-status");
    expect(html).toContain("출시 준비 중 · Polar.sh 연동 대기");
  });

  it("DESK 는 결제창 없이 문의 연락처만 둔다 — 월 $199~ · mailto", () => {
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    const html = modal();
    expect(html).toContain("data-earlybird-desk");
    expect(html).toContain('data-earlybird-desk-contact');
    expect(html).toContain('href="mailto:contact@crosscheckglobe.com"');
    expect(html).toContain("$199");
    expect(html).toContain("문의");
    expect(html).not.toContain("data-desk-checkout");
  });

  it("체크아웃 링크가 없으면 이메일 예약 폼을 띄운다 — 주소·동의·숨은 칸", () => {
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    const html = modal();
    expect(html).toContain("data-earlybird-waitlist");
    expect(html).toContain("data-earlybird-form");
    expect(html).toContain('name="email"');
    expect(html).toContain('name="cv_hp_ref"');
    expect(html).toContain("이메일 수집·이용에 동의합니다");
    expect(html).toContain("얼리버드 $29 예약");
    expect(html).not.toContain("data-earlybird-checkout");
  });

  it("체크아웃 링크가 있으면 Polar.sh 체크아웃 단추를 띄우고 예약 폼은 숨긴다", () => {
    process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL = "https://buy.polar.sh/polar_cl_early";
    const html = modal();
    expect(html).toContain('data-earlybird-mode="checkout"');
    expect(html).toContain("data-earlybird-checkout");
    expect(html).toContain('data-earlybird-checkout-link');
    expect(html).toContain('href="https://buy.polar.sh/polar_cl_early"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Polar.sh에서 얼리버드 시작");
    expect(html).not.toContain("data-earlybird-form");
  });

  it("위험한 체크아웃 주소는 링크로 그리지 않는다", () => {
    process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL = "javascript:alert(1)";
    const html = modal();
    expect(html).toContain('data-earlybird-mode="waitlist"');
    expect(html).not.toContain("javascript:alert");
    expect(html).not.toContain("data-earlybird-checkout-link");
  });

  it("영어 화면에는 한국어가 새지 않는다", () => {
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    const html = modal({ en: true });
    expect(html).toContain("first 2 months");
    expect(html).toContain("Reserve Early Bird $29");
    expect(html).toContain("Full-screen Markets board");
    expect(html).toContain("Cross-check");
    expect(html).toContain("Annual &amp; feature reports");
    expect(html).toContain("awaiting Polar.sh billing");
    expect(html).toContain("opened early during the beta");
    expect(html).toContain("planned features not in the app yet");
    expect(html).toContain("inquiries only");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("예약은 기존 /api/email/subscribe 로 consent:true · tier:\"earlybird\" 를 보낸다", () => {
    const src = read("src/components/beta/ProEarlyBirdModal.tsx");
    expect(src).toContain('fetch("/api/email/subscribe"');
    expect(src).toContain("consent: true");
    expect(src).toContain('tier: "earlybird"');
    expect(src).toContain("markEarlyBirdReserved()");
    expect(src).toContain("useDialog");
  });
});

describe("EmailLeadModal — 가운데 이메일 창", () => {
  it("한국어 창에 입력칸·동의·큰 닫기 단추가 있다", () => {
    const html = renderToStaticMarkup(createElement(EmailLeadModal, { lang: "ko", forceOpen: true }));
    expect(html).toContain("data-email-lead-modal");
    expect(html).toContain("data-email-lead-input");
    expect(html).toContain("data-email-lead-consent");
    expect(html).toContain("data-email-lead-submit");
    expect(html).toContain("data-email-lead-dismiss");
    expect(html).toContain("7일간 닫기");
    expect(html).toContain("이메일 수집·이용에 동의합니다");
    expect(html).toContain("h-10 w-10");
  });

  it("영어 창에는 한국어가 새지 않는다(동의 문구 제외)", () => {
    const html = renderToStaticMarkup(createElement(EmailLeadModal, { lang: "en", forceOpen: true }));
    expect(html).toContain("Close for 7 days");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("모달이다 — aria-modal 과 dialog 역할을 쓴다", () => {
    const html = renderToStaticMarkup(createElement(EmailLeadModal, { lang: "ko", forceOpen: true }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
  });

  it("조건이 맞지 않으면 그리지 않는다", () => {
    const html = renderToStaticMarkup(createElement(EmailLeadModal, { lang: "ko" }));
    expect(html).toBe("");
  });

  it("신청은 랜딩과 같은 API·동의 문구를 쓰고, 닫기는 7일 쿨다운을 건다", () => {
    const src = read("src/components/beta/EmailLeadModal.tsx");
    expect(src).toContain('fetch("/api/email/subscribe"');
    expect(src).toContain("consent: true");
    expect(src).toContain("EMAIL_CONSENT");
    expect(src).toContain("EMAIL_HONEYPOT_FIELD");
    expect(src).toContain("markEmailLeadHandled();");
    expect(src).toContain("dismissEmailLeadPrompt()");
  });

  it("새 hex 색을 쓰지 않고 cv 토큰만 쓴다", () => {
    const src = read("src/components/beta/EmailLeadModal.tsx");
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe("베타 퍼널 배선 — 이 화면 저 화면 같은 상태를 쓴다", () => {
  it("A4 공식 원문 창을 열 때마다 연 횟수를 센다", () => {
    const src = read("src/components/globe/OfficialRecordA4Modal.tsx");
    expect(src).toContain('import { recordA4Open } from "@/lib/betaFunnel";');
    expect(src.match(/recordA4Open\(\)/g)?.length).toBe(1);
  });

  it("구독 API 는 얼리버드 표(tier)를 그대로 워커에 넘긴다", () => {
    const src = read("src/app/api/email/subscribe/route.ts");
    expect(src).toContain("tier?: unknown;");
    expect(src).toContain("tier: typeof body.tier");
  });

  it("데스크톱·모바일 매크로 패널이 같은 tasteLock 을 쓴다", () => {
    expect(read("src/components/globe/macro/MacroDeskStrip.tsx")).toContain("tasteLock");
    expect(read("src/components/globe/macro/LiquidityCotStrip.tsx")).toContain("tasteLock");
    const mobile = read("src/components/mobile/MobileMarketDesk.tsx");
    expect(mobile.match(/tasteLock/g)?.length).toBe(2);
  });

  it("상단 크롬에 PRO · EARLY BIRD $29 배지와 알림·브리핑 손잡이가 있다", () => {
    const chrome = read("src/components/globe/DashboardTopChrome.tsx");
    expect(chrome).toContain("data-beta-pro-badge");
    expect(chrome).toContain("openProEarlyBirdModal()");
    expect(chrome).toContain("EARLY BIRD $29");
    expect(chrome).toContain("requestEmailLeadPrompt()");
    expect(chrome).toContain("알림·브리핑 받기");
  });

  it("GlobeDashboard 가 퍼널 자리를 지구본 전역에 한 번만 둔다", () => {
    const dash = (read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx"));
    expect(dash).toContain('import("@/components/beta/BetaFunnelHost")');
    expect(dash.match(/<BetaFunnelHost/g)?.length).toBe(1);
    expect(dash).toContain("noteCaseFile(");
  });

  it("호스트는 이메일 창과 얼리버드 창을 같은 상태로 연다", () => {
    const src = read("src/components/beta/BetaFunnelHost.tsx");
    expect(src).toContain("<EmailLeadModal");
    expect(src).toContain("<ProEarlyBirdModal");
    expect(src).toContain("snapshot.proModalOpen");
    expect(src).toContain("closeProEarlyBirdModal");
  });
});
