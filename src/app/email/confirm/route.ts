import { NextResponse } from "next/server";
import { emailWorkerAction } from "@/lib/emailWorker";

export const dynamic = "force-dynamic";

/**
 * 확인 링크. 토큰이 있는 주소에 페이지를 그리지 않고, 결과만 남긴 주소로 보낸다.
 * 이미 심층 보고서를 받는 사람이 분야를 다시 고른 경우에는 고른 분야(cats)가 링크에 함께 실려 온다.
 * 확인을 누르는 이 순간에만 분야가 바뀐다.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  const cats = url.searchParams.get("cats");
  const state = await emailWorkerAction("/email/confirm", token, cats ? { cats } : undefined);
  const dest = new URL("/email/done", request.url);
  dest.searchParams.set("result", state === "invalid" ? "invalid" : state);
  const res = NextResponse.redirect(dest);
  res.headers.set("referrer-policy", "no-referrer");
  res.headers.set("cache-control", "no-store");
  return res;
}
