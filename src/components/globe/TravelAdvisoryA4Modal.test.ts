import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import { TravelAdvisoryA4Modal } from "./TravelAdvisoryA4Modal";

/**
 * 여행경보 A4 문서 창 — SSR 렌더.
 * 발령 기관·국가·등급·발령 시각·본문 발췌·키워드 근거·공식 원문 링크(↗)가 실제로 그려지는지 본다.
 * 위치·크기 클래스가 A4 비율(1:1.414) 문서 창인지도 확인한다.
 */

function advisory(over: Partial<TravelAdvisoryItem> = {}): TravelAdvisoryItem {
  return {
    id: "us-state:afghanistan",
    source: "us-state",
    agencyKo: "미국 국무부",
    agencyEn: "U.S. Department of State",
    country: "Afghanistan",
    title: "Afghanistan - Level 4: Do Not Travel",
    summary: "Do not travel to Afghanistan for any reason. We urge U.S. citizens in Afghanistan to leave immediately.",
    url: "https://travel.state.gov/content/tsg_aem/us/en/home/international-travel/travel-advisories/destination.afg.html",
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

function render(value: TravelAdvisoryItem, lang: "ko" | "en" = "ko"): string {
  return renderToStaticMarkup(
    createElement(TravelAdvisoryA4Modal, { advisory: value, lang, onClose: () => {} }),
  );
}

describe("TravelAdvisoryA4Modal (SSR)", () => {
  it("A4 비율 문서 창으로 열고 문서 식별 속성을 단다", () => {
    const html = render(advisory());
    expect(html).toContain("data-travel-advisory-a4");
    expect(html).toContain('data-advisory-id="us-state:afghanistan"');
    expect(html).toContain('data-advisory-severity="evacuation_or_departure"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("aspect-[1/1.414]");
  });

  it("머리말: 기관·등급 배지·급상향 분류·발령 시각", () => {
    const html = render(advisory());
    expect(html).toContain("여행경보 공식 공지");
    expect(html).toContain("미국 국무부 · U.S. Department of State");
    expect(html).toContain("등급: Level 4 · 여행 금지");
    expect(html).toContain("철수·대피 권고");
    expect(html).toContain("발령: 2026-11-24");
    expect(html).toContain("Afghanistan · Afghanistan - Level 4: Do Not Travel");
  });

  it("제원 표: 발령 기관·국가/지역·경보 등급·급상향 분류·키워드 근거·발령 시각", () => {
    const html = render(advisory());
    for (const key of ["agency", "country", "level", "severity", "evidence", "issued"]) {
      expect(html).toContain(`data-advisory-a4-spec-row="${key}"`);
    }
    expect(html).toContain("발령 기관");
    expect(html).toContain("국가·지역");
    expect(html).toContain("경보 등급");
    expect(html).toContain("위험 급상향 분류");
    expect(html).toContain("급상향 키워드 근거");
    expect(html).toContain("evacuation_or_departure");
    expect(html).toContain("피드는 날짜만 제공");
  });

  it("급상향 키워드 근거를 칩으로 그린다", () => {
    const html = render(advisory());
    expect(html).toContain("data-advisory-a4-keywords");
    expect(html).toContain('data-advisory-keyword="leave immediately"');
    expect(html).toContain('data-advisory-keyword="Level 4"');
  });

  it("원문 발췌를 가공 없이 그대로 싣는다 (번역 토글 없음)", () => {
    const html = render(advisory());
    expect(html).toContain("원문 발췌 // 가공 없음");
    expect(html).toContain(
      "&gt;&gt; Do not travel to Afghanistan for any reason. We urge U.S. citizens in Afghanistan to leave immediately.",
    );
    expect(html).not.toContain("한국어 번역 보기");
  });

  it("공식 원문 링크(↗)는 새 탭·noopener 로 단다", () => {
    const html = render(advisory());
    expect(html).toContain("data-advisory-a4-source-link");
    expect(html).toContain(
      'href="https://travel.state.gov/content/tsg_aem/us/en/home/international-travel/travel-advisories/destination.afg.html"',
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("공식 원문 보기 ↗");
  });

  it("원문 링크가 없으면 링크를 지어내지 않고 안내 문구만", () => {
    const html = render(advisory({ url: null }));
    expect(html).toContain("data-advisory-a4-no-source-link");
    expect(html).not.toContain("data-advisory-a4-source-link");
  });

  it("본문이 없으면 미확인 문구, 키워드가 없으면 빈 안내", () => {
    const html = render(advisory({ summary: "", matchedTerms: [] }));
    expect(html).toContain("data-advisory-a4-body-missing");
    expect(html).toContain("data-advisory-keywords-empty");
    expect(html).toContain("미확인");
  });

  it("영어 화면 라벨", () => {
    const html = render(advisory(), "en");
    expect(html).toContain("TRAVEL ADVISORY // OFFICIAL NOTICE");
    expect(html).toContain("OPEN OFFICIAL SOURCE ↗");
    expect(html).toContain("Evacuation / departure");
    expect(html).toContain("Matched keywords");
  });

  it("키워드 규칙 고지문을 싣는다", () => {
    const html = render(advisory());
    expect(html).toContain("data-advisory-a4-caveat");
    expect(html).toContain("키워드 규칙");
  });
});
