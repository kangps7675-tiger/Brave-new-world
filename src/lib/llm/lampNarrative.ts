import { createHash } from "node:crypto";
import { z } from "zod";
import { getCached, setCached } from "@/lib/apiCache";
import {
  getAnthropicLightModel,
  getServerAnthropicApiKey,
  isLlmDailyLampEnabled,
} from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";
import { readLlmCache, writeLlmCache } from "@/lib/llm/llmResultCache";
import { KOREAN_PROSE_RULES_PROMPT } from "@/lib/koreanProseRules";
import { deskStyle } from "@/lib/llm/deskStyle";
import { sanitizeGroundedText } from "@/lib/aiGroundingGuard";

export type LampNarrativeInput = {
  mode: "conflict" | "economy";
  lang: "ko" | "en";
  periodKey: string;
  title: string;
  paragraphs: string[];
};

export type LampNarrativeResult = {
  title: string;
  paragraphs: string[];
  llmEnhanced: boolean;
  model?: string;
};

const lampOutputSchema = z.object({
  title: z.string().trim().min(1).max(240),
  paragraphs: z.array(z.string().trim().min(1).max(1_200)).min(2).max(5),
});

const CACHE_TTL_MS = 26 * 60 * 60 * 1000;

/** 모델 글이 왜 안 나왔는지 운영 로그에 남긴다 — 키·원고 본문은 적지 않는다 */
function logLampFailure(scope: string, detail: Record<string, unknown>): void {
  console.warn(JSON.stringify({ route: "lamp-narrative", level: "warn", scope, ...detail }));
}

function fallback(input: LampNarrativeInput): LampNarrativeResult {
  return {
    title: input.title,
    paragraphs: input.paragraphs,
    llmEnhanced: false,
  };
}

function extractJson(text: string): unknown {
  const unfenced = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Claude JSON 응답을 찾지 못했습니다.");
  return JSON.parse(unfenced.slice(start, end + 1));
}

/**
 * 집계·거시 API가 만든 사실 원고를 Claude가 육하원칙 순서의 정부 정례 브리핑 어조로 다시 쓴다.
 * 실패·비활성·형식 오류 시 원고를 그대로 돌려주므로 등불 렌더링은 중단되지 않는다.
 *
 * 비용 — 하루 한 번 나오는 짧은 원고라 경량 모델(Haiku)로 쓴다. 예전에는 Sonnet이었고,
 * 캐시도 프로세스 메모리뿐이라 워커 인스턴스마다 같은 원고를 새로 사 왔다. 지금은 메모리 캐시
 * 다음에 D1 `llm_result_cache`를 보고(다른 인스턴스가 만든 글이 있으면 모델을 부르지 않는다),
 * 새로 만든 글은 기간 키와 함께 D1에도 남긴다.
 */
export async function rewriteLampNarrative(
  input: LampNarrativeInput,
): Promise<LampNarrativeResult> {
  if (!isLlmDailyLampEnabled()) return fallback(input);

  const apiKey = getServerAnthropicApiKey();
  if (!apiKey || input.paragraphs.length < 2) return fallback(input);

  const digest = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex")
    .slice(0, 24);
  const cacheKey = `claude-lamp:${input.mode}:${input.lang}:${input.periodKey}:${digest}`;
  const cached = getCached<LampNarrativeResult>(cacheKey);
  if (cached) return cached;

  // 다른 인스턴스가 같은 원고를 이미 만들었으면 모델을 부르지 않는다
  const stored = await readLlmCache<LampNarrativeResult>("lamp-narrative", cacheKey);
  if (stored) {
    const fromStore: LampNarrativeResult = { ...stored.value, llmEnhanced: true };
    setCached(cacheKey, fromStore, CACHE_TTL_MS);
    return fromStore;
  }

  const korean = input.lang === "ko";
  const system = korean
    ? [
        "국가 상황실의 한국어 정례 브리핑을 씁니다.",
        "입력 원고의 사실, 수치, 고유명사만 사용하고 새 사실·원인·전망을 만들지 마십시오.",
        "자료에 없는 인과관계는 단정하지 말고, 확인되지 않은 현장 전언은 '미확인' 또는 '전언'으로 명시하십시오.",
        "보고는 육하원칙(누가·언제·어디서·무엇을·왜·어떻게) 순서를 논리적으로 따라 정부 정례 브리핑처럼 서술하십시오.",
        KOREAN_PROSE_RULES_PROMPT,
        "각 문단은 하나의 축을 다루되, 라벨을 기계적으로 나열하지 말고 간결하고 단정한 공식 문장으로 이어 쓰십시오.",
        "등불·렌즈 같은 감상적 비유나 수사를 쓰지 말고, 사실 중심의 건조하고 명료한 브리핑 어조를 유지하십시오.",
        "출력은 반드시 한국어 문장으로 합니다. 영어 문장·영문 제목을 그대로 남기지 마십시오. 고유명사는 한국어 통용 표기를 쓰고, 불가피한 약어만 괄호 병기합니다.",
        "불가피한 고유명사와 초크포인트·OSINT·AIS처럼 한국어로도 잘 통하는 외래어는 그대로 쓰되, 주어·조사·서술어가 갖춰진 문장에 넣으십시오. 생소한 영문 약어는 첫 등장에 한글 뜻을 덧붙이십시오.",
        "JSON 이외의 설명이나 마크다운을 출력하지 마십시오.",
        deskStyle("ko"),
      ].join("\n")
    : [
        "You are the duty officer delivering a national situation-room briefing.",
        "Use only facts, numbers, and names present in the draft. Do not invent causes, forecasts, or context.",
        "Do not assert unstated causation; mark unverified field reports as unverified.",
        "Structure the briefing logically along the 5W1H (who, when, where, what, why, how), like an official government briefing.",
        "Keep a factual, measured, official register; avoid poetic metaphors such as lamps or lenses.",
        "Return JSON only, without markdown or commentary.",
        deskStyle("en"),
      ].join("\n");

  const result = await callClaudeMessages({
    apiKey,
    model: getAnthropicLightModel(),
    maxTokens: 1_400,
    system,
    user: JSON.stringify({
      task: korean
        ? "제목 1개와 짧은 문단 2~5개로 풀이해서 JSON {title, paragraphs}로 반환"
        : "Rewrite as one title and 2-5 short paragraphs; return JSON {title, paragraphs}",
      mode: input.mode,
      periodKey: input.periodKey,
      draft: {
        title: input.title,
        paragraphs: input.paragraphs,
      },
    }),
  });

  if (!result.ok) {
    logLampFailure("call", { status: result.status, error: result.error.slice(0, 300), mode: input.mode, lang: input.lang });
    return fallback(input);
  }

  try {
    const parsed = lampOutputSchema.parse(extractJson(result.text));
    // 입력 원고 밖의 URL·수치·출처·단정 표현을 출력 직전에 걷어 낸다
    const sourceText = JSON.stringify({ title: input.title, paragraphs: input.paragraphs });
    const groundedTitle = sanitizeGroundedText(parsed.title, { sourceText, lang: input.lang }).text.slice(0, 240);
    const groundedParagraphs = parsed.paragraphs
      .map((p) => sanitizeGroundedText(p, { sourceText, lang: input.lang }).text.slice(0, 1_100))
      .filter(Boolean);
    if (groundedParagraphs.length < 2) return fallback(input);
    const enhanced: LampNarrativeResult = {
      title: groundedTitle || input.title,
      paragraphs: groundedParagraphs,
      llmEnhanced: true,
      model: result.model,
    };
    setCached(cacheKey, enhanced, CACHE_TTL_MS);
    await writeLlmCache("lamp-narrative", cacheKey, enhanced, {
      model: result.model,
      ttlMs: CACHE_TTL_MS,
    });
    return enhanced;
  } catch (error) {
    logLampFailure("parse", {
      error: (error instanceof Error ? error.message : String(error)).slice(0, 300),
      head: result.text.slice(0, 160),
      tail: result.text.slice(-80),
      chars: result.text.length,
      mode: input.mode,
      lang: input.lang,
    });
    return fallback(input);
  }
}
