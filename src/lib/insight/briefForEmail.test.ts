import { describe, expect, it } from "vitest";
import { buildKoreaBrief } from "./koreaBrief";
import { briefForEmail, isLegalBasisDoc, EMAIL_FRESH_MS, primarySourcesForEmail, emailRelevance } from "./briefForEmail";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

/**
 * 메일용 규칙 두 가지를 고정한다.
 *  - 소식은 최신 24시간만(어제 기사 재활용 금지).
 *  - 관보·근거법령은 날짜로 자르지 않되, 오늘 사건에 맞을 때만(무조건 붙이지 않는다).
 */

const NOW = Date.parse("2026-12-08T22:00:00Z");
const hAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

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
    kind: "statement",
    title: "Statement on the ROK",
    url: "https://www.state.gov/statement-korea",
    publishedAt: hAgo(3),
    summary: "",
    tags: "",
    feed: "f",
    agency: "State",
    ...o,
  }) as PolledDoc;

describe("메일용 브리핑 — 최신 24시간 소식", () => {
  it("24시간 문턱은 하루다", () => {
    expect(EMAIL_FRESH_MS).toBe(24 * 3_600_000);
  });

  it("24시간 안에 난 기사만 남기고, 그보다 오래된 기사는 버린다", () => {
    const wide = buildKoreaBrief({
      news: [
        news({ id: "fresh", title: "Fresh item", link: "https://news.test/fresh", pubDate: hAgo(2) }),
        news({ id: "old", title: "Yesterday item", link: "https://news.test/old", pubDate: hAgo(30) }),
      ],
      docs: [],
      now: NOW,
    });
    expect(wide.sections.find((s) => s.id === "middle-east")!.news).toHaveLength(2);

    const mail = briefForEmail(wide, NOW);
    expect(mail.sections.find((s) => s.id === "middle-east")!.news.map((n) => n.id)).toEqual(["fresh"]);
    expect(mail.droppedStale).toBeGreaterThan(wide.droppedStale);
  });

  it("24시간 지난 일반 문서는 빼고, 그 분야에 남는 것이 없으면 시사점도 뺀다", () => {
    const brief = buildKoreaBrief({
      news: [],
      docs: [doc({ id: "d-old", url: "https://www.state.gov/old-statement", publishedAt: hAgo(30), title: "Old statement on Korea" })],
      now: NOW,
    });
    expect(brief.diplomacy.docs).toHaveLength(1);

    const mail = briefForEmail(brief, NOW);
    expect(mail.diplomacy.docs).toHaveLength(0);
    expect(mail.diplomacy.implication).toBeNull();
    expect(mail.sections.every((s) => !s.active && s.implication === null)).toBe(true);
    expect(mail.newestAt).toBeNull();
  });
});

describe("메일용 브리핑 — 관보·근거법령은 오늘 사건에 맞을 때만", () => {
  it("관보 호스트·gazette 종류·법령 제목을 근거법령 문서로 본다", () => {
    expect(isLegalBasisDoc({ link: "https://www.federalregister.gov/d/2025-16735", title: "Notice" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://www.govinfo.gov/content/pkg/FR-2025-09-02/pdf/2025-16735.pdf" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32025R0001" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://www.gwanbo.go.kr/view.do?id=1" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://example.org/a", kind: "gazette" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://example.org/b", title: "시행령 개정안" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://www.state.gov/statement-korea", title: "Statement on the ROK" })).toBe(false);
  });

  it("오늘 호르무즈 사건과 맞는 지난 관보는 싣고, 상관없는 관보·법령은 빼지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [news()],
      docs: [
        // 두 달 전 연방관보 — 오늘 중동 사건 배경(이란 제재)으로 맞다
        doc({
          id: "fr-iran",
          kind: "press-release",
          url: "https://www.federalregister.gov/d/2026-10001",
          publishedAt: daysAgo(60),
          title: "Iran sanctions: shipping and petroleum sectors",
          agency: "OFAC",
        }),
        // 25시간 전 관보 — 날짜는 최근이지만 오늘 사건과 상관없다
        doc({
          id: "fr-fish",
          kind: "press-release",
          url: "https://www.federalregister.gov/d/2026-10002",
          publishedAt: hAgo(25),
          title: "Pacific fisheries observer program",
          agency: "NOAA",
        }),
      ],
      now: NOW,
    });

    const mail = briefForEmail(brief, NOW);
    const docs = mail.sections.flatMap((s) => s.docs).concat(mail.diplomacy.docs);
    const urls = docs.map((d) => d.link);
    expect(urls).toContain("https://www.federalregister.gov/d/2026-10001");
    expect(urls).not.toContain("https://www.federalregister.gov/d/2026-10002");
  });

  it("오늘 소식이 하나도 없으면 관보도 싣지 않는다 — 배경만 남은 메일은 없다", () => {
    const brief = buildKoreaBrief({
      news: [],
      docs: [
        doc({
          id: "fr-iran",
          kind: "press-release",
          url: "https://www.federalregister.gov/d/2026-10001",
          publishedAt: daysAgo(60),
          title: "Iran sanctions: shipping and petroleum sectors",
          agency: "OFAC",
        }),
      ],
      now: NOW,
    });
    const mail = briefForEmail(brief, NOW);
    expect(mail.sections.every((s) => !s.active)).toBe(true);
    expect(mail.diplomacy.docs).toHaveLength(0);
    expect(mail.newestAt).toBeNull();
  });

  it("1차 자료도 관보·법령은 오늘 분야에 맞을 때만, 일반 자료는 24시간 안만", () => {
    const relevance = emailRelevance({
      ...buildKoreaBrief({ news: [news()], docs: [], now: NOW }),
    });
    expect(relevance.liveSections).toContain("middle-east");

    const out = primarySourcesForEmail(
      [
        { url: "https://www.csis.org/analysis/hormuz", title: "CSIS analysis", publisher: "CSIS", date: "2026-12-08" },
        // 오래된 관보지만 호르무즈·이란(중동) 주제 — 오늘 사건 배경으로 남는다
        { url: "https://www.federalregister.gov/d/2024-00001", title: "Iran petroleum sanctions", publisher: "OFAC", date: "2024-05-01" },
        // 관보지만 오늘 분야와 상관없다
        { url: "https://www.federalregister.gov/d/2024-00002", title: "Pacific fisheries notice", publisher: "NOAA", date: "2024-05-01" },
        // 일반 자료인데 하루 지났다
        { url: "https://www.state.gov/old", title: "Statement", date: "2026-11-30" },
      ],
      NOW,
      relevance,
    );
    expect(out.map((x) => x.url)).toEqual([
      "https://www.csis.org/analysis/hormuz",
      "https://www.federalregister.gov/d/2024-00001",
    ]);
  });
});
