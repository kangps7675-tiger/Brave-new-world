
import { NextRequest } from "next/server";
import { createConvergenceFeedLoaders } from "@/lib/convergenceFeedLoaders";
import { parseConvergenceAlertReport, type ConvergenceAlertRecord } from "@/lib/convergenceAlertReport";
import { recordCaptureRun, recordFollowupEvents } from "@/lib/convergenceEventLog";
import { eventsFromNewsPayloads, isLoggableFollowup } from "@/lib/convergenceFollowupEvents";
import { emptyPrepositioningSnapshot } from "@/lib/militaryPrepositioning";
import { PRECONFLICT_FLASHPOINTS, pointInFlashpoint } from "@/lib/preConflictConvergence";
import { buildTheaterConvergenceDecisions } from "@/lib/theaterConvergenceFlash";
import { recordConvergenceAlerts } from "@/lib/convergenceScoringStore";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

type FeedHandler = (request: NextRequest) => Response | Promise<Response>;

const FEEDS: Record<string, () => Promise<{ GET: unknown }>> = {
  "/api/adsb-mil": () => import("@/app/api/adsb-mil/route"),
  "/api/adsb-emergency": () => import("@/app/api/adsb-emergency/route"),
  "/api/gps-jam": () => import("@/app/api/gps-jam/route"),
  "/api/military-exercises": () => import("@/app/api/military-exercises/route"),
  "/api/navarea": () => import("@/app/api/navarea/route"),
  "/api/bgp-routing": () => import("@/app/api/bgp-routing/route"),
  "/api/layers/energy-anomalies": () => import("@/app/api/layers/energy-anomalies/route"),
  "/api/polymarket": () => import("@/app/api/polymarket/route"),
  "/api/kalshi": () => import("@/app/api/kalshi/route"),
  "/api/notam": () => import("@/app/api/notam/route"),
  "/api/stock-tickers": () => import("@/app/api/stock-tickers/route"),
  "/api/ukmto": () => import("@/app/api/ukmto/route"),
  "/api/internet-outages": () => import("@/app/api/internet-outages/route"),
  "/api/news-stream": () => import("@/app/api/news-stream/route"),
};

function newsItems(payload: Partial<NewsStreamPayload> | null): NewsStreamItem[] {
  if (!payload) return [];
  const candidates: unknown[] = [
    payload.hero,
    ...(Array.isArray(payload.flashHeroes) ? payload.flashHeroes : []),
    ...(Array.isArray(payload.verified) ? payload.verified : []),
  ];
  const out: NewsStreamItem[] = [];
  for (const raw of candidates) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as NewsStreamItem;
    if (typeof item.id !== "string" || typeof item.title !== "string" || typeof item.pubDate !== "string") continue;
    out.push(item);
  }
  return out;
}

/** 기록장에 담을 뉴스 창 — 방금 받은 payload 안에서 이 시간 안에 난 사건만 */
const CAPTURE_LOOKBACK_MS = 48 * 3_600_000;
const CAPTURE_FUTURE_MS = 5 * 60_000;

/**
 * 방금 받은 뉴스에서 후속 사건 후보를 골라 기록장에 쌓고, 수집이 돌았다는 기록을 남긴다.
 * 뉴스를 못 받았거나 비어 있으면 수집 실행을 남기지 않는다 — 그 사이는 「덮이지 않은 구간」으로 남는다.
 * 사건을 쌓다 실패해도 같은 이유로 수집 실행을 남기지 않는다. 알림 기록(경보)의 성공·실패와는 따로다.
 */
async function captureFollowupEvents(
  payloads: ReadonlyArray<Partial<NewsStreamPayload> | null>,
  now: number,
): Promise<{ loggedEvents: number; captureRun: boolean; captureFailed: number }> {
  const usable = payloads.filter(
    (p): p is Partial<NewsStreamPayload> => p != null && (p as { ok?: unknown }).ok !== false && newsItems(p).length > 0,
  );
  if (usable.length === 0) return { loggedEvents: 0, captureRun: false, captureFailed: 0 };
  const events = eventsFromNewsPayloads(
    usable,
    { sinceMs: now - CAPTURE_LOOKBACK_MS, untilMs: now + CAPTURE_FUTURE_MS },
    { includeVerified: true },
  )
    .filter(isLoggableFollowup)
    // 어느 화약고 상자에도 들지 않는 사건은 채점에 쓰일 일이 없다
    .filter((event) => PRECONFLICT_FLASHPOINTS.some((fp) => pointInFlashpoint(event.lat as number, event.lng as number, fp)));
  const result = await recordFollowupEvents(events, now);
  const captureRun = result.failed === 0 ? await recordCaptureRun(now) : false;
  return { loggedEvents: result.inserted, captureRun, captureFailed: result.failed };
}

export async function recordServerConvergence(origin: string) {
  let successfulFeeds = 0;
  let failedFeeds = 0;

  async function read<T>(path: string): Promise<T | null> {
    try {
      const url = new URL(path, origin);
      if (url.origin !== new URL(origin).origin || !Object.prototype.hasOwnProperty.call(FEEDS, url.pathname)) {
        throw new Error("Unknown convergence feed");
      }
      const mod = await FEEDS[url.pathname]!();
      const handler = mod.GET as FeedHandler;
      const response = await handler(new NextRequest(url, {
        headers: { Accept: "application/json" },
      }));
      if (!response.ok) throw new Error("Feed unavailable");
      const payload = (await response.json()) as T | null;
      if (payload == null || (typeof payload === "object" && (payload as { ok?: unknown }).ok === false)) {
        failedFeeds++;
      } else {
        successfulFeeds++;
      }
      return payload;
    } catch {
      failedFeeds++;
      return null;
    }
  }

  const loader = createConvergenceFeedLoaders(<T,>(path: string) => read<T>(path));
  const [{ feeds, ukmto, stocks, internetOutages }, ko, en] = await Promise.all([
    loader.loadTheaterConvergenceFeeds(),
    read<Partial<NewsStreamPayload>>("/api/news-stream?packages=default&lang=ko"),
    read<Partial<NewsStreamPayload>>("/api/news-stream?packages=default&lang=en"),
  ]);
  if (successfulFeeds === 0) throw new Error("No convergence feeds available");

  const now = Date.now();
  const newsById = new Map<string, NewsStreamItem>();
  for (const item of [...newsItems(ko), ...newsItems(en)]) {
    const key = item.link || item.id;
    if (!newsById.has(key) || (item.trustTier === 1 && newsById.get(key)?.trustTier !== 1)) {
      newsById.set(key, item);
    }
  }
  const decisions = buildTheaterConvergenceDecisions({
    ...emptyPrepositioningSnapshot(now),
    ...feeds,
    ukmto,
    stocks,
    internetOutages,
    news: [...newsById.values()],
    now,
  });

  const records: ConvergenceAlertRecord[] = [];
  for (const decision of decisions) {
    const parsed = parseConvergenceAlertReport({
      flashpointId: decision.flashpointId,
      triggeredAt: now,
      axes: decision.axes.map((a) => a.labelKo),
      axisCount: decision.axisCount,
      tier: decision.tier,
    }, records.length, now);
    if ("record" in parsed) records.push({ ...parsed.record, id: "server:" + parsed.record.id });
  }
  const stored = await recordConvergenceAlerts(records, now);
  const capture = await captureFollowupEvents([ko, en], now);
  return { detected: decisions.length, ...stored, successfulFeeds, failedFeeds, ...capture };
}
