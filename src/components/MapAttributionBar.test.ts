import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MapAttributionBar 폭", () => {
  it("화면 가운데 뉴스 버튼 자리를 넘지 않는다", () => {
    const src = readFileSync(new URL("./MapAttributionBar.tsx", import.meta.url), "utf8");
    // 아래 가운데 「뉴스」 버튼은 화면 중앙에서 시작한다. 왼쪽 띠는 그 왼쪽 반 안에 둔다.
    expect(src).toContain("max-w-[min(calc(50vw_-_4rem),42rem)]");
    expect(src).not.toContain("94vw");
  });
});
