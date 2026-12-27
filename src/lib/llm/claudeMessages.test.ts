import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Anthropic SDK 대신 호출 모양을 붙잡는 가짜 — 네트워크를 타지 않는다 */
const create = vi.fn();

vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  }
  class Anthropic {
    static APIError = APIError;
    static AuthenticationError = APIError;
    messages = { create: (...args: unknown[]) => create(...args) };
    constructor() {}
  }
  return { default: Anthropic };
});

import { callClaudeMessages, systemPayloadOf } from "./claudeMessages";
import { buildWebBriefSystem } from "@/lib/deepReport/webBrief";

const LONG_SYSTEM = buildWebBriefSystem("ko");
const SHORT_SYSTEM = "한 문장 지침이다.";

function reply(overrides: Record<string, unknown> = {}) {
  return {
    model: "claude-sonnet-test",
    content: [{ type: "text", text: "본문" }],
    usage: { input_tokens: 100, output_tokens: 20 },
    ...overrides,
  };
}

describe("systemPayloadOf", () => {
  it("캐시를 켜지 않으면 문자열 그대로 보낸다", () => {
    expect(systemPayloadOf({ system: LONG_SYSTEM, model: "claude-sonnet-4-6" })).toBe(LONG_SYSTEM);
  });

  it("길고 캐시를 켜면 마지막 블록에 cache_control: ephemeral 을 붙인다", () => {
    const payload = systemPayloadOf({
      system: LONG_SYSTEM,
      model: "claude-sonnet-4-6",
      cacheSystem: true,
    });
    expect(Array.isArray(payload)).toBe(true);
    const blocks = payload as { type: string; text: string; cache_control?: { type: string } }[];
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.type).toBe("text");
    expect(blocks[0]!.text).toBe(LONG_SYSTEM);
    expect(blocks[0]!.cache_control).toEqual({ type: "ephemeral" });
  });

  it("짧은 지침은 켜 달라고 해도 문자열로 둔다", () => {
    expect(
      systemPayloadOf({ system: SHORT_SYSTEM, model: "claude-sonnet-4-6", cacheSystem: true }),
    ).toBe(SHORT_SYSTEM);
  });
});

describe("callClaudeMessages", () => {
  beforeEach(() => {
    create.mockReset();
  });

  afterEach(() => {
    create.mockReset();
  });

  it("캐시를 켠 경로는 system 이 블록 배열로 나간다", async () => {
    create.mockResolvedValue(reply());
    await callClaudeMessages({
      apiKey: "sk-ant-test",
      system: LONG_SYSTEM,
      user: "사안: 테스트",
      model: "claude-sonnet-4-6",
      maxTokens: 6000,
      cacheSystem: true,
    });
    const payload = create.mock.calls[0]![0] as {
      system: unknown;
      model: string;
      max_tokens: number;
    };
    expect(payload.model).toBe("claude-sonnet-4-6");
    expect(payload.max_tokens).toBe(6000);
    expect(Array.isArray(payload.system)).toBe(true);
    expect((payload.system as { cache_control?: unknown }[])[0]?.cache_control).toEqual({
      type: "ephemeral",
    });
  });

  it("캐시를 켜지 않은 경로는 지금까지처럼 문자열로 나간다", async () => {
    create.mockResolvedValue(reply());
    await callClaudeMessages({
      apiKey: "sk-ant-test",
      system: SHORT_SYSTEM,
      user: "질문",
      model: "claude-haiku-test",
      maxTokens: 400,
    });
    const payload = create.mock.calls[0]![0] as { system: unknown };
    expect(payload.system).toBe(SHORT_SYSTEM);
  });

  it("캐시 사용량을 결과에 담는다", async () => {
    create.mockResolvedValue(
      reply({
        usage: {
          input_tokens: 40,
          output_tokens: 120,
          cache_read_input_tokens: 1_280,
          cache_creation_input_tokens: 0,
        },
      }),
    );
    const result = await callClaudeMessages({
      apiKey: "sk-ant-test",
      system: LONG_SYSTEM,
      user: "사안",
      model: "claude-sonnet-4-6",
      cacheSystem: true,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.inputTokens).toBe(40);
    expect(result.outputTokens).toBe(120);
    expect(result.cacheReadTokens).toBe(1_280);
    expect(result.cacheCreationTokens).toBe(0);
  });

  it("캐시 필드가 없는 응답은 0으로 채운다", async () => {
    create.mockResolvedValue(reply());
    const result = await callClaudeMessages({
      apiKey: "sk-ant-test",
      system: SHORT_SYSTEM,
      user: "질문",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.cacheReadTokens).toBe(0);
    expect(result.cacheCreationTokens).toBe(0);
  });

  it("키가 틀려 401 이면 실패로 돌려준다", async () => {
    // vi.mock 이 갈아 끼운 가짜 SDK — 실제 클래스 시그니처와 다르므로 모양을 맞춰 캐스팅한다
    const Anthropic = (await import("@anthropic-ai/sdk")).default as unknown as {
      APIError: new (status: number, message: string) => Error;
    };
    create.mockRejectedValue(new Anthropic.APIError(401, "invalid x-api-key"));
    const result = await callClaudeMessages({
      apiKey: "sk-ant-bad",
      system: SHORT_SYSTEM,
      user: "질문",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(401);
    expect(result.rateLimited).toBe(false);
  });

  it("잔액 부족은 insufficientFunds 로 표시한다", async () => {
    create.mockRejectedValue(new Error("Your credit balance is too low"));
    const result = await callClaudeMessages({
      apiKey: "sk-ant-test",
      system: SHORT_SYSTEM,
      user: "질문",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.insufficientFunds).toBe(true);
  });

  it("빈 응답은 실패로 본다", async () => {
    create.mockResolvedValue(reply({ content: [] }));
    const result = await callClaudeMessages({
      apiKey: "sk-ant-test",
      system: SHORT_SYSTEM,
      user: "질문",
    });
    expect(result.ok).toBe(false);
  });
});

describe("서버 키 하루 호출 상한", () => {
  beforeEach(async () => {
    create.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "server-key");
    vi.stubEnv("LLM_DAILY_CAP", "2");
    vi.stubEnv("LLM_DAILY_GUARD_D1", "off");
    const guard = await import("@/lib/llm/llmCallGuard");
    guard.resetLlmCallGuardForTests();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("서버 키 호출은 상한까지만 나가고 넘으면 Anthropic 을 부르지 않는다", async () => {
    create.mockResolvedValue(reply());
    const args = { apiKey: "server-key", system: SHORT_SYSTEM, user: "질문" };
    expect((await callClaudeMessages(args)).ok).toBe(true);
    expect((await callClaudeMessages(args)).ok).toBe(true);
    const third = await callClaudeMessages(args);
    expect(third.ok).toBe(false);
    expect(!third.ok && third.dailyCap).toBe(true);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("유저 BYOK 키는 서버 상한에 세지 않는다", async () => {
    create.mockResolvedValue(reply());
    for (let i = 0; i < 5; i += 1) {
      const r = await callClaudeMessages({ apiKey: "user-key", system: SHORT_SYSTEM, user: "질문" });
      expect(r.ok).toBe(true);
    }
    expect(create).toHaveBeenCalledTimes(5);
  });

  it("호출하는 쪽이 이미 잡은 호출은 다시 세지 않는다", async () => {
    create.mockResolvedValue(reply());
    for (let i = 0; i < 4; i += 1) {
      const r = await callClaudeMessages({
        apiKey: "server-key",
        system: SHORT_SYSTEM,
        user: "질문",
        capReserved: true,
      });
      expect(r.ok).toBe(true);
    }
    expect(create).toHaveBeenCalledTimes(4);
  });
});
