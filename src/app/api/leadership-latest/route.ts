import { NextResponse } from "next/server";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { LEADERS } from "@/data/leadership";
import type { PersonRecord } from "@/lib/leadership/attribution";
import { latestRecords, mergeHits, parseNewsSearch, searchPlans, searchUrl, type NewsHit } from "@/lib/leadership/latestNews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 인물 한 명의 가장 최근 발언·동향 — 이름으로 뉴스를 직접 찾는다. 기간은 두지 않고 찾은 것 가운데 가장 최근 것을 쓴다.
 *
 * 원칙
 *  - 제목에서 그 사람이 주어인 기사만 발언·동향으로 인정한다(속보와 같은 판별). 근거 없는 것은 싣지 않는다.
 *  - 못 찾으면 비워 두고 `searched`로 어디까지 찾았는지 밝힌다. 검색이 실패하면 `state: "failed"`다. 빈 칸을 「없음」으로 읽히게 하지 않는다.
 *  - 한 사람에 검색 여러 건이라 6시간 기억한다. 실패한 결과는 기억하지 않는다.
 *
 * GET /api/leadership-latest?id=trump
 */
const FETCH_TIMEOUT_MS = 20_000;
const CACHE_TTL_MS = 6 * 3_600_000;
const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; headline search, titles and links only)";

type Payload = {
  id: string;
  state: "ok" | "failed";
  statement: PersonRecord | null;
  activity: PersonRecord | null;
  /** 어디까지 찾았는가 — 1차(이름·동사·한국어) / 2차(1년 범위로 확대) */
  searched: 1 | 2;
  fetchedAt: string;
};

const cache = new Map<string, { at: number; payload: Payload }>();

async function fetchHits(plan: Parameters<typeof searchUrl>[0]): Promise<NewsHit[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(searchUrl(plan), { headers: { Accept: "application/rss+xml, application/xml", "User-Agent": USER_AGENT }, signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return parseNewsSearch(await res.text());
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.leadershipLatest);
  if (limited) return limited;

  const id = new URL(request.url).searchParams.get("id") ?? "";
  const leader = LEADERS.find((row) => row.id === id);
  if (!leader || leader.vacant || !leader.nameEn) return NextResponse.json({ error: "unknown_leader" }, { status: 404 });

  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return NextResponse.json(hit.payload, { headers: { "Cache-Control": "public, s-maxage=3600" } });
  }

  let searched: 1 | 2 = 1;
  try {
    const settled = await Promise.allSettled(searchPlans(leader, 1).map(fetchHits));
    // 검색이 전부 실패했을 때만 실패로 본다. 일부만 실패하면 받은 것으로 계속한다
    if (settled.every((row) => row.status === "rejected")) throw (settled[0] as PromiseRejectedResult).reason;
    let hits = mergeHits(settled.flatMap((row) => (row.status === "fulfilled" ? [row.value] : [])));
    let found = latestRecords(hits, leader, 1);
    if (!found.statement[0] || !found.activity[0]) {
      searched = 2;
      const more = await Promise.allSettled(searchPlans(leader, 2).map(fetchHits));
      hits = mergeHits([hits, ...more.flatMap((row) => (row.status === "fulfilled" ? [row.value] : []))]);
      found = latestRecords(hits, leader, 1);
    }
    const payload: Payload = { id, state: "ok", statement: found.statement[0] ?? null, activity: found.activity[0] ?? null, searched, fetchedAt: new Date().toISOString() };
    cache.set(id, { at: Date.now(), payload });
    return NextResponse.json(payload, { headers: { "Cache-Control": "public, s-maxage=3600" } });
  } catch (error) {
    logApiRoute("/api/leadership-latest", "error", "search_failed", { id, message: error instanceof Error ? error.message : "unknown" });
    const payload: Payload = { id, state: "failed", statement: null, activity: null, searched, fetchedAt: new Date().toISOString() };
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  }
}
