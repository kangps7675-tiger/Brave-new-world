import { describe, expect, it } from "vitest";
import { isFreshDoc, pickNewDocs } from "@/lib/officialDocs/newDocs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

const NOW = Date.parse("2026-11-14T00:00:00Z");
const doc = (id: string, kind: string, publishedAt: string): PolledDoc => ({
  id, issuerId: "us", kind, weight: "unilateral", title: id, url: "https://x/" + id, publishedAt, summary: "", tags: "", feed: "f", agency: "",
});

describe("pickNewDocs", () => {
  it("주요 종류만, 최근 7일 안에서, 최신순으로 고른다", () => {
    const out = pickNewDocs(
      [
        doc("old-joint", "joint-statement", "2026-11-01"),
        doc("press", "press-release", "2026-11-13"),
        doc("fact", "factsheet", "2026-11-12"),
        doc("treaty", "treaty", "2026-11-13"),
        doc("nodate", "statement", ""),
      ],
      NOW,
    );
    expect(out.map((d) => d.id)).toEqual(["treaty", "fact"]);
  });

  it("12건까지만 담는다", () => {
    const many = Array.from({ length: 20 }, (_, i) => doc("d" + i, "statement", `2026-11-${String(13 - (i % 5)).padStart(2, "0")}`));
    expect(pickNewDocs(many, NOW)).toHaveLength(12);
  });

  /**
   * 연방관보 다음 호는 발행일 전날 오후(미국 동부)에 먼저 올라온다. 2026-11-13(한국)에 11-16자 문서가
   * `NEW 11-16`으로 목록 맨 위에 앉던 문제 — 발행일이 오지 않은 문서는 목록·NEW 배지 어디에도 넣지 않는다.
   */
  it("발행일이 아직 오지 않은 문서는 넣지 않고 NEW도 달지 않는다", () => {
    const future = doc("future", "statement", "2026-11-16");
    const today = doc("today", "statement", "2026-11-14");
    expect(pickNewDocs([future, today], NOW).map((d) => d.id)).toEqual(["today"]);
    expect(isFreshDoc(future, NOW)).toBe(false);
    expect(isFreshDoc(today, NOW)).toBe(true);
  });

  it("서버 시계가 몇 분 앞서도 오늘 문서는 받는다", () => {
    const slightlyAhead = doc("ahead", "statement", "2026-11-14T00:20:00.000Z");
    expect(pickNewDocs([slightlyAhead], NOW).map((d) => d.id)).toEqual(["ahead"]);
  });
});
