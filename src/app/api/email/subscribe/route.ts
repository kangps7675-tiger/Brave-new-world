import { NextResponse } from "next/server";
import { isValidEmail, normalizeEmail } from "@/lib/emailDigest";
import { detectEmailGeo } from "@/lib/emailGeo";
import { normalizeDeepCategories } from "@/lib/deepReportCategories";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/email/subscribe — 이 요청의 접속 국가·언어·판을 돌려준다(저장하지 않는다).
 * 구독 폼이 "한국어 · KR 브리핑"처럼 감지된 판을 작게 보여 주고, 바꾸는 데 쓴다.
 */
export async function GET(request: Request) {
  const geo = detectEmailGeo(request.headers);
  return NextResponse.json(
    { ok: true, country: geo.country, lang: geo.lang, edition: geo.edition, source: geo.source },
    { headers: { "cache-control": "no-store" } },
  );
}

type SubscribeBody = {
  email?: unknown;
  lang?: unknown;
  country?: unknown;
  company?: unknown;
  consent?: unknown;
  deepReport?: unknown;
  /** false + deepReport: true 면 심층 보고서만 신청한다 */
  daily?: unknown;
  deepCategories?: unknown;
  /** "earlybird" — 베타 얼리버드 예약(같은 확인 메일 흐름에 표만 붙여 보낸다) */
  tier?: unknown;
};

/** POST /api/email/subscribe — 화면 신청을 ingest 워커로 넘긴다. 국가·언어는 헤더로 감지하고, 고른 값이 있으면 그것을 쓴다. */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.emailSubscribe);
  if (limited) return limited;

  let body: SubscribeBody;
  try {
    body = (await request.json()) as SubscribeBody;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }
  if (typeof body.company === "string" && body.company.trim() !== "") {
    return NextResponse.json({ ok: true });
  }
  if (body.consent !== true) {
    return NextResponse.json({ ok: false, error: "consent_required" }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email : "";
  if (!isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "invalid email" }, { status: 400 });
  }
  const base = ingestWorkerBase();
  if (!base) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  // 폼에서 고른 국가·언어가 있으면 그것이 먼저, 없으면 이 요청의 헤더(CF-IPCountry·Accept-Language)로 감지한다.
  const geo = detectEmailGeo(request.headers, { country: body.country, lang: body.lang });
  try {
    const res = await fetch(`${base}/email/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: normalizeEmail(email),
        lang: geo.lang,
        country: geo.country ?? "",
        consent: true,
        deepReport: body.deepReport === true,
        daily: body.daily === false ? false : undefined,
        deepCategories: normalizeDeepCategories(body.deepCategories),
        tier: typeof body.tier === "string" ? body.tier.slice(0, 32) : undefined,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const json = (await res.json().catch(() => ({ ok: false, error: "subscribe_failed" }))) as {
      ok?: boolean;
      error?: string;
    };
    return NextResponse.json(
      { ok: Boolean(json.ok), error: json.error, edition: geo.edition, lang: geo.lang, country: geo.country },
      { status: res.ok ? 200 : res.status },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "subscribe_failed" }, { status: 502 });
  }
}
