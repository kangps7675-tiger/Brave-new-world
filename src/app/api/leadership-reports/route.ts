import { NextResponse } from "next/server";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { parseCrsDetail, parseCrsList, type ReportRow } from "@/lib/leadership/reportParse";
import { DEEP_REPORT_FEEDS } from "@/lib/deepReport/sources";
import { loadFeedItems } from "@/lib/deepReport/load";
import type { FeedItem } from "@/lib/deepReport/feed";
import { thinkTankRows } from "@/lib/leadership/thinkTankReports";
import { countriesInTitle, isLeadershipReport } from "@/lib/leadership/reportRelevance";
import { CRS_SOURCE, crsDetailUrl, crsListUrl } from "@/lib/leadership/reportSources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 요청 하나를 최대 1분 기다리고, 목록 쪽과 후보별 상세를 이어 받으므로 함수 제한도 넉넉히 둔다 */
export const maxDuration = 300;

/**
 * 미 의회조사국(CRS) 보고서 수집 — 인물 조직도의 「동향 보고서」 근거.
 *
 * 원칙
 *  - 속도보다 정확도. CRS 공식 API만 쓴다. 연구기관 논평·블로그는 쓰지 않는다.
 *  - 제목에 추적하는 나라가 있는 보고서만 후보로 삼고, 상세 응답의 요약·주제로 인사·조직 동향인지 가린다.
 *    요약·주제는 판별에만 쓰고 응답에 싣지 않는다. 화면에는 제목·날짜·원문 링크만 간다.
 *  - 열쇠(CONGRESS_API_KEY)가 없거나 못 받으면 「받지 못했다」로 밝힌다. 빈 배열을 「보고서 없음」으로 읽히게 하지 않는다.
 *  - CRS 보고서는 천천히 갱신되므로 최근 1년 안에 갱신된 것을 보고 6시간 기억한다.
 */

/** 의회도서관 API는 한 쪽에 10초를 넘기는 일이 있어(서울 리전에서 미국 서버로 가는 요청) 넉넉히 둔다 */
const FETCH_TIMEOUT_MS = 60_000;
const CACHE_TTL_MS = 6 * 3_600_000;
const WINDOW_DAYS = 365;
const PAGE = 100;
const MAX_PAGES = 12;
/** 목록 쪽을 이만큼씩 한꺼번에 부른다(offset 방식이라 서로 기다릴 필요가 없다) */
const PAGE_BATCH = 4;
const MAX_CANDIDATES = 120;
const DETAIL_CONCURRENCY = 5;
const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; CRS report index, titles and links only)";

type SourceStatus = { id: string; ok: boolean; count: number; error?: string };
const THINK_TANK_SOURCE_ID = "think-tank";
const THINK_TANK_TTL_MS = 30 * 60_000;
type Payload = { reports: ReportRow[]; sources: SourceStatus[]; fetchedAt: string };

let cache: { at: number; rows: ReportRow[]; status: SourceStatus } | null = null;
let thinkTankCache: { at: number; rows: ReportRow[]; status: SourceStatus } | null = null;
/** 보고서 번호+갱신일마다 판별 결과를 기억한다. 같은 보고서의 상세를 다시 부르지 않는다 */
const verdicts = new Map<string, boolean>();

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": USER_AGENT }, signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return JSON.parse(await res.text());
  } finally {
    clearTimeout(timer);
  }
}

function withKey(url: string, key: string): string {
  const next = new URL(url);
  next.searchParams.set("api_key", key);
  return next.toString();
}

async function judge(row: ReportRow, key: string): Promise<boolean> {
  const memo = `${row.id}@${row.at}`;
  const known = verdicts.get(memo);
  if (known != null) return known;
  const reportId = row.id.replace(/^crs-/, "");
  const detail = parseCrsDetail(await fetchJson(withKey(crsDetailUrl(reportId), key)));
  const verdict = isLeadershipReport(row.title, `${detail.summary} ${detail.topics.join(" ")}`);
  verdicts.set(memo, verdict);
  return verdict;
}

async function loadCrs(sinceIso: string): Promise<{ rows: ReportRow[]; status: SourceStatus }> {
  const key = process.env.CONGRESS_API_KEY?.trim();
  if (!key) return { rows: [], status: { id: CRS_SOURCE.id, ok: false, count: 0, error: "no_api_key" } };
  // 어느 단계에서 멈췄는지 로그에 남긴다(열쇠·주소는 남기지 않는다)
  let stage = "list";
  try {
    const all: ReportRow[] = [];
    for (let first = 0; first < MAX_PAGES; first += PAGE_BATCH) {
      const pages = Array.from({ length: Math.min(PAGE_BATCH, MAX_PAGES - first) }, (_, i) => first + i);
      stage = `list_page_${first}`;
      const batches = await Promise.all(
        pages.map(async (page) => parseCrsList(await fetchJson(withKey(crsListUrl(sinceIso, PAGE, page * PAGE), key)), CRS_SOURCE)),
      );
      let done = false;
      for (const rows of batches) {
        all.push(...rows);
        if (rows.length < PAGE) done = true;
      }
      if (done) break;
    }
    stage = "detail";
    // 쪽을 한꺼번에 불렀으니 같은 보고서가 겹쳐 들어와도 한 번만 센다
    const unique = [...new Map(all.map((row) => [row.id, row])).values()];
    const candidates = unique
      .filter((row) => countriesInTitle(row.title).length > 0)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, MAX_CANDIDATES);

    const kept: ReportRow[] = [];
    for (let i = 0; i < candidates.length; i += DETAIL_CONCURRENCY) {
      const chunk = candidates.slice(i, i + DETAIL_CONCURRENCY);
      const verdicts = await Promise.allSettled(chunk.map((row) => judge(row, key)));
      verdicts.forEach((verdict, index) => {
        if (verdict.status === "fulfilled" && verdict.value) kept.push(chunk[index]!);
      });
    }
    return { rows: kept, status: { id: CRS_SOURCE.id, ok: true, count: kept.length } };
  } catch (error) {
    // 열쇠가 들어간 주소는 로그에 남기지 않는다. 오류 이름만 적는다
    const message = error instanceof Error ? error.message : "unknown";
    logApiRoute("/api/leadership-reports", "error", "crs_failed", { message, stage });
    return { rows: [], status: { id: CRS_SOURCE.id, ok: false, count: 0, error: message } };
  }
}

/** 연구기관 피드 전체에서 나라·인사 동향 글을 모은다. 피드 몇 곳이 막혀도 나머지로 계속하고, 전부 막혔을 때만 못 받았다고 밝힌다 */
async function loadThinkTanks(): Promise<{ rows: ReportRow[]; status: SourceStatus }> {
  if (thinkTankCache && Date.now() - thinkTankCache.at < THINK_TANK_TTL_MS) return thinkTankCache;
  const settled = await Promise.allSettled(DEEP_REPORT_FEEDS.map((feed) => loadFeedItems(feed)));
  const okCount = settled.filter((row) => row.status === "fulfilled").length;
  if (okCount === 0) {
    logApiRoute("/api/leadership-reports", "error", "think_tank_failed", { feeds: settled.length });
    return { rows: [], status: { id: THINK_TANK_SOURCE_ID, ok: false, count: 0, error: "all_feeds_failed" } };
  }
  const items: FeedItem[] = settled.flatMap((row) => (row.status === "fulfilled" ? row.value : []));
  const rows = thinkTankRows(items);
  const next = { at: Date.now(), rows, status: { id: THINK_TANK_SOURCE_ID, ok: true, count: rows.length } };
  thinkTankCache = next;
  return next;
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.leadershipReports);
  if (limited) return limited;

  const now = Date.now();
  const sinceIso = new Date(now - WINDOW_DAYS * 86_400_000).toISOString();
  // CRS와 연구기관을 나란히 받는다. 한쪽이 막혀도 다른 쪽은 보여 주고, 막힌 쪽은 sources에 밝힌다
  const [crs, thinkTank] = await Promise.all([
    cache && now - cache.at < CACHE_TTL_MS ? Promise.resolve({ rows: cache.rows, status: cache.status }) : loadCrs(sinceIso),
    loadThinkTanks(),
  ]);
  // 못 받은 CRS 결과는 기억하지 않는다. 다음 요청이 바로 다시 시도한다
  if (crs.status.ok && !(cache && now - cache.at < CACHE_TTL_MS)) cache = { at: now, rows: crs.rows, status: crs.status };
  const reports = [...crs.rows, ...thinkTank.rows].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const payload: Payload = { reports, sources: [crs.status, thinkTank.status], fetchedAt: new Date(now).toISOString() };
  const anyOk = crs.status.ok || thinkTank.status.ok;
  return NextResponse.json(payload, { headers: { "Cache-Control": anyOk ? "public, s-maxage=1800" : "no-store" } });
}
