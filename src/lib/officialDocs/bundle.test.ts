import { describe, expect, it } from "vitest";
import { bundleCount, bundleForDoc } from "./bundle";
import type { PolledDoc } from "./matchPolled";

function doc(over: Partial<PolledDoc>): PolledDoc {
  return {
    id: "a", issuerId: "us", kind: "statement", weight: "unilateral", title: "Statement on Hormuz shipping security", url: "https://x.gov/a",
    publishedAt: "2026-11-11", summary: "", tags: "hormuz", feed: "f", agency: "", ...over,
  };
}

describe("bundleForDoc", () => {
  it("같은 희귀 지명의 다른 공식 문서를 묶고 자기 자신은 뺀다", () => {
    const self = doc({});
    const other = doc({ id: "b", issuerId: "gb", url: "https://y.gov/b", title: "UK note on Hormuz transit", tags: "hormuz" });
    const b = bundleForDoc(self, { news: [], analysis: [], polled: [self, other] });
    expect(b.docs.map((m) => m.doc.id)).toEqual(["b"]);
    expect(bundleCount(b)).toBe(1);
  });

  it("날짜가 없는 문서는 묶을 수 없어 빈 묶음이다", () => {
    const self = doc({ publishedAt: null });
    expect(bundleCount(bundleForDoc(self, { news: [], analysis: [], polled: [doc({ id: "b", url: "https://y.gov/b" })] }))).toBe(0);
  });

  it("관련 없는 문서는 묶지 않는다", () => {
    const self = doc({});
    const far = doc({ id: "c", url: "https://z.gov/c", title: "Agricultural subsidies update", tags: "topic:agri" });
    expect(bundleForDoc(self, { news: [], analysis: [], polled: [far] }).docs).toEqual([]);
  });
});
