import { NextResponse } from "next/server";
import { CDN_CACHE, cdnOnlyCacheHeaders } from "@/lib/httpCacheHeaders";
import { buildOfficialVideoStream } from "@/lib/news/videoPipeline";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** 인스턴스 메모리 10분 — 사용자가 늘어도 공식 채널 여섯 곳을 10분에 한 번만 읽는다 */
const MEMORY_TTL_MS = 10 * 60_000;
const MAX_ITEMS = 16;
let memo: { at: number; items: VideoNewsItem[] } | null = null;

/**
 * 공식 채널(국방부·NATO·IAEA·UN·EU 집행위) 최신 업로드 메타. 영상 파일은 받지 않고 재생은 클릭 때 임베드한다.
 * GET /api/official-videos
 */
export async function GET() {
  try {
    if (!memo || Date.now() - memo.at >= MEMORY_TTL_MS) {
      const items = await buildOfficialVideoStream(MAX_ITEMS);
      // 한 곳도 못 받았으면 지난 사본을 그대로 둔다(빈 값으로 덮지 않는다)
      if (items.length > 0 || !memo) memo = { at: Date.now(), items };
    }
    const items = memo.items;
    return NextResponse.json(
      { fetchedAt: new Date(memo.at).toISOString(), items },
      {
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
          ...(items.length ? cdnOnlyCacheHeaders(CDN_CACHE.officialVideos) : {}),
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
