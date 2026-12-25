import { describe, expect, it } from "vitest";
import {
  isNonRuntimeFile,
  isReadmeSyncCommit,
  README_SYNC_AUTHOR_EMAIL,
  shouldSkipBuild,
  SKIP_RULES,
} from "../../scripts/vercel-ignore-build.mjs";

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

  it("운영 문서(OPS.md)만 바뀐 프리뷰도 빌드를 건너뛴다", () => {
    expect(isNonRuntimeFile("OPS.md")).toBe(true);
    const verdict = shouldSkipBuild({ env: "preview", ref: "docs/ops", files: ["OPS.md"] });
    expect(verdict.skip).toBe(true);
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

  it("프로덕션(main)은 HEAD^ 기준으로만 문서가 바뀌었으면 빌드한다", () => {
    expect(shouldSkipBuild({ env: "production", ref: "main", files: ["docs/a.md"] }).skip).toBe(false);
    expect(shouldSkipBuild({ env: "preview", ref: "main", files: ["docs/a.md"] }).skip).toBe(false);
  });

  const readmeBotHead = { authorEmail: README_SYNC_AUTHOR_EMAIL, parentCount: 1, files: ["README.md"] };

  it("README 자동 갱신 커밋은 프로덕션에서도 건너뛴다", () => {
    // 머지 빌드가 아직 도는 사이에 들어오면 마지막 성공 배포 대비 변경 목록에 앱 코드가 섞인다.
    const verdict = shouldSkipBuild({
      env: "production",
      ref: "main",
      files: ["README.md", "src/app/page.tsx"],
      filesSincePreviousDeploy: true,
      head: readmeBotHead,
    });
    expect(verdict.skip).toBe(true);
    expect(verdict.reason).toContain("README 자동 갱신");
  });

  it("README 자동 갱신처럼 보여도 조건 하나라도 어긋나면 빌드한다", () => {
    const base = { env: "production", ref: "main", files: [] as string[] };
    expect(shouldSkipBuild({ ...base, head: { ...readmeBotHead, authorEmail: "someone@example.com" } }).skip).toBe(false);
    expect(shouldSkipBuild({ ...base, head: { ...readmeBotHead, parentCount: 2 } }).skip).toBe(false);
    expect(shouldSkipBuild({ ...base, head: { ...readmeBotHead, files: ["README.md", "src/app/page.tsx"] } }).skip).toBe(false);
    expect(shouldSkipBuild({ ...base, head: { ...readmeBotHead, files: ["docs/a.md"] } }).skip).toBe(false);
    expect(shouldSkipBuild({ ...base, head: null }).skip).toBe(false);
    expect(isReadmeSyncCommit(readmeBotHead)).toBe(true);
  });

  it("프로덕션은 마지막 성공 배포 뒤로 문서만 바뀌었을 때만 건너뛴다", () => {
    expect(
      shouldSkipBuild({ env: "production", ref: "main", files: ["docs/a.md", "README.md"], filesSincePreviousDeploy: true })
        .skip,
    ).toBe(true);
    // 배포되지 못한 코드 커밋이 사이에 있으면 빌드한다
    expect(
      shouldSkipBuild({
        env: "production",
        ref: "main",
        files: ["docs/a.md", "src/lib/x.ts"],
        filesSincePreviousDeploy: true,
      }).skip,
    ).toBe(false);
    expect(shouldSkipBuild({ env: "production", ref: "main", files: [], filesSincePreviousDeploy: true }).skip).toBe(false);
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
