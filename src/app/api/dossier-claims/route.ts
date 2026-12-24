/**
 * POST /api/dossier-claims — 사건 하나를 카니우 카드 형식의 쟁점 표로 나눈다.
 *
 * - 서버 키(ANTHROPIC_API_KEY)만 쓴다. 유저 BYOK 헤더는 받지 않는다(과금 경로 혼용 금지).
 * - 같은 eventId + 언어는 6시간 서버 캐시에 두어 중복 과금을 막는다(프로세스 수명 LRU + D1).
 * - 캐시가 빈 순간에 같은 사건 요청이 몰려도 이 프로세스에서는 한 번만 부른다(단일 실행 합치기).
 *   모든 인스턴스를 합쳐 하루 Claude 호출 수(LLM_DAILY_CAP, 기본 100)를 넘기면 규칙 폴백으로 돌려준다.
 * - 사건 하나를 쟁점 몇 줄로 나누는 경량 작업이라 경량 모델(ANTHROPIC_LIGHT_MODEL, 기본 Haiku)을 쓴다.
 * - 키 없음·스텁·타임아웃·형식 오류는 모두 `rule-fallback` — 화면은 규칙 표를 그대로 유지한다.
 *
 * 2026-12-22: 사건 파일 화면(DossierClaimMatrix)은 이제 LLM을 부르지 않고 규칙 표만
 * 그린다(클라이언트 호출 제거). 이 엔드포인트는 예전 외부 호환용으로만 남겨 둔다.
 */

import { NextRequest, NextResponse } from "next/server";
import { RATE_PRESETS, checkIpRateLimit, rateLimitJsonResponse } from "@/lib/apiRateLimit";
import { guardAiRoute } from "@/lib/auth/sessionGuard";
import { isApiStubMode } from "@/lib/apiStubMode";
import {
  getAnthropicLightModel,
  getServerAnthropicApiKey,
  isLlmDossierClaimsEnabled,
} from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";
import { readLlmCache, writeLlmCache } from "@/lib/llm/llmResultCache";
import { reserveLlmDailyCall, withLlmSingleFlight } from "@/lib/llm/llmCallGuard";
import {
  buildDossierClaimsSystem,
  buildDossierClaimsUser,
} from "@/lib/llm/dossierClaimsPrompt";
import {
  parseClaimMatrixText,
  sanitizeClaimFacts,
  type ClaimMatrix,
  type ClaimMatrixResponse,
} from "@/lib/dossierClaims";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 같은 사건을 다시 열어도 6시간은 같은 표 — 중복 과금 방지 */
const CACHE_TTL_MS = 6 * 60 * 60_000;
const CACHE_MAX = 200;
const MAX_BODY_BYTES = 64 * 1024;

type CacheRow = { at: number; matrix: ClaimMatrix; model: string };

/** Map 삽입 순서를 LRU로 쓴다 — 오래된 것부터 버린다. */
const matrixCache = new Map<string, CacheRow>();

function cacheKeyOf(lang: "ko" | "en", eventId: string): string {
  return `${lang}|${eventId}`;
}

function cacheGet(key: string): CacheRow | null {
  const row = matrixCache.get(key);
  if (!row) return null;
  if (Date.now() - row.at >= CACHE_TTL_MS) {
    matrixCache.delete(key);
    return null;
  }
  // 최근 사용으로 올린다
  matrixCache.delete(key);
  matrixCache.set(key, row);
  return row;
}

function cacheSet(key: string, matrix: ClaimMatrix, model: string): void {
  matrixCache.set(key, { at: Date.now(), matrix, model });
  while (matrixCache.size > CACHE_MAX) {
    const oldest = matrixCache.keys().next().value;
    if (oldest == null) break;
    matrixCache.delete(oldest);
  }
}

function noStore(body: ClaimMatrixResponse, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function ruleFallback(reason: string): NextResponse {
  return noStore({ ok: true, source: "rule-fallback", reason, matrix: null });
}

export async function POST(request: NextRequest) {
  const guard = await guardAiRoute(request);
  if (guard) return guard;

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return noStore({ ok: false, source: "rule-fallback", reason: "body-too-large", matrix: null }, 413);
  }

  const limited = checkIpRateLimit(request, RATE_PRESETS.dossierClaims);
  if (!limited.ok) {
    return rateLimitJsonResponse(limited, "Too many dossier claim requests");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStore({ ok: false, source: "rule-fallback", reason: "invalid-json", matrix: null }, 400);
  }

  const facts = sanitizeClaimFacts(body);
  if (!facts) {
    return noStore({ ok: false, source: "rule-fallback", reason: "missing-fields", matrix: null }, 400);
  }

  if (isApiStubMode()) return ruleFallback("stub");

  const key = cacheKeyOf(facts.lang, facts.eventId);
  const cached = cacheGet(key);
  if (cached) {
    return noStore({ ok: true, source: "cache", matrix: cached.matrix, model: cached.model });
  }

  // 다른 인스턴스가 만든 같은 표가 D1에 있으면 모델을 부르지 않는다
  const stored = await readLlmCache<ClaimMatrix>("dossier-claims", key);
  if (stored) {
    cacheSet(key, stored.value, stored.model ?? "cache");
    return noStore({ ok: true, source: "cache", matrix: stored.value, model: stored.model ?? undefined });
  }

  const apiKey = getServerAnthropicApiKey();
  if (!apiKey) return ruleFallback("no-server-key");
  if (!isLlmDossierClaimsEnabled()) return ruleFallback("disabled");

  type ClaimOutcome =
    | { kind: "claude"; matrix: ClaimMatrix; model: string }
    | { kind: "cache"; matrix: ClaimMatrix; model?: string }
    | { kind: "fallback"; reason: string };

  // 같은 사건·언어를 동시에 수백 명이 열어도 이 프로세스에서는 Claude 호출이 한 번만 나간다.
  const outcome = await withLlmSingleFlight<ClaimOutcome>(`dossier-claims:${key}`, async () => {
    const raced = cacheGet(key);
    if (raced) return { kind: "cache", matrix: raced.matrix, model: raced.model };
    const racedStored = await readLlmCache<ClaimMatrix>("dossier-claims", key);
    if (racedStored) {
      cacheSet(key, racedStored.value, racedStored.model ?? "cache");
      return { kind: "cache", matrix: racedStored.value, model: racedStored.model ?? undefined };
    }

    // 하루 전체 Claude 호출 상한 — 넘으면 크레딧을 더 쓰지 않고 규칙 표로 돌려준다
    if (!(await reserveLlmDailyCall())) return { kind: "fallback", reason: "daily-llm-cap" };

    const result = await callClaudeMessages({
      apiKey,
      system: buildDossierClaimsSystem(),
      user: buildDossierClaimsUser(facts),
      model: getAnthropicLightModel(),
      maxTokens: 1600,
      capReserved: true,
    });

    if (!result.ok) {
      return {
        kind: "fallback",
        reason: result.rateLimited
          ? "upstream-rate-limited"
          : result.insufficientFunds
            ? "upstream-billing"
            : "upstream-error",
      };
    }

    // 모델에 건넨 사건 자료 밖의 URL·수치·출처·단정 표현을 출력 직전에 걷어 낸다
    const matrix = parseClaimMatrixText(result.text, JSON.stringify(facts), facts.lang);
    if (!matrix) return { kind: "fallback", reason: "invalid-response" };

    cacheSet(key, matrix, result.model);
    await writeLlmCache("dossier-claims", key, matrix, { model: result.model, ttlMs: CACHE_TTL_MS });
    return { kind: "claude", matrix, model: result.model };
  });

  if (outcome.kind === "fallback") return ruleFallback(outcome.reason);
  return noStore({
    ok: true,
    source: outcome.kind,
    matrix: outcome.matrix,
    ...(outcome.model ? { model: outcome.model } : {}),
  });
}
