import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { buildKoreaBrief } from "./koreaBrief";
import { ageEn, SECTION_EN, renderGlobalBriefEmail } from "./globalBriefEmail";
import { buildGlobalBriefMail, countGlobalBriefItems } from "./globalBriefMail";

/**
 * 글로벌 영어 판 메일 — 라벨·요약이 영어인가, 한국 시사점이 섞이지 않는가,
 * 같은 24시간 규칙(옛 기사 제외·빈 날 미발송)을 지키는가, 관보는 영어 제목으로 나오는가.
 */

const NOW = Date.parse("2026-12-07T22:00:00Z");
const hAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const n = (o: Partial<NewsStreamItem>): NewsStreamItem => ({
  id: "n1",
  title: "Tanker traffic halted near Hormuz",
  link: "https://news.test/n1",
  source: "Reuters",
  pubDate: hAgo(2),
  theater: "middle-east",
  trustTier: 1,
  ...o,
});
const d = (o: Partial<PolledDoc>): PolledDoc =>
  ({
    id: "d1",
    issuerId: "us",
    kind: "joint-statement",
    title: "공동성명 원문",
    titleEn: "Joint statement on the Strait of Hormuz",
    url: "https://gov.test/d1",
    publishedAt: hAgo(3),
    summary: "원문 요약",
    summaryEn: "The parties agreed to keep the strait open.",
    tags: "",
    feed: "f",
    agency: "State",
    ...o,
  }) as PolledDoc;

const opts = { publicBase: "https://site.test/" };

describe("글로벌 영어 브리핑", () => {
  it("보여 줄 것이 없으면 메일을 만들지 않는다", () => {
    const brief = buildKoreaBrief({ news: [], docs: [], now: NOW, lang: "en" });
    expect(renderGlobalBriefEmail(brief, opts)).toBeNull();
    expect(buildGlobalBriefMail({ brief, publicBase: "https://site.test", unsubscribeUrl: "https://site.test/u", now: NOW })).toBeNull();
  });

  it("영어 라벨·영문 제목으로 만들고 한국 시사점은 넣지 않는다", () => {
    const brief = buildKoreaBrief({ news: [n({})], docs: [d({})], now: NOW, lang: "en" });
    const mail = renderGlobalBriefEmail(brief, { ...opts, now: NOW })!;
    expect(mail.text).toContain("Global briefing");
    expect(mail.text).toContain(SECTION_EN["middle-east"].title);
    expect(mail.text).toContain("Tanker traffic halted near Hormuz");
    expect(mail.html).toContain("Joint statement on the Strait of Hormuz");
    expect(mail.html).toContain("Report");
    expect(mail.html).toContain("Official document");
    expect(mail.text).toContain("https://news.test/n1");
    expect(mail.text).toContain("https://gov.test/d1");
    expect(mail.text).toContain("Global read");
    // 한국 판의 문장·판단은 이 판에 없다
    expect(mail.text).not.toContain("한국에 미치는 시사점");
    expect(mail.text).not.toContain("한국 시사점 브리핑");
    expect(mail.html).not.toContain("확신도");
  });

  it("기사·문서 제목은 영어를 고르고, 한국어 제목을 덮어쓰지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [n({ title: "이란, 호르무즈 통항 중단", titleKo: "이란, 호르무즈 통항 중단" })],
      docs: [d({ title: "공동성명", titleKo: "공동성명", titleEn: "Joint statement on the Strait of Hormuz" })],
      now: NOW,
      lang: "en",
    });
    const mail = renderGlobalBriefEmail(brief, { ...opts, now: NOW })!;
    expect(mail.text).toContain("Joint statement on the Strait of Hormuz");
    expect(mail.text).not.toContain("공동성명");
  });

  it("한국어로 세운 브리핑을 넘기면 한국어 제목이 그대로 나온다(판을 섞지 않는다)", () => {
    const brief = buildKoreaBrief({ news: [n({ title: "Hormuz shut", titleKo: "호르무즈 봉쇄" })], docs: [], now: NOW });
    const mail = renderGlobalBriefEmail(brief, { ...opts, now: NOW })!;
    expect(mail.text).toContain("호르무즈 봉쇄");
  });

  it("오늘 소식이 없으면 새 소식 없다고 적고, 옛 기사로 채우지 않는다(24시간 규칙)", () => {
    const brief = buildKoreaBrief({
      news: [n({ id: "old", title: "Yesterday item", link: "https://news.test/old", pubDate: hAgo(30) })],
      docs: [],
      now: NOW,
      lang: "en",
    });
    expect(renderGlobalBriefEmail(brief, { ...opts, now: NOW })).toBeNull();
  });

  it("제목·미리보기·머리띠가 영어이고 해지 링크가 들어간다", () => {
    const brief = buildKoreaBrief({ news: [n({})], docs: [d({})], now: NOW, lang: "en" });
    const unsub = "https://site.test/email/unsubscribe?token=abc";
    const mail = buildGlobalBriefMail({ brief, publicBase: "https://site.test", unsubscribeUrl: unsub, now: NOW })!;
    expect(mail.subject).toContain("Global briefing");
    expect(mail.subject).toContain("new report");
    expect(mail.subject).toContain("7 Dec 2026");
    expect(mail.html).toContain(`href="${unsub}"`);
    expect(mail.html).toContain("Unsubscribe (one click)");
    expect(mail.html).toContain("Global briefing");
    expect(mail.text).toContain(`Unsubscribe: ${unsub}`);
    expect(mail.html).toContain("https://site.test/"); // 지구본 열기
    // 한국어 발판 문구가 섞이지 않는다
    expect(mail.html).not.toContain("수신 해지");
  });

  it("건수는 실제로 실린 것만 센다", () => {
    const brief = buildKoreaBrief({
      news: [
        n({ id: "a" }),
        n({ id: "b", title: "Second", link: "https://news.test/n2", theater: "china-taiwan", source: "AP" }),
      ],
      docs: [d({})],
      now: NOW,
      lang: "en",
    });
    const counts = countGlobalBriefItems(brief);
    expect(counts.news).toBe(2);
    expect(counts.fronts).toBe(2);
    expect(counts.sources).toBe(2);
    expect(counts.docs).toBe(1); // 분야와 외교 칸에 함께 올라도 한 번
  });
});

describe("영어 시간 표기", () => {
  it("분·시간·일을 영어로 센다", () => {
    expect(ageEn(NOW - 30_000, NOW)).toBe("just now");
    expect(ageEn(NOW - 42 * 60_000, NOW)).toBe("42 min ago");
    expect(ageEn(NOW - 3_600_000, NOW)).toBe("1 hour ago");
    expect(ageEn(NOW - 5 * 3_600_000, NOW)).toBe("5 hours ago");
    expect(ageEn(NOW - 50 * 3_600_000, NOW)).toBe("2 days ago");
  });
});

describe("글로벌 판 가독성 리디자인", () => {
  it("머리말·핵심 지표 4칸·1줄 카운트·대표 헤드라인·CTA·Unsubscribe 푸터가 한 통에 들어간다", () => {
    const brief = buildKoreaBrief({ news: [n({ summary: "Tanker traffic halted near Hormuz." })], docs: [d({})], now: NOW, lang: "en" });
    const mail = buildGlobalBriefMail({
      brief,
      publicBase: "https://site.test",
      unsubscribeUrl: "https://site.test/u",
      now: NOW,
      metrics: [
        { label: "Oil (WTI)", value: "$72.10", change: "+1.2%", direction: "up" },
        { label: "Semis/TSMC", value: "$210.00", change: "+3.6%", direction: "up" },
        { label: "Defense", value: "$180.00", change: "-0.8%", direction: "down" },
        { label: "FX", value: "1,341.2 KRW", change: "-0.04%", direction: "down" },
      ],
    })!;
    expect(mail.html).toContain("cv-headlineTitle");
    expect(mail.html).toContain("Global briefing");
    expect(mail.html).toContain("cv-metricTable");
    expect(mail.html).toContain("Oil (WTI)");
    expect(mail.html).toContain("cv-metricUp");
    expect(mail.html).toContain("cv-metricDown");
    expect(mail.html).toContain("1 official document · 1 report · 1 front");
    expect(mail.html).toContain("cv-headBlock");
    expect(mail.html).toContain("cv-catHead");
    expect(mail.html).toContain("Open CrossCheckGlobe");
    expect(mail.html).toContain("Unsubscribe (one click)");
    expect(mail.html).not.toContain("#ffffff");
    // 영어 판에는 한국어 단위(건)가 새지 않는다
    expect(mail.html).not.toContain("건");
  });
});
