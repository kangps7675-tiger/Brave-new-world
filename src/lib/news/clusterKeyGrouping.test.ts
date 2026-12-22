import { describe, expect, it } from "vitest";
import { groupSameEventKeys, newsClusterKey } from "@/lib/news/clusterKey";

const T0 = "2026-12-23T01:00:00Z";
const T1 = "2026-12-23T02:30:00Z";

describe("groupSameEventKeys", () => {
  it("같은 키이우 아파트 공격을 다르게 쓴 두 매체를 한 사건으로 묶는다", () => {
    const a = { title: "Russian attack on Kyiv hits apartment building, five killed", pubDate: T0 };
    const b = { title: "Kyiv apartment building hit in overnight Russian strike, five dead", pubDate: T1 };
    expect(newsClusterKey(a.title)).not.toBe(newsClusterKey(b.title));
    const keys = groupSameEventKeys([a, b]);
    expect(keys[1]).toBe(keys[0]);
  });

  it("나라 이름·보도 동사만 겹치면 묶지 않는다", () => {
    const keys = groupSameEventKeys([
      { title: "Russian strike kills five in Kharkiv", pubDate: T0 },
      { title: "Russian strike kills three in Odesa port", pubDate: T0 },
    ]);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("6시간이 넘게 떨어진 기사는 낱말이 같아도 묶지 않는다", () => {
    const keys = groupSameEventKeys([
      { title: "Kyiv apartment building hit in Russian strike", pubDate: "2026-12-22T01:00:00Z" },
      { title: "Russian attack on Kyiv apartment building overnight", pubDate: "2026-12-23T01:00:00Z" },
    ]);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("낱말 하나만 겹치면 묶지 않는다", () => {
    const keys = groupSameEventKeys([
      { title: "Kyiv hosts energy summit with European ministers", pubDate: T0 },
      { title: "Kyiv apartment building hit by drone", pubDate: T0 },
    ]);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("묶음 열쇠는 처음 만난 기사의 예전 열쇠이고, 혼자인 기사는 예전 열쇠 그대로다", () => {
    const a = { title: "Kyiv apartment building hit in Russian strike", pubDate: T0 };
    const c = { title: "Taiwan reports Chinese warships near median line", pubDate: T0 };
    const keys = groupSameEventKeys([a, c]);
    expect(keys[0]).toBe(newsClusterKey(a.title));
    expect(keys[1]).toBe(newsClusterKey(c.title));
  });
});
