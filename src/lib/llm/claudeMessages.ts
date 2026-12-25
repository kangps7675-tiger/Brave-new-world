/**
 * Anthropic 공식 SDK 기반 Messages API 얇은 클라이언트.
 * 키는 호출자가 주입 — 서버 키 또는 유저 BYOK (요청 헤더로만 전달, 저장 금지).
 */

import Anthropic from "@anthropic-ai/sdk";
import { getAnthropicModel, getServerAnthropicApiKey } from "@/lib/llm/anthropicEnv";
import { reserveLlmDailyCall } from "@/lib/llm/llmCallGuard";
import { shouldCacheSystemPrompt } from "@/lib/llm/promptCache";

export type ClaudeTextResult = {
  ok: true;
  text: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  /** 캐시에서 읽은 입력 토큰 (0.1배 가격) */
  cacheReadTokens?: number;
  /** 이번 호출이 캐시에 새로 쓴 입력 토큰 (1.25배 가격) */
  cacheCreationTokens?: number;
};

export type ClaudeErrorResult = {
  ok: false;
  status: number;
  error: string;
  /** 잔액·쿼터 소진 추정 */
  insufficientFunds?: boolean;
  rateLimited?: boolean;
  /** 서버 키 하루 호출 상한에 걸려 Anthropic 을 부르지 않았다 */
  dailyCap?: boolean;
};

export type ClaudeResult = ClaudeTextResult | ClaudeErrorResult;

/** system 블록 — 캐시를 켤 때만 cache_control 이 붙는다 */
type SystemBlock = { type: "text"; text: string; cache_control?: { type: "ephemeral" } };

/**
 * 시스템 지침을 문자열로 보낼지 블록으로 보낼지 정한다.
 * `cacheSystem`을 켜도 시스템 지침이 모델의 최소 캐시 길이보다 짧으면 문자열 그대로 보낸다
 * (짧으면 표시를 달아도 캐시되지 않으므로 굳이 모양을 바꾸지 않는다).
 */
export function systemPayloadOf(options: {
  system: string;
  model: string;
  cacheSystem?: boolean;
}): string | SystemBlock[] {
  const cache = shouldCacheSystemPrompt({
    system: options.system,
    model: options.model,
    requested: options.cacheSystem === true,
  });
  if (!cache) return options.system;
  const block: SystemBlock = { type: "text", text: options.system };
  block.cache_control = { type: "ephemeral" };
  return [block];
}

export async function callClaudeMessages(options: {
  apiKey: string;
  system: string;
  user: string;
  model?: string;
  maxTokens?: number;
  /** 긴 글(심층 보고서)은 기본 25초로 모자란다 */
  timeoutMs?: number;
  signal?: AbortSignal;
  /**
   * 긴 시스템 지침을 캐시한다(Anthropic Prompt Caching).
   * 같은 지침으로 5분 안에 다시 부르면 입력 토큰을 0.1배 가격으로 읽는다.
   * 지침이 모델별 최소 길이(보통 1,024토큰)보다 짧으면 조용히 캐시 없이 보낸다.
   */
  cacheSystem?: boolean;
  /**
   * 호출하는 쪽이 이미 `reserveLlmDailyCall()`로 이번 한 번을 잡아 둔 경우 true.
   * 두 번 세지 않으려는 표시이고, 같은 요청 안에서 다시 부르는 시도는 새로 잡는다.
   */
  capReserved?: boolean;
}): Promise<ClaudeResult> {
  const model = options.model || getAnthropicModel();
  const maxTokens = options.maxTokens ?? 1024;

  // 서버 키로 나가는 호출은 어느 경로든 하루 상한을 지난다. 유저 BYOK 는 유저 돈이라 세지 않는다.
  const serverKey = getServerAnthropicApiKey();
  if (serverKey && options.apiKey === serverKey && !options.capReserved) {
    if (!(await reserveLlmDailyCall())) {
      return { ok: false, status: 429, error: "daily-llm-cap", dailyCap: true };
    }
  }

  let message: Anthropic.Message;
  try {
    const anthropic = new Anthropic({
      apiKey: options.apiKey,
      maxRetries: 1,
      timeout: options.timeoutMs ?? 25_000,
    });
    message = await anthropic.messages.create(
      {
        model,
        max_tokens: maxTokens,
        system: systemPayloadOf({
          system: options.system,
          model,
          cacheSystem: options.cacheSystem,
        }),
        messages: [{ role: "user", content: options.user }],
      },
      { signal: options.signal },
    );
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? (error.status ?? 0) : 0;
    const errorMessage =
      error instanceof Error ? error.message : "Anthropic 네트워크 오류";
    const lower = errorMessage.toLowerCase();
    return {
      ok: false,
      status,
      error: errorMessage,
      rateLimited: status === 429,
      insufficientFunds:
        status === 402 ||
        /insufficient|credit|billing|balance|funds/i.test(lower),
    };
  }

  const text = message.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();

  if (!text) {
    return { ok: false, status: 502, error: "빈 응답" };
  }

  const usage = message.usage as Anthropic.Usage & {
    cache_read_input_tokens?: number | null;
    cache_creation_input_tokens?: number | null;
  };

  return {
    ok: true,
    text,
    model: message.model || model,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheCreationTokens: usage.cache_creation_input_tokens ?? 0,
  };
}
