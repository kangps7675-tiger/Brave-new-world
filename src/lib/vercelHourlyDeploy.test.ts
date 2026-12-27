import { describe, expect, it } from "vitest";
import { decideHourlyDeploy } from "../../scripts/vercel-hourly-deploy-check.mjs";

/**
 * Vercel 운영 배포 1시간 묶음 판정. 비용을 아끼려고 미루는 만큼,
 * 앱 코드가 바뀌었는데 배포를 빠뜨리지 않는지 여기서 못 박는다.
 */
describe("Vercel 1시간 묶음 배포 판정", () => {
  const head = "b".repeat(40);
  const base = "a".repeat(40);

  it("앱 코드가 바뀌었으면 배포하고 표시를 옮긴다", () => {
    const v = decideHourlyDeploy({ head, base, files: ["README.md", "src/app/page.tsx"] });
    expect(v).toMatchObject({ deploy: true, advance: true });
    expect(v.reason).toContain("src/app/page.tsx");
  });

  it("문서·테스트만 바뀌었으면 배포하지 않고 표시만 옮긴다", () => {
    const v = decideHourlyDeploy({ head, base, files: ["README.md", "docs/a.md", "src/lib/x.test.ts"] });
    expect(v).toMatchObject({ deploy: false, advance: true });
  });

  it("main이 그대로면 아무것도 하지 않는다", () => {
    expect(decideHourlyDeploy({ head, base: head, files: [] })).toMatchObject({ deploy: false, advance: false });
  });

  it("마지막 배포 표시가 없거나 변경 목록을 모르면 배포한다", () => {
    expect(decideHourlyDeploy({ head, base: null }).deploy).toBe(true);
    expect(decideHourlyDeploy({ head, base, files: null }).deploy).toBe(true);
  });

  it("강제 배포는 바뀐 게 없어도 배포한다", () => {
    expect(decideHourlyDeploy({ head, base: head, files: [], force: true }).deploy).toBe(true);
  });

  it("main 커밋을 모르면 아무것도 하지 않는다", () => {
    expect(decideHourlyDeploy({ head: "", base })).toMatchObject({ deploy: false, advance: false });
  });
});
