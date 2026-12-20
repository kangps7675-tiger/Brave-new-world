import { NextResponse } from "next/server";
import {
  buildLampFeaturedFromPayloads,
  buildWeeklyRecapFeaturedFromPayloads,
} from "@/lib/news/lampNewsPool";
import {
  parseLangParam,
  resolveNewsStream,
} from "@/lib/news/newsStreamService";
import type { ViewPackageId } from "@/lib/viewPackages";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { readLampMemo, writeLampMemo } from "@/lib/news/lampNewsMemo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LAMP_CDN = publicCacheHeaders(CDN_CACHE.lampNews);

/**
 * 등불 사진 뉴스 — 양 패키지 합산 + og:image 보강 + 기사 사진 있는 핫뉴스.
 * `window=prev-week` → 월요일 주간 회고(전주 ISO 주).
 *
 * 예전에는 주 패키지를 `preferLive`로 읽어 요청마다 RSS를 새로 긁고 번역하고
 * 기사 페이지 og:image까지 다시 받았다. 접속할 때마다 상류 수십 곳을 친 셈이다.
 * 이제 news-stream과 같은 사본(메모리 → D1, 크론이 10분마다 데움)을 먼저 읽고,
 * 사본이 아직 없을 때(「모으는 중」)만 끝까지 긁는다. 고른 결과는 인스턴스 메모리와
 * 엣지에 5분 둔다. 등불은 6시간 슬롯 브리핑이라 5분 묵어도 고르는 기사가 거의 같다.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const lang = parseLangParam(url.searchParams.get("lang"));
  const mode = url.searchParams.get("mode") === "economy" ? "economy" : "conflict";
  const window =
    url.searchParams.get("window") === "prev-week" ? "prev-week" : "slot";
  const primary: ViewPackageId = mode === "economy" ? "geo-trader" : "conflict-watch";
  const secondary: ViewPackageId = mode === "economy" ? "conflict-watch" : "geo-trader";
  const memoKey = `${mode}|${lang}|${window}`;

  const memo = readLampMemo(memoKey);
  if (memo) {
    return NextResponse.json(
      { featuredNews: memo.featuredNews, source: memo.source, window },
      { headers: LAMP_CDN },
    );
  }

  try {
    const [cachedMain, alt] = await Promise.all([
      resolveNewsStream({ packages: [primary], lang }),
      resolveNewsStream({ packages: [secondary], lang }),
    ]);
    // 사본이 아직 없으면(콜드 스타트) 예전처럼 끝까지 긁어 등불이 빈손으로 뜨지 않게 한다
    const main =
      cachedMain.source === "warming" || cachedMain.payload.pending
        ? await resolveNewsStream({ packages: [primary], lang, preferLive: true })
        : cachedMain;
    const payloads = [main.payload, alt.payload];
    const featuredNews =
      window === "prev-week"
        ? await buildWeeklyRecapFeaturedFromPayloads(mode, lang, payloads)
        : await buildLampFeaturedFromPayloads(mode, lang, payloads);
    // 빈 결과는 엣지·메모리에 고정하지 않는다 — 다음 요청이 다시 모은다
    if (featuredNews.length === 0) {
      return NextResponse.json(
        { featuredNews, source: main.source, window },
        { headers: NO_STORE_HEADERS },
      );
    }
    writeLampMemo(memoKey, { featuredNews, source: main.source });
    return NextResponse.json(
      { featuredNews, source: main.source, window },
      { headers: LAMP_CDN },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "lamp-news failed";
    return NextResponse.json(
      { featuredNews: [], error: message },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
