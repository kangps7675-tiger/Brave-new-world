"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import { formatTickerChangePercent, type StockTickerItem } from "@/lib/stockTickers";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { visibleInterval } from "@/lib/visibleInterval";
import { evaluateMarketFearAxis, type MarketFearAxisResult, type MarketFearState } from "@/lib/marketFearAxis";
import {
  detectStateMediaToneSync,
  formatOutletAssessmentLine,
  stateMediaToneSyncStatusLabel,
  toneDirectionLabel,
} from "@/lib/stateMediaToneSync";
import {
  getTravelAdvisoryState,
  refreshTravelAdvisories,
  subscribeTravelAdvisories,
} from "@/lib/travelAdvisoryClient";
import {
  getRememberedSpotlightTargets,
  subscribeSpotlightTargets,
} from "@/lib/convergenceSpotlight";
import { UnifiedPreEventTimelineCard } from "@/components/globe/UnifiedPreEventTimelineCard";
import { FourAxisConvergenceCard } from "@/components/globe/FourAxisConvergenceCard";
import {
  buildLivePreEventTimeline,
  marketFearReadingTitle,
  marketFearStateLabel,
  stateMediaToneDocumentsFromFeed,
} from "@/lib/preEventTimelineFeed";

/**
 * 「조기 징후」 패널 — ① D-Day 역순 통합 타임라인 · 시장 공포 축 · 국영통신사 동시 논조 변화.
 *
 *  1) D-Day 역순 통합 타임라인 카드 — 지금 화면이 이미 들고 있는 다섯 축(여행경보 급상향 ·
 *     수렴 경보 · 속보 · 국영통신사 논조 · 시장 공포)만 `buildUnifiedPreEventTimeline`으로 맞춘다.
 *     자료가 없는 축은 빈 배열 그대로 — 「관측 없음」으로 정직하게 남는다.
 *  2) 시장 공포 지표 독립 축 — `/api/stock-tickers` 응답(무료 시세, 5분 공유 캐시)을
 *     `evaluateMarketFearAxis`로 평가한 결과. 추가 유료 API·LLM 호출 0건. 투자 권유 없음.
 *  3) 국영통신사 동시 논조 변화 — 뉴스스트림의 국영 피드(`stateMedia`)로
 *     `detectStateMediaToneSync`를 돌린 결과. 2곳 이상 같은 방향 급변일 때만 타임라인에 한 건 들어간다.
 *
 * 새 요청은 `/api/stock-tickers`(기존 라우트, 공유 캐시) 하나뿐이다. 여행경보는 이미 받아 둔
 * 저장소(`travelAdvisoryClient`)가 비어 있을 때만 기존 라우트를 한 번 부른다(10분 TTL).
 * 영문 모드에서 한글 문구는 나오지 않는다 — 모든 라벨을 언어별로 고른다.
 */

/** 시세 공유 캐시 TTL — `/api/stock-tickers` 서버 캐시와 같은 5분 */
export const UNIFIED_PRE_EVENT_TICKERS_TTL_MS = 5 * 60_000;

type TickerSnapshot = {
  status: "loading" | "ok" | "error";
  items: StockTickerItem[];
};

function useStockTickerSnapshot(enabled: boolean): TickerSnapshot {
  const [snap, setSnap] = useState<TickerSnapshot>({ status: "loading", items: [] });

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    void fetchClientJson<{ tickers?: StockTickerItem[] }>("/api/stock-tickers", {
      ttlMs: UNIFIED_PRE_EVENT_TICKERS_TTL_MS,
    }).then((payload) => {
      if (!alive) return;
      const items = Array.isArray(payload?.tickers) ? payload.tickers : null;
      if (!items) {
        setSnap((cur) => (cur.status === "ok" ? cur : { status: "error", items: [] }));
        return;
      }
      setSnap({ status: "ok", items });
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  return snap;
}

const STATE_CHIP_CLASS: Record<MarketFearState, string> = {
  active: "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText",
  clear: "border-cv-termLine bg-cv-termRaised text-cv-termText2",
  unavailable: "border-cv-termLine bg-cv-termBg text-cv-termMuted",
};

export type UnifiedPreEventTimelinePanelProps = {
  lang: LabelLanguage;
  /** 이미 들고 있는 속보 풀 — 타임라인의 속보 축 */
  newsPool?: readonly NewsStreamItem[] | null;
  /** 뉴스스트림의 국영 피드(`payload.stateMedia`) — 국영통신사 논조 축 */
  stateMediaFeed?: readonly NewsStreamItem[] | null;
  /** 보이는 동안에만 시세를 읽는다 */
  enabled?: boolean;
  compact?: boolean;
  className?: string;
};

export function UnifiedPreEventTimelinePanel({
  lang,
  newsPool,
  stateMediaFeed,
  enabled = true,
  compact = false,
  className = "",
}: UnifiedPreEventTimelinePanelProps) {
  const en = lang === "en";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => visibleInterval(() => setNow(Date.now()), 60_000), []);

  const travelState = useSyncExternalStore(
    subscribeTravelAdvisories,
    getTravelAdvisoryState,
    getTravelAdvisoryState,
  );
  const convergenceAlerts = useSyncExternalStore(
    subscribeSpotlightTargets,
    getRememberedSpotlightTargets,
    getRememberedSpotlightTargets,
  );

  /** 여행경보 저장소가 비어 있을 때만 기존 라우트를 한 번 부른다(10분 TTL·중복 요청 합치기) */
  useEffect(() => {
    if (!enabled) return;
    if (getTravelAdvisoryState().fetchedAt == null) void refreshTravelAdvisories();
  }, [enabled]);

  const tickers = useStockTickerSnapshot(enabled);
  const marketFear = useMemo<MarketFearAxisResult | null>(() => {
    if (tickers.status !== "ok") return null;
    return evaluateMarketFearAxis(tickers.items);
  }, [tickers]);

  const stateMediaDocs = useMemo(
    () => stateMediaToneDocumentsFromFeed(stateMediaFeed),
    [stateMediaFeed],
  );
  const stateMediaSync = useMemo(
    () => detectStateMediaToneSync(stateMediaDocs, { nowMs: now }),
    [stateMediaDocs, now],
  );

  const timeline = useMemo(
    () =>
      buildLivePreEventTimeline({
        nowMs: now,
        lang,
        travelAdvisories: travelState.payload?.items ?? [],
        convergenceAlerts,
        newsItems: newsPool ?? [],
        marketFear,
        stateMediaSync,
      }),
    [now, lang, travelState.payload, convergenceAlerts, newsPool, marketFear, stateMediaSync],
  );

  const fearState: MarketFearState = marketFear?.state ?? "unavailable";
  const fearDetail = marketFear
    ? en
      ? marketFear.detailEn
      : marketFear.detailKo
    : tickers.status === "loading"
      ? en
        ? "Loading market quotes…"
        : "시세를 불러오는 중…"
      : tickers.status === "error"
        ? en
          ? "Market quotes unavailable — no verdict without ^VIX, ^OVX, crude and gold quotes."
          : "시세 응답 없음 — ^VIX·^OVX·원유·금 시세를 받지 못해 판정하지 않았다."
        : en
          ? "No market price data — no verdict without ^VIX, ^OVX, crude and gold quotes."
          : "시장 가격 자료 없음 — ^VIX·^OVX·원유·금 시세를 받지 못해 판정하지 않았다.";

  const syncStatusLabel = stateMediaToneSyncStatusLabel(stateMediaSync.status, lang);
  const syncSummary = en ? stateMediaSync.summary.en : stateMediaSync.summary.ko;
  const syncNote = en ? stateMediaSync.note.en : stateMediaSync.note.ko;
  const evidenceQuotes = stateMediaSync.evidenceQuotes.slice(0, 4);
  const outlets = stateMediaSync.outlets.slice(0, 6);

  return (
    <section
      data-unified-pre-event-panel
      data-unified-pre-event-lang={lang}
      className={`space-y-2 font-mono text-cv-termText ${compact ? "p-1.5" : "p-2"} ${className}`.trim()}
    >
      <UnifiedPreEventTimelineCard timeline={timeline} lang={lang} />

      {/* 4축 수렴 사다리 — 같은 패널이 이미 들고 있는 여행경보·속보·수렴 경보만으로 계산. 새 요청 0건 */}
      <FourAxisConvergenceCard
        now={now}
        lang={lang}
        travelAdvisories={travelState.payload?.items ?? []}
        newsItems={newsPool ?? []}
        convergenceAlerts={convergenceAlerts}
      />

      {/* 시장 공포 지표 독립 축 — /api/stock-tickers 무료 시세만 평가 */}
      <div
        data-market-fear-axis
        data-market-fear-state={fearState}
        className="rounded-[2px] border border-cv-termLine bg-cv-termPanel/95 p-3 font-mono text-cv-termText"
      >
        <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-micro font-semibold uppercase tracking-[0.12em] text-cv-termMuted">
            {en ? "MARKET FEAR AXIS · VIX · OVX · CRUDE · GOLD" : "시장 공포 축 · VIX · OVX · 원유 · 금"}
          </p>
          <span
            data-market-fear-state-label
            className={`ml-auto rounded-[2px] border px-1.5 py-0.5 text-micro font-semibold leading-none ${STATE_CHIP_CLASS[fearState]}`}
          >
            {marketFearStateLabel(fearState, lang)}
          </span>
        </header>
        <p data-market-fear-detail className="mt-1 text-micro leading-snug text-cv-termText2">
          {fearDetail}
        </p>

        {marketFear ? (
          <ul data-market-fear-readings className="mt-1.5 space-y-0.5 border-t border-cv-termLine/60 pt-1.5">
            {marketFear.readings.map((reading) => {
              const changeText =
                reading.changePercent != null
                  ? formatTickerChangePercent(reading.changePercent)
                  : reading.stale
                    ? en
                      ? "stale"
                      : "묵음"
                    : "—";
              return (
                <li
                  key={reading.id}
                  data-market-fear-reading={reading.id}
                  data-market-fear-triggered={reading.triggered ? "true" : "false"}
                  className="flex flex-wrap items-baseline gap-x-2 text-micro leading-snug"
                >
                  <span className={reading.triggered ? "font-bold text-cv-amberText" : "font-semibold text-cv-termText"}>
                    {reading.symbol}
                  </span>
                  <span className="text-cv-termText2">{en ? reading.labelEn : reading.labelKo}</span>
                  <span className={reading.triggered ? "text-cv-amberText" : "text-cv-termText2"}>{changeText}</span>
                  {reading.price != null ? (
                    <span className="tabular-nums text-cv-termMuted">{reading.price}</span>
                  ) : null}
                  {reading.asOf ? <span className="text-cv-termMuted">{reading.asOf}</span> : null}
                  {reading.triggered ? (
                    <span className="rounded-[2px] border border-cv-amber/60 px-1 leading-[1.4] text-cv-amberText">
                      {en ? "above threshold" : "기준 초과"}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {marketFear && marketFear.triggered.length > 0 ? (
          <ul data-market-fear-trigger-list className="mt-1.5 space-y-0.5">
            {marketFear.triggered.map((reading) => (
              <li key={reading.id} className="text-micro leading-snug text-cv-termText">
                {marketFearReadingTitle(reading, lang)}
              </li>
            ))}
          </ul>
        ) : null}

        {marketFear ? (
          <p data-market-fear-note className="mt-2 border-t border-cv-termLine/60 pt-1.5 text-micro leading-snug text-cv-termMuted">
            {en ? marketFear.note.en : marketFear.note.ko}
          </p>
        ) : null}
      </div>

      {/* 국영통신사 동시 논조 변화 — 국영 피드(stateMedia)만으로 사전 채점 */}
      <div
        data-state-media-tone-sync
        data-state-media-sync-status={stateMediaSync.status}
        data-state-media-doc-count={stateMediaDocs.length}
        className="rounded-[2px] border border-cv-termLine bg-cv-termPanel/95 p-3 font-mono text-cv-termText"
      >
        <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-micro font-semibold uppercase tracking-[0.12em] text-cv-termMuted">
            {en ? "STATE MEDIA SYNCHRONIZED TONE SHIFT" : "국영통신사 동시 논조 변화"}
          </p>
          <span
            data-state-media-sync-status-label
            className="ml-auto rounded-[2px] border border-cv-termLine bg-cv-termRaised px-1.5 py-0.5 text-micro font-semibold leading-none text-cv-termText2"
          >
            {syncStatusLabel}
          </span>
        </header>
        <p data-state-media-sync-summary className="mt-1 text-micro leading-snug text-cv-termText2">
          {syncSummary}
        </p>

        {evidenceQuotes.length > 0 ? (
          <ul data-state-media-sync-quotes className="mt-1.5 space-y-1 border-t border-cv-termLine/60 pt-1.5">
            {evidenceQuotes.map((quote, idx) => (
              <li
                key={`${quote.outletId}:${quote.publishedAt}:${idx}`}
                data-state-media-sync-quote={quote.outletId}
                className="text-micro leading-snug text-cv-termText"
              >
                <span className="font-semibold">{en ? quote.labelEn : quote.labelKo}</span>
                <span className="text-cv-amber">{` · ${toneDirectionLabel(quote.direction, lang)} · `}</span>
                <span>{`“${quote.quote}”`}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {outlets.length > 0 ? (
          <ul data-state-media-sync-outlets className="mt-1.5 space-y-0.5 border-t border-cv-termLine/60 pt-1.5">
            {outlets.map((outlet) => (
              <li
                key={outlet.outletId}
                data-state-media-sync-outlet={outlet.outletId}
                data-state-media-sync-shift={outlet.shift}
                className="text-micro leading-snug text-cv-termMuted"
              >
                {formatOutletAssessmentLine(outlet, lang)}
              </li>
            ))}
          </ul>
        ) : null}

        <p
          data-state-media-sync-note
          className="mt-2 border-t border-cv-termLine/60 pt-1.5 text-micro leading-snug text-cv-termMuted"
        >
          {syncNote}
        </p>
      </div>
    </section>
  );
}

export default UnifiedPreEventTimelinePanel;
