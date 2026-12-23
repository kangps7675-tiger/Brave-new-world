import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { flattenNewsStreamPayload } from "@/lib/macroNews";
import {
  MARKET_MACRO_LIMIT,
  selectMarketMacroNews,
  selectUrgentMarketMacroFlashes,
} from "@/lib/news/marketMacroNews";
import { parseLangParam, resolveNewsStream } from "@/lib/news/newsStreamService";
import { NextResponse } from "next/server";
import { CDN_CACHE, cdnOnlyCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * 하단 뉴스탭 「시장·거시 뉴스」 · 속보수신함 급보 — 무료 RSS 재사용.
 *
 * 새 유료 API 없이 이미 돌고 있는 두 뉴스 페이로드를 합쳐 읽는다.
 *  - `geo-trader`  : 중앙은행·금리·국채·원자재·반도체·무역·국부펀드 (경제 피드)
 *  - `frontline-live` : 방산 대형 계약·조선·원전·전략 인프라 capex (기본 인텔 피드)
 *
 * `resolveNewsStream`이 메모리 → D1 사본 → 백그라운드 빌드 순으로 돌려주므로
 * 화면은 「모으는 중」(pending)이면 몇 초 뒤 다시 묻는다. 판별은 순수 함수
 * `selectMarketMacroNews` / `selectUrgentMarketMacroFlashes`가 맡는다.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const lang = parseLangParam(url.searchParams.get("lang"));

    const [econ, defense] = await Promise.all([
      resolveNewsStream({ packages: ["geo-trader"], lang }),
      resolveNewsStream({ packages: ["frontline-live"], lang }),
    ]);

    const pool = [
      ...flattenNewsStreamPayload(econ.payload),
      ...flattenNewsStreamPayload(defense.payload),
    ];
    const items = selectMarketMacroNews(pool, { limit: MARKET_MACRO_LIMIT });
    const urgent = selectUrgentMarketMacroFlashes(items);
    // 아직 아무것도 못 모았고 두 빌드 중 하나가 아직 도는 중이면 화면은 뼈대를 세운다
    const pending =
      items.length === 0 && Boolean(econ.payload.pending || defense.payload.pending);

    const headers: Record<string, string> = {
      "Cache-Control": pending
        ? "no-store"
        : "public, max-age=60, stale-while-revalidate=120",
      // 급보(urgent)가 실리는 응답이라 엣지는 news-stream과 같은 20초만 든다
      ...(pending ? {} : cdnOnlyCacheHeaders(CDN_CACHE.newsStream)),
    };
    if (pending) headers["X-News-Pending"] = "1";

    return NextResponse.json(
      {
        fetchedAt: new Date().toISOString(),
        pending,
        items,
        urgent,
      },
      { headers },
    );
  } catch (error) {
    const message = publicErrorMessage(error, "시장·거시 뉴스 로드 실패");
    return NextResponse.json(
      {
        fetchedAt: new Date().toISOString(),
        pending: false,
        items: [],
        urgent: [],
        error: message,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
}
