"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { FirmsFire } from "@/data/geoTypes";
import { firmsOccurredAt, type EnergyAnomaly } from "@/lib/energyAnomaly";
import { pushFlashAlert } from "@/lib/flashAlert";
import { isRetroMatchVerified } from "@/lib/retroactiveFollowup";
import {
  RETRO_FIRMS_BATCH_MAX,
  RETRO_FIRMS_MIN_FRP,
  RETRO_FIRMS_RECENT_MS,
  adsbEmergencyEntry,
  energyAnomalyEntry,
  firmsHotspotEntry,
  hasRelatedNewsAtSignal,
  ukmtoIncidentEntry,
  type RetroNewsItem,
} from "@/lib/retroactiveFollowup";
import { retroMatchToFlashInput } from "@/lib/retroactiveFollowupFlash";
import {
  RETRO_PUSH_SYNC_DEBOUNCE_MS,
  syncRetroactiveFollowupPush,
} from "@/lib/retroactiveFollowupPush";
import {
  EMPTY_RETRO_ENTRIES,
  getRetroFollowupEntries,
  hydrateRetroFollowup,
  noteRetroNews,
  pruneRetroFollowupStore,
  subscribeRetroFollowup,
  trackRetroSignal,
} from "@/lib/retroactiveFollowupStore";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { AdsbEmergencyOffer } from "./useAdsbEmergencyAlert";
import type { EnergyAnomaliesState } from "./useEnergyAnomalies";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 원인 미상 선행신호 → 후속 속보 교차확인 재알림 감시자.
 *
 * 세 갈래의 선행 신호를 대기열에 담는다. 모두 «그 순간 연관 속보가 없던 것»만 담는다.
 *   1. 예측시장 급변 — `usePolymarketSpikeAlerts`가 cause=null인 급변을 직접 `trackRetroSignal`로 넣는다
 *   2. 에너지 시설 이상신호 — `/api/layers/energy-anomalies`에서 새로 보인 경보
 *   3. NASA FIRMS 위성 열점 이상 · UKMTO · 항공기 7700 — 새로 보인 고FRP 열점·사건·비상 스쿽
 *
 * 그 뒤 속보 목록(`bannerArrivals`)에 새 항목이 생기면 같은 사안·같은 위치로 엄격하게 맞는
 * 첫 속보에만 «후속 교차확인» Flash 배너를 한 번 띄운다(같은 신호는 다시 발동하지 않는다).
 * 첫 목록은 기준선이라 아무것도 울리지 않는다.
 */

export type RetroNewsFeedItem = {
  id: string;
  title: string;
  text?: string | null;
  at: number;
  source?: string | null;
  url?: string | null;
  lat?: number | null;
  lng?: number | null;
  publishedAt?: string | null;
  /** 검증 근거 — 속보 데스크의 판정·출처 등급을 그대로 옮긴다. 없으면 미검증으로 본다 */
  verdict?: "confirmed" | "likely" | "solo" | "nodata" | null;
  tier1Confirmed?: boolean | null;
  independentCount?: number | null;
  trustTier?: number | null;
  outletVetted?: boolean | null;
  verified?: boolean | null;
};

const PRUNE_INTERVAL_MS = 5 * 60_000;

export function toRetroNews(items: readonly RetroNewsFeedItem[]): RetroNewsItem[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    text: item.text ?? item.title,
    at: item.at,
    source: item.source ?? null,
    url: item.url ?? null,
    lat: typeof item.lat === "number" && Number.isFinite(item.lat) ? item.lat : null,
    lng: typeof item.lng === "number" && Number.isFinite(item.lng) ? item.lng : null,
    publishedAt: item.publishedAt ?? null,
    // 검증 근거는 버리지 않고 그대로 옮긴다 — 이 값이 없으면 Flash 게이트가 막는다
    verdict: item.verdict ?? null,
    tier1Confirmed: typeof item.tier1Confirmed === "boolean" ? item.tier1Confirmed : null,
    independentCount:
      typeof item.independentCount === "number" && Number.isFinite(item.independentCount)
        ? item.independentCount
        : null,
    trustTier: typeof item.trustTier === "number" && Number.isFinite(item.trustTier) ? item.trustTier : null,
    outletVetted: typeof item.outletVetted === "boolean" ? item.outletVetted : null,
    verified: typeof item.verified === "boolean" ? item.verified : null,
  }));
}

export function useRetroactiveFollowupWatcher({
  enabled = true,
  news,
  energy,
  firmsFires,
  ukmtoIncidents,
  adsbEmergency,
}: {
  enabled?: boolean;
  news: readonly RetroNewsFeedItem[];
  energy: EnergyAnomaliesState | null;
  firmsFires: readonly FirmsFire[];
  ukmtoIncidents: readonly UkmtoIncidentPoint[];
  adsbEmergency: AdsbEmergencyOffer | null;
}): void {
  const newsKnownRef = useRef<Set<string> | null>(null);
  const currentNewsRef = useRef<RetroNewsItem[]>([]);
  const energyKnownRef = useRef<Set<string> | null>(null);
  const firmsKnownRef = useRef<Set<string> | null>(null);
  const ukmtoKnownRef = useRef<Set<string> | null>(null);
  const squawkKeyRef = useRef<string | null>(null);

  // 저장된 대기열 복원 — 새로고침 전에 담아 둔 신호가 이어지게
  useEffect(() => {
    hydrateRetroFollowup();
    return visibleInterval(() => pruneRetroFollowupStore(), PRUNE_INTERVAL_MS);
  }, []);

  // 새 속보 → 대기 중 신호와 대조. 첫 목록은 기준선이다
  useEffect(() => {
    if (!enabled || news.length === 0) return;
    const items = toRetroNews(news);
    currentNewsRef.current = items;
    const ids = new Set(items.map((item) => item.id));
    if (newsKnownRef.current === null) {
      newsKnownRef.current = ids;
      return;
    }
    const known = newsKnownRef.current;
    const fresh = items.filter((item) => !known.has(item.id));
    newsKnownRef.current = ids;
    if (fresh.length === 0) return;
    const now = Date.now();
    const fired = noteRetroNews(fresh, now);
    for (const match of fired) {
      // 미검증 매칭은 Flash로 올리지 않는다 — 워치·감시 카운트에만 남는다
      if (!isRetroMatchVerified(match)) continue;
      const input = retroMatchToFlashInput(match);
      if (input) pushFlashAlert(input, now);
    }
  }, [enabled, news]);

  // 에너지 시설 이상신호 — 첫 응답은 기준선, 그 뒤 새 경보만 담는다
  useEffect(() => {
    if (!enabled || !energy || energy.kind !== "ok") return;
    const anomalies: EnergyAnomaly[] = energy.anomalies;
    const ids = new Set(anomalies.map((anomaly) => anomaly.id));
    if (energyKnownRef.current === null) {
      energyKnownRef.current = ids;
      return;
    }
    const known = energyKnownRef.current;
    const fresh = anomalies.filter((anomaly) => !known.has(anomaly.id));
    energyKnownRef.current = ids;
    if (fresh.length === 0) return;
    const now = Date.now();
    for (const anomaly of fresh.slice(0, 4)) {
      const entry = energyAnomalyEntry(anomaly, now);
      // 그 순간 이미 관련 속보가 있었으면 원래 알림이 이미 말했을 일이다 — 다시 알리지 않는다
      if (hasRelatedNewsAtSignal(entry, currentNewsRef.current, now)) continue;
      trackRetroSignal(entry, now);
    }
  }, [enabled, energy]);

  // NASA FIRMS 위성 열점 — 새로 보인 고FRP 화소만, 지도 이동으로 본 대량 추가는 건너뛴다
  useEffect(() => {
    if (!enabled) return;
    const ids = new Set(firmsFires.map((fire) => fire.id));
    if (firmsKnownRef.current === null) {
      firmsKnownRef.current = ids;
      return;
    }
    const known = firmsKnownRef.current;
    const fresh = firmsFires.filter((fire) => !known.has(fire.id));
    firmsKnownRef.current = ids;
    if (fresh.length === 0 || fresh.length > RETRO_FIRMS_BATCH_MAX) return;
    const now = Date.now();
    const candidates = fresh
      .filter((fire) => fire.confidence !== "low" && typeof fire.frp === "number" && fire.frp >= RETRO_FIRMS_MIN_FRP)
      .filter((fire) => {
        const at = firmsOccurredAt(fire);
        if (!at) return false;
        const ms = Date.parse(at);
        return Number.isFinite(ms) && now - ms <= RETRO_FIRMS_RECENT_MS && ms <= now + 60_000;
      })
      .sort((a, b) => (b.frp ?? 0) - (a.frp ?? 0))
      .slice(0, 2);
    for (const fire of candidates) {
      const entry = firmsHotspotEntry(
        {
          id: fire.id,
          lat: fire.lat,
          lng: fire.lng,
          frp: fire.frp as number,
          confidence: fire.confidence,
        },
        now,
      );
      if (hasRelatedNewsAtSignal(entry, currentNewsRef.current, now)) continue;
      trackRetroSignal(entry, now);
    }
  }, [enabled, firmsFires]);

  // UKMTO 해상 사건 — 새 사건 번호만
  useEffect(() => {
    if (!enabled) return;
    const ids = new Set(ukmtoIncidents.map((incident) => incident.id));
    if (ukmtoKnownRef.current === null) {
      ukmtoKnownRef.current = ids;
      return;
    }
    const known = ukmtoKnownRef.current;
    const fresh = ukmtoIncidents.filter((incident) => !known.has(incident.id));
    ukmtoKnownRef.current = ids;
    if (fresh.length === 0 || fresh.length > 8) return;
    const now = Date.now();
    for (const incident of fresh.slice(0, 3)) {
      if (!Number.isFinite(incident.lat) || !Number.isFinite(incident.lng)) continue;
      const occurred = incident.utcDateOfIncident ? Date.parse(incident.utcDateOfIncident) : NaN;
      if (Number.isFinite(occurred) && now - occurred > 48 * 3_600_000) continue;
      const entry = ukmtoIncidentEntry(incident, now);
      if (hasRelatedNewsAtSignal(entry, currentNewsRef.current, now)) continue;
      trackRetroSignal(entry, now);
    }
  }, [enabled, ukmtoIncidents]);

  // 항공기 비상 스쿽(7700 등) — 새로 뜬 하나만
  useEffect(() => {
    if (!enabled || !adsbEmergency) return;
    if (squawkKeyRef.current === adsbEmergency.key) return;
    squawkKeyRef.current = adsbEmergency.key;
    const now = Date.now();
    const entry = adsbEmergencyEntry(
      {
        key: adsbEmergency.key,
        squawk: adsbEmergency.squawk,
        aircraft: {
          hex: adsbEmergency.aircraft.hex,
          callsign: adsbEmergency.aircraft.callsign ?? null,
          lat: adsbEmergency.aircraft.lat,
          lng: adsbEmergency.aircraft.lng,
        },
      },
      now,
    );
    if (hasRelatedNewsAtSignal(entry, currentNewsRef.current, now)) return;
    trackRetroSignal(entry, now);
  }, [enabled, adsbEmergency]);

  // 대기열이 바뀌면 기존 웹 푸시 구독으로 서버에도 올린다(권한 요청 없음, 이미 켜 둔 경우만)
  const entries = useSyncExternalStore(
    subscribeRetroFollowup,
    getRetroFollowupEntries,
    () => EMPTY_RETRO_ENTRIES,
  );
  useEffect(() => {
    if (!enabled) return undefined;
    const timer = window.setTimeout(() => {
      void syncRetroactiveFollowupPush(entries);
    }, RETRO_PUSH_SYNC_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, entries]);
}
