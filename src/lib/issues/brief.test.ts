import { describe, expect, it } from "vitest";
import { fallbackWebBrief, sanitizeWebBriefInput, webBriefSourcesOf } from "@/lib/deepReport/webBrief";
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
    const brief = fallbackWebBrief(input!, webBriefSourcesOf(input!));
    expect(brief.sections.map((s) => s.paragraphs.length > 0)).toEqual([true, true, true, true, true]);
    expect(brief.sections[1]!.paragraphs.join(" ")).toContain("“Tehran has kept enrichment above 60 percent.”");
  });
});
