import { NextResponse } from "next/server";
import { isApiStubMode } from "@/lib/apiStubMode";
import { rateLimitKey } from "@/lib/auth/clientIdentity";
import { guardAiRoute } from "@/lib/auth/sessionGuard";
import { getServerAnthropicApiKey } from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";
import { FRESH_NEWS_MS } from "@/lib/insight/koreaBrief";
import { createRippleService } from "@/lib/insight/koreaRippleService";
import type { RippleEvent } from "@/lib/insight/koreaRipple";
import { resolveNewsStream } from "@/lib/news/newsStreamService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/korea/ripple  { id }
 *
 * 사건 하나의 외교·경제 파장 초안(AI, 검수 전). 서버 키를 쓰는 경로라서 다음을 지킨다.
 * - 기본 꺼짐: LLM_KOREA_RIPPLE_ENABLED=true 이고 서버 키가 있을 때만 만든다. 아니면 status "disabled".
 * - 사건은 id로만 받아 서버가 가진 최근 72시간 뉴스에서 찾는다(클라이언트가 보낸 글은 프롬프트에 쓰지 않는다).
 * - 같은 사건은 6시간 캐시, 시간당 40건 생성 상한, IP당 분당 10회 제한.
 * 캐시는 프로세스 메모리라 재시작·인스턴스 간에 공유되지 않는다(영구 저장은 아직 없음).
 */
const hits = new Map<string, { count: number; resetAt: number }>();
function allow(ip: string): boolean {
  const t = Date.now();
  const row = hits.get(ip);
  if (!row || t >= row.resetAt) {
    hits.set(ip, { count: 1, resetAt: t + 60_000 });
    return true;
  }
  if (row.count >= 10) return false;
  row.count += 1;
  return true;
}

const service = createRippleService(async (system, user) => {
  const apiKey = getServerAnthropicApiKey();
  if (!apiKey) return { ok: false, error: "no key" };
  const r = await callClaudeMessages({ apiKey, system, user, maxTokens: 1600 });
  return r.ok ? { ok: true, text: r.text, model: r.model } : { ok: false, error: r.error };
});

export async function POST(request: Request) {
  const guard = await guardAiRoute(request);
  if (guard) return guard;
  const ip = rateLimitKey(request);
  if (!ip) return NextResponse.json({ status: "unavailable", reason: "client-identity" }, { status: 429 });
  if (!allow(ip)) return NextResponse.json({ status: "unavailable", reason: "rate-limited" }, { status: 429 });

  if (isApiStubMode() || process.env.LLM_KOREA_RIPPLE_ENABLED !== "true" || !getServerAnthropicApiKey()) {
    return NextResponse.json({ status: "disabled" });
  }

  let id = "";
  try {
    const body = (await request.json()) as { id?: unknown };
    id = typeof body.id === "string" ? body.id.slice(0, 200) : "";
  } catch {
    /* 빈 id로 처리 */
  }
  if (!id) return NextResponse.json({ status: "unavailable", reason: "bad-request" }, { status: 400 });

  const { payload } = await resolveNewsStream({ lang: "ko" });
  const item = [...(payload.verified ?? []), ...(payload.stateMedia ?? [])].find((n) => n.id === id);
  const at = item ? Date.parse(item.pubDate) : NaN;
  if (!item || !Number.isFinite(at) || Date.now() - at > FRESH_NEWS_MS) {
    return NextResponse.json({ status: "unavailable", reason: "not-found" }, { status: 404 });
  }
  const ev: RippleEvent = {
    id: item.id,
    title: item.titleKo ?? item.title,
    source: item.source,
    link: item.link,
    theater: item.theater,
    pubDate: item.pubDate,
    summary: item.bodyKo ?? item.summary,
  };
  const out = await service(ev);
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
