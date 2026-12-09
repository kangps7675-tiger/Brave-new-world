import { NextResponse } from "next/server";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { parseCrsList, parseRss, type ReportRow } from "@/lib/leadership/reportParse";
import { isLeadershipReport } from "@/lib/leadership/reportRelevance";
import { crsListUrl, REPORT_SOURCES, type ReportSource } from "@/lib/leadership/reportSources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 연구기관 보고서 수집 — 인물 조직도의 「동향 보고서」 근거.
 *
 * 원칙
 *  - 제목·날짜·원문 주소만 받는다. 본문은 가져오지도 싣지도 않는다.
 *  - 최근 30일, 제목에 인사·지휘부·권력 구도 낱말이 있는 것만 남긴다.
 *  - 곳마다 따로 성공·실패를 적는다. 한 곳이 막혀도 나머지는 보여 주고,
 *    열쇠가 없어 못 받은 곳(CRS)은 「열쇠 없음」으로 밝힌다. 빈 배열을 「보고서 없음」으로 읽히게 하지 않는다.
 */

const FETCH_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 30 * 60_000;
const WINDOW_DAYS = 30;
const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; leadership report index, titles and links only)";

type SourceStatus = { id: string; ok: boolean; count: number; error?: string };
type Payload = { reports: ReportRow[]; sources: SourceStatus[]; fetchedAt: string };

let cache: { at: number; payload: Payload } | null = null;

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/rss+xml, application/xml, application/json, */*", "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function loadSource(source: ReportSource, sinceIso: string): Promise<{ rows: ReportRow[]; status: SourceStatus }> {
  try {
    if (source.kind === "rss") {
      const rows = parseRss(await fetchText(source.url), source);
      return { rows, status: { id: source.id, ok: true, count: rows.length } };
    }
    const key = process.env.CONGRESS_API_KEY?.trim();
    if (!key) return { rows: [], status: { id: source.id, ok: false, count: 0, error: "no_api_key" } };
    const url = new URL(crsListUrl(sinceIso));
    url.searchParams.set("api_key", key);
    const rows = parseCrsList(JSON.parse(await fetchText(url.toString())), source);
    return { rows, status: { id: source.id, ok: true, count: rows.length } };
  } catch (error) {
    // 열쇠가 들어간 주소는 로그에 남기지 않는다. 오류 이름만 적는다
    logApiRoute("/api/leadership-reports", "error", "source_failed", {
      source: source.id,
      message: error instanceof Error ? error.message : "unknown",
    });
    return { rows: [], status: { id: source.id, ok: false, count: 0, error: error instanceof Error ? error.message : "unknown" } };
  }
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.leadershipReports);
  if (limited) return limited;

  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return NextResponse.json(cache.payload, { headers: { "Cache-Control": "public, s-maxage=900" } });
  }

  const now = Date.now();
  const sinceIso = new Date(now - WINDOW_DAYS * 86_400_000).toISOString();
  const loaded = await Promise.all(REPORT_SOURCES.map((source) => loadSource(source, sinceIso)));

  // 같은 기관의 피드가 둘(보고서·논평)일 수 있어 기관 단위로 성공·건수를 합친다
  const byId = new Map<string, SourceStatus>();
  for (const { status } of loaded) {
    const prev = byId.get(status.id);
    byId.set(status.id, prev ? { id: status.id, ok: prev.ok || status.ok, count: prev.count + status.count, error: prev.ok || status.ok ? undefined : status.error } : status);
  }

  const since = Date.parse(sinceIso);
  const seen = new Set<string>();
  const reports = loaded
    .flatMap(({ rows }) => rows)
    .filter((row) => Date.parse(row.at) >= since && isLeadershipReport(row.title))
    .filter((row) => (seen.has(row.url) ? false : (seen.add(row.url), true)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 120);

  const payload: Payload = { reports, sources: [...byId.values()], fetchedAt: new Date(now).toISOString() };
  // 모든 곳이 실패한 결과는 기억하지 않는다. 다음 요청이 바로 다시 시도한다
  if (payload.sources.some((row) => row.ok)) cache = { at: now, payload };
  return NextResponse.json(payload, { headers: { "Cache-Control": "public, s-maxage=900" } });
}
