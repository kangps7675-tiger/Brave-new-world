import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  callClaudeMessages: vi.fn(),
  readLlmCache: vi.fn(),
  writeLlmCache: vi.fn(),
}));

vi.mock("@/lib/llm/claudeMessages", () => ({ callClaudeMessages: mocks.callClaudeMessages }));
vi.mock("@/lib/llm/llmResultCache", () => ({
  readLlmCache: mocks.readLlmCache,
  writeLlmCache: mocks.writeLlmCache,
}));

import { rewriteLampNarrative, type LampNarrativeInput } from "@/lib/llm/lampNarrative";
import { DEFAULT_ANTHROPIC_LIGHT_MODEL } from "@/lib/llm/anthropicEnv";

const ENV_KEYS = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_MODEL",
  "ANTHROPIC_LIGHT_MODEL",
  "LLM_DAILY_LAMP_ENABLED",
] as const;

function input(over: Partial<LampNarrativeInput> = {}): LampNarrativeInput {
  return {
    mode: "conflict",
    lang: "ko",
    periodKey: "daily-2026-12-13",
    title: "오늘의 등불",
    paragraphs: ["사실 원고 첫 문단.", "사실 원고 둘째 문단."],
    ...over,
  };
}

const llmOk = (text: string, model = DEFAULT_ANTHROPIC_LIGHT_MODEL) => ({
  ok: true as const,
  text,
  model,
});

describe("등불 원고 풀이쓰기", () => {
  const before = new Map<string, string | undefined>();

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      before.set(key, process.env[key]);
      delete process.env[key];
    }
    mocks.callClaudeMessages.mockReset();
    mocks.readLlmCache.mockReset();
    mocks.writeLlmCache.mockReset();
    mocks.readLlmCache.mockResolvedValue(null);
    mocks.writeLlmCache.mockResolvedValue(true);
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = before.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("서버 키가 없으면 모델을 부르지 않고 원고를 그대로 돌려준다", async () => {
    const src = input({ periodKey: "no-key-1" });
    const out = await rewriteLampNarrative(src);
    expect(out).toEqual({ title: src.title, paragraphs: src.paragraphs, llmEnhanced: false });
    expect(mocks.callClaudeMessages).not.toHaveBeenCalled();
    expect(mocks.readLlmCache).not.toHaveBeenCalled();
  });

  it("LLM_DAILY_LAMP_ENABLED=false 면 부르지 않는다", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    process.env.LLM_DAILY_LAMP_ENABLED = "false";
    const out = await rewriteLampNarrative(input({ periodKey: "disabled-1" }));
    expect(out.llmEnhanced).toBe(false);
    expect(mocks.callClaudeMessages).not.toHaveBeenCalled();
  });

  it("D1 캐시에 다른 인스턴스가 만든 원고가 있으면 모델을 부르지 않는다", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    mocks.readLlmCache.mockResolvedValue({
      value: { title: "캐시된 제목", paragraphs: ["캐시 문단 하나.", "캐시 문단 둘."] },
      model: DEFAULT_ANTHROPIC_LIGHT_MODEL,
      createdAt: "2026-12-13T00:10:00.000Z",
    });
    const out = await rewriteLampNarrative(input({ periodKey: "d1-hit-1" }));
    expect(out).toEqual({
      title: "캐시된 제목",
      paragraphs: ["캐시 문단 하나.", "캐시 문단 둘."],
      llmEnhanced: true,
    });
    expect(mocks.readLlmCache).toHaveBeenCalledWith("lamp-narrative", expect.any(String));
    expect(mocks.callClaudeMessages).not.toHaveBeenCalled();
  });

  it("새로 쓸 때는 경량 모델로 부르고 결과를 D1 에 남긴다", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    mocks.callClaudeMessages.mockResolvedValue(
      llmOk(JSON.stringify({ title: "정부 정례 브리핑", paragraphs: ["문단 하나.", "문단 둘."] })),
    );
    const out = await rewriteLampNarrative(input({ periodKey: "fresh-1" }));
    expect(out.llmEnhanced).toBe(true);
    expect(out.title).toBe("정부 정례 브리핑");
    const call = mocks.callClaudeMessages.mock.calls[0][0] as { model: string };
    expect(call.model).toBe(DEFAULT_ANTHROPIC_LIGHT_MODEL);
    expect(DEFAULT_ANTHROPIC_LIGHT_MODEL).toContain("haiku");
    expect(mocks.writeLlmCache).toHaveBeenCalledTimes(1);
    const [kind, key, value, options] = mocks.writeLlmCache.mock.calls[0] as [
      string,
      string,
      { title: string; llmEnhanced: boolean },
      { model: string; ttlMs: number },
    ];
    expect(kind).toBe("lamp-narrative");
    expect(key).toContain("claude-lamp:conflict:ko:fresh-1:");
    expect(value.title).toBe("정부 정례 브리핑");
    expect(value.llmEnhanced).toBe(true);
    expect(options.model).toBe(DEFAULT_ANTHROPIC_LIGHT_MODEL);
    expect(options.ttlMs).toBeGreaterThan(0);
  });

  it("ANTHROPIC_LIGHT_MODEL 로 모델을 바꾼다", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    process.env.ANTHROPIC_LIGHT_MODEL = "  claude-haiku-test  ";
    mocks.callClaudeMessages.mockResolvedValue(
      llmOk(JSON.stringify({ title: "제목", paragraphs: ["하나.", "둘."] }), "claude-haiku-test"),
    );
    await rewriteLampNarrative(input({ periodKey: "light-env-1" }));
    const call = mocks.callClaudeMessages.mock.calls[0][0] as { model: string };
    expect(call.model).toBe("claude-haiku-test");
  });

  it("ANTHROPIC_MODEL(긴 서사 등급)은 등불 원고 모델을 끌어올리지 않는다", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    process.env.ANTHROPIC_MODEL = "claude-sonnet-4-6";
    mocks.callClaudeMessages.mockResolvedValue(
      llmOk(JSON.stringify({ title: "제목", paragraphs: ["하나.", "둘."] })),
    );
    await rewriteLampNarrative(input({ periodKey: "sonnet-ignore-1" }));
    const call = mocks.callClaudeMessages.mock.calls[0][0] as { model: string };
    expect(call.model).toBe(DEFAULT_ANTHROPIC_LIGHT_MODEL);
  });

  it("응답이 JSON 이 아니면 원고로 폴백하고 저장하지 않는다", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    mocks.callClaudeMessages.mockResolvedValue(llmOk("설명만 있는 응답"));
    const src = input({ periodKey: "bad-json-1" });
    const out = await rewriteLampNarrative(src);
    expect(out).toEqual({ title: src.title, paragraphs: src.paragraphs, llmEnhanced: false });
    expect(mocks.writeLlmCache).not.toHaveBeenCalled();
  });

  it("호출이 실패하면 원고로 폴백한다", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    mocks.callClaudeMessages.mockResolvedValue({ ok: false, status: 429, error: "rate_limited" });
    const src = input({ periodKey: "llm-fail-1" });
    const out = await rewriteLampNarrative(src);
    expect(out.llmEnhanced).toBe(false);
    expect(mocks.writeLlmCache).not.toHaveBeenCalled();
  });

  it("문단이 2개보다 적으면 부르지 않는다", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    const src = input({ periodKey: "short-1", paragraphs: ["한 문단뿐."] });
    const out = await rewriteLampNarrative(src);
    expect(out.llmEnhanced).toBe(false);
    expect(mocks.callClaudeMessages).not.toHaveBeenCalled();
  });
});
