import { describe, expect, it } from "vitest";
import { buildKoreaBrief } from "./koreaBrief";
import { briefForEmail, isLegalBasisDoc, EMAIL_FRESH_MS, primarySourcesForEmail } from "./briefForEmail";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

const NOW = Date.parse("2026-12-08T22:00:00Z");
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

describe("메일용 브리핑 — 최신 24시간", () => {
  it("24시간 문턱은 하루다", () => {
    expect(EMAIL_FRESH_MS).toBe(24 * 3_600_000);
  });

  it("24시간 안에 난 기사만 남기고, 그보다 오래된 기사는 버린다", () => {
    const brief = buildKoreaBrief({
      news: [news({ id: "fresh", title: "Fresh item", link: "https://news.test/fresh", pubDate: hAgo(2) })],
      docs: [],
      now: NOW,
    });
    // 72시간 창을 쓰는 화면용 브리핑에는 30시간 전 기사도 들어온다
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
    const section = mail.sections.find((s) => s.id === "middle-east")!;
    expect(section.news.map((n) => n.id)).toEqual(["fresh"]);
    expect(mail.droppedStale).toBeGreaterThan(brief.droppedStale);
    expect(brief.sections.find((s) => s.id === "middle-east")!.news).toHaveLength(1);
  });

  it("24시간 지난 공식 문서는 빼고, 그 분야에 남는 것이 없으면 시사점도 뺀다", () => {
    const brief = buildKoreaBrief({
      news: [],
      docs: [doc({ id: "d-old", url: "https://www.state.gov/old-statement", publishedAt: hAgo(30), title: "Old statement on Korea" })],
      now: NOW,
    });
    expect(brief.diplomacy.docs).toHaveLength(1);
    expect(brief.diplomacy.implication).not.toBeNull();

    const mail = briefForEmail(brief, NOW);
    expect(mail.diplomacy.docs).toHaveLength(0);
    expect(mail.diplomacy.implication).toBeNull();
    expect(mail.sections.every((s) => !s.active && s.implication === null)).toBe(true);
    expect(mail.newestAt).toBeNull();
  });
});

describe("메일용 브리핑 — 관보·근거법령 제외", () => {
  it("관보 호스트·gazette 종류·법령 제목을 근거법령 문서로 본다", () => {
    expect(isLegalBasisDoc({ link: "https://www.federalregister.gov/d/2025-16735", title: "Notice" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://www.govinfo.gov/content/pkg/FR-2025-09-02/pdf/2025-16735.pdf" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32025R0001" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://www.gwanbo.go.kr/view.do?id=1" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://example.org/a", kind: "gazette" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://example.org/b", title: "시행령 개정안" })).toBe(true);
    expect(isLegalBasisDoc({ link: "https://www.state.gov/statement-korea", title: "Statement on the ROK" })).toBe(false);
  });

  it("24시간 안에 나온 관보 문서라도 메일 본문에는 넣지 않는다", () => {
    const brief = buildKoreaBrief({
      news: [news()],
      docs: [doc({ id: "fr", url: "https://www.federalregister.gov/d/2026-12345", publishedAt: hAgo(4), title: "Export control rule" })],
      now: NOW,
    });
    const mail = briefForEmail(brief, NOW);
    expect(mail.sections.flatMap((s) => s.docs)).toHaveLength(0);
    expect(mail.diplomacy.docs).toHaveLength(0);
    // 새 소식이 있는 분야는 그대로 살아 있다
    expect(mail.sections.find((s) => s.id === "middle-east")!.active).toBe(true);
  });

  it("1차 자료도 관보·근거법령과 하루 지난 문서를 뺀다", () => {
    const cutoffDate = new Date(NOW - EMAIL_FRESH_MS).toISOString().slice(0, 10);
    const out = primarySourcesForEmail(
      [
        { url: "https://www.csis.org/analysis/hormuz", title: "CSIS analysis", date: cutoffDate },
        { url: "https://www.federalregister.gov/d/2026-1", title: "Rule", date: cutoffDate },
        { url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32025R0001", title: "Regulation", date: cutoffDate },
        { url: "https://www.gwanbo.go.kr/view.do?id=1", title: "관보", date: cutoffDate },
        { url: "https://www.state.gov/old", title: "Statement", date: "2026-11-30" },
        { url: "https://www.state.gov/nodate", title: "Statement" },
      ],
      NOW,
    );
    expect(out.map((x) => x.url)).toEqual(["https://www.csis.org/analysis/hormuz"]);
  });
});
