import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("지도 라벨 글꼴", () => {
  it("MapGlobeView는 바탕지도 글리프 서버에 없는 글꼴 이름을 쓰지 않는다", () => {
    const src = readFileSync("src/components/MapGlobeView.tsx", "utf8");
    expect(src).not.toContain("Open Sans Regular");
    expect(src).not.toContain("Arial Unicode MS Regular");
    expect(src).toContain('"text-font": ["Noto Sans Regular"]');
  });
});
