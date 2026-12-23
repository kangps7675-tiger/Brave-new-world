import { describe, expect, it } from "vitest";
import {
  actionBox,
  briefHeader,
  categoryHead,
  clampText,
  countLine,
  countLineText,
  headlineBlock,
  metricStrip,
  newsItem,
  scheduleSection,
  type MailMetric,
} from "./emailLayout";
import { EMAIL_CSS } from "./emailTheme";

/**
 * 메일 공용 레이아웃 — 모바일 우선·가독성 구조 검증.
 * 머리말 → 핵심 지표 4칸 스트립(+초록/-빨강) → 1줄 카운트 → 주요 일정(관전 포인트) → 대표 헤드라인 1건
 * → `■ 분야명 N건` → 기사 항목(굵은 제목·[속보] 배지·3~4줄 요약) → CTA·푸터.
 */

describe("메일 공용 레이아웃", () => {
  it("clampText는 공백을 정리하고 3~4줄 길이로 자르며 말줄임표를 붙인다", () => {
    expect(clampText("  a   b\n c ", 20)).toBe("a b c");
    expect(clampText("1234567890", 5)).toBe("1234…");
    expect(clampText("", 10)).toBe("");
    expect(clampText(undefined, 10)).toBe("");
    const long = "가".repeat(200);
    expect(clampText(long, 110).length).toBe(110);
    expect(clampText(long, 110).endsWith("…")).toBe(true);
  });

  it("briefHeader는 발행 날짜·굵고 큰 제목·1줄 설명을 이스케이프해 그린다", () => {
    const html = briefHeader({ date: "2026년 12월 21일 월요일", title: "방산·지정학 <브리핑>", subtitle: "한 줄 설명" });
    expect(html).toContain("2026년 12월 21일 월요일");
    expect(html).toContain("방산·지정학 &lt;브리핑&gt;");
    expect(html).toContain("한 줄 설명");
    expect(html).toContain("cv-headlineTitle");
    expect(html).toContain("font-size:26px");
    expect(html).toContain("font-weight:800");
  });

  it("metricStrip은 핵심 지표를 4칸까지 놓고 +는 초록, -는 빨강으로 칠한다", () => {
    const metrics: MailMetric[] = [
      { label: "WTI", value: "$72.10", change: "+1.2%", direction: "up" },
      { label: "S&P 500", value: "7,301.33", change: "+1.44%" },
      { label: "USD/KRW", value: "1,341.2원", change: "-0.04%" },
      { label: "TSMC", value: "$210.00", change: null },
      { label: "다섯째", value: "버려짐", change: "+9%" },
    ];
    const html = metricStrip(metrics);
    for (const label of ["WTI", "S&amp;P 500", "USD/KRW", "TSMC"]) expect(html).toContain(label);
    expect(html).not.toContain("다섯째");
    expect(html).toContain("cv-metricUp");
    expect(html).toContain("cv-metricDown");
    expect(html).toContain("#34d399");
    expect(html).toContain("#f87171");
    expect(html).toContain("1,341.2원");
    // 등락률이 없는 칸은 색 표시 없이 라벨·값만 둔다
    expect(html.split("cv-metricValue").length - 1).toBe(4);
    expect(metricStrip([])).toBe("");
  });

  it("countLine은 `N건 발령/검증 · M건 속보 · K개 분야` 형식이다", () => {
    expect(countLineText({ official: 12, news: 33, sections: 5 })).toBe("12건 발령/검증 · 33건 속보 · 5개 분야");
    expect(countLineText({ official: 3, news: 4, sections: 2 }, "en")).toBe("3 official documents · 4 reports · 2 fronts");
    expect(countLine({ official: 1, news: 2, sections: 1 })).toContain("1건 발령/검증 · 2건 속보 · 1개 분야");
  });

  it("scheduleSection은 날짜·분류 라벨 + 굵은 제목 + 설명 + 관전 포인트 1문장을 그린다", () => {
    const html = scheduleSection("이번 주 주요 일정", [
      { dateLabel: "12월 23일 · 1일 뒤", category: "물가", title: "미 PCE", desc: "연준이 보는 물가", watch: "물가가 2% 목표로 향하는지", href: "https://bea.gov/x" },
    ]);
    expect(html).toContain("이번 주 주요 일정");
    expect(html).toContain("물가");
    expect(html).toContain("12월 23일 · 1일 뒤");
    expect(html).toContain("미 PCE");
    expect(html).toContain("관전 포인트");
    expect(html).toContain("물가가 2% 목표로 향하는지");
    expect(html).toContain('href="https://bea.gov/x"');
    expect(scheduleSection("비어 있음", [])).toBe("");
    expect(scheduleSection("Watch", [{ dateLabel: "Today", title: "FOMC", watch: "신호" }], { watchLabel: "Watch" })).toContain("Watch");
  });

  it("headlineBlock은 카테고리 라벨 + 큰 굵은 제목 + 요약 + 원문/터미널 링크를 단다", () => {
    const html = headlineBlock({
      label: "오늘의 핵심 · 중동",
      title: "호르무즈 통항 중단",
      summary: "요약 문장",
      meta: "로이터 · 2시간 전",
      links: [
        { label: "원문 보기 ↗", href: "https://news.test/1" },
        { label: "터미널에서 보기 →", href: "https://site.test/?enter=1" },
        { label: "위험한 링크", href: "javascript:alert(1)" },
      ],
    });
    expect(html).toContain("오늘의 핵심 · 중동");
    expect(html).toContain("호르무즈 통항 중단");
    expect(html).toContain("요약 문장");
    expect(html).toContain('href="https://news.test/1"');
    expect(html).toContain('href="https://site.test/?enter=1"');
    expect(html).not.toContain("javascript:");
    expect(html).toContain("cv-headBlock");
  });

  it("categoryHead는 색 도트 ■ + 분야명 + 건수를 단다", () => {
    const html = categoryHead("분쟁·공급", 5, "#60a5fa", 2);
    expect(html).toContain("■");
    expect(html).toContain("분쟁·공급");
    expect(html).toContain("5건");
    expect(html).toContain("#60a5fa");
    expect(html).toContain("2.");
    expect(categoryHead("Middle East", 1, "#60a5fa", 1, "")).toContain("Middle East");
    expect(categoryHead("Middle East", 1, "#60a5fa", 1, "")).not.toContain("건");
  });

  it("newsItem은 굵은 제목과 [속보] 빨간 배지, 3~4줄 요약, 원문 링크를 단다", () => {
    const html = newsItem({
      title: "미사일 발사",
      href: "https://news.test/1",
      summary: "가".repeat(300),
      meta: "로이터 · 1시간 전",
      badge: "[속보]",
      badgeKind: "breaking",
      ctaLabel: "원문 보기 ↗",
      altLinks: [{ label: "관보 PDF 열기 ↗", href: "https://gov.test/p.pdf" }],
    });
    expect(html).toContain("미사일 발사");
    expect(html).toContain("cv-badgeBreak");
    expect(html).toContain("[속보]");
    expect(html).toContain("원문 보기 ↗");
    expect(html).toContain("관보 PDF 열기 ↗");
    expect(html).toContain("1시간 전");
    // 요약은 3~4줄 길이(110자)로 잘린다
    const sum = html.match(/class="cv-itemSummary"[^>]*>([^<]+)</)?.[1] ?? "";
    expect(sum.length).toBe(110);
    expect(sum.endsWith("…")).toBe(true);
    // 공식 문서 배지는 시안 테두리로 구분한다
    const doc = newsItem({ title: "공식 발표", href: "https://gov.test/1", badge: "공식 문서", badgeKind: "doc" });
    expect(doc).toContain("cv-badgeDoc");
    expect(doc).toContain("공식 문서");
  });

  it("actionBox는 하단 CTA 버튼을 표 안의 <a>로 만든다", () => {
    const html = actionBox({ title: "CrossCheckGlobe 열기", text: "설명", href: "https://site.test/?enter=1", label: "CrossCheckGlobe 열기", sub: "보조" });
    expect(html).toContain("CrossCheckGlobe 열기");
    expect(html).toContain('href="https://site.test/?enter=1"');
    expect(html).toContain('class="cv-cta"');
    expect(html).toContain("cv-ctaBox");
  });

  it("보조 CSS는 모바일에서 지표 칸과 본문 여백을 줄이고 다크 색을 고정한다", () => {
    expect(EMAIL_CSS).toContain(".cv-metricValue{font-size:13.5px!important}");
    expect(EMAIL_CSS).toContain(".cv-headlineTitle{font-size:23px!important}");
    expect(EMAIL_CSS).toContain("color-scheme:dark only");
  });
});
