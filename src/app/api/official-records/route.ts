import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  filterOfficialRecords,
  loadOfficialRecords,
  type OfficialRecordsPayload,
} from "@/lib/officialRecords";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/official-records?tier=1&q=iran
 *
 * 연방관보·OFAC·미 국방부가 최근에 낸 1차 공식 원문 목록(요약·원문 발췌·원문 주소).
 * 3등급(단순 내부 행정 공고)은 빼고 싣는다. 12분 메모리 캐시 + CDN 캐시.
 * 출처 하나가 실패하면 그 출처만 `sources[].ok=false`로 남기고 나머지를 돌려준다.
 * 모두 실패하면 빈 목록과 `ok:false`를 주되, 빈 응답을 CDN에 오래 붙이지 않는다.
 */

const CACHE_KEY = "official-records:v1";
const CACHE_TTL_MS = 12 * 60_000;
const FAILED_TTL_MS = 60_000;
const CDN_CACHE = { sMaxAge: 720, swr: 1440 };

async function readAll(): Promise<OfficialRecordsPayload> {
  const hit = getCached<OfficialRecordsPayload>(CACHE_KEY);
  if (hit) return hit;
  const data = await loadOfficialRecords();
  setCached(CACHE_KEY, data, data.ok ? CACHE_TTL_MS : FAILED_TTL_MS);
  return data;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tierRaw = url.searchParams.get("tier");
  const q = url.searchParams.get("q");

  try {
    const data = await readAll();
    const records = filterOfficialRecords(data.records, { tier: tierRaw, q });
    const headers = data.ok ? publicCacheHeaders(CDN_CACHE) : NO_STORE_HEADERS;
    return NextResponse.json(
      {
        ok: data.ok,
        fetchedAt: data.fetchedAt,
        records,
        sources: data.sources,
        total: data.records.length,
      },
      { headers },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "공식 원문 목록을 만들지 못했습니다";
    return NextResponse.json(
      {
        ok: false,
        fetchedAt: new Date().toISOString(),
        records: [],
        sources: [],
        total: 0,
        error: message,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
