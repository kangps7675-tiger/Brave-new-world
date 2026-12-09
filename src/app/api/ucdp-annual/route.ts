import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  aggregateBrdAnnual,
  parseBrdPage,
  ucdpBrdUrl,
  type BrdAnnual,
  type BrdRow,
} from "@/lib/ucdpAnnual";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/ucdp-annual
 *
 * UCDP 전투 관련 사망자(BRD) 연간·10년 집계. 1989년부터.
 * 토큰은 서버 환경변수 UCDP_ACCESS_TOKEN 에서만 읽는다. 없으면 숫자를 만들지
 * 않고 `available:false` 만 돌려준다. 최신 확정판부터 내려가며 시도한다.
 */
const TOKEN_ENV = "UCDP_ACCESS_TOKEN";
const VERSIONS = ["26.1", "25.1", "24.1"];
const PAGE_SIZE = 1000;
const MAX_PAGES = 12;
const CACHE_TTL_MS = 12 * 60 * 60_000;
const ATTRIBUTION = "Uppsala Conflict Data Program (UCDP) · Battle-Related Deaths";

type AnnualResult =
  | { available: false; reason: string; message?: string; fetchedAt: string; attribution: string }
  | ({ available: true; version: string; fetchedAt: string; attribution: string } & BrdAnnual);

async function fetchPage(version: string, token: string, page: number) {
  const res = await fetch(
    ucdpBrdUrl(version, { pagesize: String(PAGE_SIZE), page: String(page) }),
    { headers: { "x-ucdp-access-token": token }, cache: "no-store" },
  );
  if (res.status === 401 || res.status === 403) {
    throw Object.assign(new Error("ucdp_unauthorized"), { code: "unauthorized" });
  }
  if (res.status === 404) throw Object.assign(new Error("ucdp_version_missing"), { code: "version_missing" });
  if (!res.ok) throw Object.assign(new Error(`ucdp_http_${res.status}`), { code: "http" });
  return parseBrdPage(await res.json());
}

async function build(): Promise<AnnualResult> {
  const fetchedAt = new Date().toISOString();
  const token = (process.env[TOKEN_ENV] || "").trim();
  if (!token) return { available: false, reason: "missing_token", fetchedAt, attribution: ATTRIBUTION };

  for (const version of VERSIONS) {
    try {
      const first = await fetchPage(version, token, 1);
      const rows: BrdRow[] = [...first.rows];
      const pages = Math.min(first.totalPages ?? 1, MAX_PAGES);
      for (let page = 2; page <= pages; page += 1) rows.push(...(await fetchPage(version, token, page)).rows);
      if (rows.length === 0) continue;
      return { available: true, version, fetchedAt, attribution: ATTRIBUTION, ...aggregateBrdAnnual(rows) };
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "unauthorized") return { available: false, reason: "unauthorized", fetchedAt, attribution: ATTRIBUTION };
      if (code === "version_missing") continue;
      throw error;
    }
  }
  return { available: false, reason: "no_data", fetchedAt, attribution: ATTRIBUTION };
}

export async function GET() {
  const cacheKey = "ucdp-annual";
  const cached = getCached<AnnualResult>(cacheKey);
  const okHeaders = publicCacheHeaders({ sMaxAge: 3600, swr: 7200 });
  if (cached) {
    return NextResponse.json(cached, { headers: cached.available ? okHeaders : { "Cache-Control": "public, s-maxage=60" } });
  }
  try {
    const result = await build();
    if (result.available) setCached(cacheKey, result, CACHE_TTL_MS);
    return NextResponse.json(result, { headers: result.available ? okHeaders : { "Cache-Control": "public, s-maxage=60" } });
  } catch (error) {
    return NextResponse.json(
      {
        available: false,
        reason: "error",
        message: publicErrorMessage(error, "UCDP 연간 집계 실패"),
        fetchedAt: new Date().toISOString(),
        attribution: ATTRIBUTION,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
