import { describe, expect, it } from "vitest";
import { fallbackWebBrief, hasEnoughVerifiedSources, sanitizeWebBriefInput, webBriefSourcesOf } from "@/lib/deepReport/webBrief";
import { issueBriefInput } from "./brief";
import type { IssueMaterial } from "./materials";
import { issueById } from "./registry";
import type { IssueReport } from "./report";

function material(i: number, patch: Partial<IssueMaterial> = {}): IssueMaterial & { threadIds: string[] } {
  const day = String(10 - (i % 9)).padStart(2, "0");
  return {
    id: `m${i}`,
    issueId: "iran-hormuz",
    kind: "research",
    sourceId: `org${i}`,
    source: `Institute ${i}`,
    title: `Piece ${i}`,
    titleKo: "",
    url: `https://example.org/${i}`,
    publishedAt: `2026-12-${day}T00:00:00Z`,
    firstSeenAt: `2026-12-${day}T01:00:00Z`,
    quote: "",
    docKind: "",
    threadIds: [],
    ...patch,
  };
}

function report(timeline: Array<IssueMaterial & { threadIds: string[] }>): IssueReport {
  return {
    id: "iran-hormuz",
    timeline,
    months: [{ month: "2026-12", official: 2, research: timeline.length - 2 }],
    fresh: { since: "2026-12-01T00:00:00Z", rows: timeline.slice(0, 3) },
    freshThreads: [],
    momentum: { recent: { official: 2, research: 6 }, prior: { official: 1, research: 6 }, recentSources: 5, newSources: [], topSources: [{ source: "RUSI", count: 3 }] },
    emerging: { state: "thin", baseline: 2, threads: [] },
    links: [],
    recent90: timeline.length,
    total: timeline.length,
  };
}

describe("장기 사안 → 심층 보고서 요청", () => {
  const issue = issueById("iran-hormuz")!;
  const rows = [
    material(1, { kind: "official", sourceId: "us", source: "", title: "Statement on Hormuz", quote: "The strait remains open to shipping" }),
    material(2, { sourceId: "rusi", source: "RUSI", quote: "Tehran has kept enrichment above 60 percent." }),
    material(3, { sourceId: "rusi", source: "RUSI" }),
    material(4, { sourceId: "rusi", source: "RUSI" }),
    material(5, { kind: "official", sourceId: "un", source: "UN Security Council", title: "Resolution draft" }),
    material(6, { sourceId: "iiss", source: "IISS" }),
  ];

  it("공식 문서와 연구기관 글을 나눠, 한 기관은 두 건까지만 넘긴다", () => {
    const input = issueBriefInput(issue, report(rows), false);
    expect(input.anchorKind).toBe("issue");
    expect(input.title).toBe(issue.ko);
    expect(input.articles).toEqual([]);
    expect(input.officialDocs).toHaveLength(2);
    expect(input.officialDocs[0]!.summary).toBe("The strait remains open to shipping");
    expect(input.researchItems.filter((row) => row.org === "RUSI")).toHaveLength(2);
    expect(input.researchItems.find((row) => row.org === "RUSI")!.quote).toBe("Tehran has kept enrichment above 60 percent.");
    expect(input.counts).toMatchObject({ official: 2, research: 3, articles: 0 });
    expect(input.facts!.join(" ")).toContain("연구기관 글은 6건으로 그 전 30일과 같습니다");
    expect(input.dateLabel).toContain("~");
  });

  it("서버가 받는 모양이고, 규칙 글도 다섯 장을 다 세운다", () => {
    const input = sanitizeWebBriefInput(issueBriefInput(issue, report(rows), false));
    expect(input).not.toBeNull();
    const sources = webBriefSourcesOf(input!);
    // quote가 있는 공식 문서와 연구기관 글만 남고, 제목만 있던 자료는 빠진다
    expect(sources.map((s) => s.kind)).toEqual(["official", "research"]);
    const brief = fallbackWebBrief(input!, sources);
    expect(brief.sections.map((s) => s.paragraphs.length > 0)).toEqual([true, true, true, true, true]);
    // 3장(1차 공식 문서와 연구기관 대조)에 근거 번호가 서고, 확인된 인용문은 본문이 아니라 참고문헌에 있다
    expect(brief.sections[2]!.paragraphs.join(" ")).not.toContain("Tehran has kept enrichment above 60 percent.");
    expect(brief.sections[2]!.paragraphs.join(" ")).toContain("[2]");
  });

  it("검증 근거가 셋 미만이면 AI 보고서를 만들지 않고 기준 미만으로 판별한다", () => {
    const input = sanitizeWebBriefInput(issueBriefInput(issue, report([rows[0]!, rows[1]!]), false))!;
    const sources = webBriefSourcesOf(input);
    expect(sources).toHaveLength(2);
    expect(hasEnoughVerifiedSources(sources)).toBe(false);
  });

  it("규칙 글: '가장 최근 자료'는 종류와 상관없이 발행이 가장 늦은 글이다", () => {
    const newer = material(7, {
      sourceId: "csis",
      source: "CSIS",
      title: "Hormuz after the strikes",
      publishedAt: "2026-12-11T00:00:00Z",
      quote: "Transit through Hormuz slowed after the strikes began.",
    });
    const input = sanitizeWebBriefInput(issueBriefInput(issue, report([...rows, newer]), false))!;
    const brief = fallbackWebBrief(input, webBriefSourcesOf(input));
    expect(brief.summary).toMatch(/가장 최근 자료는 [^.]*CSIS의 글\[\d+\]/);
    expect(brief.summary).not.toContain("Hormuz after the strikes");
  });

  it("규칙 글: 앞으로 볼 신호 세 줄이 서로 다르다", () => {
    const input = sanitizeWebBriefInput(issueBriefInput(issue, report(rows), false))!;
    const brief = fallbackWebBrief(input, webBriefSourcesOf(input));
    expect(brief.watch).toHaveLength(3);
    expect(new Set(brief.watch).size).toBe(3);
  });

  it("규칙 글: 자료가 하나도 없으면 '연구기관 글만 있다'고 쓰지 않는다", () => {
    const empty = sanitizeWebBriefInput({ ...issueBriefInput(issue, report(rows), false), officialDocs: [], researchItems: [] })!;
    const what = fallbackWebBrief(empty, webBriefSourcesOf(empty)).sections[0]!.paragraphs.join(" ");
    expect(what).not.toContain("연구기관 글만 있습니다");
    expect(what).toContain("하나도 없습니다");
  });

  it("동맹국 핵 임계 사안은 검증 원문 링크를 근거 목록에 그대로 싣는다", () => {
    const allied = issueById("allied-nuclear")!;
    expect(allied).toBeTruthy();
    expect(allied.basis?.length).toBeGreaterThanOrEqual(4);
    const input = issueBriefInput(allied, report([]), false);
    expect(input.officialDocs.length).toBeGreaterThanOrEqual(2);
    expect(input.researchItems.length).toBeGreaterThanOrEqual(2);
    const allUrls = [
      ...input.officialDocs.map((row) => row.url),
      ...input.researchItems.map((row) => row.url),
    ];
    expect(allUrls.every((url) => typeof url === "string" && url.startsWith("https://"))).toBe(true);
    expect(allUrls.some((url) => url?.includes("war.gov"))).toBe(true);
    expect(allUrls.some((url) => url?.includes("csis.org"))).toBe(true);
    const sources = webBriefSourcesOf(sanitizeWebBriefInput(input)!);
    expect(sources.length).toBeLessThanOrEqual(14);
    expect(sources.every((source) => typeof source.url === "string" && source.url.startsWith("https://"))).toBe(true);
  });
});
