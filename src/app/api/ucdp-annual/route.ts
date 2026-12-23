import { NextResponse } from "next/server";
import { publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { aggregateGedAnnual, type GedHistory } from "@/lib/ucdpAnnual";
import history from "@/data/ucdp-ged-history.json";

export const runtime = "nodejs";

/**
 * GET /api/ucdp-annual
 *
 * UCDP GED 확정판 전체(1989~)를 달마다 줄여 둔 파일(`npm run data:ucdp-history`)에서
 * 연·10년 합계를 낸다. 월 단위 화면과 같은 자료·같은 계산이다.
 * 파일이 비어 있으면 숫자를 만들지 않고 `available:false` 만 돌려준다.
 */
const ATTRIBUTION = "Uppsala Conflict Data Program (UCDP) · GED";

export async function GET() {
  const file = history as GedHistory;
  const annual = aggregateGedAnnual(file);
  if (annual.years.length === 0) {
    return NextResponse.json(
      { available: false, reason: "no_history_file", attribution: ATTRIBUTION },
      { headers: { "Cache-Control": "public, s-maxage=60" } },
    );
  }
  return NextResponse.json(
    {
      available: true,
      version: file.version,
      generatedAt: file.generatedAt,
      attribution: ATTRIBUTION,
      ...annual,
    },
    { headers: publicCacheHeaders({ sMaxAge: 3600, swr: 7200 }) },
  );
}
