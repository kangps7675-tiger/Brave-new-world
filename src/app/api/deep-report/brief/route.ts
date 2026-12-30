/**
 * POST /api/deep-report/brief — 웹 사이드바 심층 보고서의 줄글 본문.
 *
 * 화면이 이미 모아 둔 근거(보도 제목·정부 문서·연구기관 인용)를 넘기면, 서버 키로
 * 정보기관 브리핑 차례의 글을 쓴다. 키가 없거나 호출이 실패하거나 응답이 규칙을
 * 어기면 같은 근거로 만든 규칙 폴백을 돌려준다. 화면은 어느 쪽이 와도 비지 않는다.
 *
 * - 서버 키(ANTHROPIC_API_KEY)만 쓴다. 유저 BYOK 헤더는 받지 않는다.
 * - 같은 사안 + 같은 근거는 30분 캐시(프로세스 수명 LRU)와 D1 24시간 캐시에 두어 중복 과금을 막는다.
 * - 캐시가 빈 순간에 같은 요청이 몰려도 이 프로세스에서는 한 번만 부른다(단일 실행 합치기).
 *   모든 인스턴스를 합쳐 하루 Claude 호출 수(LLM_DAILY_CAP, 기본 100)를 넘기면 규칙 폴백으로 돌려준다.
 * - 인용문은 이미 확인된 것만 넘어오고, 모델은 `{{q:n}}` 표지만 쓸 수 있다.
 * - 제목만 있거나 본문 발췌가 실질 내용이 없는 자료는 `webBriefSourcesOf`가 뺐다. 검증된 근거가
 *   `MIN_BRIEF_SOURCES` 미만이면 캐시·모델을 거치지 않고 `{ ok: false, reason: "insufficient-verified-evidence" }`를 돌려준다.
 */

import { NextRequest, NextResponse } from "next/server";
import { RATE_PRESETS, checkIpRateLimit, rateLimitJsonResponse } from "@/lib/apiRateLimit";
import { guardAiRoute } from "@/lib/auth/sessionGuard";
import { isApiStubMode } from "@/lib/apiStubMode";
import { getAnthropicModel, getServerAnthropicApiKey, isLlmDeepBriefEnabled } from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";
import { readLlmCache, writeLlmCache } from "@/lib/llm/llmResultCache";
import { reserveLlmDailyCall, withLlmSingleFlight } from "@/lib/llm/llmCallGuard";
import {
  MAX_SOURCES,
  MIN_BRIEF_SOURCES,
  buildWebBriefSystem,
  buildWebBriefUser,
  fallbackWebBrief,
  hasEnoughVerifiedSources,
  parseWebBriefResponse,
  sanitizeWebBriefInput,
  webBriefKey,
  webBriefSourcesOf,
  webBriefGroundingTextOf,
  type WebBrief,
} from "@/lib/deepReport/webBrief";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** 근거마다 요약·인용을 1,000자까지 받는다. 근거 14건이면 한글 기준 100KB를 넘길 수 있어 여유를 둔다 */
const MAX_BODY_BYTES = 192 * 1024;
/** 메모리 캐시는 인스턴스 안에서만 — 같은 글을 다른 인스턴스가 또 사 오지 않게 D1에도 둔다 */
const CACHE_TTL_MS = 30 * 60_000;
const D1_CACHE_TTL_MS = 24 * 60 * 60_000;
const CACHE_MAX = 40;

type Cached = { at: number; brief: WebBrief };
const cache = new Map<string, Cached>();

function readCache(key: string): WebBrief | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  // 최근 사용을 뒤로 옮겨 LRU로 유지한다
  cache.delete(key);
  cache.set(key, hit);
  return hit.brief;
}

function writeCache(key: string, brief: WebBrief) {
  cache.set(key, { at: Date.now(), brief });
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function noStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const guard = await guardAiRoute(request);
  if (guard) return guard;

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return noStore({ ok: false, reason: "body-too-large", brief: null, sources: [] }, 413);
  }

  const limited = checkIpRateLimit(request, RATE_PRESETS.deepReportBrief);
  if (!limited.ok) {
    return rateLimitJsonResponse(limited, "Too many deep report brief requests");
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return noStore({ ok: false, reason: "invalid-json", brief: null, sources: [] }, 400);
  }
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return noStore({ ok: false, reason: "body-too-large", brief: null, sources: [] }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw) as unknown;
  } catch {
    return noStore({ ok: false, reason: "invalid-json", brief: null, sources: [] }, 400);
  }

  const input = sanitizeWebBriefInput(body);
  if (!input) {
    return noStore({ ok: false, reason: "missing-fields", brief: null, sources: [] }, 400);
  }

  const sources = webBriefSourcesOf(input);
  const fallback = (reason: string, status = 200) => {
    // 규칙 글로 돌아간 까닭을 남긴다. 화면엔 「규칙으로 세운 글」이라고만 보여서, 로그 없이는 원인을 가를 수 없다
    console.warn(JSON.stringify({ route: "/api/deep-report/brief", level: "warn", message: "fallback", reason, anchorKind: input.anchorKind, sources: sources.length }));
    const brief: WebBrief = {
      ...fallbackWebBrief(input, sources),
      sources,
      source: "fallback",
      generatedAt: new Date().toISOString(),
      quotedSources: sources.filter((s) => s.quote).length,
    };
    return noStore({ ok: true, source: "fallback", reason, brief, sources }, status);
  };

  // 제목만 있거나 발췌가 실질 내용이 없는 자료는 webBriefSourcesOf가 이미 뺐다.
  // 그래도 검증된 근거가 최소 기준에 못 미치면 모델을 부르지 않고 글 자체를 만들지 않는다.
  if (!hasEnoughVerifiedSources(sources)) {
    console.warn(
      JSON.stringify({
        route: "/api/deep-report/brief",
        level: "warn",
        message: "blocked",
        reason: "insufficient-verified-evidence",
        anchorKind: input.anchorKind,
        sources: sources.length,
        required: MIN_BRIEF_SOURCES,
      }),
    );
    return noStore({
      ok: false,
      reason: "insufficient-verified-evidence",
      brief: null,
      sources,
      verifiedSources: sources.length,
      requiredSources: MIN_BRIEF_SOURCES,
    });
  }

  const key = webBriefKey(input, sources);
  const cached = readCache(key);
  if (cached) {
    return noStore({ ok: true, source: "cache", brief: cached, sources });
  }

  // 다른 인스턴스가 이미 쓴 글이 D1에 있으면 모델을 부르지 않는다
  const stored = await readLlmCache<WebBrief>("deep-report-brief", key);
  if (stored) {
    writeCache(key, stored.value);
    return noStore({ ok: true, source: "cache", brief: stored.value, sources, model: stored.model ?? undefined });
  }

  if (isApiStubMode()) return fallback("stub");
  const apiKey = getServerAnthropicApiKey();
  if (!apiKey) return fallback("no-server-key");
  if (!isLlmDeepBriefEnabled()) return fallback("disabled");

  type BriefOutcome =
    | { kind: "claude"; brief: WebBrief; model?: string }
    | { kind: "cache"; brief: WebBrief; model?: string }
    | { kind: "fallback"; reason: string };

  /**
   * 같은 근거로 지금 다른 요청이 글을 쓰고 있으면 그 결과를 나눠 쓴다 — 동시 500명이 눌러도 Claude 는 1번.
   * 합친 약속 안에서는 시작 직전에 캐시를 한 번 더 보고(앞선 요청이 방금 끝난 경우),
   * 하루 전체 호출 상한을 원자적으로 잡는다.
   */
  const outcome = await withLlmSingleFlight<BriefOutcome>(`deep-report-brief:${key}`, async () => {
    const raced = readCache(key);
    if (raced) return { kind: "cache", brief: raced };
    const racedStored = await readLlmCache<WebBrief>("deep-report-brief", key);
    if (racedStored) {
      writeCache(key, racedStored.value);
      return { kind: "cache", brief: racedStored.value, model: racedStored.model ?? undefined };
    }

    // 하루 전체 Claude 호출 상한 — 넘으면 크레딧을 더 쓰지 않고 규칙 폴백으로 돌려준다
    if (!(await reserveLlmDailyCall())) return { kind: "fallback", reason: "daily-llm-cap" };

    const system = buildWebBriefSystem(input.lang);
    const user = buildWebBriefUser(input, sources);
    // 모델에 넘긴 입력·근거 전체 — 응답 문장이 이 밖의 URL·수치·출처를 지어내지 않았는지 사후 검사한다
    const groundingText = webBriefGroundingTextOf(input, sources);
    let lastReason = "invalid-response";
    /** 규칙을 어긴 문장만 빼고 쓸 수 있었던 응답. 다시 써도 더 나아지지 않으면 이것을 쓴다 */
    let usable: { brief: WebBrief; model?: string; dropped: string } | null = null;

    // 두 번 다 오래 걸리면 maxDuration(120초)을 넘겨 응답이 아예 끊긴다. 남은 시간 안에서만 다시 쓴다
    const started = Date.now();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const left = 110_000 - (Date.now() - started);
      if (attempt > 0 && left < 40_000) {
        lastReason = `${lastReason}+no-time`;
        break;
      }
      const feedback =
        attempt === 0
          ? ""
          : input.lang === "en"
            ? "\n\nThe previous answer broke the rules (unknown source numbers, an unverified quotation, or a missing section). Rewrite it with only the numbered sources above."
            : "\n\n앞선 응답이 규칙을 어겼다(없는 번호, 확인되지 않은 인용, 빠진 장). 위 번호 근거만 써서 다시 쓴다.";
      const result = await callClaudeMessages({
        apiKey,
        system,
        user: user + feedback,
        model: getAnthropicModel(),
        // 근거 14건을 모두 풀어 쓰면 6,000토큰에서 잘릴 수 있다 — 잘리면 JSON이 깨져 폴백으로 떨어진다
        maxTokens: 8000,
        timeoutMs: Math.min(90_000, left),
        // 시스템 지침이 길고 매 요청 똑같다 — 다시 쓰는 두 번째 시도는 캐시에서 0.1배로 읽는다
        cacheSystem: true,
        // 첫 시도는 위에서 이미 잡았다. 다시 쓰는 두 번째 시도는 하루 상한에 새로 센다
        capReserved: attempt === 0,
      });
      if (!result.ok) {
        lastReason = result.rateLimited
          ? "upstream-rate-limited"
          : result.insufficientFunds
            ? "upstream-billing"
            : "upstream-error";
        break;
      }
      const parsed = parseWebBriefResponse(result.text, sources, input.lang, groundingText);
      if (!parsed) {
        lastReason = "invalid-response";
        continue;
      }
      const brief: WebBrief = {
        ...parsed.brief,
        sources: sources.slice(0, MAX_SOURCES),
        source: "claude",
        generatedAt: new Date().toISOString(),
        quotedSources: sources.filter((s) => s.quote).length,
      };
      if (parsed.issues.length > 0) {
        // 어긴 문장은 이미 빠졌다. 한 번 더 써 보고, 그래도 안 되면 뺀 글을 쓴다
        const dropped = [...new Set(parsed.issues.map((row) => row.split(":")[0]))].join(",");
        lastReason = `response-issues:${dropped}`;
        if (!usable) usable = { brief, model: result.model, dropped };
        continue;
      }
      writeCache(key, brief);
      await writeLlmCache("deep-report-brief", key, brief, { model: result.model, ttlMs: D1_CACHE_TTL_MS });
      return { kind: "claude", brief, model: result.model };
    }

    if (usable) {
      console.warn(JSON.stringify({ route: "/api/deep-report/brief", level: "warn", message: "dropped-sentences", dropped: usable.dropped, anchorKind: input.anchorKind }));
      writeCache(key, usable.brief);
      await writeLlmCache("deep-report-brief", key, usable.brief, { model: usable.model, ttlMs: D1_CACHE_TTL_MS });
      return { kind: "claude", brief: usable.brief, model: usable.model };
    }
    return { kind: "fallback", reason: lastReason };
  });

  if (outcome.kind === "fallback") return fallback(outcome.reason);
  return noStore({
    ok: true,
    source: outcome.kind,
    brief: outcome.brief,
    sources,
    ...(outcome.model ? { model: outcome.model } : {}),
  });
}
