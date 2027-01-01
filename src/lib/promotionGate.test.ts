import { describe, expect, it } from "vitest";
import { decidePromotion } from "../../scripts/check-dev-ci.mjs";

const run = (over: Record<string, unknown> = {}) => ({
  head_sha: "abc",
  event: "push",
  head_branch: "dev",
  run_number: 1,
  status: "completed",
  conclusion: "success",
  ...over,
});
const verdict = (runs: unknown) => decidePromotion(runs, "abc").verdict;

describe("승격 관문", () => {
  it("dev push CI가 성공일 때만 올린다", () => {
    expect(verdict([run()])).toBe("allow");
  });
  it("진행 중이면 기다린다", () => {
    expect(verdict([run({ status: "in_progress", conclusion: null })])).toBe("wait");
  });
  it.each(["failure", "cancelled", "skipped", "timed_out", null])("%s 는 막는다", (conclusion) => {
    expect(verdict([run({ conclusion })])).toBe("block");
  });
  it("기록이 없거나 다른 커밋·PR 실행뿐이면 막는다", () => {
    expect(verdict([])).toBe("block");
    expect(verdict(undefined)).toBe("block");
    expect(verdict([run({ head_sha: "old" }), run({ event: "pull_request" })])).toBe("block");
  });
  it("가장 최근 실행을 따른다", () => {
    expect(verdict([run(), run({ run_number: 2, conclusion: "failure" })])).toBe("block");
  });
});
