import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CDN_CACHE, cdnOnlyCacheHeaders } from "@/lib/httpCacheHeaders";

/**
 * 누구에게나 같은 응답을 주는 읽기 경로는 엣지(Vercel CDN)에 잠깐 둔다.
 * 사용자 수만큼 함수가 돌고 상류를 치던 자리를 지킨다. 「모으는 중」·실패는 엣지에 두지 않는다.
 */

const root = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("edge cache for shared reads", () => {
  it("keeps the CDN-only header short for breaking-news feeds", () => {
    expect(CDN_CACHE.newsStream.sMaxAge).toBeLessThanOrEqual(20);
    expect(cdnOnlyCacheHeaders(CDN_CACHE.newsStream)).toEqual({
      "Vercel-CDN-Cache-Control": "public, max-age=20, stale-while-revalidate=20",
    });
  });

  it("news-stream and market-macro-news add the edge header only when not warming", () => {
    const news = read("app/api/news-stream/route.ts");
    expect(news).toMatch(/warming \? \{\} : cdnOnlyCacheHeaders\(CDN_CACHE\.newsStream\)/);
    const macro = read("app/api/market-macro-news/route.ts");
    expect(macro).toMatch(/pending \? \{\} : cdnOnlyCacheHeaders\(CDN_CACHE\.newsStream\)/);
  });

  it("lamp-news no longer forces a live rebuild on every request", () => {
    const lamp = read("app/api/lamp-news/route.ts");
    expect(lamp).not.toMatch(/resolveNewsStream\(\{ packages: \[primary\], lang, preferLive: true \}\),\n\s+resolveNewsStream/);
    expect(lamp).toMatch(/CDN_CACHE\.lampNews/);
  });

  it("telegram status, video news and missile reports are edge-cached", () => {
    expect(read("app/api/telegram-alerts/status/route.ts")).toMatch(/CDN_CACHE\.telegramStatus/);
    expect(read("app/api/video-news/route.ts")).toMatch(/CDN_CACHE\.videoNews/);
    expect(read("app/api/missile-reports/route.ts")).toMatch(/CDN_CACHE\.missileReports/);
  });

  it("liveuamap 피드와 판정 적중 기록표도 누구에게나 같은 응답 — 엣지에 잠깐 둔다", () => {
    expect(CDN_CACHE.liveuamap.sMaxAge).toBeLessThanOrEqual(15);
    expect(CDN_CACHE.trackRecord.sMaxAge).toBeGreaterThanOrEqual(30);
    const liveua = read("app/api/liveuamap/route.ts");
    expect(liveua).toMatch(/publicCacheHeaders\(CDN_CACHE\.liveuamap\)/);
    // 실패·빈 응답은 엣지에 고정하지 않는다
    expect(liveua).toMatch(/status === "ok" \? publicCacheHeaders\(CDN_CACHE\.liveuamap\) : NO_STORE_HEADERS/);
    const track = read("app/api/polymarket/track-record/route.ts");
    expect(track).toMatch(/publicCacheHeaders\(CDN_CACHE\.trackRecord\)/);
    expect(track).toMatch(/payload\.ok === true/);
  });
});
