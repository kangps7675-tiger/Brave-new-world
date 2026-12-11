import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import {
  emptyNewsPayload,
  parseLangParam,
  parsePackagesParam,
  resolveNewsStream,
} from "@/lib/news/newsStreamService";

/** RSS only — Telegram OSINT must stay on /api/telegram-alerts (telegramOsintPolicy) */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const packages = parsePackagesParam(url.searchParams.get("packages"));
    const lang = parseLangParam(url.searchParams.get("lang"));
    const preferLive = url.searchParams.get("live") === "1";

    const { payload, source, ageMs, stale } = await resolveNewsStream({
      packages,
      lang,
      preferLive,
    });

    const headers: Record<string, string> = {
      // 「모으는 중」은 몇 초 뒤면 사본이 바뀐다 — 브라우저가 붙들고 있으면 안 된다
      "Cache-Control":
        source === "warming" ? "no-store" : "public, max-age=60, stale-while-revalidate=120",
      "X-News-Source": source,
    };
    if (typeof ageMs === "number") headers["X-News-Age-Ms"] = String(ageMs);
    // 지난 사본을 먼저 내려보내고 뒤에서 새로 긁는 중이라는 표시
    if (stale) headers["X-News-Stale"] = "1";
    if (payload.pending) headers["X-News-Pending"] = "1";

    return NextResponse.json(payload, { headers });
  } catch (error) {
    const message = publicErrorMessage(error, "뉴스 스트림 로드 실패");
    return NextResponse.json(emptyNewsPayload(message), {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
