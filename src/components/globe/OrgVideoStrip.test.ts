// 소스 문자열 검사 — 화면 모양은 보지 못했다
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const strip = readFileSync("src/components/globe/OrgVideoStrip.tsx", "utf8");
const reader = readFileSync("src/components/globe/ThinkTankReaderModal.tsx", "utf8");
const annual = readFileSync("src/components/globe/AnnualReportNoteModal.tsx", "utf8");

describe("싱크탱크·보고서 영상 칸 연결", () => {
  it("두 창이 같은 칸을 쓰고 기관을 넘긴다", () => {
    expect(reader).toContain("<OrgVideoStrip");
    expect(reader).toContain("org={target.org}");
    expect(annual).toContain("<OrgVideoStrip");
    expect(annual).toContain("org={report.org}");
  });
  it("후보가 없으면 그리지 않고 문구로 «해설 영상인지 확인되지 않음»을 밝힌다", () => {
    expect(strip).toContain("if (!pick) return null");
    expect(strip).toContain("확인되지 않았습니다");
  });
  it("새 번역·LLM 호출을 더하지 않는다", () => {
    expect(strip).not.toMatch(/translate|api\/claude/i);
  });
});
