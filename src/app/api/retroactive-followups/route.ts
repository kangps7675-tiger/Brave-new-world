import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 후속 교차확인 서버 대기열 — 창을 닫아 둔 유저에게도 웹 푸시로 재알림.
 *
 * 브라우저의 localStorage 대기열(`vg_retroactive_followup_v1`)이 원본이고, 아직 안 울린
 * 신호만 여기로 올라온다(`POST`). ingest Worker D1 `retroactive_followup_watches`에 저장하면
 * 5분 크론이 사이트의 기존 읽기 API(`/api/news-stream`)만 읽어 같은 순수 판정 함수로 후속
 * 속보를 찾고, `push_subscriptions`의 키로 웹 푸시를 한 통 보낸다. 추가 유료 API 호출은 없다.
 *
 * 이 라우트는 형식·속도 제한만 하고 Worker로 넘긴다. 푸시 권한 요청은 하지 않는다 —
 * 이미 웹 푸시를 켜 둔 브라우저만 자기 구독 endpoint로 대기열을 올린다.
 */

const CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;
const MAX_WATCHES = 24;

/** push/subscribe 라우트와 같은 허용 목록 — 임의 URL로 서버가 요청을 보내지 않게 */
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

type SyncBody = {
  clientKey?: unknown;
  pushEndpoint?: unknown;
  lang?: unknown;
  watches?: unknown;
};

export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.conditionalAlerts);
  if (limited) return limited;

  let body: SyncBody;
  try {
    body = (await request.json()) as SyncBody;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }

  const clientKey = typeof body.clientKey === "string" ? body.clientKey.trim() : "";
  if (!CLIENT_KEY_RE.test(clientKey)) {
    return NextResponse.json({ ok: false, error: "invalid clientKey" }, { status: 400 });
  }
  const pushEndpoint = typeof body.pushEndpoint === "string" ? body.pushEndpoint.trim() : "";
  if (!isAllowedPushEndpoint(pushEndpoint)) {
    return NextResponse.json({ ok: false, error: "invalid pushEndpoint" }, { status: 400 });
  }
  if (!Array.isArray(body.watches)) {
    return NextResponse.json({ ok: false, error: "invalid watches" }, { status: 400 });
  }
  const watches = body.watches
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .slice(0, MAX_WATCHES);

  const base = ingestWorkerBase();
  if (!base) {
    return NextResponse.json({ ok: false, error: "ingest unavailable" }, { status: 503 });
  }
  try {
    const res = await fetch(`${base}/retroactive-followups/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientKey,
        pushEndpoint,
        lang: body.lang === "en" ? "en" : "ko",
        // 서버 판정에 필요한 것만 옮긴다 — 화면 표시 상태는 보내지 않는다
        watches,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    const status = res.status >= 400 && res.status < 500 ? res.status : res.ok ? 200 : 502;
    return NextResponse.json(json, { status, headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "network" }, { status: 502 });
  }
}
