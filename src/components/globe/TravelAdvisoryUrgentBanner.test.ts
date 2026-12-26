import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import { TravelAdvisoryUrgentBanner } from "./TravelAdvisoryUrgentBanner";
import { TravelAdvisoryNoticeStrip } from "./TravelAdvisoryNoticeStrip";

/**
 * 긴급 배너 SSR + 조용한 목록 SSR.
 *  - 배너는 철수·대피 / Level 4 1건 — 기존 속보 배너 `data-flash-banner` 속성은 쓰지 않는다.
 *  - 목록은 급상향 칩만 — 자동 팝업 없음, 누르면 A4 문서 창(핸들러는 호스트).
 */

function item(over: Partial<TravelAdvisoryItem> = {}): TravelAdvisoryItem {
  return {
    id: "us-state:afghanistan",
    source: "us-state",
    agencyKo: "미국 국무부",
    agencyEn: "U.S. Department of State",
    country: "Afghanistan",
    title: "Afghanistan - Level 4: Do Not Travel",
    summary: "Do not travel to Afghanistan for any reason.",
    url: "https://travel.state.gov/x",
    publishedAt: "2026-11-24T00:00:00.000Z",
    publishedAtMs: Date.parse("2026-11-24T00:00:00.000Z"),
    publishedPrecision: "date",
    level: 4,
    levelLabelKo: "Level 4 · 여행 금지",
    levelLabelEn: "Level 4 · Do not travel",
    severity: "evacuation_or_departure",
    escalated: true,
    urgent: true,
    matchedTerms: ["leave immediately", "Level 4"],
    ...over,
  };
}

function level3(over: Partial<TravelAdvisoryItem> = {}): TravelAdvisoryItem {
  return item({
    id: "us-state:uae",
    country: "United Arab Emirates",
    title: "United Arab Emirates - Level 3: Reconsider Travel",
    level: 3,
    levelLabelKo: "Level 3 · 여행 재고",
    levelLabelEn: "Level 3 · Reconsider travel",
    severity: "level_3_elevated",
    urgent: false,
    matchedTerms: ["Level 3: Reconsider Travel"],
    ...over,
  });
}

function renderBanner(value: TravelAdvisoryItem, lang: "ko" | "en" = "ko", pushDown = false): string {
  return renderToStaticMarkup(
    createElement(TravelAdvisoryUrgentBanner, {
      advisory: value,
      lang,
      pushDown,
      onOpen: () => {},
      onDismiss: () => {},
    }),
  );
}

describe("TravelAdvisoryUrgentBanner (SSR)", () => {
  it("role=alert 로 긴급 배너를 그리고 기존 속보 배너 속성(data-flash-banner)은 쓰지 않는다", () => {
    const html = renderBanner(item());
    expect(html).toContain("data-travel-advisory-banner");
    expect(html).toContain('role="alert"');
    expect(html).toContain('data-advisory-id="us-state:afghanistan"');
    expect(html).toContain('data-advisory-severity="evacuation_or_departure"');
    expect(html).not.toContain("data-flash-banner");
    expect(html).toContain("긴급");
  });

  it("위험 급상향 분류·등급·기관·국가·근거·발령 시각을 싣는다", () => {
    const html = renderBanner(item());
    expect(html).toContain("철수·대피 권고");
    expect(html).toContain("Level 4 · 여행 금지");
    expect(html).toContain("미국 국무부");
    expect(html).toContain("Afghanistan");
    expect(html).toContain("근거: ");
    expect(html).toContain("leave immediately · Level 4");
    expect(html).toContain("2026-11-24");
  });

  it("A4 문서 보기·닫기 버튼이 있다", () => {
    const html = renderBanner(item());
    expect(html).toContain("data-advisory-banner-open");
    expect(html).toContain("A4 문서 보기");
    expect(html).toContain("data-advisory-banner-dismiss");
    expect(html).toContain("긴급 여행경보 닫기");
  });

  it("속보 배너가 떠 있으면 아래로 비켜서는 여백을 준다", () => {
    const plain = renderBanner(item(), "ko", false);
    const pushed = renderBanner(item(), "ko", true);
    expect(plain).not.toContain("mt-20");
    expect(pushed).toContain("mt-20");
  });

  it("영어 라벨", () => {
    const html = renderBanner(item(), "en");
    expect(html).toContain("URGENT");
    expect(html).toContain("A4 document");
    expect(html).toContain("Evacuation / departure");
  });
});

describe("TravelAdvisoryNoticeStrip (SSR)", () => {
  it("급상향이 없으면 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(TravelAdvisoryNoticeStrip, { items: [], lang: "ko", onSelect: () => {} }))).toBe("");
  });

  it("일반(Level 3) 경보를 조용히 칩 목록으로 그린다 — 누르면 A4 문서 창", () => {
    const html = renderToStaticMarkup(
      createElement(TravelAdvisoryNoticeStrip, { items: [level3()], lang: "ko", onSelect: () => {} }),
    );
    expect(html).toContain("data-travel-advisory-list");
    expect(html).toContain("data-travel-advisory-item");
    expect(html).toContain('data-advisory-id="us-state:uae"');
    expect(html).toContain('data-advisory-severity="level_3_elevated"');
    expect(html).toContain("여행경보");
    expect(html).toContain("미 국무부");
    expect(html).toContain("United Arab Emirates");
    expect(html).toContain("Level 3 · 여행 재고");
    // 목록은 팝업·모달을 직접 그리지 않는다
    expect(html).not.toContain("data-travel-advisory-a4");
  });

  it("4건을 넘으면 +N 으로 접는다", () => {
    const items = Array.from({ length: 6 }, (_, i) => level3({ id: `item-${i}`, country: `Country ${i}` }));
    const html = renderToStaticMarkup(
      createElement(TravelAdvisoryNoticeStrip, { items, lang: "ko", onSelect: () => {} }),
    );
    expect(html.match(/data-travel-advisory-item/g)).toHaveLength(4);
    expect(html).toContain("data-travel-advisory-overflow");
    expect(html).toContain("+2");
  });

  it("영어 라벨", () => {
    const html = renderToStaticMarkup(
      createElement(TravelAdvisoryNoticeStrip, { items: [level3()], lang: "en", onSelect: () => {} }),
    );
    expect(html).toContain("ADVISORY");
    expect(html).toContain("US State");
  });
});
