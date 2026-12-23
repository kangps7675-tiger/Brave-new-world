import { NextResponse } from "next/server";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 교차 조건 경보 원클릭 해지 — 메일 맨 아래 링크이자 RFC 8058 `List-Unsubscribe-Post` 대상.
 *
 *   GET  /api/conditional-alerts/unsubscribe?token=...  브라우저 링크 → Worker가 만든 안내 쪽지
 *   POST /api/conditional-alerts/unsubscribe?token=...  메일 프로그램의 원클릭 해지 → JSON
 *
 * 열쇠(token)는 그 구독 하나만 끈다. Worker가 실제로 상태를 바꾼다.
 */

const TOKEN_RE = /^[a-f0-9]{64}$/;

function workerBase(): string | null {
  return ingestWorkerBase();
}

function invalidToken(): Response {
  return new Response(
    "<!doctype html><meta charset=\"utf-8\"><meta name=\"robots\" content=\"noindex\"><title>CrossCheckGlobe</title>" +
      "<p style=\"font-family:sans-serif;padding:24px\">This link is not valid. · 링크가 유효하지 않습니다.</p>",
    { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = (url.searchParams.get("token") ?? "").trim();
  if (!TOKEN_RE.test(token)) return invalidToken();
  const base = workerBase();
  if (!base) return NextResponse.json({ ok: false, error: "ingest unavailable" }, { status: 503 });

  try {
    const wantJson =
      url.searchParams.get("format") === "json" ||
      (request.headers.get("accept") || "").includes("application/json");
    const target = `${base}/conditional-alerts/unsubscribe?token=${encodeURIComponent(token)}${wantJson ? "&format=json" : ""}`;
    const res = await fetch(target, {
      method: "GET",
      headers: {
        Accept: wantJson ? "application/json" : "text/html",
        "User-Agent": request.headers.get("user-agent") || "CrossCheckGlobe",
      },
      signal: AbortSignal.timeout(8000),
    });
    const contentType = res.headers.get("content-type") || "application/json; charset=utf-8";
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: {
        "content-type": contentType,
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "network" }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.conditionalAlertsUnsubscribe);
  if (limited) return limited;

  const url = new URL(request.url);
  let token = (url.searchParams.get("token") ?? "").trim();
  if (!token) {
    // RFC 8058 원클릭 본문: List-Unsubscribe=One-Click (form-urlencoded)
    const raw = await request.text().catch(() => "");
    const params = new URLSearchParams(raw);
    token = (params.get("token") ?? "").trim();
  }
  if (!TOKEN_RE.test(token)) {
    return NextResponse.json({ ok: false, state: "invalid" }, { status: 404 });
  }
  const base = workerBase();
  if (!base) return NextResponse.json({ ok: false, error: "ingest unavailable" }, { status: 503 });

  try {
    const res = await fetch(`${base}/conditional-alerts/unsubscribe?token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => ({ ok: false }))) as { ok?: boolean; state?: string };
    return NextResponse.json(json, {
      status: res.ok ? 200 : res.status === 404 ? 404 : 502,
      headers: { "cache-control": "no-store" },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "network" }, { status: 502 });
  }
}
