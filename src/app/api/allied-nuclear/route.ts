import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  ALLIED_NUCLEAR_CAVEAT,
  ALLIED_NUCLEAR_COUNTRIES,
  ALLIED_NUCLEAR_SOURCES,
  ALLIED_NUCLEAR_TITLE,
  ALLIED_NUCLEAR_VERIFIED_AT,
  alliedNuclearItemCount,
  type AlliedNuclearCountryId,
} from "@/lib/alliedNuclear";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });
const COUNTRY_IDS: ReadonlySet<string> = new Set(ALLIED_NUCLEAR_COUNTRIES.map((country) => country.id));

/** 검증된 정적 데이터를 그대로 돌려준다 — 외부 API 호출·유료 크레딧 없음 */
function getAlliedNuclearPayload(countryId?: string | null) {
  const countries =
    countryId && COUNTRY_IDS.has(countryId)
      ? ALLIED_NUCLEAR_COUNTRIES.filter((country) => country.id === (countryId as AlliedNuclearCountryId))
      : ALLIED_NUCLEAR_COUNTRIES;
  const urls = new Set<string>();
  for (const country of countries) {
    for (const item of country.items) for (const source of item.sources) urls.add(source.url);
  }
  return {
    ok: true as const,
    kind: "allied-nuclear-threshold" as const,
    verifiedAt: ALLIED_NUCLEAR_VERIFIED_AT,
    title: ALLIED_NUCLEAR_TITLE,
    caveat: ALLIED_NUCLEAR_CAVEAT,
    counts: {
      countries: countries.length,
      items: countries.reduce((n, country) => n + country.items.length, 0) || (countryId ? 0 : alliedNuclearItemCount()),
      sources: countryId ? urls.size : ALLIED_NUCLEAR_SOURCES.length,
    },
    countries,
    sources: ALLIED_NUCLEAR_SOURCES,
  };
}

/**
 * GET /api/allied-nuclear
 *
 * 미 동맹국 핵 임계·핵확산 도미노 감시 데이터. 한국·일본·폴란드·독일/EU·사우디·대만의
 * 정책 논의·시그널·임계점 항목과 2026-12-20에 직접 확인한 원문 링크를 싣는다.
 * "추구 확정" 단정이 아니라 논의·징후 단계이며, 직접 인과는 미확인이다.
 * `?country=kr`처럼 나라 하나만 받을 수 있다.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.alliedNuclear);
  if (limited) return limited;
  const { searchParams } = new URL(request.url);
  const country = searchParams.get("country");
  const payload = getAlliedNuclearPayload(country);
  return NextResponse.json(payload, { headers: PUBLIC_HEADERS });
}
