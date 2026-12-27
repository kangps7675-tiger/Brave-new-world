import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 속보 별표 서버 구독 — 별표 단 속보가 유력·확인으로 올라가면 창을 닫아도 웹 푸시.
 * 화면의 별표 목록(localStorage)은 그대로 원본이고, 푸시를 허용한 별표만 Worker D1에 올라간다.
 * 이 라우트는 검증·속도 제한만 하고 ingest Worker로 넘긴다. 판정·발송은 5분 크론이 맡는다.
 *
 *   POST   /api/flash-stars            별표 켜기 (clientKey, newsId, title, url?, pushEndpoint, lang)
 *   GET    /api/flash-stars?clientKey= 켜 둔 별표 id 목록
 *   DELETE /api/flash-stars            별표 끄기 (clientKey, newsId? — 없으면 전부)
 */

const CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

const ALLOWED_PUSH_HOSTS = [
  /\.google\.com$/i,
  /\.googleapis\.com$/i,
  /\.mozilla\.com$/i,
  /\.mozaws\.net$/i,
  /\.windows\.com$/i,
  /\.microsoft\.com$/i,
  /\.apple\.com$/i,
];

function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    return ALLOWED_PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

async function forwardToWorker(path: string, init: { method: string; body?: unknown }): Promise<NextResponse> {
  const base = ingestWorkerBase();
  if (!base) return NextResponse.json({ ok: false, error: "ingest unavailable" }, { status: 503 });
  try {
    const res = await fetch(`${base}${path}`, {
      method: init.method,
      headers: { "Content-Type": "application/json" },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const status = res.status >= 400 && res.status < 500 ? res.status : res.ok ? 200 : 502;
    return NextResponse.json(json, { status, headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "network" }, { status: 502 });
  }
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.conditionalAlerts);
  if (limited) return limited;
  const clientKey = text(new URL(request.url).searchParams.get("clientKey"), 80);
  if (!CLIENT_KEY_RE.test(clientKey)) {
    return NextResponse.json({ ok: false, error: "invalid clientKey" }, { status: 400 });
  }
  return forwardToWorker(`/flash-stars/subscribe?clientKey=${encodeURIComponent(clientKey)}`, { method: "GET" });
}

export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.conditionalAlerts);
  if (limited) return limited;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }
  const clientKey = text(body.clientKey, 80);
  if (!CLIENT_KEY_RE.test(clientKey)) {
    return NextResponse.json({ ok: false, error: "invalid clientKey" }, { status: 400 });
  }
  const newsId = text(body.newsId, 200);
  const title = text(body.title, 200);
  if (!newsId || !title) return NextResponse.json({ ok: false, error: "invalid item" }, { status: 400 });
  const pushEndpoint = text(body.pushEndpoint, 600);
  if (!isAllowedPushEndpoint(pushEndpoint)) {
    return NextResponse.json({ ok: false, error: "invalid pushEndpoint" }, { status: 400 });
  }
  const url = text(body.url, 500);
  return forwardToWorker("/flash-stars/subscribe", {
    method: "POST",
    body: {
      clientKey,
      newsId,
      title,
      url: /^https?:\/\//i.test(url) ? url : undefined,
      pushEndpoint,
      lang: body.lang === "en" ? "en" : "ko",
    },
  });
}

export async function DELETE(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.conditionalAlerts);
  if (limited) return limited;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }
  const clientKey = text(body?.clientKey, 80);
  if (!CLIENT_KEY_RE.test(clientKey)) {
    return NextResponse.json({ ok: false, error: "invalid clientKey" }, { status: 400 });
  }
  const newsId = text(body.newsId, 200);
  return forwardToWorker("/flash-stars/subscribe", {
    method: "DELETE",
    body: { clientKey, newsId: newsId || undefined },
  });
}
