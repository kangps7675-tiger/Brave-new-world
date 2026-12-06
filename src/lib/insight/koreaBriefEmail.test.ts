import { describe, expect, it } from "vitest";
import { linkEntry } from "@/data/koreaLinkMap";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { buildKoreaBrief } from "./koreaBrief";
import { renderKoreaBriefEmail } from "./koreaBriefEmail";
import type { EmailRef } from "./koreaCardEmail";

const NOW = Date.parse("2026-12-07T01:00:00Z");
const hAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const resolve = (id: string): EmailRef | null => {
  const e = linkEntry(id);
  const s = e?.sources[0];
  return e && s && e.confidence !== "unverified" ? { confidence: e.confidence, sourceName: s.name, url: s.url, retrievedAt: s.retrievedAt } : null;
};
const n = (o: Partial<NewsStreamItem>): NewsStreamItem => ({
  id: "n1", title: "Tanker transit halted", link: "https://news.test/n1", source: "Reuters", pubDate: hAgo(2), theater: "middle-east", trustTier: 1, ...o,
});
const d = (o: Partial<PolledDoc>): PolledDoc =>
  ({ id: "d1", issuerId: "us", kind: "joint-statement", title: "Joint statement on Korea and Japan", url: "https://gov.test/d1", publishedAt: hAgo(24), summary: "", tags: "", feed: "f", agency: "State", ...o }) as PolledDoc;
const opts = { publicBase: "https://site.test/", resolve };

describe("한국 시사점 브리핑 메일", () => {
  it("보여 줄 것이 전혀 없으면 만들지 않는다", () => {
    expect(renderKoreaBriefEmail(buildKoreaBrief({ news: [], docs: [], now: NOW }), opts)).toBeNull();
  });

  it("모든 기사·문서에 원문 보기 링크가 있고, 과거 문서는 과거 근거 표시와 날짜가 붙는다", () => {
    const brief = buildKoreaBrief({
      news: [n({ imageUrl: "https://img.test/a.jpg" }), n({ id: "n2", title: "Second", link: "https://news.test/n2", theater: "china-taiwan" })],
      docs: [d({ fileAvailable: true, fileRendered: true }), d({ id: "d2", url: "https://gov.test/d2", publishedAt: "2025-03-01T00:00:00Z", title: "Old Taiwan statement taiwan" })],
      now: NOW,
    });
    const mail = renderKoreaBriefEmail(brief, opts)!;
    for (const link of ["https://news.test/n1", "https://news.test/n2", "https://gov.test/d1", "https://gov.test/d2"]) {
      expect(mail.html, link).toContain(`href="${link}"`);
      expect(mail.html, link).toContain("원문 보기 ↗");
      expect(mail.text, link).toContain(link);
    }
    expect(mail.html).toContain("원문 보기 ↗");
    expect(mail.html).toContain("과거 근거");
    expect(mail.html).toContain("2025-03-01");
    expect(mail.html).toContain('src="https://site.test/api/official-docs/image/d1"');
    expect(mail.html).toContain('src="https://img.test/a.jpg"');
  });

  it("새 소식이 없는 전선은 없다고 적고 시사점을 싣지 않는다", () => {
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: [n({})], docs: [], now: NOW }), opts)!;
    expect(mail.text).toContain("최근 72시간 안에 새 소식이 없습니다");
    expect(mail.text).toContain("호르무즈와 한국의 에너지");
    expect(mail.text).not.toContain("북러 밀착과 한국의 안보 비용");
  });

  it("https가 아닌 사진·이스케이프가 필요한 글을 안전하게 다룬다", () => {
    const mail = renderKoreaBriefEmail(
      buildKoreaBrief({ news: [n({ title: "<script>x</script> & more", imageUrl: "http://img.test/a.jpg" })], docs: [], now: NOW }),
      opts,
    )!;
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("http://img.test");
  });

  it("사실에는 출처 링크, 판단에는 확신도가 붙는다", () => {
    const mail = renderKoreaBriefEmail(buildKoreaBrief({ news: [n({})], docs: [], now: NOW }), opts)!;
    expect(mail.text).toMatch(/\(사실\) .*\[(공식|보도): https?:\/\//);
    expect(mail.text).toMatch(/\(판단 · 확신도 (높음|중간|낮음)\)/);
  });
});
