import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { parseConditionalRuleObject, type ConditionalRule } from "@/lib/conditionalAlertRules";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import { isValidEmail, normalizeEmail } from "@/lib/emailDigest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 교차 조건 경보 서버 구독 — 「창 닫아도 알림 받기(웹 푸시 / 이메일)」.
 *
 * 화면의 localStorage 규칙(vg_conditional_rules_v1)은 그대로 두고, 여기 연결한 규칙만
 * ingest Worker D1(`conditional_alert_subscriptions`)에 올라간다. 판정·발송은 Worker 크론이
 * 맡는다(5분마다, 같은 판정 함수 사용). 이 라우트는 검증·속도 제한만 하고 Worker로 넘긴다.
 *
 *   POST   /api/conditional-alerts           규칙 하나를 채널(push | email)로 구독·갱신
 *   GET    /api/conditional-alerts?clientKey= 활성 구독 목록
 *   DELETE /api/conditional-alerts           규칙 하나(또는 전부) 구독 해제
 */

const CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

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

type WorkerResult = { ok?: boolean; error?: string; [key: string]: unknown };

async function forwardToWorker(
  path: string,
  init: { method: string; body?: unknown },
): Promise<NextResponse> {
  const base = ingestWorkerBase();
  if (!base) {
    return NextResponse.json({ ok: false, error: "ingest unavailable" }, { status: 503 });
  }
  try {
    const res = await fetch(`${base}${path}`, {
      method: init.method,
      headers: { "Content-Type": "application/json" },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => ({}))) as WorkerResult;
    const status = res.status >= 400 && res.status < 500 ? res.status : res.ok ? 200 : 502;
    return NextResponse.json(json, { status, headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "network" }, { status: 502 });
  }
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.conditionalAlerts);
  if (limited) return limited;
  const clientKey = (new URL(request.url).searchParams.get("clientKey") ?? "").trim();
  if (!CLIENT_KEY_RE.test(clientKey)) {
    return NextResponse.json({ ok: false, error: "invalid clientKey" }, { status: 400 });
  }
  return forwardToWorker(`/conditional-alerts/subscribe?clientKey=${encodeURIComponent(clientKey)}`, {
    method: "GET",
  });
}

type SubscribeBody = {
  clientKey?: unknown;
  rule?: unknown;
  channel?: unknown;
  pushEndpoint?: unknown;
  email?: unknown;
  lang?: unknown;
};

export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.conditionalAlerts);
  if (limited) return limited;

  let body: SubscribeBody;
  try {
    body = (await request.json()) as SubscribeBody;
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
  const rule: ConditionalRule | null = parseConditionalRuleObject(body.rule);
  if (!rule) {
    return NextResponse.json({ ok: false, error: "invalid rule" }, { status: 400 });
  }
  const channel = body.channel === "push" || body.channel === "email" ? body.channel : null;
  if (!channel) {
    return NextResponse.json({ ok: false, error: "invalid channel" }, { status: 400 });
  }

  let pushEndpoint: string | null = null;
  let email: string | null = null;
  if (channel === "push") {
    pushEndpoint = typeof body.pushEndpoint === "string" ? body.pushEndpoint.trim() : "";
    if (!isAllowedPushEndpoint(pushEndpoint)) {
      return NextResponse.json({ ok: false, error: "invalid pushEndpoint" }, { status: 400 });
    }
  } else {
    const rawEmail = typeof body.email === "string" ? body.email : "";
    if (!isValidEmail(rawEmail)) {
      return NextResponse.json({ ok: false, error: "invalid email" }, { status: 400 });
    }
    email = normalizeEmail(rawEmail);
  }

  return forwardToWorker("/conditional-alerts/subscribe", {
    method: "POST",
    body: {
      clientKey,
      // 서버 판정에 필요한 것만 옮긴다 — 화면의 발동 기록·끄기 상태는 보내지 않는다
      rule: {
        id: rule.id,
        label: rule.label,
        enabled: true,
        createdAt: rule.createdAt,
        cooldownMs: rule.cooldownMs,
        lastTriggeredAt: null,
        triggerCount: 0,
        presetId: rule.presetId,
        legs: rule.legs,
      },
      channel,
      pushEndpoint,
      email,
      lang: body.lang === "en" ? "en" : "ko",
    },
  });
}

export async function DELETE(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.conditionalAlerts);
  if (limited) return limited;

  let body: { clientKey?: unknown; ruleId?: unknown; channel?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }
  const clientKey = typeof body?.clientKey === "string" ? body.clientKey.trim() : "";
  if (!CLIENT_KEY_RE.test(clientKey)) {
    return NextResponse.json({ ok: false, error: "invalid clientKey" }, { status: 400 });
  }
  return forwardToWorker("/conditional-alerts/subscribe", {
    method: "DELETE",
    body: {
      clientKey,
      ruleId: typeof body.ruleId === "string" && body.ruleId.trim() ? body.ruleId.trim().slice(0, 64) : undefined,
      channel: body.channel === "push" || body.channel === "email" ? body.channel : undefined,
    },
  });
}
