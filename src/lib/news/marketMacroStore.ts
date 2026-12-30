/**
 * 「시장·거시 뉴스」 화면 저장소 — 하단 뉴스탭과 우측 속보수신함이 같은 목록을 쓴다.
 *
 * `/api/market-macro-news`가 돌려준 `{ items, urgent }`를 언어별로 한 벌만 들고,
 * 하단 뉴스탭 패널과 GlobeDashboard(수신함 급보)가 같은 스냅샷을 구독한다.
 * 새로고침은 화면이 열려 있을 때만 탭 가시성에 맞춰 돈다(`visibleInterval`).
 * 「모으는 중」(pending)이면 4초 뒤 몇 번만 다시 묻는다.
 */

import { useEffect, useSyncExternalStore } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { liveNewsPollMs } from "@/lib/liveRenderGuard";
import type { MarketMacroEntry } from "@/lib/news/marketMacroNews";
import type { NewsStreamItem } from "@/lib/news/types";
import { visibleInterval } from "@/lib/visibleInterval";
import { fetchClientJson } from "@/lib/clientJsonCache";

export type MarketMacroFeedSnapshot = {
  fetchedAt: string | null;
  pending: boolean;
  items: MarketMacroEntry[];
  urgent: MarketMacroEntry[];
  /**
   * 3 시장 FLASH 전용 후보 — 같은 경제 피드 풀에서 순수 거시 속보(금리 결정·CPI 서프라이즈·관세·
   * 서킷브레이커·실적 쇼크 등)만 서버가 추린 것. 1·2키와 「시장·거시 뉴스」 탭(`items`)은 그대로다.
   */
  flashCandidates: NewsStreamItem[];
  error?: string;
};

const EMPTY: MarketMacroFeedSnapshot = {
  fetchedAt: null,
  pending: true,
  items: [],
  urgent: [],
  flashCandidates: [],
};

const snapshots: Record<LabelLanguage, MarketMacroFeedSnapshot> = { ko: EMPTY, en: EMPTY };
const listeners = new Set<() => void>();
const inFlight: Record<LabelLanguage, boolean> = { ko: false, en: false };
const lastFetchAt: Record<LabelLanguage, number> = { ko: 0, en: 0 };
const pendingRetries: Record<LabelLanguage, number> = { ko: 0, en: 0 };
const retryTimers: Record<LabelLanguage, ReturnType<typeof setTimeout> | null> = {
  ko: null,
  en: null,
};

/** 두 컴포넌트가 거의 동시에 불러도 한 번만 나가게 하는 최소 간격 */
const MIN_GAP_MS = 8_000;
const PENDING_RETRY_MS = 5_000;
const PENDING_RETRY_MAX = 12;
const FALLBACK_POLL_MS = 150_000;

function emit(): void {
  for (const fn of listeners) fn();
}

function sameSnapshot(a: MarketMacroFeedSnapshot, b: MarketMacroFeedSnapshot): boolean {
  if (a === b) return true;
  if (a.fetchedAt !== b.fetchedAt || a.pending !== b.pending || a.error !== b.error) return false;
  if (a.items.length !== b.items.length || a.urgent.length !== b.urgent.length) return false;
  if (a.flashCandidates.length !== b.flashCandidates.length) return false;
  if (!a.items.every((entry, i) => entry.item.id === b.items[i]?.item.id)) return false;
  return a.flashCandidates.every((item, i) => item.id === b.flashCandidates[i]?.id);
}

async function fetchFeed(lang: LabelLanguage): Promise<void> {
  try {
    // 엣지 캐시가 20초 — 화면 두 곳(수신함·하단 뉴스탭)이 8초 간격을 넘겨 차례로 불러도 같은 응답을 쓴다
    const data = await fetchClientJson<Partial<MarketMacroFeedSnapshot>>(
      `/api/market-macro-news?lang=${lang}`,
      { ttlMs: 20_000 },
    );
    if (!data) throw new Error("market-macro fetch failed");
    const next: MarketMacroFeedSnapshot = {
      fetchedAt: typeof data.fetchedAt === "string" ? data.fetchedAt : new Date().toISOString(),
      pending: Boolean(data.pending),
      items: Array.isArray(data.items) ? data.items : [],
      urgent: Array.isArray(data.urgent) ? data.urgent : [],
      flashCandidates: Array.isArray(data.flashCandidates) ? data.flashCandidates : [],
    };
    if (!sameSnapshot(snapshots[lang], next)) {
      snapshots[lang] = next;
      emit();
    }
    if (next.pending) {
      // 캐시가 비어 백그라운드 빌드가 도는 중 — 몇 번만 짧게 다시 묻는다
      if (pendingRetries[lang] < PENDING_RETRY_MAX && retryTimers[lang] == null) {
        pendingRetries[lang] += 1;
        retryTimers[lang] = setTimeout(() => {
          retryTimers[lang] = null;
          void ensureMarketMacroFeed(lang, { force: true });
        }, PENDING_RETRY_MS);
      }
    } else {
      pendingRetries[lang] = 0;
    }
  } catch {
    // 이전에 받아 둔 목록을 유지한다 — 다음 폴링에 다시 묻는다
    if (snapshots[lang] === EMPTY) {
      snapshots[lang] = { ...EMPTY, pending: false, error: "unavailable" };
      emit();
    }
  }
}

/** 화면이 부를 때만 — 같은 언어로 이미 도는 요청이 있으면 함께 기다린다 */
export async function ensureMarketMacroFeed(
  lang: LabelLanguage,
  options: { force?: boolean } = {},
): Promise<void> {
  if (inFlight[lang]) return;
  const now = Date.now();
  if (!options.force && now - lastFetchAt[lang] < MIN_GAP_MS) return;
  inFlight[lang] = true;
  lastFetchAt[lang] = now;
  try {
    await fetchFeed(lang);
  } finally {
    inFlight[lang] = false;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(lang: LabelLanguage): MarketMacroFeedSnapshot {
  return snapshots[lang];
}

/**
 * 시장·거시 피드 스냅샷. 화면이 열려 있는 동안만 폴링한다.
 * GlobeDashboard와 하단 뉴스탭 패널이 함께 불러도 요청은 한 벌만 나간다.
 */
export function useMarketMacroFeed(lang: LabelLanguage): MarketMacroFeedSnapshot {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => getSnapshot(lang),
    () => EMPTY,
  );
  useEffect(() => {
    void ensureMarketMacroFeed(lang);
    return visibleInterval(
      () => void ensureMarketMacroFeed(lang, { force: true }),
      liveNewsPollMs() || FALLBACK_POLL_MS,
    );
  }, [lang]);
  return snapshot;
}

/** 테스트 전용 — 저장소를 비운다 */
export function __resetMarketMacroStoreForTest(): void {
  snapshots.ko = EMPTY;
  snapshots.en = EMPTY;
  inFlight.ko = false;
  inFlight.en = false;
  lastFetchAt.ko = 0;
  lastFetchAt.en = 0;
  pendingRetries.ko = 0;
  pendingRetries.en = 0;
  for (const lang of ["ko", "en"] as const) {
    if (retryTimers[lang] != null) clearTimeout(retryTimers[lang]);
    retryTimers[lang] = null;
  }
  emit();
}
