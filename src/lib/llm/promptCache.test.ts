import { describe, expect, it } from "vitest";
import { estimateTokens, promptCacheMinTokens, shouldCacheSystemPrompt } from "./promptCache";
import { buildWebBriefSystem } from "@/lib/deepReport/webBrief";

describe("promptCacheMinTokens", () => {
  it("Sonnet 4.6 은 1,024토큰부터 캐시된다", () => {
    expect(promptCacheMinTokens("claude-sonnet-4-6")).toBe(1_024);
    expect(promptCacheMinTokens("claude-sonnet-4-5")).toBe(1_024);
  });

  it("Haiku 4.5 는 4,096토큰부터다 — 경량 모델에 캐시를 달면 대개 걸리지 않는다", () => {
    expect(promptCacheMinTokens("claude-haiku-4-5-20251001")).toBe(4_096);
  });

  it("5세대 모델은 512토큰부터다", () => {
    expect(promptCacheMinTokens("claude-haiku-5-5")).toBe(512);
    expect(promptCacheMinTokens("claude-sonnet-5-5")).toBe(512);
    expect(promptCacheMinTokens("claude-opus-5-5")).toBe(512);
  });

  it("Opus 4.6·4.5 는 4,096, Opus 4.7 은 2,048", () => {
    expect(promptCacheMinTokens("claude-opus-4-6")).toBe(4_096);
    expect(promptCacheMinTokens("claude-opus-4-5")).toBe(4_096);
    expect(promptCacheMinTokens("claude-opus-4-7")).toBe(2_048);
  });
});

describe("estimateTokens", () => {
  it("같은 길이면 한글이 라틴 문자보다 토큰을 많이 쓴다", () => {
    const ko = "가".repeat(140);
    const en = "a".repeat(140);
    expect(estimateTokens(ko)).toBeGreaterThan(estimateTokens(en));
    expect(estimateTokens(ko)).toBe(100);
    expect(estimateTokens(en)).toBe(35);
  });

  it("빈 문자열은 0", () => {
    expect(estimateTokens("")).toBe(0);
  });
});

describe("shouldCacheSystemPrompt", () => {
  it("요청하지 않으면 길어도 캐시하지 않는다", () => {
    const system = "지침 ".repeat(2_000);
    expect(
      shouldCacheSystemPrompt({ system, model: "claude-sonnet-4-6", requested: false }),
    ).toBe(false);
  });

  it("짧은 시스템 지침에는 달지 않는다 — 캐시가 걸리지 않으니 모양만 바뀐다", () => {
    expect(
      shouldCacheSystemPrompt({
        system: "짧은 지침입니다.",
        model: "claude-sonnet-4-6",
        requested: true,
      }),
    ).toBe(false);
  });

  it("Sonnet 4.6 에서 웹 심층 보고서 시스템 지침은 최소 길이를 넘는다", () => {
    const system = buildWebBriefSystem("ko");
    expect(estimateTokens(system)).toBeGreaterThanOrEqual(1_024);
    expect(
      shouldCacheSystemPrompt({ system, model: "claude-sonnet-4-6", requested: true }),
    ).toBe(true);
  });

  it("같은 지침이라도 Haiku 4.5(최소 4,096)에는 걸리지 않는다", () => {
    const system = buildWebBriefSystem("ko");
    expect(
      shouldCacheSystemPrompt({
        system,
        model: "claude-haiku-4-5-20251001",
        requested: true,
      }),
    ).toBe(false);
  });

  it("빈 지침은 캐시하지 않는다", () => {
    expect(
      shouldCacheSystemPrompt({ system: "   ", model: "claude-sonnet-4-6", requested: true }),
    ).toBe(false);
  });

  it("실제 입력 토큰을 알면 그 값을 쓴다", () => {
    expect(
      shouldCacheSystemPrompt({
        system: "짧은 시스템 지침이지만 실제로는 길다",
        model: "claude-sonnet-4-6",
        requested: true,
        knownTokens: 3_000,
      }),
    ).toBe(true);
  });
});
