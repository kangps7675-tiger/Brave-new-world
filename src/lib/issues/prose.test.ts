import { describe, expect, it } from "vitest";
import { changesProse, linksProse, momentumProse, timelineProse } from "./prose";
import type { IssueMaterial } from "./materials";
import type { IssueReport } from "./report";

const mat = (over: Partial<IssueMaterial> & Pick<IssueMaterial, "id">): IssueMaterial => ({
  issueId: "russia-ukraine",
  kind: "research",
  sourceId: "csis",
  source: "CSIS",
  title: "Winter front outlook",
  titleKo: "겨울 전선 전망",
  url: `https://example.org/${over.id}`,
  publishedAt: "2026-12-09T10:00:00Z",
  firstSeenAt: "2026-12-09T12:00:00Z",
  quote: "",
  docKind: "",
  ...over,
});

const a = mat({ id: "a" });
const b = mat({ id: "b", kind: "official", sourceId: "nato", source: "NATO", title: "Summit communique", titleKo: "정상회의 공동성명", publishedAt: "2026-12-05T00:00:00Z" });
const c = mat({ id: "c", publishedAt: "2026-10-02T00:00:00Z" });

const base: IssueReport = {
  id: "russia-ukraine",
  timeline: [
    { ...a, threadIds: [] },
    { ...b, threadIds: [] },
    { ...c, threadIds: [] },
  ],
  months: [
    { month: "2026-12", official: 1, research: 1 },
    { month: "2026-11", official: 0, research: 0 },
    { month: "2026-10", official: 2, research: 3 },
  ],
  fresh: { since: "2026-12-01T00:00:00Z", rows: [b, a] },
  freshThreads: [],
  momentum: { recent: { official: 3, research: 5 }, prior: { official: 1, research: 5 }, recentSources: 4, newSources: ["Chatham House"], topSources: [{ source: "CSIS", count: 3 }] },
  emerging: { state: "thin", baseline: 7, threads: [] },
  links: [
    { issueId: "iran-hormuz", shared: 6, examples: [] },
    { issueId: "dprk-nuclear", shared: 2, examples: [] },
  ],
  recent90: 40,
  total: 7,
};

const issue = { threads: [] };
const ALL_SENTENCES_END = /(습니다|입니다)\.$/;

describe("장기 사안 줄글 — 한국어", () => {
  it("01: 지난번 이후 건수, 종류, 가장 최근 자료를 문장으로 잇는다", () => {
    const out = changesProse({ issue, report: base, seenBefore: "2026-12-01T00:00:00Z", en: false });
    expect(out[0]).toBe("지난번 보신 2026년 12월 1일 이후 새로 쌓인 자료는 2건입니다.");
    expect(out[1]).toBe("공식 문서가 1건, 연구기관 글이 1건입니다.");
    expect(out[2]).toBe("가장 최근 자료는 CSIS가 2026년 12월 9일 낸 「겨울 전선 전망」이고, 그 앞은 나토가 2026년 12월 5일 낸 「정상회의 공동성명」입니다.");
    expect(out[3]).toBe("새 갈래 후보는 비교할 이전 자료가 20건은 있어야 셀 수 있는데, 지금은 7건입니다.");
    for (const s of out) expect(s).toMatch(ALL_SENTENCES_END);
  });

  it("01: 처음 열면 최근 7일 기준이라고 밝히고, 새 자료가 없으면 그렇게 말한다", () => {
    const out = changesProse({ issue, report: { ...base, fresh: { since: "", rows: [] } }, seenBefore: null, en: false });
    expect(out[0]).toBe("이 기기에서 처음 여셔서 최근 7일을 기준으로 봅니다. 그사이 새로 쌓인 자료는 없습니다.");
    expect(out.join(" ")).not.toContain("가장 최근 자료");
  });

  it("01: 새 갈래 후보는 자동으로 묶었다고 밝힌다", () => {
    const report: IssueReport = { ...base, emerging: { state: "ok", threads: [{ terms: ["drone", "refinery"], materials: [a], sourceCount: 2 }] } };
    const last = changesProse({ issue, report, seenBefore: null, en: false }).at(-1)!;
    expect(last).toContain("새 갈래 후보가 1개 있습니다(drone·refinery)");
    expect(last).toContain("아직 사람이 확인하지 않았습니다");
  });

  it("02: 30일 흐름과 발행처를 숫자 그대로 쓴다", () => {
    const out = momentumProse({ report: base, en: false });
    expect(out[0]).toBe("최근 30일 공식 문서는 3건으로 그 전 30일(1건)보다 2건 늘었습니다. 연구기관 글은 5건으로 그 전 30일과 같습니다.");
    expect(out[1]).toBe("이 기간에 자료를 낸 발행처는 4곳이고, 가장 많이 낸 곳은 CSIS(3건)입니다.");
    expect(out[2]).toBe("그 전 1년 동안 이 사안 자료가 없다가 새로 나선 곳은 Chatham House입니다.");
    for (const s of out) expect(s).not.toMatch(/\.\./);
  });

  it("03: 가장 많이 겹친 사안과 비율", () => {
    const out = linksProse({ report: base, en: false });
    expect(out[0]).toBe("최근 90일 이 사안 자료 40건 가운데 이란 핵·호르무즈 해협에도 걸린 자료가 6건(15%)으로 가장 많습니다.");
    expect(out[1]).toBe("그다음은 북한 핵·미사일 2건(5%)입니다.");
    expect(linksProse({ report: { ...base, links: [] }, en: false })[0]).toBe("최근 90일 이 사안 자료 40건 가운데 다른 사안에도 걸린 자료는 없습니다.");
  });

  it("04: 기록의 시작과 가장 많았던 달", () => {
    const out = timelineProse({ report: base, en: false });
    expect(out[0]).toBe("이 사안에는 2026년 10월 2일 자료부터 모두 7건이 쌓였습니다.");
    expect(out[1]).toBe("가장 많이 쌓인 달은 2026년 10월(5건)이고, 가장 최근 달인 2026년 12월에는 지금까지 2건이 들어왔습니다.");
    expect(timelineProse({ report: { ...base, total: 0, timeline: [], months: [] }, en: false })).toEqual(["이 사안에 쌓인 자료가 아직 없습니다."]);
  });

  it("해석이나 과장된 말을 넣지 않는다", () => {
    const all = [
      ...changesProse({ issue, report: base, seenBefore: null, en: false }),
      ...momentumProse({ report: base, en: false }),
      ...linksProse({ report: base, en: false }),
      ...timelineProse({ report: base, en: false }),
    ].join(" ");
    expect(all).not.toMatch(/급증|급등|폭증|심각|주목할|중요한|를 통해|—/);
  });
});

describe("장기 사안 줄글 — 영어", () => {
  it("한국어 없이 같은 사실을 쓴다", () => {
    const all = [
      ...changesProse({ issue, report: base, seenBefore: "2026-12-01T00:00:00Z", en: true }),
      ...momentumProse({ report: base, en: true }),
      ...linksProse({ report: base, en: true }),
      ...timelineProse({ report: base, en: true }),
    ].join(" ");
    expect(all).not.toMatch(/[가-힣]/);
    expect(all).toContain("Since your last visit on Dec 1, 2026, 2 new items have come in.");
    expect(all).toContain("official documents rose to 3 from 1");
    expect(all).toContain("Iran nuclear program and the Strait of Hormuz (6, 15%)");
    expect(all).toContain("The busiest month was 2026-10 with 5");
  });
});
