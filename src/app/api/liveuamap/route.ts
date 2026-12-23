import { hydrateLiveuamapStateFromD1 } from "@/lib/liveuamap/persistState";
import { maybeWarmLiveuamapIngest } from "@/lib/liveuamap/runIngest";
import { getLiveuamapStore } from "@/lib/liveuamap/store";
import type { LiveuamapEvent, LiveuamapFeedPayload } from "@/lib/liveuamap/types";
import { buildFrontlineFallback } from "@/lib/liveuamap/frontlineFallback";
import { loadMapaNights, loadTelegramFrontlineAlerts } from "@/lib/liveuamap/frontlineSources";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { jsonWithContentEtag } from "@/lib/pollingEtag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FALLBACK_NOTE =
  "Liveuamap 유료 API가 응답하지 않아 텔레그램 공개 채널과 mapa.ua 야간 집계에서 좌표가 확인된 항목만 올렸습니다.";

/**
 * GET /api/liveuamap
 *
 * Liveuamap 유료 API가 비면(결제·접근 거절) 같은 모양의 이벤트를 다른 출처로 채운다.
 *  - 텔레그램 공개 채널 경보 → 글에 적힌 지명을 사전에서 찾아 좌표를 붙인 것만
 *  - mapa.ua 야간 공습 집계 → 우크라이나 전역, 피격 지점 좌표는 원문에 없다
 * 출처는 이벤트마다 `origin`·`viaSource`로 남기고, 화면은 "Liveuamap"으로 적지 않는다.
 * Liveuamap이 정상으로 돌아오면 대체 피드는 붙이지 않는다.
 */
export async function GET(request: Request) {
  // 콜드스타트 인스턴스도 첫 응답부터 D1에 저장된 속보를 내보낸다 (20초 스로틀)
  await hydrateLiveuamapStateFromD1();
  // 관측 폴링 → 서버만 키로 warm (UA 15분·일 예산은 sync/budget이 게이트)
  maybeWarmLiveuamapIngest();

  const { events: liveuaEvents, lastIngestAt, lastError, budget } = getLiveuamapStore();

  let events: LiveuamapEvent[] = liveuaEvents;
  let source: LiveuamapFeedPayload["source"] = liveuaEvents.length > 0 ? "liveuamap" : "empty";
  let fallback: LiveuamapFeedPayload["fallback"];

  if (liveuaEvents.length === 0) {
    const [alerts, nights] = await Promise.all([loadTelegramFrontlineAlerts(), loadMapaNights()]);
    const built = buildFrontlineFallback({ alerts, nights });
    if (built.events.length > 0) {
      events = built.events;
      source = "fallback";
      fallback = { ...built.counts, note: FALLBACK_NOTE };
    }
  }

  const status: LiveuamapFeedPayload["status"] =
    lastError && events.length === 0 ? "error" : events.length > 0 || lastIngestAt ? "ok" : "idle";

  const payload: LiveuamapFeedPayload = {
    fetchedAt: lastIngestAt ?? new Date().toISOString(),
    events,
    status,
    error: lastError ?? undefined,
    source,
    fallback,
    budget: {
      dayUtc: budget.dayUtc,
      used: budget.used,
      cap: budget.cap,
    },
  };

  // 정상 피드만 엣지에 잠깐 둔다(같은 피드를 방문자마다 함수로 다시 만들지 않는다).
  // 실패·빈 응답은 엣지에 고정하지 않는다. 내용 지문(ETag)으로 변경 없음은 304.
  // fetchedAt·budget은 응답마다 달라 화면 비교에도 쓰지 않는다 — 지문에서 뺀다.
  return jsonWithContentEtag(request, payload, {
    headers: status === "ok" ? publicCacheHeaders(CDN_CACHE.liveuamap) : NO_STORE_HEADERS,
    omitKeys: ["fetchedAt", "budget"],
  });
}
