import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  aggregateGedMonthly,
  gedVersionForMonth,
  latestPublishedMonth,
  monthEnd,
  monthRange,
  monthStart,
  parseGedPage,
  ucdpGedUrl,
  type GedEvent,
  type MonthStat,
} from "@/lib/ucdpMonthly";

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
 * UCDP 후보판(GED Candidate)의 월간 배포는 **그 달 사건만** 담는다
 * (코드북: "the monthly releases include all events with a date_start or a
 * date_end within the exported month"). 그래서 12개월 추세를 만들려면 달마다
 * 그 달 버전을 따로 불러야 한다. 2025년 12월까지는 확정판(26.1)이 닫혀 있고,
 * 그 뒤는 후보판 `YY.0.M` 이 그 달을 담는다.
 */
const TOKEN_ENV = "UCDP_ACCESS_TOKEN";
const PAGE_SIZE = 1000;
const MAX_PAGES_PER_MONTH = 12;
const PARALLEL_MONTHS = 3;
const CACHE_TTL_MS = 6 * 60 * 60_000;

type MonthFetch = {
  events: GedEvent[];
  partial: boolean;
  dataset: string;
  version: string;
};

type MonthlyResult = {
  available: boolean;
  reason?: string;
  source?: { dataset: string; versions: string[]; from: string; to: string };
  months?: MonthStat[];
  peakMonth?: MonthStat | null;
  totals?: { events: number; deaths: number };
  latestMonth?: string | null;
  topCountries?: unknown;
  countriesByMonth?: unknown;
  partial?: boolean;
  failedMonths?: string[];
  eventCount?: number;
  fetchedAt: string;
  attribution: string;
};

async function fetchPage(
  version: string,
  token: string,
  params: Record<string, string>,
  page: number,
): Promise<Record<string, unknown>> {
  const url = ucdpGedUrl(version, {
    ...params,
    pagesize: String(PAGE_SIZE),
    page: String(page),
  });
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
  return (await res.json()) as Record<string, unknown>;
}

async function fetchMonth(version: string, token: string, month: string): Promise<MonthFetch> {
  const params = { StartDate: monthStart(month), EndDate: monthEnd(month) };
  const first = await fetchPage(version, token, params, 1);
  const head = parseGedPage(first);
  const events: GedEvent[] = [...head.events];
  const totalPages = head.totalPages ?? 1;
  const pages = Math.min(totalPages, MAX_PAGES_PER_MONTH);
  let partial = totalPages > MAX_PAGES_PER_MONTH;

  for (let page = 2; page <= pages; page += 1) {
    try {
      events.push(...parseGedPage(await fetchPage(version, token, params, page)).events);
    } catch (error) {
      if ((error as { code?: string }).code === "unauthorized") throw error;
      partial = true;
    }
  }
  return { events, partial, dataset: "", version };
}

async function buildResult(months: number): Promise<MonthlyResult> {
  const token = (process.env[TOKEN_ENV] || "").trim();
  const attribution = "Uppsala Conflict Data Program (UCDP) · GED";
  if (!token) {
    return {
      available: false,
      reason: "missing_token",
      fetchedAt: new Date().toISOString(),
      attribution,
    };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const endMonth = latestPublishedMonth(todayIso);
  const range = monthRange(endMonth, months);

  const results = new Map<string, MonthFetch>();
  const failedMonths: string[] = [];
  let unauthorized = false;

  for (let i = 0; i < range.length; i += PARALLEL_MONTHS) {
    const batch = range.slice(i, i + PARALLEL_MONTHS);
    const settled = await Promise.all(
      batch.map(async (month) => {
        const { version, dataset } = gedVersionForMonth(month);
        try {
          const got = await fetchMonth(version, token, month);
          return { month, ok: true as const, ...got, dataset };
        } catch (error) {
          return {
            month,
            ok: false as const,
            code: (error as { code?: string }).code ?? "http",
          };
        }
      }),
    );
    for (const item of settled) {
      if (item.ok) {
        results.set(item.month, {
          events: item.events,
          partial: item.partial,
          dataset: item.dataset,
          version: item.version,
        });
      } else {
        failedMonths.push(item.month);
        if (item.code === "unauthorized") unauthorized = true;
      }
    }
    if (unauthorized) break;
  }

  if (unauthorized) {
    return {
      available: false,
      reason: "unauthorized",
      fetchedAt: new Date().toISOString(),
      attribution,
    };
  }
  if (results.size === 0) {
    return {
      available: false,
      reason: "error",
      failedMonths,
      fetchedAt: new Date().toISOString(),
      attribution,
    };
  }

  const events = [...results.values()].flatMap((r) => r.events);
  const coveredMonths = new Set(results.keys());
  const monthly = aggregateGedMonthly({ events, months: range, coveredMonths, topN: 6 });
  const versions = [...new Set([...results.values()].map((r) => `${r.dataset} ${r.version}`))];

  return {
    available: true,
    source: {
      dataset: "UCDP GED",
      versions,
      from: range[0],
      to: range[range.length - 1],
    },
    months: monthly.months,
    peakMonth: monthly.peakMonth,
    totals: monthly.totals,
    latestMonth: monthly.latestMonth,
    topCountries: monthly.topCountries,
    countriesByMonth: monthly.countriesByMonth,
    partial: [...results.values()].some((r) => r.partial),
    failedMonths,
    eventCount: monthly.eventCount,
    fetchedAt: new Date().toISOString(),
    attribution,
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
    return NextResponse.json(cached, {
      headers: cached.available
        ? publicCacheHeaders({ sMaxAge: 3600, swr: 7200 })
        : { "Cache-Control": "public, s-maxage=60" },
    });
  }

  try {
    const result = await buildResult(months);
    if (result.available) setCached(cacheKey, result, CACHE_TTL_MS);
    return NextResponse.json(result, {
      headers: result.available
        ? publicCacheHeaders({ sMaxAge: 3600, swr: 7200 })
        : { "Cache-Control": "public, s-maxage=60" },
    });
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
