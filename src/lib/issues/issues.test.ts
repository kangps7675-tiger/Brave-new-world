import { describe, expect, it } from "vitest";
import { materialsFromOfficial, materialsFromResearch } from "./collect";
import { monthlyLineup, lineupWindow } from "./lineup";
import { issuesOf, matchesIssue } from "./match";
import { emergingThreads, issueMomentum, newSince, type IssueMaterial } from "./materials";
import {
  DEFAULT_LINEUP,
  FIXED_ISSUE_IDS,
  ISSUE_CANDIDATES,
  ROTATING_FALLBACK_IDS,
  issueById,
} from "./registry";
import { buildIssueLinks } from "./report";

const issue = (id: string) => issueById(id)!;
const DAY = 86_400_000;
const NOW = Date.parse("2026-12-11T12:00:00Z");

function mat(over: Partial<IssueMaterial> & Pick<IssueMaterial, "id">): IssueMaterial {
  return {
    issueId: "russia-ukraine",
    kind: "research",
    sourceId: "csis",
    source: "CSIS",
    title: "t",
    titleKo: "",
    url: `https://example.org/${over.id}`,
    publishedAt: new Date(NOW - DAY).toISOString(),
    firstSeenAt: new Date(NOW - DAY).toISOString(),
    quote: "This material carries a verified sentence for the summary check.",
    docKind: "",
    ...over,
  };
}

describe("registry", () => {
  it("has unique ids and the lineup ids all exist", () => {
    const ids = ISSUE_CANDIDATES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [...FIXED_ISSUE_IDS, ...ROTATING_FALLBACK_IDS]) expect(ids).toContain(id);
    expect(DEFAULT_LINEUP.map((d) => d.id)).toEqual([...FIXED_ISSUE_IDS, ROTATING_FALLBACK_IDS[0]]);
  });
});

describe("matchesIssue", () => {
  it("matches a strong term in the title", () => {
    expect(matchesIssue(issue("russia-ukraine"), { title: "Ukraine's winter front" })).toBe(true);
    expect(matchesIssue(issue("taiwan-strait"), { title: "대만 주변 훈련" })).toBe(true);
  });

  it("does not match on a support term alone", () => {
    expect(matchesIssue(issue("taiwan-strait"), { title: "PLA budget grows", summary: "The PLA navy expands." })).toBe(false);
  });

  it("needs a strong and another hit when the title has none", () => {
    const i = issue("iran-hormuz");
    expect(matchesIssue(i, { title: "Gulf energy outlook", summary: "Iran resumed uranium enrichment." })).toBe(true);
    expect(matchesIssue(i, { title: "Gulf energy outlook", summary: "Iran was mentioned once." })).toBe(false);
  });

  it("applies exclude patterns", () => {
    expect(matchesIssue(issue("iran-hormuz"), { title: "Iraq and Iran border trade" })).toBe(false);
  });

  it("matches rare place tags", () => {
    expect(matchesIssue(issue("iran-hormuz"), { title: "Tanker incident", tags: ["hormuz"] })).toBe(true);
  });

  it("does not take India or Pakistan alone as the India-Pakistan issue", () => {
    const i = issue("india-pakistan");
    expect(matchesIssue(i, { title: "India's economy in 2027" })).toBe(false);
    expect(matchesIssue(i, { title: "Pakistan and Afghanistan border talks" })).toBe(false);
    expect(matchesIssue(i, { title: "India and Pakistan trade fire" })).toBe(true);
    expect(matchesIssue(i, { title: "Kashmir after the ceasefire" })).toBe(true);
  });

  it("matches the newer candidates", () => {
    expect(issuesOf(ISSUE_CANDIDATES, { title: "Standoff at Scarborough Shoal" })).toContain("south-china-sea");
    expect(issuesOf(ISSUE_CANDIDATES, { title: "Venezuela after the strikes" })).toContain("venezuela");
  });

  it("matches the allied nuclear threshold issue only with allied nuclear wording", () => {
    expect(matchesIssue(issue("allied-nuclear"), { title: "Poland seeks NATO nuclear sharing" })).toBe(true);
    expect(matchesIssue(issue("allied-nuclear"), { title: "Japan reviews non-nuclear principles" })).toBe(true);
    expect(matchesIssue(issue("allied-nuclear"), { title: "South Korea exports semiconductors" })).toBe(false);
  });
});

describe("collect", () => {
  it("turns official rows into materials and dedupes by issue and url", () => {
    const rows = materialsFromOfficial(
      [
        { issuerId: "us", kind: "statement", title: "Statement on Ukraine", url: "https://state.gov/a", publishedAt: "2026-12-01T00:00:00Z", summary: "s", tags: "" },
        { issuerId: "us", kind: "statement", title: "Weather notice", url: "https://state.gov/b", publishedAt: "2026-12-01T00:00:00Z", summary: "", tags: "" },
        { issuerId: "us", kind: "statement", title: "No url", url: "javascript:alert(1)", publishedAt: null, summary: "", tags: "" },
      ],
      ISSUE_CANDIDATES,
      "2026-12-11T00:00:00Z",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ issueId: "russia-ukraine", kind: "official", firstSeenAt: "2026-12-11T00:00:00Z" });
    const again = materialsFromOfficial(
      [{ issuerId: "us", kind: "statement", title: "Statement on Ukraine", url: "https://state.gov/a", publishedAt: null, summary: "", tags: "" }],
      ISSUE_CANDIDATES,
      "2026-12-12T00:00:00Z",
    );
    expect(again[0]!.id).toBe(rows[0]!.id);
  });

  it("keeps research quotes only when they are in the excerpt", () => {
    const rows = materialsFromResearch(
      [{ id: "1", sourceId: "csis", source: "CSIS", title: "Taiwan Strait drills", url: "https://csis.org/x", at: "2026-12-10T00:00:00Z", excerpt: "" }],
      ISSUE_CANDIDATES,
      "2026-12-11T00:00:00Z",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ issueId: "taiwan-strait", sourceId: "csis", quote: "" });
  });
});

describe("materials", () => {
  it("newSince uses first-seen time", () => {
    const rows = [mat({ id: "a", firstSeenAt: "2026-12-10T00:00:00Z" }), mat({ id: "b", firstSeenAt: "2026-12-01T00:00:00Z" })];
    expect(newSince(rows, "2026-12-05T00:00:00Z").map((r) => r.id)).toEqual(["a"]);
    expect(newSince(rows, "")).toEqual([]);
  });

  it("issueMomentum compares the last 30 days with the 30 before", () => {
    const rows = [
      mat({ id: "a", publishedAt: new Date(NOW - 2 * DAY).toISOString(), sourceId: "csis" }),
      mat({ id: "b", publishedAt: new Date(NOW - 3 * DAY).toISOString(), sourceId: "rand", source: "RAND", kind: "official" }),
      mat({ id: "c", publishedAt: new Date(NOW - 40 * DAY).toISOString(), sourceId: "csis" }),
    ];
    const m = issueMomentum(rows, NOW);
    expect(m.recent).toEqual({ official: 1, research: 1 });
    expect(m.prior).toEqual({ official: 0, research: 1 });
    expect(m.recentSources).toBe(2);
    expect(m.newSources).toEqual(["RAND"]);
  });

  it("emergingThreads stays quiet when the baseline is thin", () => {
    const res = emergingThreads(issue("russia-ukraine"), [mat({ id: "a" })], NOW);
    expect(res.state).toBe("thin");
  });

  it("emergingThreads needs two sources for a new term", () => {
    const baseline = Array.from({ length: 25 }, (_, i) =>
      mat({ id: `b${i}`, title: "Ukraine frontline artillery shortages", publishedAt: new Date(NOW - (40 + i) * DAY).toISOString() }),
    );
    const oneSource = [
      mat({ id: "r1", title: "Ukraine drone interceptors", sourceId: "csis" }),
      mat({ id: "r2", title: "Ukraine drone interceptors again", sourceId: "csis" }),
    ];
    const one = emergingThreads(issue("russia-ukraine"), [...baseline, ...oneSource], NOW);
    expect(one.state === "ok" && one.threads.some((t) => t.terms.includes("interceptor"))).toBe(false);
    const twoSources = [...oneSource, mat({ id: "r3", title: "Interceptors for Ukraine", sourceId: "rand", source: "RAND" })];
    const two = emergingThreads(issue("russia-ukraine"), [...baseline, ...twoSources], NOW);
    expect(two.state).toBe("ok");
    expect(two.state === "ok" && two.threads[0]!.terms).toContain("interceptor");
  });
});

describe("buildIssueLinks", () => {
  it("counts each shared url once per other issue", () => {
    const links = buildIssueLinks("russia-ukraine", [
      mat({ id: "1", issueId: "iran-hormuz", url: "https://x/1" }),
      mat({ id: "2", issueId: "iran-hormuz", url: "https://x/1" }),
      mat({ id: "3", issueId: "iran-hormuz", url: "https://x/2" }),
      mat({ id: "4", issueId: "dprk-nuclear", url: "https://x/3" }),
      mat({ id: "5", issueId: "russia-ukraine", url: "https://x/4" }),
    ]);
    expect(links.map((l) => [l.issueId, l.shared])).toEqual([
      ["iran-hormuz", 2],
      ["dprk-nuclear", 1],
    ]);
  });
});

describe("monthlyLineup", () => {
  const base = {
    now: Date.parse("2027-02-03T00:00:00Z"),
    candidates: ISSUE_CANDIDATES.map((c) => c.id),
    fixed: FIXED_ISSUE_IDS,
    rotating: 1,
    fallback: ROTATING_FALLBACK_IDS,
  };
  const c = (issueId: string, sources: number, items = sources) => ({ issueId, sources, items, orgs: [] });

  it("uses last month as the basis", () => {
    expect(lineupWindow(base.now)).toMatchObject({ month: "2027-02", basisMonth: "2027-01", basisStart: "2027-01-01T00:00:00.000Z" });
    expect(lineupWindow(Date.parse("2027-01-15T00:00:00Z")).basisMonth).toBe("2026-12");
  });

  it("keeps the fixed slots and ranks the rest by distinct sources", () => {
    const l = monthlyLineup({
      ...base,
      counts: [c("russia-ukraine", 30), c("venezuela", 7, 9), c("gaza", 5), c("red-sea", 7, 12)],
      firstCollectAt: "2026-12-11T00:00:00Z",
    });
    expect(l.complete).toBe(true);
    expect(l.entries.map((e) => e.id)).toEqual([...FIXED_ISSUE_IDS, "red-sea"]);
    expect(l.entries.at(-1)).toMatchObject({ slot: "rotating", how: "ranked", sources: 7, items: 12 });
    expect(l.entries[0]).toMatchObject({ slot: "fixed", how: null, sources: 30 });
  });

  it("falls back when last month was not fully collected", () => {
    const l = monthlyLineup({ ...base, counts: [c("red-sea", 9)], firstCollectAt: "2027-01-05T00:00:00Z" });
    expect(l.complete).toBe(false);
    expect(l.entries.at(-1)).toMatchObject({ id: "gaza", how: "fallback" });
  });

  it("falls back when no candidate reaches two sources", () => {
    const l = monthlyLineup({ ...base, counts: [c("red-sea", 1)], firstCollectAt: "2026-12-01T00:00:00Z" });
    expect(l.entries.at(-1)).toMatchObject({ id: "gaza", how: "fallback" });
  });

  it("works with no data at all", () => {
    const l = monthlyLineup({ ...base, counts: [], firstCollectAt: null });
    expect(l.entries).toHaveLength(FIXED_ISSUE_IDS.length + 1);
  });
});

describe("summary", () => {
  it("picks recent materials, at most three per source", async () => {
    const { summarySources } = await import("./summary");
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => mat({ id: `c${i}`, sourceId: "csis", publishedAt: new Date(NOW - (i + 1) * DAY).toISOString() })),
      mat({ id: "r1", sourceId: "rand", source: "RAND" }),
      mat({ id: "old", sourceId: "rand", publishedAt: new Date(NOW - 90 * DAY).toISOString() }),
    ];
    const picked = summarySources(rows, NOW);
    expect(picked.filter((p) => p.source === "CSIS")).toHaveLength(3);
    expect(picked.map((p) => p.materialId)).not.toContain("old");
    expect(picked.map((p) => p.n)).toEqual(picked.map((_, i) => i + 1));
  });

  it("제목만 있는 자료와 원문 주소가 없는 자료는 요약 근거에서 뺀다", async () => {
    const { MIN_SUMMARY_SOURCES, isVerifiedSummarySource, summarySources } = await import("./summary");
    const rows = [
      mat({ id: "empty", quote: "" }),
      mat({ id: "short", title: "Hormuz update", quote: "Short." }),
      mat({ id: "repeat", title: "Hormuz transit update", quote: "Hormuz transit update" }),
      mat({ id: "badurl", url: "javascript:alert(1)" }),
      mat({ id: "ok", quote: "Iran said tanker traffic through the strait has slowed since the strikes." }),
    ];
    const picked = summarySources(rows, NOW);
    expect(picked.map((p) => p.materialId)).toEqual(["ok"]);
    expect(picked).toHaveLength(1);
    expect(picked.length).toBeLessThan(MIN_SUMMARY_SOURCES);
    expect(isVerifiedSummarySource(picked[0]!)).toBe(true);
    expect(isVerifiedSummarySource({ title: "Hormuz update", url: "https://example.org/x", quote: "" })).toBe(false);
  });

  it("같은 근거라도 캐시 열쇠에 버전을 붙여 옛 캐시와 가른다", async () => {
    const { SUMMARY_BASIS_VERSION, isCurrentSummaryBasisKey, summaryBasisKey } = await import("./summary");
    const key = summaryBasisKey("ko", [
      {
        n: 1,
        materialId: "m1",
        kind: "research",
        source: "CSIS",
        title: "t",
        url: "https://example.org/1",
        publishedAt: "2026-12-10",
        quote: "This material carries a verified sentence for the summary check.",
      },
    ]);
    expect(SUMMARY_BASIS_VERSION).toBe("v2");
    expect(key).toBe(`v2:ko:m1`);
    expect(isCurrentSummaryBasisKey(key)).toBe(true);
    expect(isCurrentSummaryBasisKey("ko:m1")).toBe(false);
  });

  it("drops sentences without valid references", async () => {
    const { parseIssueSummary } = await import("./summary");
    const text = JSON.stringify({
      sentences: [
        { text: "CSIS는 전선 상황을 다뤘습니다.", refs: [1] },
        { text: "근거 없는 문장입니다.", refs: [] },
        { text: "없는 번호를 단 문장입니다.", refs: [9] },
        { text: "RAND는 휴전 협상 — 그 조건을 다뤘습니다.", refs: [2, 2] },
      ],
    });
    const out = parseIssueSummary(`설명 ${text} 끝`, 3);
    expect(out).toEqual([
      { text: "CSIS는 전선 상황을 다뤘습니다.", refs: [1] },
      { text: "RAND는 휴전 협상, 그 조건을 다뤘습니다.", refs: [2] },
    ]);
    expect(parseIssueSummary(JSON.stringify({ sentences: [{ text: "하나뿐인 문장입니다.", refs: [1] }] }), 3)).toBeNull();
    expect(parseIssueSummary("not json", 3)).toBeNull();
  });

  it("drops sentences with numbers outside the passed sources", async () => {
    const { parseIssueSummary } = await import("./summary");
    const text = JSON.stringify({
      sentences: [
        { text: "RAND는 휴전 협상 조건을 다뤘습니다.", refs: [1] },
        { text: "사상자는 73% 늘었습니다.", refs: [2] },
        { text: "CSIS는 전선 상황을 다뤘습니다.", refs: [3] },
      ],
    });
    const grounding = {
      sourceText: JSON.stringify([
        { n: 1, source: "RAND", title: "휴전 협상 조건", url: "https://example.org/rand", publishedAt: "2026-12-10", quote: "" },
        { n: 2, source: "CSIS", title: "전선 상황", url: "https://example.org/csis", publishedAt: "2026-12-09", quote: "진전은 제한적이다." },
        { n: 3, source: "CSIS", title: "전선 상황 정리", url: "https://example.org/csis2", publishedAt: "2026-12-08", quote: "" },
      ]),
      lang: "ko" as const,
    };
    const out = parseIssueSummary(text, 3, grounding);
    expect(out).toEqual([
      { text: "RAND는 휴전 협상 조건을 다뤘습니다.", refs: [1] },
      { text: "CSIS는 전선 상황을 다뤘습니다.", refs: [3] },
    ]);
    expect(out!.map((s) => s.text).join(" ")).not.toContain("73%");
  });
});
