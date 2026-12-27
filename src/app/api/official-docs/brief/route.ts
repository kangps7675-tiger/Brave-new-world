/**
 * POST /api/official-docs/brief, 공식 문서 하나를 큰 화면에서 읽을 때 쓰는 세 칸(성격·요약·파장)을 만든다.
 *
 * - 서버 키(ANTHROPIC_API_KEY)만 쓴다. 유저 BYOK 헤더는 받지 않는다.
 * - 셋째 칸(향후 파장)은 문서 한 건이 아니라 다섯 축(RSS·텔레그램·GDELT·싱크탱크·팩트시트·관보) 교차 신호를
 *   묶어 쓴다. 신호는 `collectBriefCrossSignals`가 짧은 타임아웃으로 모으고, 못 본 축은 못 봤다고 남긴다.
 * - 같은 문서 + 언어는 2시간 칸 캐시에 두어 중복 과금을 막는다(교차 신호가 낡지 않을 만큼만).
 *   메모리 캐시가 비어 있으면 D1(llm_result_cache)에서 먼저 찾는다 — 워커 인스턴스가 달라도 같은 글을 다시 사 오지 않는다.
 * - 캐시가 빈 순간에 같은 문서 요청이 몰려도 이 프로세스에서는 한 번만 부른다(단일 실행 합치기).
 *   모든 인스턴스를 합쳐 하루 Claude 호출 수(LLM_DAILY_CAP, 기본 100)를 넘기면 규칙 폴백으로 돌려준다.
 * - 세 칸으로 줄이는 경량 작업이라 경량 모델(ANTHROPIC_LIGHT_MODEL, 기본 Haiku)을 쓴다.
 * - 키 없음·스텁·타임아웃·형식 오류는 모두 `rule-fallback` 이고, 이때도 교차 신호 숫자로 만든 규칙 폴백
 *   문장을 함께 돌려준다. 화면이 빈 칸으로 남지 않는다.
 */

import { NextRequest, NextResponse } from "next/server";
import { RATE_PRESETS, checkIpRateLimit, rateLimitJsonResponse } from "@/lib/apiRateLimit";
import { guardAiRoute } from "@/lib/auth/sessionGuard";
import { isApiStubMode } from "@/lib/apiStubMode";
import { getAnthropicLightModel, getServerAnthropicApiKey, isLlmDocBriefEnabled } from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";
import { readLlmCache, writeLlmCache } from "@/lib/llm/llmResultCache";
import { reserveLlmDailyCall, withLlmSingleFlight } from "@/lib/llm/llmCallGuard";
import { buildDocBriefSystem, buildDocBriefUser, docBriefGroundingText } from "@/lib/llm/docBriefPrompt";
import { briefCacheKey, getCachedBrief, setCachedBrief } from "@/lib/officialDocs/briefCache";
import type { CrossSignalReport } from "@/lib/officialDocs/briefCrossSignals";
import { collectBriefCrossSignals } from "@/lib/officialDocs/briefCrossSignalsLoad";
import {
  fallbackDocBrief,
  groundDocBrief,
  parseDocBriefText,
  sanitizeBriefRequest,
  type DocBrief,
  type DocBriefInput,
  type DocBriefResponse,
} from "@/lib/officialDocs/docBrief";
import { summarizeGroundingViolations } from "@/lib/aiGroundingGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 교차 신호 수집(최대 5초)과 모델 응답을 합쳐도 함수 제한 안에 들어오게 둔다 */
export const maxDuration = 60;

const MAX_BODY_BYTES = 32 * 1024;
/** 문서·언어·2시간 칸 키 — 인스턴스가 달라도 같은 글을 다시 사 오지 않게 D1에도 둔다 */
const D1_CACHE_TTL_MS = 2 * 60 * 60_000;

function noStore(body: DocBriefResponse, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function ruleFallback(reason: string, input: DocBriefInput, lang: "ko" | "en", cross: CrossSignalReport): NextResponse {
  return noStore({
    ok: true,
    source: "rule-fallback",
    reason,
    brief: fallbackDocBrief(input, lang === "en", cross),
    cross: {
      axes: Object.fromEntries(cross.axes.map((axis) => [axis.id, { total: axis.total, looked: axis.looked }])) as Record<
        string,
        { total: number; looked: boolean }
      >,
      axesFired: cross.axesFired,
      index: cross.index,
      grade: cross.grade,
    },
  });
}

export async function POST(request: NextRequest) {
  const guard = await guardAiRoute(request);
  if (guard) return guard;

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return noStore({ ok: false, source: "rule-fallback", reason: "body-too-large", brief: null }, 413);
  }

  const limited = checkIpRateLimit(request, RATE_PRESETS.officialDocBrief);
  if (!limited.ok) {
    return rateLimitJsonResponse(limited, "Too many official document brief requests");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStore({ ok: false, source: "rule-fallback", reason: "invalid-json", brief: null }, 400);
  }

  const parsed = sanitizeBriefRequest(body);
  if (!parsed) {
    return noStore({ ok: false, source: "rule-fallback", reason: "missing-fields", brief: null }, 400);
  }
  const { lang, input } = parsed;

  if (isApiStubMode()) {
    return noStore({ ok: true, source: "rule-fallback", reason: "stub", brief: null });
  }

  const key = briefCacheKey(lang, input.sourceId);
  const cached = getCachedBrief(key);
  if (cached) {
    // 규칙으로 만든 문장은 모델이 쓴 문장과 같은 이름으로 내보내지 않는다. 화면이 출처를 바르게 적는다.
    return noStore({
      ok: true,
      source: cached.model === "rule" ? "rule-fallback" : "cache",
      reason: cached.model === "rule" ? "cached-rule" : undefined,
      brief: cached.brief,
      model: cached.model,
    });
  }

  // 메모리에 없는 글은 D1에서 찾는다 — 다른 인스턴스가 만든 같은 브리핑이면 모델을 부르지 않는다
  const stored = await readLlmCache<DocBrief>("official-doc-brief", key);
  if (stored) {
    setCachedBrief(key, stored.value, stored.model ?? "cache");
    return noStore({ ok: true, source: "cache", brief: stored.value, model: stored.model ?? undefined });
  }

  // 교차 신호는 API 키와 상관없이 모은다. 폴백 문장도 이 숫자로 쓴다.
  type BriefOutcome =
    | { kind: "claude"; brief: DocBrief; model: string }
    | { kind: "cache"; brief: DocBrief; model?: string; rule?: boolean }
    | { kind: "rule-fallback"; reason: string; cross: CrossSignalReport };

  // 같은 문서·언어를 동시에 수백 명이 열어도 이 프로세스에서는 Claude 호출과 교차 신호 수집이 한 번만 돈다.
  const outcome = await withLlmSingleFlight<BriefOutcome>(`official-doc-brief:${key}`, async () => {
    const raced = getCachedBrief(key);
    if (raced) {
      return {
        kind: "cache",
        brief: raced.brief,
        model: raced.model,
        ...(raced.model === "rule" ? { rule: true } : {}),
      };
    }
    const racedStored = await readLlmCache<DocBrief>("official-doc-brief", key);
    if (racedStored) {
      setCachedBrief(key, racedStored.value, racedStored.model ?? "cache");
      return { kind: "cache", brief: racedStored.value, model: racedStored.model ?? undefined };
    }

    const cross = await collectBriefCrossSignals(input);

    const apiKey = getServerAnthropicApiKey();
    if (!apiKey) {
      setCachedBrief(key, fallbackDocBrief(input, lang === "en", cross), "rule");
      return { kind: "rule-fallback", reason: "no-server-key", cross };
    }
    if (!isLlmDocBriefEnabled()) {
      setCachedBrief(key, fallbackDocBrief(input, lang === "en", cross), "rule");
      return { kind: "rule-fallback", reason: "disabled", cross };
    }

    // 하루 전체 Claude 호출 상한 — 넘으면 크레딧을 더 쓰지 않고 규칙 폴백으로 돌려준다.
    // 규칙 폴백은 2시간 칸 메모리 캐시에 둔다 — 상한에 걸린 동안 방문자마다 교차 신호를 다시 모으지 않게.
    if (!(await reserveLlmDailyCall())) {
      setCachedBrief(key, fallbackDocBrief(input, lang === "en", cross), "rule");
      return { kind: "rule-fallback", reason: "daily-llm-cap", cross };
    }

    const result = await callClaudeMessages({
      apiKey,
      system: buildDocBriefSystem(lang),
      user: buildDocBriefUser(input, lang, cross),
      // 문서 하나를 세 칸으로 줄이는 경량 작업 — 긴 서사가 필요 없다
      model: getAnthropicLightModel(),
      maxTokens: 1100,
      capReserved: true,
    });

    if (!result.ok) {
      const reason = result.rateLimited ? "upstream-rate-limited" : result.insufficientFunds ? "upstream-billing" : "upstream-error";
      setCachedBrief(key, fallbackDocBrief(input, lang === "en", cross), "rule");
      return { kind: "rule-fallback", reason, cross };
    }

    const parsedBrief = parseDocBriefText(result.text);
    if (!parsedBrief) {
      setCachedBrief(key, fallbackDocBrief(input, lang === "en", cross), "rule");
      return { kind: "rule-fallback", reason: "invalid-response", cross };
    }

    // 모델에 건넨 자료 밖의 URL·수치·출처·단정 표현을 출력 직전에 걷어 낸다
    const grounded = groundDocBrief(parsedBrief, docBriefGroundingText(input, lang, cross), lang);
    if (grounded.changed) {
      console.warn(
        JSON.stringify({
          route: "/api/official-docs/brief",
          level: "warn",
          message: "ai-grounding",
          violations: summarizeGroundingViolations(grounded.violations),
        }),
      );
    }
    if (!grounded.brief) {
      setCachedBrief(key, fallbackDocBrief(input, lang === "en", cross), "rule");
      return { kind: "rule-fallback", reason: "ungrounded-response", cross };
    }

    setCachedBrief(key, grounded.brief, result.model);
    await writeLlmCache("official-doc-brief", key, grounded.brief, { model: result.model, ttlMs: D1_CACHE_TTL_MS });
    return { kind: "claude", brief: grounded.brief, model: result.model };
  });

  if (outcome.kind === "rule-fallback") return ruleFallback(outcome.reason, input, lang, outcome.cross);
  const cachedRule = outcome.kind === "cache" && outcome.rule === true;
  return noStore({
    ok: true,
    source: cachedRule ? "rule-fallback" : outcome.kind,
    ...(cachedRule ? { reason: "cached-rule" } : {}),
    brief: outcome.brief,
    ...(outcome.model ? { model: outcome.model } : {}),
  });
}
