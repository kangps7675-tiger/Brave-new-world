import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";
import {
  ALL_TRADER_LIVE_TV_CHANNELS,
  liveTvChannelById,
  liveTvChannelPageUrl,
  liveTvWatchUrl,
  oEmbedAuthorMatchesChannel,
  parseYoutubeChannelLiveHtml,
  parseYoutubeOEmbed,
  type TraderLiveStatus,
  type TraderLiveTvChannel,
} from "@/lib/traderLiveTv";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/trader-live?channel=bloomberg
 *
 * 「3 트레이더창」 LIVE 방송 스위치가 쓰는 상태 확인. 공식 YouTube 채널의 `/live` 페이지를
 * 서버에서 한 번 읽어 **지금 라이브인지**(videoId)와 oEmbed로 **임베드 가능한지**를 확인한다.
 * 새 유료 API 없음. 채널별 짧은 메모리 캐시(라이브 60초 · 그 밖 20초)로 요청을 묶는다.
 * 허용 목록(`TRADER_LIVE_TV_CHANNELS`) 밖의 채널은 400으로 거절한다.
 */

const LIVE_TTL_MS = 60_000;
const OTHER_TTL_MS = 20_000;
/** 페이지 + oEmbed를 차례로 부르므로 한 번에 4초 — 둘 다 늦으면 8초 안에 unknown으로 끝난다 */
const FETCH_TIMEOUT_MS = 4_000;
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

/**
 * 2026-12-27 — 중앙은행 공식 라이브 5채널 폴링(5분 주기)을 CDN 한 겹으로 묶는다.
 * 요청 폭탄·과금 없음: 같은 답을 5분간 엣지가 그대로 돌려주고, 실패(unknown)도 조용히 숨김으로 끝난다.
 */
const LIVE_CDN_HEADERS = {
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=120",
};

type CacheEntry = { at: number; status: TraderLiveStatus };

const cache = new Map<string, CacheEntry>();

async function fetchLiveStatus(channel: TraderLiveTvChannel): Promise<TraderLiveStatus> {
  const sourceUrl = liveTvChannelPageUrl(channel);
  const make = (state: TraderLiveStatus["state"], extra: Partial<TraderLiveStatus> = {}): TraderLiveStatus => ({
    ok: true,
    channel: channel.id,
    state,
    videoId: null,
    title: null,
    author: null,
    checkedAt: new Date().toISOString(),
    sourceUrl,
    watchUrl: null,
    ...extra,
  });

  try {
    const pageRes = await fetch(sourceUrl, {
      cache: "no-store",
      redirect: "follow",
      headers: {
        "user-agent": BROWSER_UA,
        "accept-language": "en-US,en;q=0.9",
        accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!pageRes.ok) return make("unknown", { reason: `page_http_${pageRes.status}` });
    const html = await pageRes.text();
    const parsed = parseYoutubeChannelLiveHtml(html, channel.channelId);
    // 라이브 중이 아니면 지난 영상으로 대체하지 않는다 — 오프라인으로 끝낸다
    if (!parsed.live || !parsed.videoId) return make("offline");

    const watchUrl = liveTvWatchUrl(parsed.videoId);
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
    const oeRes = await fetch(oembedUrl, {
      cache: "no-store",
      headers: {
        "user-agent": BROWSER_UA,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!oeRes.ok) return make("unknown", { reason: `oembed_http_${oeRes.status}` });
    const oe = parseYoutubeOEmbed(await oeRes.json(), parsed.videoId);
    // 공식 채널 이름이 맞지 않거나 임베드가 막힌 영상이면 붙이지 않는다
    if (!oe.ok || !oEmbedAuthorMatchesChannel(oe.authorName, channel)) {
      return make("unknown", { reason: "oembed_mismatch" });
    }
    return make("live", {
      videoId: parsed.videoId,
      title: oe.title ?? parsed.title,
      author: oe.authorName,
      watchUrl,
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "error";
    return make("unknown", { reason: name === "TimeoutError" ? "timeout" : "fetch_failed" });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const channel = liveTvChannelById(searchParams.get("channel"));
  if (!channel) {
    return NextResponse.json(
      { ok: false, error: "unknown_channel", allowed: ALL_TRADER_LIVE_TV_CHANNELS.map((c) => c.id) },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const hit = cache.get(channel.id);
  if (hit) {
    const ttl = hit.status.state === "live" ? LIVE_TTL_MS : OTHER_TTL_MS;
    if (Date.now() - hit.at < ttl) {
      return NextResponse.json(hit.status, { headers: LIVE_CDN_HEADERS });
    }
  }

  const status = await fetchLiveStatus(channel);
  cache.set(channel.id, { at: Date.now(), status });
  return NextResponse.json(status, { headers: LIVE_CDN_HEADERS });
}
