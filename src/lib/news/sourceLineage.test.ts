import { describe, expect, it } from "vitest";
import { containsCausalClaimWording } from "@/lib/stockWindowClues";
import {
  buildSourceLineage,
  containsLineageAdviceWording,
  containsLineageAssertionWording,
  formatLineageOffset,
  lineageClock,
  sourceLineageAttribution,
  sourceLineageEarliestLabel,
  sourceLineageFollowHeading,
  sourceLineageRelationLabel,
  sourceLineageSharedWordsLabel,
  sourceLineageSummary,
  sourceLineageTitle,
  sourceLineageUnknownHeading,
  sourceLineageUnknownNote,
  sourceLineageUnknownTimeLabel,
  type LineageArticleInput,
  type LineageRelation,
} from "./sourceLineage";

const T0 = Date.parse("2026-12-20T08:00:00Z");
const MIN = 60_000;

function article(over: Partial<LineageArticleInput> = {}): LineageArticleInput {
  return {
    title: "Missile strike hits power plant in Kyiv",
    url: "https://reuters.example/kyiv-1",
    source: "Reuters",
    at: T0 + 30 * MIN,
    tier: 1,
    label: null,
    ...over,
  };
}

describe("buildSourceLineage — 공개 발행 시각 기준 선후 관측", () => {
  it("입력 순서와 무관하게 발행 시각 오름차순으로 최초 관측과 후속 경과를 계산한다", () => {
    const out = buildSourceLineage([
      article({
        title: "Ukraine says Russian missiles struck power plant",
        url: "https://ap.example/kyiv-2",
        source: "AP",
        at: T0 + 70 * MIN,
        tier: 2,
      }),
      article({
        title: "Kyiv power plant hit by missiles, officials say",
        url: "https://reuters.example/kyiv-follow",
        source: "Reuters",
        at: T0 + 12 * MIN,
      }),
      article({
        title: "Missile strike hits power plant in Kyiv",
        url: "https://reuters.example/kyiv-1",
        source: "Reuters",
        at: T0,
      }),
      article({
        title: "Strike reported at power plant",
        url: "https://ap.example/kyiv-1",
        source: "AP",
        at: T0 + 40 * MIN,
      }),
    ]);

    expect(out.earliest?.url).toBe("https://reuters.example/kyiv-1");
    expect(out.earliest?.role).toBe("earliest");
    expect(out.earliest?.deltaMs).toBe(0);
    expect(out.observedCount).toBe(4);
    expect(out.unknownTime).toEqual([]);
    expect(out.knownTimeCount).toBe(4);
    expect(out.followers.map((row) => row.deltaMs)).toEqual([12 * MIN, 40 * MIN, 70 * MIN]);
    expect(out.followers.map((row) => row.url)).toEqual([
      "https://reuters.example/kyiv-follow",
      "https://ap.example/kyiv-1",
      "https://ap.example/kyiv-2",
    ]);
    // 같은 출처 후속 · 유사 제목(겹친 낱말 2개 이상) · 같은 사건 묶음
    expect(out.followers[0]?.relation).toBe("same-outlet");
    expect(out.followers[1]?.relation).toBe("similar-title");
    expect(out.followers[1]?.sharedTitleTokens.length).toBeGreaterThanOrEqual(2);
    expect(out.followers[2]?.relation).toBe("similar-title");
    expect(out.followers[2]?.deltaMs).toBe(70 * MIN);
  });

  it("발행 시각이 없거나 NaN·Infinity인 기사는 최초 판정에서 빼고 시각 미확인으로 둔다", () => {
    const out = buildSourceLineage([
      article({ title: "No timestamp report", url: "https://a.example/unknown", source: "AFP", at: null }),
      article({ title: "Broken timestamp report", url: "https://b.example/broken", source: "AP", at: Number.NaN }),
      article({ title: "Infinite timestamp report", url: "https://c.example/inf", source: "Kyodo", at: Number.POSITIVE_INFINITY }),
      article({
        title: "Missile strike hits power plant in Kyiv",
        url: "https://reuters.example/kyiv-1",
        source: "Reuters",
        at: T0,
      }),
      article({
        title: "Strike reported at power plant",
        url: "https://ap.example/kyiv-1",
        source: "AP",
        at: T0 + 25 * MIN,
      }),
    ]);

    expect(out.earliest?.url).toBe("https://reuters.example/kyiv-1");
    expect(out.knownTimeCount).toBe(2);
    expect(out.observedCount).toBe(5);
    expect(out.followers).toHaveLength(1);
    expect(out.unknownTime).toHaveLength(3);
    expect(out.unknownTime.map((row) => row.url).sort()).toEqual([
      "https://a.example/unknown",
      "https://b.example/broken",
      "https://c.example/inf",
    ]);
    expect(out.unknownTime.every((row) => !row.timeKnown && row.role === "unknown-time" && row.deltaMs === null)).toBe(true);
    // 시각 미확인 기사는 후속 목록·최초 관측 어디에도 섞이지 않는다
    expect(out.followers.some((row) => row.url?.includes("unknown"))).toBe(false);
    expect(out.earliest?.title).not.toContain("timestamp");
  });

  it("시각이 확인된 기사가 하나도 없으면 최초 관측을 만들지 않고 선후 미확인으로 적는다", () => {
    const out = buildSourceLineage([
      article({ title: "Report A", url: "https://a.example/1", source: "AFP", at: null }),
      article({ title: "Report B", url: "https://b.example/1", source: "AP", at: Number.NaN }),
    ]);
    expect(out.earliest).toBeNull();
    expect(out.followers).toEqual([]);
    expect(out.unknownTime).toHaveLength(2);
    expect(out.knownTimeCount).toBe(0);
    const summary = sourceLineageSummary(out, false);
    expect(summary).toContain("시각 미확인");
    expect(summary).toContain("선후 미확인");
    expect(sourceLineageSummary(out, true)).toContain("order not determined");
  });

  it("같은 주소는 한 번만 세고 시각이 확인된 가장 이른 쪽을 남긴다", () => {
    const out = buildSourceLineage([
      article({ url: "https://Example.com/a/", source: "Reuters", at: T0 + 20 * MIN }),
      article({ url: "https://example.com/a", source: "Reuters", at: T0 }),
      article({ url: "https://example.com/a", source: "Reuters", at: null }),
      article({ title: "Second report", url: "https://example.com/b", source: "AP", at: T0 + 10 * MIN }),
    ]);
    expect(out.observedCount).toBe(2);
    expect(out.earliest?.at).toBe(T0);
    expect(out.followers).toHaveLength(1);
    expect(out.followers[0]?.url).toBe("https://example.com/b");
  });

  it("같은 시각이면 입력 순서가 달라도 출처·제목 순으로 같은 결과를 낸다", () => {
    const a = article({ title: "Beta report", url: "https://b.example/1", source: "AP", at: T0 });
    const b = article({ title: "Alpha report", url: "https://a.example/1", source: "Reuters", at: T0 });
    const one = buildSourceLineage([a, b]);
    const two = buildSourceLineage([b, a]);
    expect(one.earliest?.source).toBe("AP");
    expect(two.earliest?.source).toBe("AP");
    expect(one.followers.map((row) => row.url)).toEqual(["https://a.example/1"]);
    expect(two.followers.map((row) => row.url)).toEqual(["https://a.example/1"]);
  });

  it("경과 표기는 분·시간·일 단위로 끊어 적고 시각 표기는 UTC 기준이다", () => {
    expect(formatLineageOffset(0, false)).toBe("같은 시각");
    expect(formatLineageOffset(12 * MIN, false)).toBe("+12분");
    expect(formatLineageOffset(130 * MIN, false)).toBe("+2시간 10분");
    expect(formatLineageOffset(130 * MIN, true)).toBe("+2h 10m");
    expect(formatLineageOffset(49 * 60 * MIN, false)).toBe("+2일 1시간");
    expect(formatLineageOffset(null, false)).toBeNull();
    expect(lineageClock(T0)).toBe("12-20 08:00");
  });
});

describe("sourceLineage 문구 가드 — 단정·매매 표현이 없다", () => {
  it("모든 표시 문구에 베꼈다·복붙·표절 같은 단정과 매수·매도 같은 투자 의견이 없다", () => {
    const relations: LineageRelation[] = ["same-outlet", "similar-title", "same-event"];
    const sample = buildSourceLineage([
      article({ url: "https://reuters.example/1", at: T0 }),
      article({ title: "Strike reported at power plant", url: "https://ap.example/1", source: "AP", at: T0 + 12 * MIN }),
    ]);
    const copies: string[] = [];
    for (const en of [false, true]) {
      copies.push(
        sourceLineageTitle(en),
        sourceLineageEarliestLabel(en),
        sourceLineageUnknownTimeLabel(en),
        sourceLineageFollowHeading(en),
        sourceLineageUnknownHeading(en),
        sourceLineageSharedWordsLabel(en),
        sourceLineageUnknownNote(en),
        sourceLineageAttribution(en),
        sourceLineageSummary(sample, en),
        sourceLineageSummary({ ...sample, earliest: null, followers: [], unknownTime: sample.followers }, en),
        ...relations.map((relation) => sourceLineageRelationLabel(relation, en)),
      );
    }
    for (const text of copies) {
      expect(containsLineageAssertionWording(text), text).toBe(false);
      expect(containsLineageAdviceWording(text), text).toBe(false);
      expect(containsCausalClaimWording(text), text).toBe(false);
      for (const banned of ["베꼈다", "복붙", "표절", "도용", "재전송", "매수", "매도", "목표가", "투자의견"]) {
        expect(text, text).not.toContain(banned);
      }
    }
    // 문구 가드 자체가 막는 말을 실제로 잡는지 확인한다
    expect(containsLineageAssertionWording("이 매체는 베꼈다")).toBe(true);
    expect(containsLineageAssertionWording("복붙 확정")).toBe(true);
    expect(containsLineageAdviceWording("매수 의견")).toBe(true);
  });
});
