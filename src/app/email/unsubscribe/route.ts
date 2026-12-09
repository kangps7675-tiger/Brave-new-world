import { NextResponse } from "next/server";
import { emailWorkerUnsubscribe } from "@/lib/emailWorker";

export const dynamic = "force-dynamic";

/** 어느 메일을 해지했는지까지 돌려준다 — 심층 보고서 해지는 일간 브리핑을 멈추지 않는다. */
async function clear(request: Request): Promise<"unsubscribed" | "unsubscribed-deep" | "invalid"> {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const { state, kind } = await emailWorkerUnsubscribe(token);
  if (state !== "unsubscribed") return "invalid";
  return kind === "deep" ? "unsubscribed-deep" : "unsubscribed";
}

/** 메일 본문의 수신 해지 링크. */
export async function GET(request: Request) {
  const state = await clear(request);
  const dest = new URL("/email/done", request.url);
  dest.searchParams.set("result", state);
  const res = NextResponse.redirect(dest);
  res.headers.set("referrer-policy", "no-referrer");
  res.headers.set("cache-control", "no-store");
  return res;
}

/** 메일 앱의 원클릭 해지 (List-Unsubscribe-Post). */
export async function POST(request: Request) {
  await clear(request);
  return new NextResponse(null, {
    status: 200,
    headers: { "referrer-policy": "no-referrer", "cache-control": "no-store" },
  });
}
