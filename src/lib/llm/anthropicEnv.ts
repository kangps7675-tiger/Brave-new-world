/**
 * 서버 Anthropic 설정 — 편집자/배치 digest 전용.
 * 유저 「분석」은 userAnthropicKey (BYOK) 경로. 서버 키를 유저 요청에 쓰지 않음.
 */

import { isApiStubMode } from "@/lib/apiStubMode";

/** 기본 모델 — 키 발급 후 ANTHROPIC_MODEL 로 덮어쓰기 */
export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-6";

/**
 * 경량 작업 모델 — 짧은 요약, 쟁점 분해, 공식문서 브리핑, 분류.
 * Sonnet 의 3분의 1 가격($1/$5 vs $3/$15 per MTok)이고 응답도 빠르다.
 * 7단 줄글 심층 보고서처럼 긴 서사가 필요한 곳은 이 모델을 쓰지 않는다.
 * ANTHROPIC_LIGHT_MODEL 로 덮어쓴다.
 */
export const DEFAULT_ANTHROPIC_LIGHT_MODEL = "claude-haiku-4-5-20251001";

export function getServerAnthropicApiKey(): string | null {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  return key || null;
}

export function getAnthropicModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL;
}

/** 짧은 요약·분류용 경량 모델 */
export function getAnthropicLightModel(): string {
  return process.env.ANTHROPIC_LIGHT_MODEL?.trim() || DEFAULT_ANTHROPIC_LIGHT_MODEL;
}

/** 배치·편집 digest LLM 경로 (유저 BYOK와 무관) */
export function isLlmNewsDigestEnabled(): boolean {
  if (isApiStubMode()) return false;
  if (process.env.LLM_NEWS_DIGEST_ENABLED !== "true") return false;
  return Boolean(getServerAnthropicApiKey());
}

/** 서버 키로 하루 1회 등불 원고를 풀이쓰기 하는 경로 */
export function isLlmDailyLampEnabled(): boolean {
  if (process.env.LLM_DAILY_LAMP_ENABLED === "false") return false;
  return Boolean(getServerAnthropicApiKey());
}

/**
 * 사건 파일 쟁점 분해 — 서버 키 전용(유저 BYOK 미사용).
 * LLM_DOSSIER_CLAIMS_ENABLED=false 로 끌 수 있고, 키가 없으면 규칙 표로 응답한다.
 */
export function isLlmDossierClaimsEnabled(): boolean {
  if (isApiStubMode()) return false;
  if (process.env.LLM_DOSSIER_CLAIMS_ENABLED === "false") return false;
  return Boolean(getServerAnthropicApiKey());
}

/**
 * 공식 문서·성명 브리핑(문서의 성격, 핵심 요약, 향후 파장) — 서버 키 전용.
 * LLM_DOC_BRIEF_ENABLED=false 로 끌 수 있고, 키가 없으면 규칙 폴백으로 응답한다.
 */
export function isLlmDocBriefEnabled(): boolean {
  if (isApiStubMode()) return false;
  if (process.env.LLM_DOC_BRIEF_ENABLED === "false") return false;
  return Boolean(getServerAnthropicApiKey());
}

/**
 * 웹 심층 보고서 줄글 — 서버 키 전용.
 * LLM_DEEP_BRIEF_ENABLED=false 로 끌 수 있고, 키가 없으면 규칙 폴백으로 응답한다.
 */
export function isLlmDeepBriefEnabled(): boolean {
  if (isApiStubMode()) return false;
  if (process.env.LLM_DEEP_BRIEF_ENABLED === "false") return false;
  return Boolean(getServerAnthropicApiKey());
}

/**
 * 「왜 중요?」 키 없는 유저용 짧은 서버 해설.
 * LLM_WHY_MATTERS_SERVER=false 로 끌 수 있음.
 */
export function isLlmWhyMattersServerEnabled(): boolean {
  if (isApiStubMode()) return false;
  if (process.env.LLM_WHY_MATTERS_SERVER === "false") return false;
  return Boolean(getServerAnthropicApiKey());
}

export type ClaudeServerStatus = {
  stubMode: boolean;
  /** 서버 ANTHROPIC_API_KEY 존재 여부 (값은 노출 안 함) */
  serverKeyConfigured: boolean;
  /** 편집 digest 배치 사용 가능 */
  digestLlmReady: boolean;
  /** 지정학·지경학 등불 풀이쓰기 사용 가능 */
  dailyLampLlmReady: boolean;
  model: string;
  /** 짧은 요약·분류에 쓰는 경량 모델 (ANTHROPIC_LIGHT_MODEL) */
  lightModel: string;
  /** 유저 분석은 BYOK — 서버 키 미사용 */
  userAnalyzeMode: "byok";
};

export function getClaudeServerStatus(): ClaudeServerStatus {
  const serverKeyConfigured = Boolean(getServerAnthropicApiKey());
  return {
    stubMode: isApiStubMode(),
    serverKeyConfigured,
    digestLlmReady: isLlmNewsDigestEnabled(),
    dailyLampLlmReady: isLlmDailyLampEnabled(),
    model: getAnthropicModel(),
    lightModel: getAnthropicLightModel(),
    userAnalyzeMode: "byok",
  };
}

/**
 * 장기 사안 짧은 요약 — 서버 키 전용.
 * LLM_ISSUE_SUMMARY_ENABLED=false 로 끌 수 있고, 키가 없으면 요약 칸을 숨긴다(규칙 폴백 없음).
 */
export function isLlmIssueSummaryEnabled(): boolean {
  if (isApiStubMode()) return false;
  if (process.env.LLM_ISSUE_SUMMARY_ENABLED === "false") return false;
  return Boolean(getServerAnthropicApiKey());
}
