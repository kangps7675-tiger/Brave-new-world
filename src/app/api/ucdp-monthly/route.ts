import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  UCDP_CANDIDATE_VERSION,
  aggregateGedMonthly,
  monthRange,
  parseGedPage,
  previousMonth,
  ucdpGedUrl,
  type GedEvent,
} from "@/lib/ucdpMonthly";
import { UCDP_DATASET_VERSION } from "@/lib/ucdp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/ucdp-monthly?months=12
 *
 * UCDP GED(실제 확인된 교전 사건·사망자) 월간 집계.
 * 토큰은 서버 환경변수 UCDP_ACCESS_TOKEN 에서만 읽고, 요청 헤더
 * `x-ucdp-access-token` 으로 보낸다. 토큰이 없으면 숫자를 만들지 않고
 * `available:false` 만 돌려준다(화면이 안내 문구를 띄운다).
 *
 * 최근 몇 달은 아직 확정 전이라 GED 확정판(26.1)에 없고 후보판(GED Candidate)에만
 * 있다. 그래서 후보판을 먼저 읽고, 없으면 확정판으로 내려간다.
 */
const TOKEN_ENV = "UCDP_ACCESS_TOKEN";
const PAGE_SIZE = 1000;
const MAX_PAGES = 45;
const PARALLEL_PAGES = 4;
const CACHE_TTL_MS = 6 * 60 * 60_000;

type MonthlyResult = {
  available: boolean;
  reason?: string;
  source?: {
    dataset: string;
    version: string;
    from: string;
    to: string;
  };
  months?: unknown;
  peakMonth?: unknown;
  totals?: { events: number; deaths: number };
  latestMonth?: string | null;
  topCountries?: unknown;
  partial?: boolean;
  eventCount?: number;
  fetchedAt: string;
  attribution: string;
};

function endOfMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

async function fetchPage(
  version: string,
  token: string,
  params: Record<string, string>,
  page: number,
): Promise<Record<string, unknown>> {
  const url = ucdpGedUrl(version, { ...params, pagesize: String(PAGE_SIZE), page: String(page) });
  const res = await fetch(url, {
    headers: { "x-ucdp-access-token": token, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 401 || res.status === 403) {
    throw Object.assign(new Error("ucdp_unauthorized"), { code: "unauthorized" });
  }
  if (res.status === 404) {
    throw Object.assign(new Error("ucdp_version_missing"), { code: "version_missing" });
  }
  if (!res.ok) {
    throw Object.assign(new Error(`ucdp_http_${res.status}`), { code: "http" });
  }
  const json = (await res.json()) as Record<string, unknown>;
  return json;
}

async function collect(
  version: string,
  token: string,
  from: string,
  to: string,
): Promise<{ events: GedEvent[]; partial: boolean }> {
  const params = { StartDate: from, EndDate: to };
  const first = await fetchPage(version, token, params, 1);
  const head = parseGedPage(first);
  const events: GedEvent[] = [...head.events];
  const totalPages = head.totalPages ?? 1;
  const pages = Math.min(totalPages, MAX_PAGES);
  let partial = totalPages > MAX_PAGES;

  for (let start = 2; start <= pages; start += PARALLEL_PAGES) {
    const batch: number[] = [];
    for (let p = start; p < start + PARALLEL_PAGES && p <= pages; p += 1) batch.push(p);
    const results = await Promise.all(
      batch.map(async (page) => {
        try {
          return parseGedPage(await fetchPage(version, token, params, page));
        } catch (error) {
          const code = (error as { code?: string }).code;
          if (code === "unauthorized" || code === "version_missing") throw error;
          return null;
        }
      }),
    );
    for (const page of results) {
      if (!page) {
        partial = true;
        continue;
      }
      events.push(...page.events);
    }
  }
  return { events, partial };
}

async function buildResult(months: number): Promise<MonthlyResult> {
  const token = (process.env[TOKEN_ENV] || "").trim();
  if (!token) {
    return {
      available: false,
      reason: "missing_token",
      fetchedAt: new Date().toISOString(),
      attribution: "Uppsala Conflict Data Program (UCDP)",
    };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const endMonth = previousMonth(todayIso);
  const range = monthRange(endMonth, months);
  const from = `${range[0]}-01`;
  const to = endOfMonth(endMonth);
  const candidate = (process.env.UCDP_GED_VERSION || UCDP_CANDIDATE_VERSION).trim();

  let version = candidate;
  let dataset = "UCDP GED Candidate";
  let collected: { events: GedEvent[]; partial: boolean };
  try {
    collected = await collect(version, token, from, to);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "unauthorized") {
      return {
        available: false,
        reason: "unauthorized",
        fetchedAt: new Date().toISOString(),
        attribution: "Uppsala Conflict Data Program (UCDP)",
      };
    }
    // 후보판 이름이 바뀌었거나 아직 없으면 확정판으로 내려간다
    version = UCDP_DATASET_VERSION;
    dataset = "UCDP GED";
    collected = await collect(version, token, from, to);
  }

  const monthly = aggregateGedMonthly({
    events: collected.events,
    months,
    endMonth,
    topN: 6,
  });

  return {
    available: true,
    source: { dataset, version, from, to },
    months: monthly.months,
    peakMonth: monthly.peakMonth,
    totals: monthly.totals,
    latestMonth: monthly.latestMonth,
    topCountries: monthly.topCountries,
    partial: collected.partial,
    eventCount: monthly.eventCount,
    fetchedAt: new Date().toISOString(),
    attribution: "Uppsala Conflict Data Program (UCDP) · GED",
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const monthsParam = Number(searchParams.get("months"));
  const months = Number.isFinite(monthsParam)
    ? Math.min(24, Math.max(6, Math.round(monthsParam)))
    : 12;

  const cacheKey = `ucdp-monthly:${months}`;
  const cached = getCached<MonthlyResult>(cacheKey);
  if (cached) {
    const headers = cached.available
      ? publicCacheHeaders({ sMaxAge: 3600, swr: 7200 })
      : { "Cache-Control": "public, s-maxage=60" };
    return NextResponse.json(cached, { headers });
  }

  try {
    const result = await buildResult(months);
    if (result.available) setCached(cacheKey, result, CACHE_TTL_MS);
    const headers = result.available
      ? publicCacheHeaders({ sMaxAge: 3600, swr: 7200 })
      : { "Cache-Control": "public, s-maxage=60" };
    return NextResponse.json(result, { headers });
  } catch (error) {
    return NextResponse.json(
      {
        available: false,
        reason: "error",
        message: publicErrorMessage(error, "UCDP 집계 실패"),
        fetchedAt: new Date().toISOString(),
        attribution: "Uppsala Conflict Data Program (UCDP)",
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
