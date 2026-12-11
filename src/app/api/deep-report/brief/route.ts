/**
 * POST /api/deep-report/brief — 웹 사이드바 심층 보고서의 줄글 본문.
 *
 * 화면이 이미 모아 둔 근거(보도 제목·정부 문서·연구기관 인용)를 넘기면, 서버 키로
 * 정보기관 브리핑 차례의 글을 쓴다. 키가 없거나 호출이 실패하거나 응답이 규칙을
 * 어기면 같은 근거로 만든 규칙 폴백을 돌려준다. 화면은 어느 쪽이 와도 비지 않는다.
 *
 * - 서버 키(ANTHROPIC_API_KEY)만 쓴다. 유저 BYOK 헤더는 받지 않는다.
 * - 같은 사안 + 같은 근거는 30분 캐시(프로세스 수명 LRU)에 두어 중복 과금을 막는다.
 * - 인용문은 이미 확인된 것만 넘어오고, 모델은 `{{q:n}}` 표지만 쓸 수 있다.
 */

import { NextRequest, NextResponse } from "next/server";
import { RATE_PRESETS, checkIpRateLimit, rateLimitJsonResponse } from "@/lib/apiRateLimit";
import { isApiStubMode } from "@/lib/apiStubMode";
import { getAnthropicModel, getServerAnthropicApiKey, isLlmDeepBriefEnabled } from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";
import {
  MAX_SOURCES,
  buildWebBriefSystem,
  buildWebBriefUser,
  fallbackWebBrief,
  parseWebBriefResponse,
  sanitizeWebBriefInput,
  webBriefKey,
  webBriefSourcesOf,
  type WebBrief,
} from "@/lib/deepReport/webBrief";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_BODY_BYTES = 64 * 1024;
const CACHE_TTL_MS = 30 * 60_000;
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
    const brief: WebBrief = {
      ...fallbackWebBrief(input, sources),
      sources,
      source: "fallback",
      generatedAt: new Date().toISOString(),
      quotedSources: sources.filter((s) => s.quote).length,
    };
    return noStore({ ok: true, source: "fallback", reason, brief, sources }, status);
  };

  if (sources.length === 0) return fallback("no-sources");

  const key = webBriefKey(input, sources);
  const cached = readCache(key);
  if (cached) {
    return noStore({ ok: true, source: "cache", brief: cached, sources });
  }

  if (isApiStubMode()) return fallback("stub");
  const apiKey = getServerAnthropicApiKey();
  if (!apiKey) return fallback("no-server-key");
  if (!isLlmDeepBriefEnabled()) return fallback("disabled");

  const system = buildWebBriefSystem(input.lang);
  const user = buildWebBriefUser(input, sources);
  let lastReason = "invalid-response";

  for (let attempt = 0; attempt < 2; attempt += 1) {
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
      maxTokens: 3600,
      timeoutMs: 90_000,
    });
    if (!result.ok) {
      lastReason = result.rateLimited
        ? "upstream-rate-limited"
        : result.insufficientFunds
          ? "upstream-billing"
          : "upstream-error";
      break;
    }
    const parsed = parseWebBriefResponse(result.text, sources);
    if (!parsed) continue;
    if (parsed.issues.length > 0) {
      lastReason = "response-issues";
      continue;
    }
    const brief: WebBrief = {
      ...parsed.brief,
      sources: sources.slice(0, MAX_SOURCES),
      source: "claude",
      generatedAt: new Date().toISOString(),
      quotedSources: sources.filter((s) => s.quote).length,
    };
    writeCache(key, brief);
    return noStore({ ok: true, source: "claude", brief, sources, model: result.model });
  }

  return fallback(lastReason);
}
