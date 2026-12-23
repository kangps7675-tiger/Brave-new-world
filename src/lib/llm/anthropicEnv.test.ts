import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_ANTHROPIC_LIGHT_MODEL,
  DEFAULT_ANTHROPIC_MODEL,
  getAnthropicLightModel,
  getAnthropicModel,
} from "./anthropicEnv";

describe("Anthropic 모델 등급", () => {
  const before = {
    model: process.env.ANTHROPIC_MODEL,
    light: process.env.ANTHROPIC_LIGHT_MODEL,
  };

  afterEach(() => {
    if (before.model === undefined) delete process.env.ANTHROPIC_MODEL;
    else process.env.ANTHROPIC_MODEL = before.model;
    if (before.light === undefined) delete process.env.ANTHROPIC_LIGHT_MODEL;
    else process.env.ANTHROPIC_LIGHT_MODEL = before.light;
  });

  it("긴 서사용 기본 모델은 Sonnet 그대로다", () => {
    delete process.env.ANTHROPIC_MODEL;
    expect(DEFAULT_ANTHROPIC_MODEL).toBe("claude-sonnet-4-6");
    expect(getAnthropicModel()).toBe("claude-sonnet-4-6");
  });

  it("경량 모델 기본값은 Haiku다", () => {
    delete process.env.ANTHROPIC_LIGHT_MODEL;
    expect(DEFAULT_ANTHROPIC_LIGHT_MODEL).toContain("haiku");
    expect(getAnthropicLightModel()).toBe(DEFAULT_ANTHROPIC_LIGHT_MODEL);
  });

  it("두 모델은 서로 다른 값을 돌려준다 — 한쪽 환경변수가 다른 쪽을 덮지 않는다", () => {
    delete process.env.ANTHROPIC_MODEL;
    delete process.env.ANTHROPIC_LIGHT_MODEL;
    expect(getAnthropicLightModel()).not.toBe(getAnthropicModel());
  });

  it("ANTHROPIC_LIGHT_MODEL 로 경량 모델만 바꾼다", () => {
    process.env.ANTHROPIC_LIGHT_MODEL = "  claude-haiku-test  ";
    delete process.env.ANTHROPIC_MODEL;
    expect(getAnthropicLightModel()).toBe("claude-haiku-test");
    expect(getAnthropicModel()).toBe("claude-sonnet-4-6");
  });

  it("ANTHROPIC_MODEL 로 긴 서사 모델만 바꾼다", () => {
    process.env.ANTHROPIC_MODEL = "claude-sonnet-test";
    delete process.env.ANTHROPIC_LIGHT_MODEL;
    expect(getAnthropicModel()).toBe("claude-sonnet-test");
    expect(getAnthropicLightModel()).toBe(DEFAULT_ANTHROPIC_LIGHT_MODEL);
  });

  it("빈 문자열은 기본값으로 본다", () => {
    process.env.ANTHROPIC_MODEL = "   ";
    process.env.ANTHROPIC_LIGHT_MODEL = "";
    expect(getAnthropicModel()).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(getAnthropicLightModel()).toBe(DEFAULT_ANTHROPIC_LIGHT_MODEL);
  });
});
