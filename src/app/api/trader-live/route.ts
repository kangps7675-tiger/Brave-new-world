import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";
import {
  ALL_TRADER_LIVE_TV_CHANNELS,
  OFFICIAL_LIVE_AUTO_CHANNELS,
  TRADER_LIVE_BATCH_OFFICIAL,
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
/** 배치 확인(공식 채널 21곳)이 기본 제한 안에 끝나도록 여유를 둔다 */
export const maxDuration = 30;

/**
 * GET /api/trader-live?channel=bloomberg
 * GET /api/trader-live?batch=official-live
 *
 * 「3 트레이더창」 LIVE 방송 스위치가 쓰는 상태 확인. 공식 YouTube 채널의 `/live` 페이지를
 * 서버에서 한 번 읽어 **지금 라이브인지**(videoId)와 oEmbed로 **임베드 가능한지**를 확인한다.
 * 새 유료 API 없음. 채널별 짧은 메모리 캐시(라이브 60초 · 그 밖 20초)로 요청을 묶는다.
 * 허용 목록(`ALL_TRADER_LIVE_TV_CHANNELS`) 밖의 채널은 400으로 거절한다.
 *
 * 배치(2026-12-27): 중앙은행 5 + 정부기관 16 = 21곳을 채널마다 따로 부르면 5분마다 21번 요청이
 * 된다. `?batch=official-live` 하나로 묶어 **동시 6곳 · 전체 8초 예산** 안에서 확인하고, 같은
 * `Cache-Control: public, s-maxage=300, stale-while-revalidate=120` CDN 캐시를 그대로 쓴다.
 * 예산 안에 못 끝낸 채널은 unknown(UI 숨김)으로 두고 다음 5분에 다시 본다 — 지어내지 않는다.
 */

const LIVE_TTL_MS = 60_000;
const OTHER_TTL_MS = 20_000;
/** 페이지 + oEmbed를 차례로 부르므로 한 번에 4초 — 둘 다 늦으면 8초 안에 unknown으로 끝난다 */
const FETCH_TIMEOUT_MS = 4_000;
/** 배치 일부 — 21곳을 동시에 부르면 YouTube가 막거나 함수가 늦어진다. 6곳씩 나눠 부른다 */
const BATCH_CONCURRENCY = 6;
const BATCH_FETCH_TIMEOUT_MS = 2_800;
const BATCH_BUDGET_MS = 8_000;
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

/**
 * 2026-12-27 — 중앙은행·정부기관 공식 라이브 21채널 폴링(5분 주기)을 CDN 한 겹으로 묶는다.
 * 요청 폭탄·과금 없음: 같은 답을 5분간 엣지가 그대로 돌려주고, 실패(unknown)도 조용히 숨김으로 끝난다.
 */
const LIVE_CDN_HEADERS = {
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=120",
};

type CacheEntry = { at: number; status: TraderLiveStatus };

const cache = new Map<string, CacheEntry>();

function makeStatus(
  channel: TraderLiveTvChannel,
  state: TraderLiveStatus["state"],
  extra: Partial<TraderLiveStatus> = {},
): TraderLiveStatus {
  return {
    ok: true,
    channel: channel.id,
    state,
    videoId: null,
    title: null,
    author: null,
    checkedAt: new Date().toISOString(),
    sourceUrl: liveTvChannelPageUrl(channel),
    watchUrl: null,
    ...extra,
  };
}

async function fetchLiveStatus(
  channel: TraderLiveTvChannel,
  timeoutMs: number = FETCH_TIMEOUT_MS,
): Promise<TraderLiveStatus> {
  const sourceUrl = liveTvChannelPageUrl(channel);
  try {
    const pageRes = await fetch(sourceUrl, {
      cache: "no-store",
      redirect: "follow",
      headers: {
        "user-agent": BROWSER_UA,
        "accept-language": "en-US,en;q=0.9",
        accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!pageRes.ok) return makeStatus(channel, "unknown", { reason: `page_http_${pageRes.status}` });
    const html = await pageRes.text();
    const parsed = parseYoutubeChannelLiveHtml(html, channel.channelId);
    // 라이브 중이 아니면 지난 영상으로 대체하지 않는다 — 오프라인으로 끝낸다
    if (!parsed.live || !parsed.videoId) return makeStatus(channel, "offline");

    const watchUrl = liveTvWatchUrl(parsed.videoId);
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
    const oeRes = await fetch(oembedUrl, {
      cache: "no-store",
      headers: {
        "user-agent": BROWSER_UA,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!oeRes.ok) return makeStatus(channel, "unknown", { reason: `oembed_http_${oeRes.status}` });
    const oe = parseYoutubeOEmbed(await oeRes.json(), parsed.videoId);
    // 공식 채널 이름이 맞지 않거나 임베드가 막힌 영상이면 붙이지 않는다
    if (!oe.ok || !oEmbedAuthorMatchesChannel(oe.authorName, channel)) {
      return makeStatus(channel, "unknown", { reason: "oembed_mismatch" });
    }
    return makeStatus(channel, "live", {
      videoId: parsed.videoId,
      title: oe.title ?? parsed.title,
      author: oe.authorName,
      watchUrl,
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "error";
    return makeStatus(channel, "unknown", { reason: name === "TimeoutError" ? "timeout" : "fetch_failed" });
  }
}

function freshCachedStatus(channelId: string): TraderLiveStatus | null {
  const hit = cache.get(channelId);
  if (!hit) return null;
  const ttl = hit.status.state === "live" ? LIVE_TTL_MS : OTHER_TTL_MS;
  return Date.now() - hit.at < ttl ? hit.status : null;
}

/**
 * 공식 라이브 채널 전체를 동시 6곳 · 전체 8초 예산으로 확인한다.
 * 순서는 `OFFICIAL_LIVE_AUTO_CHANNELS`와 같고, 예산이 떨어진 뒤의 채널은 unknown으로 채운다.
 */
async function checkOfficialLiveBatch(): Promise<TraderLiveStatus[]> {
  const channels = OFFICIAL_LIVE_AUTO_CHANNELS;
  const results: TraderLiveStatus[] = new Array(channels.length);
  const deadline = Date.now() + BATCH_BUDGET_MS;
  let cursor = 0;

  const worker = async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= channels.length) return;
      const channel = channels[index]!;
      const fresh = freshCachedStatus(channel.id);
      if (fresh) {
        results[index] = fresh;
        continue;
      }
      if (Date.now() >= deadline) {
        results[index] = makeStatus(channel, "unknown", { reason: "batch_deadline" });
        continue;
      }
      const status = await fetchLiveStatus(channel, BATCH_FETCH_TIMEOUT_MS);
      cache.set(channel.id, { at: Date.now(), status });
      results[index] = status;
    }
  };

  const workers = Math.max(1, Math.min(BATCH_CONCURRENCY, channels.length));
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  if (searchParams.has("batch")) {
    if (searchParams.get("batch") !== TRADER_LIVE_BATCH_OFFICIAL) {
      return NextResponse.json(
        { ok: false, error: "unknown_batch", allowed: [TRADER_LIVE_BATCH_OFFICIAL] },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const results = await checkOfficialLiveBatch();
    return NextResponse.json(
      { ok: true, batch: TRADER_LIVE_BATCH_OFFICIAL, checkedAt: new Date().toISOString(), results },
      { headers: LIVE_CDN_HEADERS },
    );
  }

  const channel = liveTvChannelById(searchParams.get("channel"));
  if (!channel) {
    return NextResponse.json(
      { ok: false, error: "unknown_channel", allowed: ALL_TRADER_LIVE_TV_CHANNELS.map((c) => c.id) },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const hit = freshCachedStatus(channel.id);
  if (hit) {
    return NextResponse.json(hit, { headers: LIVE_CDN_HEADERS });
  }

  const status = await fetchLiveStatus(channel);
  cache.set(channel.id, { at: Date.now(), status });
  return NextResponse.json(status, { headers: LIVE_CDN_HEADERS });
}
