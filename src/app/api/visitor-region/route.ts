import { NextResponse } from "next/server";
import { isPolymarketBlockedCountry, visitorCountryFromHeaders } from "@/lib/polymarket/regionGate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/visitor-region
 *
 * 예측 시장 칸을 이 방문자에게 보여 줄지만 답한다. IP는 저장하지 않고 나라 두 글자만 읽는다.
 * 응답은 방문자마다 다르므로 공유 캐시에 두지 않는다.
 */
export function GET(req: Request) {
  const country = visitorCountryFromHeaders(req.headers);
  return NextResponse.json(
    { predictionMarket: !isPolymarketBlockedCountry(country) },
    { headers: { "Cache-Control": "private, no-store", Vary: "cf-ipcountry, x-vercel-ip-country" } },
  );
}
