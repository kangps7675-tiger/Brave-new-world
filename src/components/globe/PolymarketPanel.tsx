"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CentralBankFeedStrip } from "@/components/globe/macro/CentralBankFeedStrip";
import { MacroSignalStrip } from "@/components/globe/macro/MacroSignalStrip";
import { PolymarketChart } from "@/components/globe/polymarket/PolymarketChart";
import { PolymarketFocusModal } from "@/components/globe/polymarket/PolymarketFocusModal";
import { PolymarketListRow } from "@/components/globe/polymarket/PolymarketListRow";
import { PolymarketTrackRecord } from "@/components/globe/polymarket/PolymarketTrackRecord";
import { SpikeRuleControl } from "@/components/globe/polymarket/SpikeRuleControl";
import { MacroCountdownStrip } from "@/components/globe/polymarket/MacroCountdownStrip";
import type { SpikeRule } from "@/lib/polymarket/spikePrefs";
import { PolymarketWhaleTape } from "@/components/globe/polymarket/PolymarketWhaleTape";
import { useLeadLagSignals } from "@/hooks/useLeadLagSignals";
import { LeadLagBadge, LeadLagRadarStrip } from "@/components/globe/markets/LeadLagRadarStrip";
import {
  evaluateLeadLagForMarkets,
  leadLagByMarketId,
  type LeadLagNewsItem,
} from "@/lib/marketLeadLag";
import { KalshiListRow } from "@/components/globe/kalshi/KalshiListRow";
import { PredictionCompareTable, summarizeCompare } from "@/components/globe/kalshi/PredictionCompareTable";
import { FuturesStrip } from "@/components/globe/markets/FuturesStrip";
import type { KalshiFeed } from "@/components/globe/kalshi/useKalshiFeed";
import type { FuturesQuotes } from "@/components/globe/markets/useFuturesQuotes";
import type { FuturesQuote } from "@/lib/markets/futuresLink";
import { PaperLabel } from "@/components/globe/polymarket/PolymarketReportBlocks";
import { PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_ALERT, PM_PAPER, PM_RULE } from "@/components/globe/polymarket/paper";
import { emitPinTickSound } from "@/components/SoundEffectsBridge";
import type { PolymarketFeed } from "@/components/globe/polymarket/usePolymarketMarketsFeed";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { deviceFitsExtras } from "@/lib/cloudAutoPolicy";
import { pickHeadlineMarket } from "@/lib/polymarket/markets";
import { formatSpreadPoints } from "@/lib/kalshi/match";
import { formatUtcShort } from "@/lib/feedFreshness";
import type {
  PolymarketEvidencePayload,
  PolymarketHistoryPayload,
  PolymarketHoldersPayload,
  PolymarketInterval,
  PolymarketMarket,
  PolymarketTopic,
  PolymarketWhalesPayload,
} from "@/lib/polymarket/types";

/**
 * Polymarket 마켓 목록 — 상단 nav 칩을 누르면 내려오는 팝오버에 산다.
 *
 * 목록은 제목·확률·24시간 변동·미니 그래프만 둔다. 한 줄을 누르면 보고서 창이 열리고
 * 그 창에서 그래프·근거·보유자·큰손 체결을 본다. 첫 진입에는 거래가 크고 많이 움직인
 * 마켓 하나를 자동으로 크게 연다(닫으면 다시 열지 않는다).
 *
 * 목록과 실시간 값은 `feed` 하나에서 받는다 — 상단 칩과 같은 배열이라 숫자가 어긋나지 않는다.
 *
 * 2026-12-19: 마켓 탭 위에 「실물 선행신호 ↔ 시장 시차」 띠를 두고, 줄·상세 그래프마다 걸린
 * 신호 배지와 인사이트 한 줄을 붙였다(시장 보드와 같은 계산). 읽기 전용이다. 주문·지갑·서명 경로는 없다.
 */

const FOCUS_DISMISS_KEY = "cv-polymarket-focus-dismissed-v1";

/** 선물 시세를 아직 못 받았을 때 쓰는 빈 묶음 — 화면은 선물 줄을 그리지 않는다 */
const NO_QUOTES: ReadonlyMap<string, FuturesQuote> = new Map();

/** 목록 위쪽의 원천 칸 — Polymarket / Kalshi / 두 시장 괴리 */
const SOURCE_LABEL = {
  polymarket: { ko: "폴리마켓", en: "Polymarket" },
  kalshi: { ko: "칼시", en: "Kalshi" },
  spread: { ko: "칼시 비교", en: "vs Kalshi" },
} as const;

function focusWasDismissed(): boolean {
  try {
    return window.localStorage.getItem(FOCUS_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberFocusDismissed(): void {
  try {
    window.localStorage.setItem(FOCUS_DISMISS_KEY, "1");
  } catch {
    // 저장 못 해도 이번 방문에는 닫힌 채로 둔다
  }
}

const TOPIC_LABEL: Record<PolymarketTopic, { ko: string; en: string }> = {
  maritime: { ko: "해협·공역", en: "Chokepoint" },
  conflict: { ko: "전선·휴전", en: "Conflict" },
  leadership: { ko: "지도부", en: "Leadership" },
  other: { ko: "기타", en: "Other" },
};

export function PolymarketPanel({
  lang,
  compact = false,
  feed,
  onGoToLocation,
  focusMarketId = null,
  onFocusConsumed,
  autoOpenHeadline = true,
  onLiveFocusChange,
  autoOpenAlerts = false,
  onToggleAutoOpenAlerts,
  spikeSoundOn = true,
  onToggleSpikeSound,
  spikeRule,
  onChangeSpikeRule,
  kalshi = null,
  futures = null,
  active = true,
  news = [],
}: {
  lang: LabelLanguage;
  compact?: boolean;
  /** 목록·실시간 값의 유일한 출처 — 상단 칩과 같은 객체를 읽는다 */
  feed: PolymarketFeed;
  onGoToLocation?: (lat: number, lng: number) => void;
  /** 양피지 등 바깥에서 특정 마켓을 열어 달라고 할 때 */
  focusMarketId?: string | null;
  onFocusConsumed?: () => void;
  /** 첫 진입에 대표 마켓을 한 번 크게 연다(창을 닫은 적 있으면 열지 않는다) */
  autoOpenHeadline?: boolean;
  /** 보고서 창으로 크게 본 마켓의 토큰 — 팝오버가 닫혀도 그 마켓은 계속 받는다 */
  onLiveFocusChange?: (tokenId: string | null) => void;
  /** 급변 감지 때 그래프 창까지 바로 열지 — 알림 카드와 같은 설정을 본다 */
  autoOpenAlerts?: boolean;
  onToggleAutoOpenAlerts?: () => void;
  /** 급변 알림음 — 앱 전체 음소거와 따로 둔다 */
  spikeSoundOn?: boolean;
  onToggleSpikeSound?: () => void;
  spikeRule?: SpikeRule;
  onChangeSpikeRule?: (next: SpikeRule) => void;
  /** Kalshi 목록과 Polymarket 짝 — 없으면 Polymarket만 보인다 */
  kalshi?: KalshiFeed | null;
  /** WTI·브렌트·VIX·금·달러지수 시세 — 없으면 선물 줄을 그리지 않는다 */
  futures?: FuturesQuotes | null;
  /** 창이 열려 있을 때만 실물 선행신호(Lead-Lag) 피드를 받는다 */
  active?: boolean;
  /** 속보(전선 격화) 신호 원료 — 상단 배너·급변 카드와 같은 목록을 쓴다 */
  news?: readonly LeadLagNewsItem[];
}) {
  const en = lang === "en";

  const [topic, setTopic] = useState<PolymarketTopic | "all">("all");
  /** 목록 / 전체 고래 테이프 / 지난 판정 적중 기록 */
  const [view, setView] = useState<"markets" | "tape" | "record">("markets");
  /** 어느 시장 목록을 볼지 — 두 시장을 각자 보고, 짝이 맞은 것만 모아 보기도 한다 */
  const [source, setSource] = useState<"polymarket" | "kalshi" | "spread">("polymarket");
  /** 근거를 펼친 Kalshi 마켓 ticker */
  const [expandedKalshi, setExpandedKalshi] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusOpen, setFocusOpen] = useState(false);
  const [intervalId, setIntervalSel] = useState<PolymarketInterval>("1w");
  const [history, setHistory] = useState<PolymarketHistoryPayload | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [evidence, setEvidence] = useState<PolymarketEvidencePayload | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [holders, setHolders] = useState<PolymarketHoldersPayload | null>(null);
  const [holdersLoading, setHoldersLoading] = useState(false);
  const [whales, setWhales] = useState<PolymarketWhalesPayload | null>(null);
  const [whalesLoading, setWhalesLoading] = useState(false);
  const [selectedPin, setSelectedPin] = useState<number | null>(null);
  const autoOpened = useRef(false);

  const { payload, markets, loading, listError } = feed;
  const filtered = useMemo(
    () => (topic === "all" ? markets : markets.filter((m) => m.topic === topic)),
    [markets, topic],
  );

  const kalshiMarkets = kalshi?.markets ?? [];
  const filteredKalshi = useMemo(
    () => (topic === "all" ? kalshiMarkets : kalshiMarkets.filter((m) => m.topic === topic)),
    [kalshiMarkets, topic],
  );

  // 실물 선행신호 ↔ 시장 시차 — 창이 열려 있을 때만 받아 온 피드에서 마켓별로 묶는다
  const leadLag = useLeadLagSignals({ enabled: active, lang, news });
  const leadLagTop = useMemo(
    () => evaluateLeadLagForMarkets(filtered, leadLag.signals, leadLag.now, en ? "en" : "ko", 3),
    [filtered, leadLag.signals, leadLag.now, en],
  );
  const leadLagByMarket = useMemo(
    () => leadLagByMarketId(filtered, leadLag.signals, leadLag.now, en ? "en" : "ko"),
    [filtered, leadLag.signals, leadLag.now, en],
  );
  const spreadMatches = kalshi?.matches ?? [];
  const quotes = futures?.quotes ?? NO_QUOTES;

  // selected는 실시간 값이 바뀔 때마다 새 객체가 된다. 자료를 다시 받는 효과가
  // 250ms마다 돌지 않게, 효과는 마켓 id로만 다시 걸고 객체는 ref에서 꺼내 쓴다.
  const selected = markets.find((m) => m.id === selectedId) ?? null;
  const selectedRef = useRef<PolymarketMarket | null>(null);
  selectedRef.current = selected;
  const selectedTokenId = selected?.tokenId ?? null;

  // 실시간 값은 목록 전체가 같은 소켓 한 벌에서 받는다. 이 패널은 그중 한 마켓만 본다.
  const live = feed.live.viewFor(selectedTokenId);
  const feedStale = feed.stale === true;
  const feedFetchedAt = feed.fetchedAt ?? payload?.fetchedAt ?? null;
  const selectedLivePrice = selectedTokenId ? feed.live.prices.get(selectedTokenId) : null;
  const livePriceStale = selectedLivePrice?.stale === true;

  // 보고서 창으로 크게 본 마켓은 팝오버가 닫혀도 계속 받는다
  useEffect(() => {
    onLiveFocusChange?.(focusOpen && selectedTokenId ? selectedTokenId : null);
  }, [focusOpen, selectedTokenId, onLiveFocusChange]);

  /**
   * 첫 진입 자동 열기 — 거래가 크고 많이 움직인 마켓 하나.
   * 사용자가 ✕로 닫은 적이 있으면 다시 열지 않는다.
   */
  useEffect(() => {
    if (!autoOpenHeadline || autoOpened.current || !payload || payload.markets.length === 0) return;
    autoOpened.current = true;
    if (focusWasDismissed()) return;
    const headline = pickHeadlineMarket(payload.markets);
    if (!headline) return;
    setSelectedId(headline.id);
    setFocusOpen(true);
  }, [payload, autoOpenHeadline]);

  // 바깥에서 지정한 마켓 — 목록이 늦게 와도 한 번은 적용한다
  useEffect(() => {
    if (!focusMarketId || !payload) return;
    const hit = payload.markets.find((m) => m.id === focusMarketId || m.eventId === focusMarketId);
    if (hit) {
      setSelectedId(hit.id);
      setFocusOpen(true);
    }
    onFocusConsumed?.();
  }, [focusMarketId, payload, onFocusConsumed]);

  /**
   * 마켓 하나의 자료 4종(시계열·근거·보유자·큰손 체결)을 한 번에 받는다.
   * 미리 받아 둔 값이 있으면 즉시 그려 주고, 네트워크는 뒤에서 새로 받는다
   * (창을 열 때 로딩 화면이 보이지 않게 하려는 것).
   */
  const dataCache = useRef(new Map<string, { history: PolymarketHistoryPayload | null; evidence: PolymarketEvidencePayload | null; holders: PolymarketHoldersPayload | null; whales: PolymarketWhalesPayload | null; at: number; interval: PolymarketInterval }>());
  const inflight = useRef(new Set<string>());

  const urlsFor = useCallback((market: PolymarketMarket, interval: PolymarketInterval) => {
    const historyParams = new URLSearchParams({
      tokenId: market.tokenId,
      interval,
      q: market.question,
      title: market.eventTitle,
      tags: market.tags,
    });
    const evidenceParams = new URLSearchParams({
      id: market.id,
      q: market.question,
      title: market.eventTitle,
      tags: market.tags,
      lang,
    });
    if (market.endDate) evidenceParams.set("endDate", market.endDate);
    evidenceParams.set("p", String(market.probability));
    if (market.change24h != null) evidenceParams.set("c", String(market.change24h));
    const holderParams = new URLSearchParams({
      eventId: market.eventId,
      tokenId: market.tokenId,
      p: String(market.probability),
      url: market.url,
      lang,
    });
    if (market.noTokenId) holderParams.set("noTokenId", market.noTokenId);
    const whaleParams = new URLSearchParams({ conditionId: market.conditionId ?? "" });
    return {
      history: `/api/polymarket/history?${historyParams.toString()}`,
      evidence: `/api/polymarket/evidence?${evidenceParams.toString()}`,
      holders: `/api/polymarket/holders?${holderParams.toString()}`,
      whales: market.conditionId ? `/api/polymarket/whales?${whaleParams.toString()}` : null,
    };
  }, [lang]);

  const loadMarket = useCallback(async (market: PolymarketMarket, interval: PolymarketInterval) => {
    const key = `${market.id}:${interval}`;
    const urls = urlsFor(market, interval);
    const [history, evidence, holders, whales] = await Promise.allSettled([
      fetch(urls.history).then((res) => res.json() as Promise<PolymarketHistoryPayload>),
      fetch(urls.evidence).then((res) => res.json() as Promise<PolymarketEvidencePayload>),
      fetch(urls.holders).then((res) => res.json() as Promise<PolymarketHoldersPayload>),
      urls.whales ? fetch(urls.whales).then((res) => res.json() as Promise<PolymarketWhalesPayload>) : Promise.resolve(null),
    ]);
    const data = {
      history: history.status === "fulfilled" ? history.value : null,
      evidence: evidence.status === "fulfilled" && evidence.value && "official" in evidence.value ? evidence.value : null,
      holders: holders.status === "fulfilled" && holders.value && "notes" in holders.value ? holders.value : null,
      whales: whales.status === "fulfilled" ? ((whales.value as PolymarketWhalesPayload | null) ?? null) : null,
      at: Date.now(),
      interval,
    };
    dataCache.current.set(key, data);
    return data;
  }, [urlsFor]);

  /** 미리 받기 — 호버·포커스, 첫 목록 로드 뒤 상위 몇 건 */
  const prefetch = useCallback(
    (market: PolymarketMarket) => {
      const key = `${market.id}:${intervalId}`;
      const hit = dataCache.current.get(key);
      if (hit && Date.now() - hit.at < 90_000) return;
      if (inflight.current.has(key)) return;
      inflight.current.add(key);
      void loadMarket(market, intervalId).finally(() => inflight.current.delete(key));
    },
    [intervalId, loadMarket],
  );

  // 목록이 오면 대표 마켓과 상위 4건을 미리 받아 둔다 (첫 자동 열기 포함)
  useEffect(() => {
    if (!payload || payload.markets.length === 0) return;
    const headline = pickHeadlineMarket(payload.markets);
    // 약한 기기에서는 대표 마켓 하나만 미리 받는다(요청 20건이 한꺼번에 나가면 메모리가 모자란다)
    const top = deviceFitsExtras() ? payload.markets.slice(0, 4) : [];
    const list = headline && !top.some((m) => m.id === headline.id) ? [headline, ...top] : top;
    for (const market of list) prefetch(market);
  }, [payload, prefetch]);

  useEffect(() => {
    const market = selectedRef.current;
    if (!market) {
      setHistory(null);
      setEvidence(null);
      setHolders(null);
      setWhales(null);
      setSelectedPin(null);
      return undefined;
    }
    let alive = true;
    setSelectedPin(null);

    const key = `${market.id}:${intervalId}`;
    const cached = dataCache.current.get(key);
    const fresh = cached && Date.now() - cached.at < 90_000;
    if (cached) {
      // 미리 받아 둔 값으로 즉시 그린다 — 창이 열리는 순간 근거가 이미 있다
      setHistory(cached.history);
      setEvidence(cached.evidence);
      setHolders(cached.holders);
      setWhales(cached.whales);
    }
    setHistoryLoading(!cached?.history);
    setEvidenceLoading(!cached?.evidence);
    setHoldersLoading(!cached?.holders);
    setWhalesLoading(!cached?.whales && Boolean(market.conditionId));
    if (!cached) {
      setEvidence(null);
      setHolders(null);
      setWhales(null);
    }
    if (fresh) return () => {
      alive = false;
    };

    setHistoryLoading(!cached?.history);
    void loadMarket(market, intervalId).then((data) => {
      if (!alive) return;
      if (data.history) setHistory(data.history);
      if (data.evidence) setEvidence(data.evidence);
      if (data.holders) setHolders(data.holders);
      if (data.whales) setWhales(data.whales);
      setHistoryLoading(false);
      setEvidenceLoading(false);
      setHoldersLoading(false);
      setWhalesLoading(false);
    });

    return () => {
      alive = false;
    };
  }, [selectedId, selectedTokenId, intervalId, loadMarket]);

  const openMarket = (market: PolymarketMarket) => {
    setSelectedId(market.id);
    setFocusOpen(true);
  };
  const closeFocus = () => {
    setFocusOpen(false);
    rememberFocusDismissed();
  };

  const shownProbability = live.price ?? selected?.probability ?? null;
  const liveStatus = feed.live.status;
  /** 지금 고른 Polymarket 마켓과 짝이 맞은 Kalshi 마켓 */
  const selectedMatch = selected ? (kalshi?.matchForPolymarket(selected.id) ?? null) : null;

  return (
    <section
      aria-label={en ? "Prediction markets from Polymarket" : "Polymarket 예측 시장"}
      className={`${compact ? "text-micro" : ""} w-full`}
      style={{ background: PM_PAPER, color: PM_INK }}
      data-polymarket-panel
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-2" style={{ borderColor: PM_RULE }}>
        <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: liveStatus === "live" ? PM_OK : PM_RULE }} />
        <span className="min-w-0 flex-1 truncate font-mono text-micro uppercase tracking-[0.14em]">{en ? "Prediction markets · Polymarket" : "예측 시장 · POLYMARKET"}</span>
        {onToggleAutoOpenAlerts ? (
          <button
            type="button"
            onClick={onToggleAutoOpenAlerts}
            aria-pressed={autoOpenAlerts}
            title={
              en
                ? "Open a market's chart as soon as it jumps"
                : "마켓이 크게 움직이면 그래프 창을 바로 연다"
            }
            className="shrink-0 border px-1.5 py-0.5 font-mono text-micro"
            style={
              autoOpenAlerts
                ? { borderColor: PM_INK, background: PM_INK, color: PM_PAPER }
                : { borderColor: PM_RULE, color: PM_MUTED }
            }
            data-polymarket-auto-open
          >
            {en ? "Auto-open" : "창 바로 열기"}
          </button>
        ) : null}
        {spikeRule && onChangeSpikeRule ? (
          <SpikeRuleControl rule={spikeRule} onChange={onChangeSpikeRule} en={en} />
        ) : null}
        <span className="shrink-0 font-mono text-micro" style={{ color: livePriceStale || feedStale ? PM_ALERT : PM_FAINT }} data-pm-live-status>
          {liveStatus === "live"
            ? en
              ? `live · ${feed.live.subscribed}`
              : `실시간 · ${feed.live.subscribed}`
            : liveStatus === "polling"
              ? en
                ? "polling"
                : "폴링"
              : en
                ? "list"
                : "목록"}
        </span>
        {feedStale || payload?.source === "stale" || livePriceStale ? (
          <span
            className="shrink-0 border px-1 font-mono text-micro"
            style={{ borderColor: PM_ALERT, color: PM_ALERT }}
            data-pm-stale-badge
            title={
              feedFetchedAt
                ? en
                  ? `Cached or stale value — fetched ${formatUtcShort(feedFetchedAt)}`
                  : `지연·캐시 값 — 실제 수집 ${formatUtcShort(feedFetchedAt)}`
                : en
                  ? "Cached or stale value"
                  : "지연·캐시 값"
            }
          >
            {en ? "delayed · cached" : "지연 · 캐시"}
            {feedFetchedAt ? ` ${formatUtcShort(feedFetchedAt)}` : ""}
          </span>
        ) : null}
      </div>

      {view === "markets" ? (
        <LeadLagRadarStrip
          evaluations={leadLagTop}
          lang={lang}
          variant="paper"
          onOpenMarket={(marketId) => {
            const hit = markets.find((market) => market.id === marketId);
            if (hit) openMarket(hit);
          }}
        />
      ) : null}
      {/* 매크로 신호 — 회의별 금리 경로, 장단기 금리차, 사안별 원자재 */}
      <MacroSignalStrip lang={lang} markets={filtered} />
      {/* 중앙은행 직통 — Fed·ECB·BOJ 공식 RSS 발표 */}
      <CentralBankFeedStrip lang={lang} onGoToLocation={onGoToLocation} />

      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5" style={{ borderColor: PM_RULE }}>
        {(["markets", "tape", "record"] as const).map((id) => {
          const on = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-pressed={on}
              className="border px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.08em]"
              style={on ? { borderColor: PM_INK, color: PM_INK } : { borderColor: PM_RULE, color: PM_MUTED }}
              data-pm-view={id}
            >
              {id === "markets"
                ? en
                  ? "Markets"
                  : "마켓"
                : id === "tape"
                  ? en
                    ? "Whale tape"
                    : "고래 테이프"
                  : en
                    ? "Track record"
                    : "적중 기록"}
            </button>
          );
        })}
        <span className="mx-0.5 h-3 w-[1px]" style={{ background: PM_RULE }} aria-hidden />
        {view === "markets" ? (
          <>
            {(["polymarket", "kalshi", "spread"] as const).map((id) => {
              const on = source === id;
              const count = id === "spread" ? spreadMatches.length : null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSource(id)}
                  aria-pressed={on}
                  className="border px-1.5 py-0.5 font-mono text-micro"
                  style={on ? { borderColor: PM_INK, color: PM_INK } : { borderColor: PM_RULE, color: PM_MUTED }}
                  data-pm-source={id}
                >
                  {en ? SOURCE_LABEL[id].en : SOURCE_LABEL[id].ko}
                  {count != null && count > 0 ? ` ${count}` : ""}
                </button>
              );
            })}
            <span className="mx-0.5 h-3 w-[1px]" style={{ background: PM_RULE }} aria-hidden />
          </>
        ) : null}
        {view === "markets"
          ? (["all", "maritime", "conflict", "leadership"] as const).map((id) => {
              const on = topic === id;
              const label = id === "all" ? (en ? "All" : "전체") : en ? TOPIC_LABEL[id].en : TOPIC_LABEL[id].ko;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTopic(id)}
                  aria-pressed={on}
                  className="border px-1.5 py-0.5 text-micro"
                  style={on ? { borderColor: PM_INK, background: PM_INK, color: PM_PAPER } : { borderColor: PM_RULE, color: PM_MUTED }}
                >
                  {label}
                </button>
              );
            })
          : null}
        <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
          {view !== "markets"
            ? ""
            : source === "kalshi"
              ? `${filteredKalshi.length}/${kalshiMarkets.length}`
              : source === "spread"
                ? `${spreadMatches.length}`
                : payload
                  ? `${filtered.length}/${markets.length}`
                  : ""}
        </span>
      </div>

      {/* 마켓 탭 맨 위 — 다가오는 매크로 일정과 붙는 Polymarket 확률 그래프 */}
      {view === "markets" ? <MacroCountdownStrip lang={lang} /> : null}

      {view === "tape" ? <PolymarketWhaleTape lang={lang} markets={markets} onOpenMarket={openMarket} /> : null}
      {view === "record" ? <PolymarketTrackRecord lang={lang} /> : null}

      {/* 폴리마켓 목록 위 — 칼시와 같은 질문 짝 요약, 누르면 나란히 보기(2026-12-27 필성 「칼시랑 비교할 수 있도록」) */}
      {view === "markets" && source === "polymarket" && spreadMatches.length > 0 ? (
        <button
          type="button"
          onClick={() => setSource("spread")}
          data-pm-compare-strip
          className="flex w-full flex-wrap items-baseline gap-x-2 border-b px-3 py-1.5 text-left font-mono text-micro"
          style={{ borderColor: PM_RULE, color: PM_MUTED }}
        >
          <span className="font-semibold uppercase tracking-[0.08em]" style={{ color: PM_INK }}>
            {en ? "vs Kalshi" : "칼시 비교"}
          </span>
          <span>
            {en ? "pairs" : "짝"} {summarizeCompare(spreadMatches).count} · {en ? "mean gap" : "평균 괴리"}{" "}
            {summarizeCompare(spreadMatches).meanAbsPp ?? "—"}%p
          </span>
          {(() => {
            const widest = spreadMatches.reduce<(typeof spreadMatches)[number] | null>(
              (best, row) => (best == null || Math.abs(row.spreadPp) > Math.abs(best.spreadPp) ? row : best),
              null,
            );
            return widest ? (
              <span className="min-w-0 truncate" style={{ color: PM_BODY }}>
                {en ? "widest" : "최대"}{" "}
                <span className="font-semibold tabular-nums" style={{ color: widest.spreadPp > 0 ? PM_OK : widest.spreadPp < 0 ? PM_ALERT : PM_FAINT }}>
                  {formatSpreadPoints(widest.spreadPp)}
                </span>{" "}
                {widest.polymarketQuestion}
              </span>
            ) : null;
          })()}
          <span className="ml-auto" style={{ color: PM_INK }}>
            {en ? "side by side ▸" : "나란히 보기 ▸"}
          </span>
        </button>
      ) : null}

      {view !== "markets" ? null : source === "kalshi" ? (
        filteredKalshi.length === 0 ? (
          <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }}>
            {kalshi?.loading
              ? en
                ? "Loading Kalshi markets…"
                : "Kalshi 마켓을 불러오는 중…"
              : kalshi?.error
                ? en
                  ? "Kalshi markets could not be loaded."
                  : "Kalshi 마켓을 받지 못했습니다."
                : en
                  ? "No live geopolitics market in this group."
                  : "이 갈래에서 지금 움직이는 Kalshi 마켓이 없습니다."}
          </p>
        ) : (
          <ul className={`${compact ? "max-h-[22rem]" : "max-h-[42vh]"} overflow-y-auto`}>
            {filteredKalshi.map((market) => (
              <KalshiListRow
                key={market.ticker}
                market={market}
                en={en}
                selected={expandedKalshi === market.ticker}
                match={spreadMatches.find((row) => row.kalshiTicker === market.ticker) ?? null}
                quotes={quotes}
                onToggle={() => setExpandedKalshi((prev) => (prev === market.ticker ? null : market.ticker))}
              />
            ))}
          </ul>
        )
      ) : view !== "markets" ? null : source === "spread" ? (
        <PredictionCompareTable
          matches={spreadMatches}
          en={en}
          loading={Boolean(kalshi?.loading)}
          onOpenPolymarket={(id) => {
            setSource("polymarket");
            setSelectedId(id);
            setFocusOpen(true);
          }}
        />
      ) : loading ? (
        <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }}>
          {en ? "Loading markets…" : "마켓을 불러오는 중…"}
        </p>
      ) : filtered.length === 0 ? (
        <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }}>
          {listError
            ? en
              ? "Polymarket markets could not be loaded."
              : "Polymarket 마켓을 받지 못했습니다."
            : en
              ? "No live geopolitics market in this group."
              : "이 갈래에서 지금 움직이는 마켓이 없습니다."}
        </p>
      ) : (
        <ul className={`${compact ? "max-h-[22rem]" : "max-h-[42vh]"} overflow-y-auto`}>
          {filtered.map((market) => (
            <PolymarketListRow
              key={market.id}
              market={market}
              en={en}
              topicLabel={en ? TOPIC_LABEL[market.topic].en : TOPIC_LABEL[market.topic].ko}
              selected={market.id === selectedId}
              spark={feed.sparkFor(market.tokenId)}
              onOpen={() => openMarket(market)}
              onPrefetch={() => prefetch(market)}
              kalshiMatch={kalshi?.matchForPolymarket(market.id) ?? null}
              futures={futures?.quotes ?? null}
              leadLag={leadLagByMarket.get(market.id) ?? null}
            />
          ))}
        </ul>
      )}

      {view !== "record" && selected ? (
        <div className="border-t" style={{ borderColor: PM_RULE }} data-polymarket-detail>
          <div className="px-3 py-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums">
                {formatProbabilityPercent(shownProbability)}
              </span>
              {livePriceStale ? (
                <span className="font-mono text-micro" style={{ color: PM_ALERT }} data-pm-price-stale>
                  {en ? "delayed" : "지연"}
                </span>
              ) : null}
              <span className="font-mono text-micro" style={{ color: PM_MUTED }}>
                {formatChangePoints(selected.change24h)}
              </span>
              <button
                type="button"
                onClick={() => setFocusOpen(true)}
                className="ml-auto border px-2 py-0.5 font-mono text-micro"
                style={{ borderColor: PM_INK, color: PM_INK }}
              >
                {en ? "Open report" : "보고서 열기"}
              </button>
            </div>
            {selected ? (
              <LeadLagBadge evaluation={leadLagByMarket.get(selected.id) ?? null} lang={lang} variant="paper" />
            ) : null}
            {history ? (
              <>
                <PolymarketChart
                  points={history.points}
                  inflections={history.inflections}
                  pins={history.pins}
                  interval={history.interval}
                  lang={lang}
                  livePrice={live.price}
                  liveAt={livePriceStale ? null : live.asOf}
                  selectedPin={null}
                  onSelectPin={() => undefined}
                  emptyText={en ? "No price history." : "시계열이 없습니다."}
                  ariaLabel={en ? "Probability history" : "확률 추이"}
                  height={92}
                />
                {history.source === "stale" ? (
                  <p className="mt-0.5 px-1 font-mono text-micro" style={{ color: PM_ALERT }} data-pm-history-stale>
                    {en
                      ? `Stale price history — last fetched ${formatUtcShort(history.fetchedAt) ?? "time unknown"}`
                      : `지연된 시계열 — 마지막 수집 ${formatUtcShort(history.fetchedAt) ?? "시각 미확인"}`}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="px-1 py-1.5 text-micro" style={{ color: PM_MUTED }}>
                {historyLoading ? (en ? "Loading price history…" : "시계열을 불러오는 중…") : en ? "No price history." : "시계열이 없습니다."}
              </p>
            )}
            {evidence?.conclusion ? (
              <p className="mt-1 line-clamp-3 text-micro leading-snug" style={{ color: PM_BODY }}>
                {evidence.conclusion}
              </p>
            ) : null}
            {selectedMatch || (futures && futures.quotes.size > 0) ? (
              <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono text-micro" data-pm-spread-strip>
                {selectedMatch ? (
                  <>
                    <span
                      style={{ color: PM_MUTED }}
                      title={
                        en
                          ? "Snapshot basis for the spread — not the live probability shown above"
                          : "괴리 계산 스냅샷 기준 — 위에 크게 보이는 실시간 확률과 다를 수 있습니다"
                      }
                      data-pm-spread-snapshot
                    >
                      {en ? "Polymarket (snapshot)" : "폴리마켓(스냅샷)"} {formatProbabilityPercent(selectedMatch.polymarketProbability)}
                    </span>
                    <span aria-hidden style={{ color: PM_RULE }}>
                      ·
                    </span>
                    <a
                      href={selectedMatch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-dotted underline-offset-2"
                      style={{ color: PM_MUTED }}
                    >
                      {en ? "Kalshi" : "칼시"} {formatProbabilityPercent(selectedMatch.kalshiProbability)}
                    </a>
                    <span className="font-semibold tabular-nums" style={{ color: selectedMatch.spreadPp > 0 ? PM_OK : selectedMatch.spreadPp < 0 ? PM_ALERT : PM_FAINT }}>
                      {formatSpreadPoints(selectedMatch.spreadPp)}
                    </span>
                    {selectedMatch.polymarketAsOf || selectedMatch.kalshiAsOf ? (
                      <span className="w-full text-micro" style={{ color: PM_FAINT }} data-pm-spread-asof>
                        {en ? "snapshot" : "스냅샷"} · {en ? "Polymarket" : "폴리"}{" "}
                        {formatUtcShort(selectedMatch.polymarketAsOf) ?? "?"} · {en ? "Kalshi" : "칼시"}{" "}
                        {formatUtcShort(selectedMatch.kalshiAsOf) ?? "?"}
                      </span>
                    ) : null}
                  </>
                ) : null}
                <FuturesStrip
                  text={`${selected.question} ${selected.eventTitle} ${selected.tags} ${selectedMatch?.kalshiQuestion ?? ""}`}
                  quotes={quotes}
                  en={en}
                  max={2}
                  className="ml-auto"
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : view === "record" ? null : (
        <p className="border-t px-3 py-2 text-micro leading-snug" style={{ borderColor: PM_RULE, color: PM_MUTED }}>
          {en
            ? "Pick a market to open its probability history, key evidence and order book."
            : "마켓을 고르면 확률 추이·핵심 근거·호가창을 보고서 창으로 보여 줍니다."}
        </p>
      )}

      {focusOpen && selected && typeof document !== "undefined"
        ? createPortal(
            <PolymarketFocusModal
              lang={lang}
              market={selected}
              probability={shownProbability}
              change24h={selected.change24h}
              live={live}
              history={history}
              historyLoading={historyLoading}
              interval={intervalId}
              onIntervalChange={setIntervalSel}
              evidence={evidence}
              evidenceLoading={evidenceLoading}
              holders={holders}
              holdersLoading={holdersLoading}
              whales={whales}
              whalesLoading={whalesLoading}
              selectedPin={selectedPin}
              onSelectPin={(t) => {
                setSelectedPin(t);
                // 핀을 고를 때만 아주 짧은 틱 — 음소거면 조용히 넘어간다
                if (t != null && spikeSoundOn) emitPinTickSound();
              }}
              soundMuted={!spikeSoundOn}
              onToggleSound={onToggleSpikeSound ?? (() => undefined)}
              onClose={closeFocus}
              onGoToLocation={onGoToLocation}
            />,
            document.body,
          )
        : null}

      <p className="border-t px-3 py-2 text-micro leading-snug" style={{ borderColor: PM_RULE, color: PM_FAINT }}>
        <PaperLabel>{en ? "Read only" : "읽기 전용"}</PaperLabel>{" "}
        {en
          ? "Market prices from Polymarket, not a call to trade. No orders can be placed here."
          : "확률은 Polymarket 참여자들이 매긴 가격입니다. 매매를 권하지 않고, 주문도 넣을 수 없습니다."}
      </p>
    </section>
  );
}
