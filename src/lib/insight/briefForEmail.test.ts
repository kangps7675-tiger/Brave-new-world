import { describe, expect, it } from "vitest";
import { buildKoreaBrief } from "./koreaBrief";
import { briefForEmail, isLegalBasisDoc, isPastDoc, MAIL_DOC_SLOTS, EMAIL_FRESH_MS, primarySourcesForEmail, emailRelevance } from "./briefForEmail";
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
    // 갈래가 조약이면 호스트와 상관없이 서 있는 규범이다
    expect(isLegalBasisDoc({ link: "https://treaties.un.org/doc/x", kind: "treaty", title: "Convention on the Law of the Sea" })).toBe(true);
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

describe("메일용 브리핑 — 몇 해 전 조약·법령도 오늘 사건의 배경이면", () => {
  const yearsAgo = (y: number) => new Date(NOW - y * 365 * 86_400_000).toISOString();

  it("10년 전 조약도 오늘 사건의 분야·낱말에 맞으면 「과거 근거」로 실리고, 나이를 그대로 적는다", () => {
    const brief = buildKoreaBrief({
      news: [news({ id: "hormuz", title: "Iran seizes tanker near Hormuz", pubDate: hAgo(2) })],
      docs: [
        doc({
          id: "old-treaty",
          issuerId: "ir",
          kind: "treaty",
          url: "https://www.un.org/Depts/los/convention_agreements/texts/unclos/part7.htm",
          publishedAt: yearsAgo(8),
          title: "Iran and Hormuz transit agreement",
          summary: "Agreement on transit through the Strait of Hormuz and Iran's territorial sea",
        }),
      ],
      now: NOW,
    });
    const mail = briefForEmail(brief, NOW);
    const found = mail.sections.flatMap((s) => s.docs).find((d) => d.id === "old-treaty");
    expect(found).toBeDefined();
    expect(found!.past).toBe(true);
    expect(found!.age).toBe("8년 전");
  });

  it("오늘 사건과 상관없는 몇 해 전 조약은 싣지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [news({ id: "hormuz", title: "Iran seizes tanker near Hormuz", pubDate: hAgo(2) })],
      docs: [
        doc({
          id: "old-korea",
          issuerId: "kr",
          kind: "treaty",
          url: "https://www.law.go.kr/조약/남극조약",
          publishedAt: yearsAgo(6),
          title: "남극 조약 이행에 관한 법률",
          summary: "남극 활동의 허가와 환경 보호",
        }),
      ],
      now: NOW,
    });
    const mail = briefForEmail(brief, NOW);
    const docs = mail.sections.flatMap((s) => s.docs).concat(mail.diplomacy.docs);
    expect(docs.map((d) => d.id)).not.toContain("old-korea");
  });

  it("최근 법령 문서가 아무리 많아도 과거 자리는 오늘 사건과 가장 강하게 맞물린 문서가 차지한다", () => {
    const recentLegal = Array.from({ length: 6 }, (_, i) =>
      doc({
        id: `fr-${i}`,
        issuerId: "us",
        kind: "press-release",
        url: `https://www.federalregister.gov/d/${i}`,
        publishedAt: hAgo(5 + i),
        title: `Iran sanctions notice ${i}`,
        summary: "Iran petroleum shipping",
        agency: "OFAC",
      }),
    );
    const oldTied = doc({
      id: "old-hormuz",
      issuerId: "ir",
      kind: "treaty",
      url: "https://www.un.org/hormuz",
      publishedAt: yearsAgo(5),
      title: "Hormuz transit agreement",
      summary: "Iran and Oman on transit through the Strait of Hormuz",
    });
    const oldLoose = doc({
      id: "old-iran",
      issuerId: "ir",
      kind: "treaty",
      url: "https://www.un.org/iran",
      publishedAt: yearsAgo(3),
      title: "Iran friendship treaty",
      summary: "General relations",
    });
    const brief = buildKoreaBrief({
      news: [news({ id: "hormuz", title: "Iran seizes tanker near Hormuz", pubDate: hAgo(2) })],
      docs: [...recentLegal, oldTied, oldLoose],
      now: NOW,
    });
    const mail = briefForEmail(brief, NOW);
    const mid = mail.sections.find((s) => s.id === "middle-east")!;
    // 과거 문서는 한 자리 → 드문 지명(호르무즈)이 겹친 5년 전 조약이 들어가고, 나라 이름만 맞은 3년 전 조약은 빠진다
    expect(mid.docs.map((d) => d.id)).toContain("old-hormuz");
    expect(mid.docs.map((d) => d.id)).not.toContain("old-iran");
    expect(mid.docs.filter((d) => isPastDoc(d, NOW))).toHaveLength(1);
    expect(mid.docs.length).toBeLessThanOrEqual(MAIL_DOC_SLOTS.section + 1);
  });

  it("이름은 그대로: 1년 안쪽 문서는 과거 자리를 쓰지 않는다", () => {
    expect(isPastDoc({ at: NOW - 300 * 86_400_000 }, NOW)).toBe(false);
    expect(isPastDoc({ at: NOW - 400 * 86_400_000 }, NOW)).toBe(true);
  });
});
