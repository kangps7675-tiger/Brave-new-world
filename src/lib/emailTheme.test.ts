import { describe, expect, it } from "vitest";
import { C, EMAIL_CSS, FONT_MONO, FONT_SERIF, S, a } from "./emailTheme";

describe("메일 테마", () => {
  it("보조 CSS가 잡는 class는 모두 인라인 스타일 이름과 짝이 있다", () => {
    const names = new Set(Object.keys(S));
    const used = [...EMAIL_CSS.matchAll(/\.cv-([A-Za-z0-9]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(5);
    for (const n of used) expect(names.has(n), n).toBe(true);
  });
  it("a()는 class와 인라인 스타일을 같이 붙인다", () => {
    expect(a("card")).toMatch(/^class="cv-card" style="[^"]+"$/);
  });
  it("스타일 값에 따옴표가 섞여 속성이 깨지지 않는다", () => {
    for (const v of Object.values(S)) expect(v).not.toContain('"');
  });
  it("미색 종이·짙은 잉크를 쓰고, 파란 브랜드 색은 남기지 않는다", () => {
    expect(C.paper).toBe("#f5efe4");
    expect(C.ink).toBe("#141310");
    expect(C.rule).toBe("#2a1c0a");
    expect(C.sand).toBe("#f7f5ee");
    const all = Object.values(C).join(" ").toLowerCase();
    expect(all).not.toContain("#1f4e79");
    expect(S.frame).toContain(C.paper);
    expect(S.frame).toContain(C.ink);
  });
  it("제목은 명조, 번호·태그·표 라벨은 고정폭이다", () => {
    expect(S.h2).toContain(FONT_SERIF);
    expect(S.num).toContain(FONT_MONO);
    expect(S.sumTitle).toContain(FONT_MONO);
    expect(a("tagFact")).toContain("cv-tagFact");
    expect(S.tagFact).toContain(C.gain);
    expect(S.tagJudge).toContain(C.warn);
    expect(S.tagAssum).toContain(C.mute);
  });
  it("분야 책갈피 칩은 테두리만 있는 종이색 상자다", () => {
    expect(S.chip).toContain(`1px solid ${C.line}`);
    expect(S.chip).toContain(C.paper);
    expect(S.chip).toContain("text-decoration:none");
  });
});
