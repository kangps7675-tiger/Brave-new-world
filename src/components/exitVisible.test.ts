import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, "..", "..", f), "utf8");

function rule(css: string, selector: string): string {
  const i = css.indexOf(`${selector} {`);
  expect(i, selector).toBeGreaterThanOrEqual(0);
  return css.slice(i, css.indexOf("}", i));
}

describe("나가는 길이 보이게", () => {
  it("한국 시사점 상단 출구는 스크롤을 따라오고 누르기 편한 크기다", () => {
    const css = read("src/components/korea/KoreaBrief.module.css");
    expect(rule(css, ".exitNav")).toContain("position: sticky");
    expect(rule(css, ".exitLink")).toContain("min-height: 44px");
  });

  it("주요국 인물 상단 띠는 스크롤을 따라오고 링크가 단추 모양이다", () => {
    const css = read("src/components/leadership/LeadershipDirectory.module.css");
    expect(rule(css, ".topbar")).toContain("position: sticky");
    expect(rule(css, ".crumbLink")).toContain("min-height: 40px");
    expect(rule(css, ".crumbLink")).toContain("border:");
    expect(rule(css, ".closeBtn")).toContain("width: 40px");
  });

  it("지구본으로 돌아가는 단추가 두 페이지에서 채운 주 단추다", () => {
    const lead = read("src/components/leadership/LeadershipDirectory.module.css");
    expect(rule(lead, ".backBtn")).toContain("background: var(--navy)");
    const tsx = read("src/components/leadership/LeadershipDirectory.tsx");
    expect(tsx).toContain("data-back-to-globe");
    expect(tsx).toContain("지구본으로 돌아가기");
    const korea = read("src/components/korea/KoreaBrief.module.css");
    expect(rule(korea, ".exitLink:first-child")).toContain("background: var(--accent)");
  });

  it("내 나라에 닿는 것 창의 닫기는 글자가 붙은 단추다", () => {
    const src = read("src/components/globe/CountryImpactPanel.tsx");
    expect(src).toContain('{en ? "Close" : "닫기"}');
    expect(src).toContain("h-10");
  });
});
