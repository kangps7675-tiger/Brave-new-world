import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import {
  isFreshNewfeedsAttack,
  NEWFEEDS_ATTRIBUTION,
  NEWFEEDS_REPO_URL,
  type NewfeedsAttacksPayload,
} from "@/lib/newfeeds";
import { syncNewfeedsIran } from "@/lib/newfeeds/syncNewfeeds";
import {
  NEWFEEDS_ATTACKS_CACHE_KEY,
  getNewfeedsAttacksMemory,
  setNewfeedsAttacksMemory,
} from "@/lib/newfeeds/store";
import { loadNewfeedsSnapshot } from "@/lib/newfeeds/persist";
import { CDN_CACHE, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { jsonWithContentEtag } from "@/lib/pollingEtag";
import { keepAliveAfterResponse } from "@/lib/server/afterResponse";

/**
 * 35차 점검: 저장 사본이 12/26 23:13 뒤로 안 바뀌었다(5분 크론이 이 단계까지 못 닿은 것으로 보임).
 * 사본이 30분보다 오래되면 응답은 그대로 주고 뒤에서 한 번 다시 받아 온다 — 인스턴스당 10분에 한 번.
 */
const RESYNC_AFTER_MS = 30 * 60_000;
const RESYNC_THROTTLE_MS = 10 * 60_000;
let lastResyncAt = 0;

function resyncIfStale(fetchedAt: string | null | undefined, now: number): void {
  const at = Date.parse(fetchedAt ?? "");
  if (Number.isFinite(at) && now - at < RESYNC_AFTER_MS) return;
  if (now - lastResyncAt < RESYNC_THROTTLE_MS) return;
  lastResyncAt = now;
  void keepAliveAfterResponse(syncNewfeedsIran().catch(() => null));
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/newfeeds-attacks?iran=1
 * NewFeeds 프로덕션 스냅샷 (cron sync 우선) · Attribution: ktoetotam/NewFeeds (MIT)
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const iranOnly = searchParams.get("iran") !== "0";

  try {
    let payload = getNewfeedsAttacksMemory();

    if (!payload?.attacks.length) {
      const fromD1 = await loadNewfeedsSnapshot<NewfeedsAttacksPayload>(
        NEWFEEDS_ATTACKS_CACHE_KEY,
      );
      if (fromD1?.payload?.attacks?.length) {
        setNewfeedsAttacksMemory(fromD1.payload);
        payload = fromD1.payload;
      }
    }

    // 스냅샷 비었으면 즉시 upstream sync (첫 요청·콜드 스타트)
    if (!payload?.attacks.length) {
      const synced = await syncNewfeedsIran();
      payload = getNewfeedsAttacksMemory();
      if (!payload?.attacks.length) {
        return NextResponse.json(
          {
            fetchedAt: new Date().toISOString(),
            live: false,
            attribution: NEWFEEDS_ATTRIBUTION,
            attributionUrl: NEWFEEDS_REPO_URL,
            threatLabel: null,
            threatLevel: null,
            attacks: [],
            iranCount: 0,
            error: synced.error || "newfeeds attacks unavailable",
          } satisfies NewfeedsAttacksPayload,
          { status: 502 },
        );
      }
    }

    // 35차 점검: 갱신이 멈춘 스냅샷의 옛 기사(3월)가 실황으로 뜨지 않게 72시간 넘은 항목은 뺀다
    const now = Date.now();
    resyncIfStale(payload.fetchedAt, now);
    const fresh = payload.attacks.filter((a) => isFreshNewfeedsAttack(a, now));
    const attacks = iranOnly ? fresh.filter((a) => a.iranRelated) : fresh;
    const allStale = payload.attacks.length > 0 && fresh.length === 0;

    // fetchedAt은 응답마다 새로 붙는다 — 내용 지문(ETag)에서 빼고, 같으면 304.
    return jsonWithContentEtag(
      request,
      {
        ...payload,
        // 남은 기사가 없으면 상류의 위협 단계도 지금 것이라 할 수 없다
        live: allStale ? false : payload.live,
        threatLabel: allStale ? null : payload.threatLabel,
        threatLevel: allStale ? null : payload.threatLevel,
        attacks,
        iranCount: fresh.filter((a) => a.iranRelated).length,
        staleDropped: payload.attacks.length - fresh.length,
        stub: false,
      },
      { headers: publicCacheHeaders(CDN_CACHE.newfeeds), omitKeys: ["fetchedAt"] },
    );
  } catch (error) {
    return NextResponse.json(
      {
        fetchedAt: new Date().toISOString(),
        live: false,
        attribution: NEWFEEDS_ATTRIBUTION,
        attributionUrl: NEWFEEDS_REPO_URL,
        threatLabel: null,
        threatLevel: null,
        attacks: [],
        iranCount: 0,
        stub: false,
        error: publicErrorMessage(error, "newfeeds fetch failed"),
      } satisfies NewfeedsAttacksPayload,
      { status: 502 },
    );
  }
}
