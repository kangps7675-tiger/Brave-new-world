import { NextResponse } from "next/server";
import { CDN_CACHE, cdnOnlyCacheHeaders } from "@/lib/httpCacheHeaders";
import { buildThinkTankVideoStream } from "@/lib/news/videoPipeline";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** 싱크탱크 채널은 업로드가 드물다. 인스턴스 메모리 30분 — 열 곳을 30분에 한 번만 읽는다 */
const MEMORY_TTL_MS = 30 * 60_000;
let memo: { at: number; items: VideoNewsItem[] } | null = null;

/**
 * 싱크탱크·연구기관 공식 채널 최신 업로드 메타. 영상 파일은 받지 않고 재생은 클릭 때 임베드한다.
 * GET /api/thinktank-videos
 */
export async function GET() {
  try {
    if (!memo || Date.now() - memo.at >= MEMORY_TTL_MS) {
      const items = await buildThinkTankVideoStream();
      // 한 곳도 못 받았으면 지난 사본을 그대로 둔다(빈 값으로 덮지 않는다)
      if (items.length > 0 || !memo) memo = { at: Date.now(), items };
    }
    const items = memo.items;
    return NextResponse.json(
      { fetchedAt: new Date(memo.at).toISOString(), items },
      {
        headers: {
          "Cache-Control": "public, max-age=600, stale-while-revalidate=1200",
          ...(items.length ? cdnOnlyCacheHeaders(CDN_CACHE.thinkTankVideos) : {}),
        },
      },
    );
  } catch {
    return NextResponse.json(
      { fetchedAt: new Date().toISOString(), items: [] as VideoNewsItem[] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
