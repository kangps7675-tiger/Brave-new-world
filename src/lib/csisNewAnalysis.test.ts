import { describe, expect, it } from "vitest";
import {
  CSIS_NEW_ANALYSIS_MAX,
  normalizeTitle,
  parseCsisNewAnalysis,
  stripCsisTitleTail,
} from "./csisNewAnalysis";

const NOW = Date.parse("2027-01-02T00:00:00Z");

function item(title: string, pubDate: string, opts: { source?: string; sourceUrl?: string; link?: string } = {}): string {
  const source = opts.source ?? "CSIS | Center for Strategic and International Studies";
  const sourceUrl = opts.sourceUrl ?? "https://www.csis.org";
  const link = opts.link ?? `https://news.google.com/rss/articles/${encodeURIComponent(title).slice(0, 20)}?oc=5`;
  return `<item><title>${title} - CSIS | Center for Strategic and International Studies</title><link>${link}</link><pubDate>${pubDate}</pubDate><description>x</description><source url="${sourceUrl}">${source}</source></item>`;
}
const wrap = (...items: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.join("")}</channel></rss>`;

describe("CSIS 새 분석 글 탐지", () => {
  it("제목 꼬리를 떼고 최신순으로 낸다", () => {
    const xml = wrap(
      item("Older piece on Arctic shipping lanes", "Mon, 28 Dec 2026 08:00:00 GMT"),
      item("Newer piece on Japan defense budget", "Thu, 31 Dec 2026 08:00:00 GMT"),
    );
    const out = parseCsisNewAnalysis(xml, { nowMs: NOW, knownTitleKeys: [] });
    expect(out.map((o) => o.title)).toEqual([
      "Newer piece on Japan defense budget",
      "Older piece on Arctic shipping lanes",
    ]);
    expect(out[0]!.publishedAt).toBe("2026-12-31T08:00:00.000Z");
    expect(out[0]!.link.startsWith("https://news.google.com/")).toBe(true);
  });

  it("발행처가 CSIS가 아니면 버린다", () => {
    const xml = wrap(
      item("Some outlet covering CSIS report", "Thu, 31 Dec 2026 08:00:00 GMT", {
        source: "Example Times",
        sourceUrl: "https://example.com",
      }),
    );
    expect(parseCsisNewAnalysis(xml, { nowMs: NOW, knownTitleKeys: [] })).toEqual([]);
  });

  it("21일보다 오래된 글과 미래 시각 글은 버린다", () => {
    const xml = wrap(
      item("Too old piece about something", "Mon, 01 Nov 2026 08:00:00 GMT"),
      item("Future dated piece about something", "Tue, 05 Jan 2027 08:00:00 GMT"),
    );
    expect(parseCsisNewAnalysis(xml, { nowMs: NOW, knownTitleKeys: [] })).toEqual([]);
  });

  it("이미 노트가 있는 보고서 제목은 뺀다", () => {
    const xml = wrap(
      item("Flipping the Script: Reform of Defense Acquisition", "Thu, 31 Dec 2026 08:00:00 GMT"),
      item("A different new piece on Korea", "Thu, 31 Dec 2026 09:00:00 GMT"),
    );
    const known = [normalizeTitle("Flipping the Script")];
    const out = parseCsisNewAnalysis(xml, { nowMs: NOW, knownTitleKeys: known });
    expect(out.map((o) => o.title)).toEqual(["A different new piece on Korea"]);
  });

  it("같은 제목은 한 번만, 건수는 상한을 넘기지 않는다", () => {
    const dup = wrap(
      item("Same title twice here", "Thu, 31 Dec 2026 08:00:00 GMT", { link: "https://news.google.com/rss/articles/a" }),
      item("Same title twice here", "Thu, 31 Dec 2026 09:00:00 GMT", { link: "https://news.google.com/rss/articles/b" }),
    );
    expect(parseCsisNewAnalysis(dup, { nowMs: NOW, knownTitleKeys: [] })).toHaveLength(1);
    const many = wrap(
      ...Array.from({ length: CSIS_NEW_ANALYSIS_MAX + 8 }, (_, i) =>
        item(`Distinct piece number ${i} about topic`, "Thu, 31 Dec 2026 08:00:00 GMT", {
          link: `https://news.google.com/rss/articles/n${i}`,
        }),
      ),
    );
    expect(parseCsisNewAnalysis(many, { nowMs: NOW, knownTitleKeys: [] })).toHaveLength(CSIS_NEW_ANALYSIS_MAX);
  });

  it("꼬리 제거는 제목 안의 CSIS 낱말을 건드리지 않는다", () => {
    expect(stripCsisTitleTail("Report on CSIS wargames - CSIS | Center for Strategic and International Studies")).toBe(
      "Report on CSIS wargames",
    );
    expect(stripCsisTitleTail("Plain title")).toBe("Plain title");
  });
});
