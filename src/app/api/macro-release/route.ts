import { NextResponse } from "next/server";
import { findAnnouncement, readReleaseResult } from "@/lib/macro/releaseResultFetch";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/macro-release?id=<일정 id>
 *
 * 거시 일정(FOMC·CPI·고용·PCE·BOJ)의 실제 결과를 공식 원문에서 읽어 준다.
 * 응답은 `{ status: "out", result }`, `pending`(아직), `unsupported`, `unavailable` 중 하나다.
 * 일정표에 없는 id는 400이다.
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  const event = findAnnouncement(id);
  if (!event) {
    return NextResponse.json({ status: "unavailable", error: "unknown id" }, { status: 400, headers: NO_STORE_HEADERS });
  }
  const response = await readReleaseResult(event);
  return NextResponse.json(response, { headers: NO_STORE_HEADERS });
}
