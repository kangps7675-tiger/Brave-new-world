import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, "..", "..", f), "utf8");

describe("정정 기록·선행 기록으로 가는 링크", () => {
  it("지구본 메뉴에 두 페이지 링크가 있다", () => {
    const src = read("src/components/globe/DashboardTopChrome.tsx");
    expect(src).toContain('href="/corrections"');
    expect(src).toContain('href="/lead-record"');
  });

  it("랜딩 푸터에 정정 기록 링크가 있고 문구가 한국어·영어 둘 다 있다", () => {
    expect(read("src/components/landing/LandingContent.tsx")).toContain('href="/corrections"');
    const copy = read("src/components/landing/landingCopy.ts");
    expect(copy).toContain('"정정 기록", "Corrections log"');
  });

  it("지구본 메뉴·랜딩 푸터·출처 패널에서 출처와 한계 페이지로 간다", () => {
    expect(read("src/components/globe/DashboardTopChrome.tsx")).toContain('"/sources"');
    expect(read("src/components/landing/LandingContent.tsx")).toContain('"/sources"');
    expect(read("src/components/MethodologySourcesPanel.tsx")).toContain('"/sources"');
    expect(read("src/components/landing/landingCopy.ts")).toContain('"출처와 한계", "Sources and limits"');
  });
});
