import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { CDN_CACHE, cdnOnlyCacheHeaders } from "@/lib/httpCacheHeaders";
import { newsD1Diagnostics, probeNewsSnapshots } from "@/lib/news/d1NewsSnapshots";
import { runNewsDesk } from "@/lib/news/newsDesk";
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
    // 운영 점검용 — 이 인스턴스의 D1 경로·쓰기 결과와 D1에 든 판마다의 시각만 낸다(기사 내용 없음)
    if (url.searchParams.get("diag") === "1") {
      return NextResponse.json(
        { now: new Date().toISOString(), ...newsD1Diagnostics(), stored: await probeNewsSnapshots() },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const packages = parsePackagesParam(url.searchParams.get("packages"));
    const lang = parseLangParam(url.searchParams.get("lang"));
    const preferLive = url.searchParams.get("live") === "1";

    const { payload, source, ageMs, stale, d1 } = await resolveNewsStream({
      packages,
      lang,
      preferLive,
    });

    const warming = source === "warming" || Boolean(payload.pending);
    const headers: Record<string, string> = {
      // 「모으는 중」은 몇 초 뒤면 사본이 바뀐다 — 브라우저도 엣지도 붙들고 있으면 안 된다
      "Cache-Control": warming ? "no-store" : "public, max-age=60, stale-while-revalidate=120",
      // 같은 묶음·언어는 누구에게나 같은 사본이다. 엣지가 20초 들고 있으면 사용자 수만큼
      // 함수를 부르지 않는다. 속보가 늦어지는 폭은 엣지 20초 안쪽이다.
      ...(warming ? {} : cdnOnlyCacheHeaders(CDN_CACHE.newsStream)),
      "X-News-Source": source,
    };
    if (typeof ageMs === "number") headers["X-News-Age-Ms"] = String(ageMs);
    // 지난 사본을 먼저 내려보내고 뒤에서 새로 긁는 중이라는 표시
    if (stale) headers["X-News-Stale"] = "1";
    if (payload.pending) headers["X-News-Pending"] = "1";
    // D1 사본을 읽은 결과·시간 — 「모으는 중」이 왜 나갔는지 운영에서 가를 수 있게
    if (d1) headers["X-News-D1"] = `${d1.outcome};${d1.ms}ms`;

    // 「모으는 중」 응답에만 D1 진단값을 싣는다 — 빈 화면이 사본 없음·오래됨·읽기 오류·쓰기 실패 중 무엇인지
    // 브라우저로도 볼 수 있게(응답 머리는 운영 점검 도구로 못 읽는 경우가 있다). 기사 내용은 들어가지 않는다.
    // 편집 데스크 — 메모리·D1 사본도 나가기 직전에 오늘 기준으로 다시 거른다(`newsDesk.ts`)
    // 판 넘기기 목록(`handoff`)은 빌드 사이에만 쓴다 — 응답에는 싣지 않는다
    const { handoff: _handoff, ...served } = payload;
    void _handoff;
    const body = served.pending ? { ...served, diag: { d1, ...newsD1Diagnostics() } } : runNewsDesk(served);
    return NextResponse.json(body, { headers });
  } catch (error) {
    const message = publicErrorMessage(error, "뉴스 스트림 로드 실패");
    return NextResponse.json(emptyNewsPayload(message), {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
