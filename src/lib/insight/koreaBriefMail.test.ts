import { describe, expect, it } from "vitest";
import { buildKoreaBrief } from "./koreaBrief";
import { buildBriefMail, countBriefItems, koreaDateLabel } from "./koreaBriefMail";
import { resolveBriefRef } from "./briefEmailResolve";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

const NOW = Date.parse("2026-12-08T22:00:00Z"); // 2026-12-09 07:00 KST
const hAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

const news = (o: Partial<NewsStreamItem> = {}): NewsStreamItem => ({
  id: "n1",
  title: "Tanker traffic halted near Hormuz",
  link: "https://news.test/n1",
  source: "Reuters",
  pubDate: hAgo(2),
  theater: "middle-east",
  trustTier: 1,
  ...o,
});

const doc = (o: Partial<PolledDoc> = {}): PolledDoc =>
  ({
    id: "d1",
    issuerId: "us",
    kind: "factsheet",
    title: "Fact sheet on Korea and Japan",
    url: "https://www.state.gov/fact-sheet-korea",
    publishedAt: hAgo(24),
    summary: "Summary",
    tags: "",
    feed: "f",
    agency: "State",
    ...o,
  }) as PolledDoc;

const base = {
  publicBase: "https://site.test",
  resolve: resolveBriefRef,
};

describe("매일 아침 브리핑 메일", () => {
  it("실을 내용이 없으면 메일을 만들지 않는다", () => {
    const brief = buildKoreaBrief({ news: [], docs: [], now: NOW });
    expect(buildBriefMail({ ...base, brief, unsubscribeUrl: "https://site.test/email/unsubscribe?token=x", now: NOW })).toBeNull();
  });

  it("한국시간 아침 날짜와 새 소식 수를 제목에 쓴다", () => {
    expect(koreaDateLabel(NOW)).toBe("12월 9일 (수)");
    const brief = buildKoreaBrief({ news: [news()], docs: [doc()], now: NOW });
    const mail = buildBriefMail({
      ...base,
      brief,
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      now: NOW,
    })!;
    expect(mail.subject).toContain("[conflict-view] 매일 브리핑");
    expect(mail.subject).toContain("새 소식 1건");
    expect(mail.subject).toContain("12월 9일 (수)");
  });

  it("한 통에 머리띠·미리보기·본문·수신 해지가 다 들어간다", () => {
    const brief = buildKoreaBrief({ news: [news()], docs: [doc()], now: NOW });
    const unsub = "https://site.test/email/unsubscribe?token=abc";
    const mail = buildBriefMail({ ...base, brief, unsubscribeUrl: unsub, now: NOW })!;

    // 머리띠와 감춘 미리보기 한 줄
    expect(mail.html).toContain("매일 아침 브리핑 · 12월 9일 (수)");
    expect(mail.html).toContain('class="cv-pre"');
    // 브리핑 본문(화면과 같은 「한국 시사점 브리핑」)
    expect(mail.html).toContain("한국 시사점 브리핑");
    expect(mail.html).toContain("https://news.test/n1");
    // 수신 해지 — 본문과 텍스트판 모두
    expect(mail.html).toContain(`href="${unsub}"`);
    expect(mail.text).toContain(unsub);
    expect(mail.text).toContain("수신 해지");
    // 같은 브리핑을 웹에서 보는 주소
    expect(mail.html).toContain("https://site.test/korea");
    // 좁은 화면·다크 모드 규칙
    expect(mail.html).toContain("@media only screen and (max-width:480px)");
    expect(mail.html).toContain("prefers-color-scheme: dark");
  });

  it("따로 모은 1차 자료(싱크탱크 보고서)를 「원문 1차 자료」에 싣는다", () => {
    const brief = buildKoreaBrief({ news: [news()], docs: [], now: NOW });
    expect(countBriefItems(brief).news).toBe(1);
    const mail = buildBriefMail({
      ...base,
      brief,
      primarySources: [
        {
          url: "https://www.csis.org/analysis/korea-deterrence",
          title: "Korea deterrence in 2026",
          publisher: "CSIS",
          date: "2026-12-08",
          kind: "report",
        },
      ],
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      now: NOW,
    })!;
    expect(mail.html).toContain("원문 1차 자료");
    expect(mail.html).toContain("싱크탱크 보고서");
    expect(mail.html).toContain("https://www.csis.org/analysis/korea-deterrence");
    expect(mail.text).toContain("https://www.csis.org/analysis/korea-deterrence");
  });

  it("30시간 전 기사·문서는 오늘 메일에서 빼고, 24시간 안의 것만 센다", () => {
    const brief = buildKoreaBrief({
      news: [
        news({ id: "fresh", title: "Fresh item", link: "https://news.test/fresh", pubDate: hAgo(2) }),
        news({ id: "old", title: "Yesterday item", link: "https://news.test/old", pubDate: hAgo(30) }),
      ],
      docs: [doc({ url: "https://www.state.gov/old-statement", publishedAt: hAgo(30), title: "Old statement on Korea" })],
      now: NOW,
    });
    const mail = buildBriefMail({
      ...base,
      brief,
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      now: NOW,
    })!;
    expect(mail.html).toContain("https://news.test/fresh");
    expect(mail.html).not.toContain("https://news.test/old");
    expect(mail.html).not.toContain("https://www.state.gov/old-statement");
    expect(mail.subject).toContain("새 소식 1건");
  });

  it("오늘 새 소식이 없으면 어제 기사로 채우지 않고 메일을 만들지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [news({ pubDate: hAgo(30), title: "Yesterday item", link: "https://news.test/old" })],
      docs: [doc({ publishedAt: hAgo(40) })],
      now: NOW,
    });
    expect(brief.sections.some((s) => s.active)).toBe(true);
    expect(buildBriefMail({ ...base, brief, unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc", now: NOW })).toBeNull();
  });

  it("관보·근거법령 링크는 본문에도 1차 자료에도 들어가지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [news()],
      docs: [doc({ url: "https://www.federalregister.gov/d/2026-12345", publishedAt: hAgo(3), title: "Export control rule" })],
      now: NOW,
    });
    const mail = buildBriefMail({
      ...base,
      brief,
      primarySources: [
        { url: "https://www.federalregister.gov/d/2026-54321", title: "Rule", date: "2026-12-08" },
        { url: "https://www.csis.org/analysis/hormuz", title: "CSIS analysis", date: "2026-12-08" },
      ],
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=abc",
      now: NOW,
    })!;
    for (const bad of ["federalregister.gov", "정부 관보", "관보"]) {
      expect(mail.html, bad).not.toContain(bad);
      expect(mail.text, bad).not.toContain(bad);
    }
    expect(mail.html).toContain("https://www.csis.org/analysis/hormuz");
  });

  it("구독자마다 다른 해지 링크를 넣는다", () => {
    const brief = buildKoreaBrief({ news: [news()], docs: [], now: NOW });
    const a = buildBriefMail({ ...base, brief, unsubscribeUrl: "https://site.test/email/unsubscribe?token=a", now: NOW })!;
    const b = buildBriefMail({ ...base, brief, unsubscribeUrl: "https://site.test/email/unsubscribe?token=b", now: NOW })!;
    expect(a.html).not.toContain("token=b");
    expect(b.html).toContain("token=b");
  });
});
