import { describe, expect, it } from "vitest";
import { isNonRuntimeFile, shouldSkipBuild, SKIP_RULES } from "../../scripts/vercel-ignore-build.mjs";

/**
 * Vercel 빌드 건너뛰기 판정 — 비용을 아끼려고 끄는 만큼, 꺼서는 안 되는 것을
 * 끄지 않는지 여기서 못 박는다. 판정은 순수 함수라 git 없이 돌린다.
 */
describe("Vercel 무시 빌드 판정", () => {
  it("문서·테스트만 바뀐 프리뷰는 빌드를 건너뛴다", () => {
    const verdict = shouldSkipBuild({
      env: "preview",
      ref: "fix/docs-only",
      files: ["docs/data-sources.md", "README.md", "src/lib/x.test.ts", "e2e/smoke.spec.ts", ".github/workflows/ci.yml"],
    });
    expect(verdict.skip).toBe(true);
    expect(verdict.runtimeFiles).toEqual([]);
  });

  it("앱 코드가 하나라도 섞이면 빌드한다", () => {
    const verdict = shouldSkipBuild({
      env: "preview",
      ref: "fix/mixed",
      files: ["docs/a.md", "src/app/page.tsx"],
    });
    expect(verdict.skip).toBe(false);
    expect(verdict.runtimeFiles).toEqual(["src/app/page.tsx"]);
  });

  it("빌드에 닿는 경로는 건너뛰지 않는다", () => {
    for (const file of [
      "package.json",
      "package-lock.json",
      "next.config.mjs",
      "vercel.json",
      "public/data/x.json",
      "src/lib/maritime/navalActivity.ts",
      "src/app/api/official-docs/route.ts",
      "scripts/vercel-ignore-build.mjs",
      "worker-configuration.d.ts",
    ]) {
      expect(isNonRuntimeFile(file), file).toBe(false);
    }
  });

  it("프로덕션(main) 배포는 문서만 바뀌어도 빌드한다", () => {
    expect(shouldSkipBuild({ env: "production", ref: "main", files: ["docs/a.md"] }).skip).toBe(false);
    expect(shouldSkipBuild({ env: "preview", ref: "main", files: ["docs/a.md"] }).skip).toBe(false);
  });

  it("변경 목록을 모르면 빌드한다", () => {
    expect(shouldSkipBuild({ env: "preview", ref: "x", files: [] }).skip).toBe(false);
    expect(shouldSkipBuild({ env: "preview", ref: "x", files: [] }).reason).toContain("알 수 없어");
  });

  it("건너뛰기 규칙은 문서·테스트 디렉터리로만 열려 있다", () => {
    const ids = SKIP_RULES.map((rule: { id: string }) => rule.id);
    expect(ids).toContain("docs");
    expect(ids).toContain("unit-test");
    expect(ids).not.toContain("src");
    expect(ids).not.toContain("public");
  });
});
