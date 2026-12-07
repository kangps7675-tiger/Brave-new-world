/**
 * POST /api/official-docs/brief, 공식 문서 하나를 큰 화면에서 읽을 때 쓰는 세 칸(성격·요약·파장)을 만든다.
 *
 * - 서버 키(ANTHROPIC_API_KEY)만 쓴다. 유저 BYOK 헤더는 받지 않는다.
 * - 같은 문서 + 언어는 12시간 캐시에 두어 중복 과금을 막는다(프로세스 수명 LRU).
 * - 키 없음·스텁·타임아웃·형식 오류는 모두 `rule-fallback` 이고, 화면은 미리 갖고 있는 규칙 폴백을 계속 보여 준다.
 */

import { NextRequest, NextResponse } from "next/server";
import { RATE_PRESETS, checkIpRateLimit, rateLimitJsonResponse } from "@/lib/apiRateLimit";
import { isApiStubMode } from "@/lib/apiStubMode";
import {
  getAnthropicModel,
  getServerAnthropicApiKey,
  isLlmDocBriefEnabled,
} from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";
import { buildDocBriefSystem, buildDocBriefUser } from "@/lib/llm/docBriefPrompt";
import {
  parseDocBriefText,
  sanitizeBriefRequest,
  type DocBrief,
  type DocBriefResponse,
} from "@/lib/officialDocs/docBrief";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 같은 문서를 다시 열어도 12시간은 같은 칸이 되게 해 중복 과금을 막는다 */
const CACHE_TTL_MS = 12 * 60 * 60_000;
const CACHE_MAX = 300;
const MAX_BODY_BYTES = 32 * 1024;

type CacheRow = { at: number; brief: DocBrief; model: string };

/** Map 삽입 순서를 LRU로 쓴다. */
const briefCache = new Map<string, CacheRow>();

function cacheGet(key: string): CacheRow | null {
  const row = briefCache.get(key);
  if (!row) return null;
  if (Date.now() - row.at >= CACHE_TTL_MS) {
    briefCache.delete(key);
    return null;
  }
  briefCache.delete(key);
  briefCache.set(key, row);
  return row;
}

function cacheSet(key: string, brief: DocBrief, model: string): void {
  briefCache.set(key, { at: Date.now(), brief, model });
  while (briefCache.size > CACHE_MAX) {
    const oldest = briefCache.keys().next().value;
    if (oldest == null) break;
    briefCache.delete(oldest);
  }
}

function noStore(body: DocBriefResponse, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function ruleFallback(reason: string): NextResponse {
  return noStore({ ok: true, source: "rule-fallback", reason, brief: null });
}

export async function POST(request: NextRequest) {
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

  if (isApiStubMode()) return ruleFallback("stub");

  const key = `${lang}|${input.sourceId}`;
  const cached = cacheGet(key);
  if (cached) {
    return noStore({ ok: true, source: "cache", brief: cached.brief, model: cached.model });
  }

  const apiKey = getServerAnthropicApiKey();
  if (!apiKey) return ruleFallback("no-server-key");
  if (!isLlmDocBriefEnabled()) return ruleFallback("disabled");

  const result = await callClaudeMessages({
    apiKey,
    system: buildDocBriefSystem(lang),
    user: buildDocBriefUser(input, lang),
    model: getAnthropicModel(),
    maxTokens: 900,
  });

  if (!result.ok) {
    return ruleFallback(
      result.rateLimited
        ? "upstream-rate-limited"
        : result.insufficientFunds
          ? "upstream-billing"
          : "upstream-error",
    );
  }

  const brief = parseDocBriefText(result.text);
  if (!brief) return ruleFallback("invalid-response");

  cacheSet(key, brief, result.model);
  return noStore({ ok: true, source: "claude", brief, model: result.model });
}

/** vitest 전용 */
export function __resetDocBriefCacheForTests(): void {
  briefCache.clear();
}
