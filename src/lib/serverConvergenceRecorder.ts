
import { NextRequest } from "next/server";
import { createConvergenceFeedLoaders } from "@/lib/convergenceFeedLoaders";
import { parseConvergenceAlertReport, type ConvergenceAlertRecord } from "@/lib/convergenceAlertReport";
import { emptyPrepositioningSnapshot } from "@/lib/militaryPrepositioning";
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
  return { detected: decisions.length, ...stored, successfulFeeds, failedFeeds };
}
