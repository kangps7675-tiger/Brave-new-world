import { desc, gte, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isD1Unavailable } from "@/db";
import { officialDocFeed } from "@/db/schema";
import { isApiStubMode } from "@/lib/apiStubMode";
import { buildCountryBrief, countryChoices, isCountryCode } from "@/lib/countryBrief/build";
import { resolveCountryFromHeaders } from "@/lib/countryBrief/resolveCountry";
import { COUNTRY_CODES } from "@/lib/countryBrief/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { resolveNewsStream, parseLangParam } from "@/lib/news/newsStreamService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/country-brief?country=US&lang=en
 *
 * 지구본의 「내 나라에 닿는 것」 칸이 쓰는 응답. 나라를 주지 않으면 요청 헤더(CF-IPCountry 등)로 고른다.
 * 재료는 이미 돌고 있는 두 곳에서 온다. 속보는 `/api/news-stream`과 같은 수집본, 공식 문서는 `/api/official-docs`와 같은 표다.
 * 고르는 일은 규칙으로만 한다. 모델을 부르지 않으므로 나라를 바꿔도 같은 시간에 답한다.
 */

/** 문서를 훑는 창(일) — 화면과 같은 180일, 여기에 몇 해 전 조약을 더한다 */
const DOC_DAYS = 180;
const DOC_ROWS = 400;
const STANDING_ROWS = 200;
const STANDING_KINDS = ["treaty", "joint-statement"];

type Row = Record<string, unknown>;

function toPolledDoc(row: Row): PolledDoc {
  return {
    id: String(row.id ?? ""),
    issuerId: String(row.issuerId ?? ""),
    kind: String(row.kind ?? ""),
    weight: String(row.weight ?? ""),
    title: String(row.title ?? ""),
    url: String(row.url ?? ""),
    publishedAt: row.publishedAt ? String(row.publishedAt) : null,
    summary: String(row.summary ?? ""),
    tags: String(row.tags ?? ""),
    feed: String(row.feed ?? ""),
    agency: String(row.agency ?? ""),
    titleKo: row.titleKo ? String(row.titleKo) : undefined,
    titleEn: row.titleEn ? String(row.titleEn) : undefined,
    summaryKo: row.summaryKo ? String(row.summaryKo) : undefined,
    summaryEn: row.summaryEn ? String(row.summaryEn) : undefined,
  };
}

/** 공식 문서 표에서 화면이 쓰는 만큼만 읽는다. 실패하면 빈 목록(화면은 「공식 문서 없음」으로 적는다) */
async function readDocs(now: number): Promise<PolledDoc[]> {
  try {
    const db = await getDb();
    const since = new Date(now - DOC_DAYS * 86_400_000).toISOString().slice(0, 10);
    const recent = await db
      .select()
      .from(officialDocFeed)
      .where(gte(officialDocFeed.publishedAt, since))
      .orderBy(desc(officialDocFeed.publishedAt))
      .limit(DOC_ROWS);
    const standing = await db
      .select()
      .from(officialDocFeed)
      .where(inArray(officialDocFeed.kind, STANDING_KINDS))
      .orderBy(desc(officialDocFeed.publishedAt))
      .limit(STANDING_ROWS);
    const seen = new Set(recent.map((r) => String(r.id)));
    return [...recent, ...standing.filter((r) => !seen.has(String(r.id)))].map(toPolledDoc);
  } catch (e) {
    // D1이 없는 환경(Vercel)은 같은 실패가 요청마다 반복된다 — error 로그 대신 조용히 빈 목록
    if (isD1Unavailable(e)) return [];
    console.error("[country-brief] 공식 문서 조회 실패:", e instanceof Error ? e.message : e);
    return [];
  }
}

/** 60초 캐시 — 나라를 빠르게 오갈 때 같은 재료를 다시 만들지 않는다 */
const cache = new Map<string, { at: number; body: unknown }>();
const CACHE_MS = 60_000;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = (url.searchParams.get("country") ?? "").trim().toUpperCase();
  const lang = parseLangParam(url.searchParams.get("lang"));
  const now = Date.now();

  const detected = resolveCountryFromHeaders(request.headers);
  const country = raw === "" || raw === "AUTO" ? detected ?? (lang === "en" ? "US" : "KR") : raw;

  if (!isCountryCode(country)) {
    return NextResponse.json(
      { error: "지원하지 않는 나라입니다.", supported: COUNTRY_CODES, choices: countryChoices(lang) },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  // ?meta=1 — 무거운 재료를 만들지 않고 "이 방문자를 어느 나라로 볼지"만 답한다(패널 첫 진입용)
  if (url.searchParams.get("meta") === "1") {
    return NextResponse.json(
      { country, detected, choices: countryChoices(lang) },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  }

  const key = `${country}:${lang}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_MS) {
    return NextResponse.json(hit.body, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  }

  if (isApiStubMode()) {
    const body = buildCountryBrief(country, { news: [], docs: [], now, lang });
    return NextResponse.json({ ...body, detected, stub: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const [newsResult, docs] = await Promise.all([resolveNewsStream({ lang, preferLive: false }), readDocs(now)]);
  const payload = newsResult.payload;
  const news = [...(payload.verified ?? []), ...(payload.stateMedia ?? [])];

  const body = { ...buildCountryBrief(country, { news, docs, now, lang }), detected, healthyDocs: docs.length };
  cache.set(key, { at: now, body });
  if (cache.size > 40) {
    for (const [k, v] of cache) if (now - v.at > CACHE_MS) cache.delete(k);
  }

  return NextResponse.json(body, {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=180" },
  });
}
