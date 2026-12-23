import { describe, expect, it } from "vitest";
import { cleanExcerpt } from "./feed";
import { findTextDate, parseArticleMeta, parseListing, toFeedItem } from "./html";

const LISTING = `
<nav><a href="/about">About us and more</a></nav>
<a href="/analysis/iran-update-december-7-2026">Iran Update, December 7, 2026</a>
<a href="/analysis/russian-offensive-campaign-assessment-december-6-2026"><span>Russian Offensive Campaign Assessment, December 6, 2026</span></a>
<a href="/analysis/iran-update-december-7-2026">Iran Update, December 7, 2026 (again)</a>
<a href="/analysis/short">Hi</a>
<a href="https://www.criticalthreats.org/analysis/x-y-z-2026-12-05">Special report 2026-12-05</a>
`;

describe("findTextDate", () => {
  it("영문 날짜·일-월-연 순서·ISO를 모두 읽는다", () => {
    expect(findTextDate("Iran Update, December 7, 2026")).toBe("2026-12-07T00:00:00.000Z");
    expect(findTextDate("iran-update-december-7-2026")).toBe("2026-12-07T00:00:00.000Z");
    expect(findTextDate("Report of 7 December 2026")).toBe("2026-12-07T00:00:00.000Z");
    expect(findTextDate("x-2026-12-05")).toBe("2026-12-05T00:00:00.000Z");
    expect(findTextDate("no date here")).toBe("");
  });
});

describe("parseListing", () => {
  it("패턴에 맞는 글만, 중복 없이, 짧은 제목은 빼고 모은다", () => {
    const rows = parseListing(LISTING, "https://www.criticalthreats.org/", "^/analysis/[a-z0-9-]+$");
    expect(rows.map((r) => r.url)).toEqual([
      "https://www.criticalthreats.org/analysis/iran-update-december-7-2026",
      "https://www.criticalthreats.org/analysis/russian-offensive-campaign-assessment-december-6-2026",
      "https://www.criticalthreats.org/analysis/x-y-z-2026-12-05",
    ]);
    expect(rows[1]!.title).toBe("Russian Offensive Campaign Assessment, December 6, 2026");
  });
});

describe("parseArticleMeta / toFeedItem", () => {
  const page = `<head><meta property="og:title" content="Iran Update, December 7, 2026">
  <meta content="Iran struck a depot near the border on Sunday, officials said." property="og:description">
  <meta property="article:published_time" content="2026-12-07T21:00:00Z"></head>`;

  it("머리말에서 제목·요약·날짜를 읽는다", () => {
    const m = parseArticleMeta(page);
    expect(m.title).toBe("Iran Update, December 7, 2026");
    expect(m.description).toContain("depot");
    expect(m.publishedAt).toBe("2026-12-07T21:00:00.000Z");
  });

  it("머리말이 없어도 제목의 날짜로 항목을 만들고, 날짜가 전혀 없으면 버린다", () => {
    const src = { id: "criticalthreats", label: "Critical Threats Project (AEI)" };
    const ok = toFeedItem(src, { url: "https://e.org/analysis/a", title: "Iran Update, December 7, 2026" }, null);
    expect(ok?.at).toBe("2026-12-07T00:00:00.000Z");
    expect(ok?.excerpt).toBe("");
    expect(toFeedItem(src, { url: "https://e.org/analysis/b", title: "Undated analysis piece" }, null)).toBeNull();
  });

  it("사이트 공통 방법론 문구는 요약에서 걸러진다", () => {
    const note = "Data cut-off: 12:00pm ET. The Critical Threats Project's methodology note explains how this assessment is built.";
    expect(cleanExcerpt(note)).toBe("");
  });
});
