import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const src = readFileSync("src/components/landing/landingCopy.ts", "utf8");

describe("랜딩 기능 문구는 한계를 같이 적는다", () => {
  it("실시간 호가창은 소켓이 막힌 망의 폴링을 적는다", () => {
    expect(src).toContain("소켓이 막힌 망에서는 15초마다 새로 받고");
    expect(src).toContain("blocks the socket it refreshes every 15 s");
  });
  it("구름 레이어는 사건 파일과 이어지지 않는 참고용이라고 적는다", () => {
    expect(src).toContain("사건 파일의 주장과 이어지지 않는 참고용 층입니다");
    expect(src).toContain("not tied to any claim in a case file");
  });
});
