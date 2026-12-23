import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MobileHomeView } from "@/components/MobileHomeView";
import { MobileTodayCards } from "@/components/mobile/MobileTodayCards";
import { MobileSignalStripView } from "@/components/mobile/MobileSignalStrip";
import { MobileMapTab } from "@/components/mobile/MobileMapTab";
import { MobileMoreTab } from "@/components/mobile/MobileMoreTab";
import { MobileEmailSignup } from "@/components/mobile/MobileEmailSignup";
import { SituationSummaryBar } from "@/components/intel/SituationSummaryBar";
import { CrinkWatchWindow } from "@/components/globe/CrinkWatchWindow";
import { summaryRepeatsTitle } from "@/lib/mobileApp/todayCards";
import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";
import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialRecord } from "@/lib/officialRecords";
import { assessEscalation, type EscalationAssessment } from "@/lib/intel/escalationAssessment";
import type { IntelWatch } from "@/components/intel/useIntelWatch";
import { assessTheaters } from "@/lib/intel/theaterWarnings";
import { summarizeSituations } from "@/lib/intel/situationSummary";

/**
 * 2026-12-20 모바일(390×844) UI 대청소 — 5대 정리의 회귀 방지.
 */

const NOW = Date.UTC(2026, 11, 20, 1, 0);

function feedRow(over: Partial<MobileFeedRow> = {}): MobileFeedRow {
  return {
    id: "e1",
    title: "우크라이나 드론이 노보로시야 고속도로에서 자포로제의 수장인 버스를 공격했습니다…",
    place: "Zaporizhzhia",
    at: NOW,
    lat: 47.84,
    lng: 35.14,
    verdict: "confirmed",
    sourceCount: 8,
    docCount: 1,
    summary: "나포.",
    ...over,
  };
}

function todayCards(props: Partial<Parameters<typeof MobileTodayCards>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(MobileTodayCards, {
      rows: [feedRow()],
      en: false,
      onOpen: () => {},
      watch: {},
      onToggleWatch: () => {},
      changes: [],
      onAcknowledge: () => {},
      onOpenMail: () => {},
      ...props,
    }),
  );
}

describe("① 사건 탭 첫 화면 — 지금 전선은 두 줄 요약, 미니 지도는 기본 접힘", () => {
  const home = () =>
    renderToStaticMarkup(
      createElement(MobileHomeView, {
        labelLanguage: "ko",
        onLabelLanguageChange: () => {},
        mapItems: [],
        onOpenCase: () => {},
        newsPool: [],
        tab: "events",
        onTabChange: () => {},
      }),
    );

  it("미니 지도는 hidden으로 접혀 있고, 칩과 「지도에서 보기 →」가 보인다", () => {
    const html = home();
    expect(html).toMatch(/id="mobile-front-mini-map"[^>]*hidden/);
    expect(html).toContain('data-mobile-front-open-map');
    expect(html).toContain("지도에서 보기 →");
    for (const id of ["hormuz", "redSea", "blackSea", "korea", "ukraine"]) {
      expect(html, id).toContain(`data-mobile-front-chip="${id}"`);
    }
    // 미니 지도 그림 자체는 펼칠 수 있게 DOM에 남아 있다
    expect(html).toContain("data-mobile-front-map");
  });

  it("상황 요약은 폰에서 줄을 나눠 놓는다", () => {
    const html = home();
    expect(html).toContain("data-situation-stacked");
  });
});

describe("② 오늘 핵심 3장 — 빈 종이 공간·제목=요약 중복 제거", () => {
  it("캐러셀 트랙이 items-start라 카드가 늘어나지 않는다", () => {
    const html = todayCards();
    expect(html).toContain("items-start");
  });

  it("요약이 제목과 사실상 같으면 요약을 다시 찍지 않는다", () => {
    const title = "이란 전쟁 생중계: 테헤란, 전투 재개 시 미국에 위협 경고";
    const html = todayCards({ rows: [feedRow({ title, summary: `${title}…` })] });
    // 제목은 한 번 나오고(aria-label 포함), 말줄임 붙은 요약 문장은 따로 그리지 않는다
    expect(html).toContain(title);
    expect(html).not.toContain(`${title}…`);
  });

  it("내용이 다른 요약은 그대로 보여 준다", () => {
    const html = todayCards();
    expect(html).toContain("나포.");
  });

  it("같은 문장 판별 — 말줄임·공백·대소문자만 다르면 같다", () => {
    expect(summaryRepeatsTitle("호르무즈 해협 통항 중단", "호르무즈 해협 통항 중단…")).toBe(true);
    expect(summaryRepeatsTitle("Hormuz strait  shipping halted", "hormuz strait shipping halted.")).toBe(true);
    expect(summaryRepeatsTitle("호르무즈 해협 통항 중단", "나포.")).toBe(false);
    expect(summaryRepeatsTitle("짧은 제목", "짧은")).toBe(false);
    expect(summaryRepeatsTitle("제목", "")).toBe(false);
  });

  it("배지 줄은 판정 배지·축 배지 중심 — 위치 이름은 배지 줄에서 뺀다", () => {
    const intel: EscalationAssessment = assessEscalation({ title: "드론이 고속도로 버스를 공격" });
    const html = todayCards({
      rows: [feedRow({ place: "Zaporizhzhia" })],
      intelById: new Map([["e1", intel]]),
    });
    expect(html).toContain("data-mobile-today-status=\"confirmed\"");
    expect(html).not.toContain(">Zaporizhzhia<");
  });
});

describe("③ 핵심 신호 — 기본 두 줄 + 더 보기", () => {
  const record: OfficialRecord = {
    id: "unsc:1",
    docNumber: "S/2026/1",
    agency: "UN Security Council",
    source: "UN Security Council",
    sourceId: "unsc",
    publishedAt: "2026-12-19T00:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "Statement on the Strait of Hormuz",
    summary: "",
    excerpt: "",
    sourceUrl: "https://example.org/unsc",
    countries: ["IR"],
    matchedKeywords: ["hormuz"],
  };

  it("접힌 상태에서도 줄은 DOM에 있고, 앞 두 줄만 display:flex다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileSignalStripView, {
        en: false,
        tier1: [record],
        gas: { kind: "loading" },
        power: { kind: "loading" },
        bgp: { kind: "loading" },
        capex: [],
        onOpenA4: () => {},
        onOpenSheet: () => {},
        onOpenCase: () => {},
      }),
    );
    expect(html).toContain('data-mobile-signal="official-a4"');
    expect(html).toContain('data-mobile-signal="filings"');
    expect(html).toContain("data-mobile-signal-more-toggle");
    expect(html).toContain('aria-expanded="false"');
    // 늘 있는 줄(긴급공시·싱크탱크·동맹국 핵) 셋 중 첫 줄(긴급공시)까지 보이고 둘이 접힌다
    expect(html).toContain("더 보기 2건 ▾");
    expect(html).toMatch(/style="[^"]*display:flex[^"]*"[^>]*data-mobile-signal="official-a4"/);
    expect(html).toMatch(/style="[^"]*display:flex[^"]*"[^>]*data-mobile-signal="filings"/);
    expect(html).toMatch(/style="[^"]*display:none[^"]*"[^>]*data-mobile-signal="thinktank"/);
  });
});

describe("③ 지도 탭 — 전선 칩으로 들어오면 그 해역을 본다", () => {
  const item: StackItem = {
    id: "e1",
    source: "liveua",
    at: NOW - 3_600_000,
    title: "호르무즈 해협 통항 중단",
    place: "호르무즈",
    lat: 26.6,
    lng: 56.3,
    sea: "hormuz",
  };

  it("initialChip을 넘기면 그 전선을 보고 있다고 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileMapTab, { items: [item], initialChip: "hormuz", onOpen: () => {}, en: false }),
    );
    expect(html).toContain("호르무즈 쪽을 보고 있습니다.");
  });
});

describe("④ 더보기 — 메뉴가 맨 위, 메일·용어·문서는 접힌 한 줄", () => {
  const more = () =>
    renderToStaticMarkup(
      createElement(MobileMoreTab, {
        en: false,
        docs: [],
        onOpenSub: () => {},
        onLanguageToggle: () => {},
        hasWarFlows: true,
        onOpenCrinkWatch: () => {},
      }),
    );

  it("「앱 안에서」가 메일 신청·용어 사전·공식 문서보다 먼저다", () => {
    const html = more();
    const inside = html.indexOf("앱 안에서");
    expect(inside).toBeGreaterThanOrEqual(0);
    expect(inside).toBeLessThan(html.indexOf("data-mobile-email-signup"));
    expect(inside).toBeLessThan(html.indexOf("data-mobile-glossary-section"));
    expect(inside).toBeLessThan(html.indexOf("data-mobile-docs-section"));
    // 다른 화면·설정도 메뉴와 함께 위쪽에 있다
    expect(html.indexOf("다른 화면")).toBeLessThan(html.indexOf("data-mobile-email-signup"));
    expect(html.indexOf("data-mobile-more-menu")).toBeLessThan(html.indexOf("data-mobile-email-signup"));
  });

  it("메일 신청은 한 줄 배너로 접혀 있고, 용어·문서는 <details> 기본 접힘이다", () => {
    const html = more();
    expect(html).toContain("data-mobile-email-banner");
    expect(html).toMatch(/aria-expanded="false"[^>]*data-mobile-email-banner|data-mobile-email-banner[^>]*aria-expanded="false"/);
    expect(html).toContain("data-mobile-glossary-section");
    expect(html).toContain("data-mobile-docs-section");
    // <details>에 open이 없다 — 기본 접힘
    expect(html).not.toMatch(/<details[^>]*data-mobile-glossary-section[^>]*\sopen/);
    expect(html).not.toMatch(/<details[^>]*data-mobile-docs-section[^>]*\sopen/);
  });

  it("메일 신청 칸을 직접 그리면 예전처럼 펼쳐진 카드다", () => {
    const html = renderToStaticMarkup(createElement(MobileEmailSignup, { en: false }));
    expect(html).not.toContain("data-mobile-email-banner");
    expect(html).toContain("data-mobile-email-submit");
  });
});

describe("⑤ 상황실 — 폰에서 ESC 안내를 빼고 탭 줄에 페이드를 둔다", () => {
  const html = renderToStaticMarkup(
    createElement(CrinkWatchWindow, { open: true, onClose: () => {}, lang: "ko", news: [], quakes: [], now: NOW }),
  );

  it("닫기 단추에 ESC를 적지 않고, ESC 힌트는 md 이상에서만 보인다", () => {
    expect(html).toContain("aria-label=\"상황실 창 닫기\"");
    expect(html).not.toContain("상황실 창 닫기 (Esc)");
    expect(html).toContain("data-crink-esc-hint");
    expect(html).toMatch(/data-crink-esc-hint[^>]*hidden md:inline|hidden md:inline[^>]*data-crink-esc-hint/);
  });

  it("탭 줄은 가로 스크롤이고 오른쪽 잘림 여백(pr-10)을 둔다", () => {
    expect(html).toContain("data-crink-tabs");
    expect(html).toContain("pr-10");
    expect(html).toContain("data-crink-body");
    expect(html).toContain("pb-[calc(4rem+env(safe-area-inset-bottom,0px))]");
  });
});

describe("⑤ 상황 요약 바 stacked — 갈래 칸이 단어 중간에서 끊기지 않는다", () => {
  it("칸마다 whitespace-nowrap", () => {
    const watch: IntelWatch = {
      cases: [],
      theaters: assessTheaters([], NOW),
      summary: summarizeSituations([], NOW),
      watchSignals: [],
      agenda: [],
      baseline: NOW,
      verdictChanges: [],
      theaterChanges: [],
      navalFailed: false,
      exercisesFailed: false,
      now: NOW,
    };
    const html = renderToStaticMarkup(
      createElement(SituationSummaryBar, { watch, en: false, updatedAt: NOW, stacked: true }),
    );
    expect(html).toContain("data-situation-stacked");
    expect(html).toContain("whitespace-nowrap");
    expect(html).toContain("상황 요약");
  });
});
