import { describe, expect, it } from "vitest";
import { WRITER_SYSTEM, assembleReport, buildEvidence, buildWriterUser, parseDraft, type Draft, type Evidence } from "./writer";
import type { Cluster } from "./cluster";
import type { FeedItem } from "./feed";

const q1 = "Neither side reported ground activity in the Orikhiv tactical area on December 5 at all.";
const q2 = "Kyiv can no longer trade space for time and must counterattack this coming spring season.";
const q3 = "This represents the Kremlin smallest net gains since the first year of the invasion overall.";

function ev(id: string, orgId: string, quote: string): Evidence {
  return { id, orgId, source: orgId.toUpperCase(), title: `${orgId} title`, url: `https://${orgId}.org/a`, publishedAt: "2026-12-06T00:00:00Z", quote, fromBody: false };
}
const evidence = [ev("e1", "ctp", q1), ev("e2", "rusi", q2), ev("e3", "ac", q3)];

const draft = (over: Partial<Draft> = {}): Draft => ({
  title: "전선동향",
  summary: "요약 [[e1]]",
  sections: [
    { heading: "근거", kind: "evidence", body: "첫째 [[e1]] 둘째 [[e2]] 셋째 [[e3]]" },
    { heading: "한계", kind: "limits", body: "자료가 없다." },
  ],
  ...over,
});

describe("심층 보고서 조립", () => {
  it("표지를 우리가 가진 원문 문장과 출처 번호로 바꾼다", () => {
    const r = assembleReport(draft(), evidence);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.markdown).toContain(`“${q1}” [1]`);
      expect(r.markdown).toContain(`“${q2}” [2]`);
      expect(r.footnotes).toHaveLength(3);
      expect(r.markdown).toContain("(요약만 확인)");
    }
  });
  it("없는 번호표는 거절한다", () => {
    const r = assembleReport(draft({ summary: "요약 [[e9]]" }), evidence);
    expect(r.ok).toBe(false);
  });
  it("표지 없이 따옴표로 직접 인용한 긴 영어 문장은 거절한다", () => {
    const r = assembleReport(draft({ summary: `그는 "Russia has captured the whole city of Orikhiv after heavy fighting" 라고 썼다.` }), evidence);
    expect(r.ok).toBe(false);
  });
  it("서로 다른 기관이 3곳 미만이면 거절한다", () => {
    const r = assembleReport(draft({ sections: [{ heading: "근거", kind: "evidence", body: "[[e1]] [[e1]]" }, { heading: "한계", kind: "limits", body: "없다." }], summary: "요약" }), evidence);
    expect(r.ok).toBe(false);
  });
  it("글머리표와 한계 절 없는 글은 거절한다", () => {
    expect(assembleReport(draft({ summary: "- 하나\n- 둘 [[e1]]" }), evidence).ok).toBe(false);
    expect(assembleReport(draft({ sections: [{ heading: "근거", kind: "evidence", body: "[[e1]][[e2]][[e3]]" }] }), evidence).ok).toBe(false);
  });
  it("코드 펜스로 감싼 응답도 읽고 모양이 틀리면 null", () => {
    expect(parseDraft("```json\n" + JSON.stringify(draft()) + "\n```")?.title).toBe("전선동향");
    expect(parseDraft("{\"title\":1}")).toBeNull();
    expect(parseDraft("죄송합니다")).toBeNull();
  });
  it("근거 목록은 원문과 일치하는 인용만 담는다", () => {    const item: FeedItem = { id: "1", sourceId: "ctp", source: "CTP", title: "t", url: "https://ctp.org/a", at: "2026-12-06T00:00:00Z", excerpt: q1 + " Other text follows here." };
    const cluster = {
      members: [{ item, citations: [{ quote: q1, source: "CTP", title: "t", url: item.url, publishedAt: item.at }, { quote: "Made up sentence that is not in the excerpt at all, really.", source: "CTP", title: "t", url: item.url, publishedAt: item.at }] }],
      orgs: 1, regions: [], specialists: 0, anchor: [],
    } as Cluster;
    const e = buildEvidence(cluster);
    expect(e).toHaveLength(1);
    expect(e[0]!.quote).toBe(q1);
  });

  it("맥락·해설과 인용 풀이를 요구하고, 근거 나열을 금한다", () => {
    expect(WRITER_SYSTEM).toContain("맥락과 해설");
    expect(WRITER_SYSTEM).toContain("왜 이 사안이 지금 문제가 되는지");
    expect(WRITER_SYSTEM).toContain("근거를 하나씩 옮겨 적지 않는다");
    expect(WRITER_SYSTEM).toContain("인용([[e3]]) 뒤에는 그 문장의 뜻을 바로 다음 문장에서 한국어로 풀어 쓴다");
    const user = buildWriterUser("전선동향", evidence);
    expect(user).toContain("쓰는 법:");
    expect(user).toContain("인용문을 하나씩 나열하지 않는다");
  });
});
