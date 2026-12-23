import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MapAttributionBar 폭", () => {
  it("화면 가운데 뉴스 버튼 자리를 넘지 않는다", () => {
    const src = readFileSync(new URL("./MapAttributionBar.tsx", import.meta.url), "utf8");
    // 아래 가운데 「뉴스」 버튼은 화면 중앙에서 시작한다. 왼쪽 띠는 그 왼쪽 반 안에 둔다.
    expect(src).toContain("max-w-[min(calc(50vw_-_4rem),42rem)]");
    expect(src).not.toContain("94vw");
  });

  it("바닥에는 법적 필수 표기와 출처 버튼만 남긴다", () => {
    const src = readFileSync(new URL("./MapAttributionBar.tsx", import.meta.url), "utf8");
    // 1차 원천 인라인 나열은 모달로 옮겼다 — 다시 붙이지 않는다.
    expect(src).not.toContain("activeSourceCredits");
    expect(src).not.toContain("extraCredits");
    expect(src).not.toContain("위성 열점");
    expect(src).not.toContain("항공기 실시간 항적");
    expect(src).not.toContain("MarineTraffic");
    expect(src).not.toContain("GDELT");
    expect(src).not.toContain("NEPTUN");
    // 법적 고지
    expect(src).toContain("OpenFreeMap");
    expect(src).toContain("OSM");
    expect(src).toContain("Liveuamap · VIINA (ODbL)");
    expect(src).toContain("https://liveuamap.com/");
    // 모달 진입점
    expect(src).toContain("Data sources ▸");
    expect(src).toContain("출처 ▸");
  });
});
