import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dashboard = readFileSync("src/components/GlobeDashboard.tsx", "utf8");

describe("지도 속성의 입력은 렌더마다 새로 만들어지지 않는다", () => {
  it("gemShow는 대시보드 안에서 객체 리터럴로 직접 넘기지 않는다", () => {
    expect(dashboard).not.toMatch(/gemShow:\s*\{/);
    expect(dashboard).toMatch(/const gemShow = useMemo\(/);
  });

  it("꺼진 해군·육군 활동 레이어는 모듈 상수 빈 목록을 넘긴다", () => {
    expect(dashboard).toContain("navalActivity.markers : EMPTY_LIST");
    expect(dashboard).toContain("landActivity.markers : EMPTY_LIST");
    expect(dashboard).not.toMatch(/(navalActivityMarkers|landActivityMarkers): [^\n]*: \[\]/);
  });
});
