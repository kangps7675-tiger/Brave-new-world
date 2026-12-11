import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileTodayCards } from "@/components/mobile/MobileTodayCards";
import { MobilePredictCard } from "@/components/mobile/MobilePredictCard";
import { MobileDailyStampCard } from "@/components/mobile/MobileDailyStampCard";
import { MobileAppTabBar } from "@/components/mobile/MobileAppTabBar";
import { MobileEmailSignup } from "@/components/mobile/MobileEmailSignup";
import { MobileMoreTab } from "@/components/mobile/MobileMoreTab";
import { DEEP_REPORT_CATEGORIES } from "@/lib/deepReportCategories";
import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";

const row: MobileFeedRow = {
  id: "a",
  title: "호르무즈 통항 중단",
  place: "호르무즈",
  at: Date.now(),
  lat: 26.6,
  lng: 56.3,
  verdict: "confirmed",
  sourceCount: 2,
  docCount: 1,
  summary: "나포.",
};

describe("모바일 위젯 렌더 스모크", () => {
  it("오늘 3장", () => {
    const html = renderToString(
      createElement(MobileTodayCards, {
        rows: [row],
        en: false,
        onOpen: () => {},
        watch: {},
        onToggleWatch: () => {},
        changes: [],
        onAcknowledge: () => {},
        onOpenMail: () => {},
      }),
    );
    expect(html).toContain("오늘 핵심 3장");
    // 확인 상태를 푸는 해설 힌트 — 카드가 들고 온 매체 수만 말한다
    expect(html).toContain("왜 이 상태인가요?");
    expect(html).toContain("서로 다른 매체 2곳이 같은 일을 따로 보도했어요.");
    // 진도 줄과 브리핑 확인 버튼
    expect(html).toContain("data-mobile-today-progress");
    expect(html).toContain("오늘 핵심 1장 중 0장 읽음");
    expect(html).toContain("data-mobile-today-learn");
    expect(html).toContain("브리핑 확인");
  });

  it("오늘 3장 — 영어로도 같은 자리에 같은 설명이 붙는다", () => {
    const html = renderToString(
      createElement(MobileTodayCards, {
        rows: [row],
        en: true,
        onOpen: () => {},
        watch: {},
        onToggleWatch: () => {},
        changes: [],
        onAcknowledge: () => {},
        onOpenMail: () => {},
      }),
    );
    expect(html).toContain("Why this status?");
    expect(html).toContain("2 different outlets each reported it.");
    expect(html).toContain("0 of 1 cards read today");
    expect(html).toContain("Mark checked");
  });

  it("예측 카드 — 물음이 없으면 예측 칸은 빠지고 확인 카드만 남는다", () => {
    const html = renderToString(createElement(MobilePredictCard, { en: false }));
    expect(html).not.toContain("오늘의 예측");
    expect(html).toContain("data-mobile-daily-stamp");
  });

  it("오늘 브리핑 확인 — 아직 표시 전이면 오늘 확인 전과 웹 안내가 보인다", () => {
    const html = renderToString(createElement(MobileDailyStampCard, { en: false }));
    expect(html).toContain("data-mobile-daily-stamp");
    expect(html).toContain('data-mobile-daily-stamp-done="false"');
    expect(html).toContain("오늘 확인 전");
    expect(html).toContain("한 장만 읽어도 오늘 확인으로 칩니다.");
    expect(html).toContain("연속 브리핑");
    // PC 웹 3D 지구본 후킹과 복사 버튼
    expect(html).toContain("방금 본 해협·군사 움직임");
    expect(html).toContain("data-mobile-daily-stamp-copy");
    expect(html).toContain("PC 웹 주소 복사");
  });

  it("오늘 브리핑 확인 — 영어 화면에는 같은 자리에 영어 문구가 온다", () => {
    const html = renderToString(createElement(MobileDailyStampCard, { en: true }));
    expect(html).toContain("Not checked yet");
    expect(html).toContain("One card is enough to check off today.");
    expect(html).toContain("in a row");
    expect(html).toContain("Copy PC link");
    expect(html).not.toContain("오늘 확인 전");
  });

  it("탭 배지", () => {
    const html = renderToString(
      createElement(MobileAppTabBar, { tab: "events", onTabChange: () => {}, en: false, eventsBadge: 2 }),
    );
    expect(html).toContain("data-mobile-events-badge");
  });

  it("메일 신청 칸", () => {
    const html = renderToString(createElement(MobileEmailSignup, { en: false }));
    expect(html).toContain("아침 브리핑 메일");
    expect(html).toContain("data-mobile-email-submit");
  });

  it("메일 신청 칸 — 심층 보고서 신청은 접힌 채로 7개 분야를 모두 담는다", () => {
    const html = renderToString(createElement(MobileEmailSignup, { en: false }));
    expect(html).toContain("data-mobile-deep-report");
    expect(html).toContain("심층 보고서 메일도 받기");
    expect(html).toContain("받을 분야 (요일마다 하나)");
    expect(html).toContain("심층 보고서도 함께 신청");
    expect(html).toContain("data-mobile-deep-submit");
    // 접힌 상태로 시작한다 — 아침 브리핑만 신청하는 사람의 화면을 가리지 않게
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    for (const c of DEEP_REPORT_CATEGORIES) {
      expect(html).toContain(`data-mobile-deep-category="${c.id}"`);
      expect(html).toContain(c.ko);
    }
    expect(html).toContain("일곱 개 다 고르기 (매일 한 통)");
  });

  it("메일 신청 칸 — 영어 화면도 같은 7개 분야를 영어로 보여 준다", () => {
    const html = renderToString(createElement(MobileEmailSignup, { en: true }));
    expect(html).toContain("In-depth report emails too");
    expect(html).toContain("Topics (one per weekday)");
    expect(html).toContain("Request in-depth reports too");
    expect(html).toContain("Select all seven (one a day)");
    for (const c of DEEP_REPORT_CATEGORIES) {
      expect(html).toContain(c.en.replace(/&/g, "&amp;"));
    }
    expect(html).toContain(">Mon<");
    expect(html).toContain(">Sun<");
  });

  it("더보기 탭은 메일 신청과 심층 보고서 신청을 함께 보여 준다", () => {
    const html = renderToString(
      createElement(MobileMoreTab, {
        en: false,
        docs: [],
        onOpenSub: () => {},
        onLanguageToggle: () => {},
        hasWarFlows: false,
      }),
    );
    expect(html).toContain("data-mobile-email-signup");
    expect(html).toContain("data-mobile-deep-report");
    expect(html).toContain("최근 이틀 안에 새로 올라온 공식 문서나 성명이 없습니다.");
  });
});
