import { NextResponse } from "next/server";
import { emailWorkerAction } from "@/lib/emailWorker";
import { confirmPageLang, renderEmailConfirmPage } from "./confirmPage";

export const dynamic = "force-dynamic";

const TOKEN_RE = /^[a-f0-9]{64}$/;
/** 심층 보고서 분야(cats)는 쉼표로 이은 id 목록이다. 이보다 길면 받지 않는다 */
const CATS_MAX = 200;

function doneRedirect(request: Request, result: string): NextResponse {
  const dest = new URL("/email/done", request.url);
  dest.searchParams.set("result", result);
  const res = NextResponse.redirect(dest, 303);
  res.headers.set("referrer-policy", "no-referrer");
  res.headers.set("cache-control", "no-store");
  return res;
}

/**
 * 확인 링크. 링크를 여는 것(GET)만으로는 토큰을 쓰지 않는다 — 메일 앱·보안 스캐너가 링크를
 * 미리 열어도(프리페치) 확인 토큰이 소비되지 않게, 확인 버튼이 있는 화면만 그린다.
 * 이미 심층 보고서를 받는 사람이 분야를 다시 고른 경우에는 고른 분야(cats)를 폼에 숨은 칸으로 넘긴다.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  if (!TOKEN_RE.test(token)) return doneRedirect(request, "invalid");
  const catsRaw = url.searchParams.get("cats") ?? "";
  const cats = catsRaw.slice(0, CATS_MAX);
  const html = renderEmailConfirmPage({ token, cats, lang: confirmPageLang(request, url) });
  return new NextResponse(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "referrer-policy": "no-referrer",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

/**
 * 확인 버튼을 누른 순간의 요청. 여기서만 워커에 넘겨 confirm_token을 소비하고,
 * 결과 쪽지(/email/done?result=…)로 303으로 보낸다. 워커 오류는 invalid와 가른 error로 남긴다.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const token = String(form?.get("token") ?? url.searchParams.get("token") ?? "");
  if (!TOKEN_RE.test(token)) return doneRedirect(request, "invalid");

  const catsField = form?.get("cats");
  const cats = (typeof catsField === "string" ? catsField : (url.searchParams.get("cats") ?? "")).slice(0, CATS_MAX);

  let state: string;
  try {
    state = await emailWorkerAction("/email/confirm", token, cats ? { cats } : undefined);
  } catch {
    state = "error";
  }
  const result = state === "confirmed" || state === "confirmed-deep" || state === "error" ? state : "invalid";
  return doneRedirect(request, result);
}
