import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * 극단적 팩트주의 ACH 인사이트 스킬과 프롬프트·가드 연결을 지킨다.
 *
 * 1) 스킬 문서가 4분류·ACH·문체 규칙과 출처를 갖고 있는지
 * 2) CLAUDE.md·AGENTS.md·README가 스킬을 가리키는지
 * 3) 공용 프롬프트가 짧은 규칙 네 줄을 싣고, 분석·인사이트 프롬프트 전체가 `deskStyle()`을 쓰는지
 * 4) 번역·의도 분류처럼 분석 글이 아닌 경로에는 붙이지 않았는지
 */

const ROOT = process.cwd();

function read(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

describe("극단적 팩트주의 ACH 인사이트 스킬", () => {
  it("문서가 4분류, ACH, 문체 규칙, 출처를 담고 엠대시를 쓰지 않는다", () => {
    const text = read(".agents/skills/extreme-fact-insight/SKILL.md");
    expect(text.startsWith("---\nname: extreme-fact-insight\n")).toBe(true);
    for (const token of [
      "관측 (Observation)",
      "주장 (Assertion)",
      "추론 (Inference)",
      "미확인 (Unknown)",
      "경쟁가설분석 (ACH)",
      "최소 3개",
      "반증 가설",
      "비변별 근거 제거",
      "린치핀",
      "press_originated",
      "자료 없음",
      "연관 가능성",
      "확실히",
      "명백히",
      "틀림없이",
      "긴장이 고조되고 있다",
      "clearly",
      "obviously",
      "proves",
      "definitely",
      "추가 LLM 호출은 0건",
      "liberty91ltd/cti-skills",
      "KhademOHAli1/investigate-and-fact-check",
    ]) {
      expect(text).toContain(token);
    }
    expect(text).not.toMatch(/[\u2014\u2013]/);
  });

  it("CLAUDE.md, AGENTS.md, README가 스킬을 상시 규칙으로 연결한다", () => {
    for (const rel of ["CLAUDE.md", "AGENTS.md"]) {
      const text = read(rel);
      expect(`${rel}:${text.includes(".agents/skills/extreme-fact-insight/SKILL.md")}`).toBe(`${rel}:true`);
      expect(`${rel}:${text.includes("관측·주장·추론·미확인")}`).toBe(`${rel}:true`);
      expect(`${rel}:${text.includes("press_originated")}`).toBe(`${rel}:true`);
    }
    const readme = read(".agents/skills/README.md");
    expect(readme).toContain("extreme-fact-insight");
    expect(readme).toContain("liberty91ltd/cti-skills");
  });

  it("공용 문체 블록이 짧은 팩트 인사이트 규칙을 포함한다", () => {
    const src = read("src/lib/llm/deskStyle.ts");
    expect(src).toMatch(/\.\.\.FACT_INSIGHT_KO/);
    expect(src).toMatch(/\.\.\.FACT_INSIGHT_EN/);
    const koBlock = src.slice(src.indexOf("export const FACT_INSIGHT_KO"), src.indexOf("export const FACT_INSIGHT_EN"));
    const enBlock = src.slice(src.indexOf("export const FACT_INSIGHT_EN"), src.indexOf("export const DESK_STYLE_KO"));
    expect(koBlock.split("\n").filter((line) => line.trim().startsWith('"')).length).toBe(4);
    expect(enBlock.split("\n").filter((line) => line.trim().startsWith('"')).length).toBe(4);
  });

  it("모든 AI 분석·요약·인사이트 데스크 프롬프트가 deskStyle()을 쓴다", () => {
    const desks = [
      "src/lib/deepReport/webBrief.ts",
      "src/lib/deepReport/writer.ts",
      "src/lib/insight/deepReportAiNarrative.ts",
      "src/lib/issues/summary.ts",
      "src/lib/llm/docBriefPrompt.ts",
      "src/lib/llm/dossierClaimsPrompt.ts",
      "src/lib/llm/newsInsightPrompt.ts",
      "src/lib/llm/whyMattersPrompt.ts",
      "src/lib/llm/airRaidNarrative.ts",
      "src/lib/llm/lampNarrative.ts",
      "src/lib/llm/userAnalyzePrompt.ts",
      "src/lib/insight/koreaRipple.ts",
      "src/lib/insight/traderTerminalSummary.ts",
    ];
    for (const rel of desks) {
      const text = read(rel);
      const wired = /from "@\/lib\/llm\/deskStyle"/.test(text) && /[Dd]eskStyle\(/.test(text);
      expect(`${rel}:${wired}`).toBe(`${rel}:true`);
    }
  });

  it("번역·수집·의도 분류처럼 분석 글이 아닌 프롬프트에는 붙이지 않는다", () => {
    const nonDesks = [
      "src/lib/translateProviders.ts",
      "src/lib/insight/briefLocale.ts",
      "src/lib/askLayersIntent.ts",
      "src/lib/conflictEvents/llmDisambiguate.ts",
    ];
    for (const rel of nonDesks) {
      const text = read(rel);
      expect(`${rel}:${text.includes("@/lib/llm/deskStyle")}`).toBe(`${rel}:false`);
      expect(`${rel}:${text.includes("FACT_INSIGHT")}`).toBe(`${rel}:false`);
    }
  });

  it("출력 가드가 단정 부사와 분위기 문구를 거른다", () => {
    const src = read("src/lib/aiGroundingGuard.ts");
    expect(src).toContain('id: "certainty-adverb"');
    expect(src).toContain('id: "manifestly-adverb"');
    expect(src).toContain('id: "escalation-cliche"');
    expect(src).toContain('id: "clearly-obviously"');
  });
});
