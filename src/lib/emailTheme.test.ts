import { describe, expect, it } from "vitest";
import { EMAIL_CSS, S, a } from "./emailTheme";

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
});
