import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import { pickUrgentAdvisory } from "@/lib/travelAdvisorySeen";
import { TravelAdvisoryUrgentBanner } from "./TravelAdvisoryUrgentBanner";
import { TravelAdvisoryNoticeStrip } from "./TravelAdvisoryNoticeStrip";
import { TravelAdvisoryBeacon } from "./TravelAdvisoryBeacon";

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

  it("모바일 390px — 좁은 화면에서 글줄과 버튼줄이 접히고 바깥은 클릭을 막지 않는다", () => {
    const html = renderBanner(item());
    // 카드는 줄바꿈을 허용하고 sm 이상에서만 한 줄로 붙는다
    expect(html).toContain("flex-wrap");
    expect(html).toContain("sm:flex-nowrap");
    // 글줄은 최소 기준폭(10rem)을 갖고 줄어들며, 버튼줄은 아래 줄 오른쪽으로 내려간다
    expect(html).toContain("basis-[10rem]");
    expect(html).toContain("ml-auto");
    expect(html).toContain("sm:ml-0");
    // 버튼 글자는 줄바꿈되지 않는다
    expect(html).toContain("whitespace-nowrap");
    // 화면 전체를 막지 않는다 — 바깥 호스트는 pointer-events-none, 카드만 pointer-events-auto
    expect(html).toContain("pointer-events-none fixed inset-x-0");
    expect(html).toContain("pointer-events-auto");
  });
});

describe("빈 결과·하향·오래된 경보 — 긴급 배너를 그리지 않는다", () => {
  const NOW = Date.parse("2026-12-26T12:00:00Z");
  const DAY = 24 * 60 * 60 * 1000;
  const at = (daysBefore: number) => NOW - daysBefore * DAY;

  function pickAndRender(items: TravelAdvisoryItem[], now: number = NOW): string {
    const urgent = pickUrgentAdvisory(items, [], now);
    if (!urgent) return "";
    return renderToStaticMarkup(
      createElement(TravelAdvisoryUrgentBanner, {
        advisory: urgent,
        lang: "ko",
        onOpen: () => {},
        onDismiss: () => {},
      }),
    );
  }

  function freshL4(over: Partial<TravelAdvisoryItem> = {}): TravelAdvisoryItem {
    const ms = at(1);
    return item({ publishedAt: new Date(ms).toISOString(), publishedAtMs: ms, ...over });
  }

  it("활성 긴급이 없으면(빈 배열·오래됨·해제) 아무 마크업도 없다", () => {
    const stale = item({ publishedAt: "2026-11-24T00:00:00.000Z", publishedAtMs: Date.parse("2026-11-24T00:00:00.000Z") });
    const oldIssued = item({
      id: "kr-mofa:ATC1",
      source: "kr-mofa",
      country: "인도네시아",
      publishedAt: new Date(at(2)).toISOString(),
      publishedAtMs: at(2),
    });
    const lifted = item({
      id: "kr-mofa:ATC2",
      source: "kr-mofa",
      country: "인도네시아",
      level: null,
      severity: "downgrade",
      escalated: false,
      urgent: false,
      publishedAt: new Date(at(1)).toISOString(),
      publishedAtMs: at(1),
    });

    expect(pickAndRender([])).toBe("");
    expect(pickAndRender([stale, oldIssued, lifted])).toBe("");
    expect(pickAndRender([freshL4({ validUntil: new Date(NOW - 1).toISOString() })])).toBe("");
  });

  it("활성 최신 긴급 1건만 그린다 — 같은 국가의 예전 Level 4 는 뒤에 숨어도 나오지 않는다", () => {
    const older = freshL4({ publishedAt: new Date(at(3)).toISOString(), publishedAtMs: at(3) });
    const newer = freshL4({ id: "us-state:haiti", country: "Haiti" });
    const html = pickAndRender([older, newer]);
    expect(html).toContain("data-travel-advisory-banner");
    expect(html.match(/data-advisory-id=/g)).toHaveLength(1);
    expect(html).toContain('data-advisory-id="us-state:haiti"');
  });

  it("Beacon 은 빈 저장소에서 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(TravelAdvisoryBeacon, { lang: "ko" }))).toBe("");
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
