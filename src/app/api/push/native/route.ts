import { NextResponse } from "next/server";
import { z } from "zod";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import { isNativePushPlatform, isValidFcmToken, normalizePushLang } from "@/lib/native/pushToken";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  token: z.string().refine(isValidFcmToken, { message: "invalid token" }),
  platform: z.string().refine(isNativePushPlatform, { message: "invalid platform" }),
  lang: z.string().max(8).optional(),
});

/**
 * POST /api/push/native — 스토어 앱의 FCM 등록 토큰 → 인제스트 워커 D1(native_push_tokens).
 * 토큰 말고는 받지 않는다(기기 정보·계정 없음).
 */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.pushNative);
  if (limited) return limited;

  try {
    const raw = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
    }

    const base = ingestWorkerBase();
    if (!base) {
      return NextResponse.json({ ok: false, error: "ingest unavailable" }, { status: 503 });
    }

    const res = await fetch(`${base}/push/native/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: parsed.data.token,
        platform: parsed.data.platform,
        lang: normalizePushLang(parsed.data.lang),
      }),
      signal: AbortSignal.timeout(8000),
    });

    const json = (await res.json().catch(() => ({}))) as { ok?: boolean };
    return NextResponse.json({ ok: Boolean(json.ok) }, { status: res.ok ? 200 : 502 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
