import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const columns = readFileSync("src/components/globe/traderWall/TraderCorporateColumns.tsx", "utf8");
const hook = readFileSync("src/components/globe/traderWall/useCorporateReactionBars.ts", "utf8");
const board = readFileSync("src/components/globe/TraderSituationBoard.tsx", "utf8");

describe("기업 속보 발표 이후 변동 배선", () => {
  it("대표 종목만 받고 계산은 공용 모듈을 쓴다", () => {
    expect(columns).toContain("pickCorporateReactionSymbols");
    expect(columns).toContain("useCorporateReactionBars");
    expect(columns).toContain("computeCorporateReaction");
    expect(columns).toContain('data-corporate-reaction="ready"');
    expect(columns).toContain("원인 미확인");
  });
  it("월이 보일 때만 기존 이력 라우트를 2분 간격으로 받는다", () => {
    expect(hook).toContain("/api/stock-tickers/history");
    expect(hook).toContain("fetchClientJson");
    expect(hook).toContain("shouldPollTraderWall");
    expect(hook).toContain("clearInterval");
    expect(hook).not.toMatch(/translate|claude/i);
  });
  it("보드가 active·hidden을 넘긴다", () => {
    expect(board).toMatch(/<TraderCorporateFlash[\s\S]*?active=\{active\}[\s\S]*?hidden=\{Boolean\(hidden\)\}/);
  });
  it("매매 권유 문구를 쓰지 않는다", () => {
    expect(columns + hook).not.toMatch(/사라|팔라|매수|매도|buy now|sell now/);
  });
});
