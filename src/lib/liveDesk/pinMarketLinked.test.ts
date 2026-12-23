import { describe, expect, it } from "vitest";
import { pinMarketLinked } from "@/lib/liveDesk/pinMarketLinked";

/**
 * 수신함 맨 위 묶음 — 예측 시장과 붙은 속보를 올리되, 같은 카드를 두 번 그리지 않는다.
 * 방향키·이전/다음도 이 순서를 따르므로 «중복 없음»이 이 함수의 핵심이다.
 */

const rows = [
  { id: "n1", at: 100 },
  { id: "n2", at: 90 },
  { id: "n3", at: 80 },
  { id: "n4", at: 70 },
];

describe("pinMarketLinked", () => {
  it("붙은 속보를 최신순 그대로 맨 위로 올린다", () => {
    const { pinned, rest } = pinMarketLinked(rows, (id) => id === "n2" || id === "n4", 6);
    expect(pinned.map((r) => r.id)).toEqual(["n2", "n4"]);
    expect(rest.map((r) => r.id)).toEqual(["n1", "n3"]);
  });

  it("올린 카드는 아래 묶음에 남지 않는다", () => {
    const { pinned, rest } = pinMarketLinked(rows, () => true, 6);
    expect(pinned).toHaveLength(4);
    expect(rest).toEqual([]);
  });

  it("상한을 넘는 것은 제자리에 둔다", () => {
    const { pinned, rest } = pinMarketLinked(rows, () => true, 2);
    expect(pinned.map((r) => r.id)).toEqual(["n1", "n2"]);
    expect(rest.map((r) => r.id)).toEqual(["n3", "n4"]);
  });

  it("붙은 속보가 없으면 묶음을 만들지 않는다", () => {
    const { pinned, rest } = pinMarketLinked(rows, () => false, 6);
    expect(pinned).toEqual([]);
    expect(rest.map((r) => r.id)).toEqual(["n1", "n2", "n3", "n4"]);
  });

  it("상한이 0이면 아무것도 올리지 않는다", () => {
    const { pinned, rest } = pinMarketLinked(rows, () => true, 0);
    expect(pinned).toEqual([]);
    expect(rest).toHaveLength(4);
  });
});
