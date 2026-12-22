"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { usePreConflictConvergence } from "@/components/globe/hooks/usePreConflictConvergence";
import { useKalshiFeed } from "@/components/globe/kalshi/useKalshiFeed";
import { useBannerMarkets } from "@/components/globe/polymarket/usePolymarketNewsLinks";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import type { StackItem } from "@/lib/incidentStack/build";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  formatTickerChangePercent,
  tickerChangeTone,
  type StockTickerItem,
} from "@/lib/stockTickers";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { traderWatchPinKey, type TraderWatchPin } from "@/lib/traderWatchlist";
import {
  TRADER_WATCH_CAVEAT,
  TRADER_WATCH_EVIDENCE_EMPTY,
  TRADER_WATCH_EVIDENCE_LABEL,
  TRADER_WATCH_HINT,
  TRADER_WATCH_NO_ADVICE,
  TRADER_WATCH_NO_SYMBOLS,
  buildTraderWatchChips,
  buildTraderWatchDrilldown,
  type TraderWatchChipTone,
  type TraderWatchData,
  type TraderWatchDrilldown,
  type TraderWatchNews,
} from "@/lib/traderWatchlistModel";
import { zc } from "@/lib/uiStack";
import { useTraderWatchlist } from "@/lib/useTraderWatchlist";

/**
 * 「내 포지션 워치리스트」 — 웹·모바일 공용 첫 화면 스트립.
 *
 * 0~5초: 핀 고정한 화약고·티커·예측시장의 숫자만 한 줄로 훑는다(상승 초록·하락 빨강·
 *        화약고 활성 빨강). 핀이 없으면 ☆로 고정하라는 짧은 힌트만 둔다.
 * 5~20초: 칩을 한 번 누르면 그 자리에서 드릴다운 카드가 열려
 *        ① 현재 값·기준일·장상태/지연 ② 걸린 급보·1차 원문(PRIMARY RECORD) 1~2건
 *        ③ 연관 참고 심볼을 함께 보여 준다.
 *
 * 핀은 이 기기의 localStorage에만 남는다. 자료는 앱이 이미 쓰는 무료 라우트·목록만 읽고,
 * 핀 종류가 있을 때만 그 자료를 요청한다(추가 유료 API 0원). 매수·매도·추천 문구는 없다.
 */

const TONE_TEXT: Record<TraderWatchChipTone, string> = {
  up: "text-cv-up",
  down: "text-cv-down",
  flat: "text-cv-termMuted",
  alert: "text-cv-down",
  unknown: "text-cv-termMuted",
};

const CHIP_BASE =
  "inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro leading-none transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

export type TraderWatchlistStripVariant = "desktop" | "mobile";

export type TraderWatchlistStripViewProps = {
  lang: LabelLanguage;
  pins: readonly TraderWatchPin[];
  data: TraderWatchData;
  openKey?: string | null;
  onSelect?: (key: string | null) => void;
  onUnpin?: (pin: TraderWatchPin) => void;
  onClose?: () => void;
  variant?: TraderWatchlistStripVariant;
  now?: number;
};

/** 순수 화면 — 테스트는 이걸 SSR로 그린다(훅·localStorage 없음) */
export function TraderWatchlistStripView({
  lang,
  pins,
  data,
  openKey = null,
  onSelect,
  onUnpin,
  onClose,
  variant = "desktop",
  now,
}: TraderWatchlistStripViewProps) {
  const en = lang === "en";
  const chips = useMemo(() => buildTraderWatchChips(pins, lang, data), [pins, lang, data]);
  const openPin = openKey != null ? pins.find((pin) => traderWatchPinKey(pin.kind, pin.id) === openKey) ?? null : null;
  const drilldown = openPin ? buildTraderWatchDrilldown(openPin, lang, data, now ?? Date.now()) : null;

  /**
   * 폰 첫 화면 — 핀 고정이 없으면 빈 힌트 줄을 아예 그리지 않는다(2026-12-22 모바일 홈 다이어트).
   * 데스크톱은 종전대로 ☆ 힌트를 남긴다.
   */
  if (variant === "mobile" && pins.length === 0) return null;

  return (
    <div
      data-trader-watchlist-strip
      data-variant={variant}
      className={`relative w-full max-w-full ${variant === "mobile" ? "px-3 pb-1.5 pt-1.5" : ""}`}
    >
      {pins.length === 0 ? (
        <p
          data-trader-watchlist-empty
          className="inline-flex max-w-full items-center gap-1 rounded-[2px] border border-cv-termLine/70 bg-cv-termPanel/90 px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termMuted"
        >
          <span aria-hidden>☆</span>
          <span className="truncate">{en ? TRADER_WATCH_HINT.en : TRADER_WATCH_HINT.ko}</span>
        </p>
      ) : (
        <div
          data-trader-watch-chips
          role="group"
          aria-label={en ? "My position watchlist" : "내 포지션 워치리스트"}
          className="flex max-w-full items-center gap-1 overflow-x-auto whitespace-nowrap py-0.5 [scrollbar-width:none]"
        >
          {chips.map((chip) => {
            const active = openKey === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                data-trader-watch-chip={chip.key}
                data-chip-tone={chip.tone}
                data-chip-has-data={chip.hasData ? "1" : "0"}
                aria-expanded={active}
                aria-controls={active ? `trader-watch-drilldown-${chip.key}` : undefined}
                title={chip.title}
                onClick={() => onSelect?.(active ? null : chip.key)}
                className={`${CHIP_BASE} ${
                  active
                    ? "border-cv-amber/70 bg-cv-amber/10"
                    : "border-cv-termLine/70 bg-cv-termPanel/90 hover:border-cv-amber/50"
                }`}
              >
                <span className="max-w-[8.5rem] truncate text-cv-termMuted" data-watch-chip-label>
                  {chip.label}
                </span>
                <span className={`font-bold tabular-nums ${TONE_TEXT[chip.tone]}`} data-watch-chip-value>
                  {chip.value}
                </span>
                {chip.change ? (
                  <span className={`tabular-nums ${TONE_TEXT[chip.tone]}`} data-watch-chip-change>
                    {chip.change}
                  </span>
                ) : null}
                {chip.flag ? (
                  <span
                    className="border border-cv-amber/50 px-1 text-cv-amberText"
                    data-watch-chip-flag
                  >
                    {chip.flag}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
      {drilldown && openPin ? (
        <TraderWatchDrilldownCard
          lang={lang}
          drilldown={drilldown}
          variant={variant}
          onClose={() => {
            if (onClose) onClose();
            else onSelect?.(null);
          }}
          onUnpin={onUnpin ? () => onUnpin(openPin) : undefined}
        />
      ) : null}
    </div>
  );
}

function TraderWatchDrilldownCard({
  lang,
  drilldown,
  variant,
  onClose,
  onUnpin,
}: {
  lang: LabelLanguage;
  drilldown: TraderWatchDrilldown;
  variant: TraderWatchlistStripVariant;
  onClose: () => void;
  onUnpin?: () => void;
}) {
  const en = lang === "en";
  return (
    <div
      id={`trader-watch-drilldown-${drilldown.key}`}
      data-trader-watch-drilldown={drilldown.key}
      role="region"
      aria-label={en ? `${drilldown.label} drilldown` : `${drilldown.label} 드릴다운`}
      className={`absolute left-0 top-full mt-1 w-[min(88vw,27rem)] max-w-[calc(100vw-1.5rem)] rounded-[2px] border border-cv-termLine bg-[#02040a] p-2 text-cv-termText shadow-2xl ${zc("navMenu")} ${
        variant === "mobile" ? "max-h-[70vh] overflow-y-auto" : ""
      }`}
    >
      <header className="flex items-start gap-1.5 border-b border-cv-termLine pb-1.5">
        <span className="mt-0.5 shrink-0 border border-cv-termLine px-1 font-mono text-micro leading-none text-cv-termMuted">
          {drilldown.kindLabel}
        </span>
        <span className="min-w-0 flex-1 text-caption font-semibold leading-snug" data-watch-dd-title>
          {drilldown.label}
        </span>
        {onUnpin ? (
          <button
            type="button"
            data-watch-dd-unpin
            onClick={onUnpin}
            className="shrink-0 rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termMuted transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "Unpin" : "핀 해제"}
          </button>
        ) : null}
        <button
          type="button"
          data-watch-dd-close
          onClick={onClose}
          aria-label={en ? "Close drilldown" : "드릴다운 닫기"}
          title={en ? "Close" : "닫기"}
          className="shrink-0 rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termMuted transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
        >
          ✕
        </button>
      </header>

      <section data-watch-dd-quote className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          className={`${DESK_NUM} text-meta font-bold tabular-nums ${TONE_TEXT[drilldown.tone]}`}
          data-watch-dd-headline
        >
          {drilldown.headline}
        </span>
        <span
          className={`font-mono text-micro font-bold tabular-nums ${TONE_TEXT[drilldown.tone]}`}
          data-watch-dd-change
        >
          {drilldown.change}
        </span>
        <span className="font-mono text-micro text-cv-termMuted" data-watch-dd-status>
          {drilldown.status}
        </span>
      </section>

      {drilldown.detailLines.length > 0 ? (
        <ul className="mt-1 space-y-0.5" data-watch-dd-details>
          {drilldown.detailLines.map((line, index) => (
            <li key={index} className="font-mono text-micro leading-snug text-cv-text2">
              {line}
            </li>
          ))}
        </ul>
      ) : null}

      <section className="mt-2 border-t border-cv-termLine pt-1.5" data-watch-dd-evidence>
        <p className={DESK_LABEL}>{en ? TRADER_WATCH_EVIDENCE_LABEL.en : TRADER_WATCH_EVIDENCE_LABEL.ko}</p>
        {drilldown.evidence.length === 0 ? (
          <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted" data-watch-dd-evidence-empty>
            {en ? TRADER_WATCH_EVIDENCE_EMPTY.en : TRADER_WATCH_EVIDENCE_EMPTY.ko}
          </p>
        ) : (
          <ul className="mt-1 space-y-1" data-watch-dd-evidence-list>
            {drilldown.evidence.map((ev, index) => (
              <li
                key={`${ev.kind}-${ev.url ?? ev.title}-${index}`}
                data-watch-dd-evidence-item={ev.kind}
                className="flex items-baseline gap-1.5 text-micro leading-snug"
              >
                <span
                  className={`shrink-0 border px-1 font-mono text-micro leading-none ${
                    ev.kind === "primary"
                      ? "border-cv-amber/60 text-cv-amberText"
                      : "border-cv-termLine text-cv-termMuted"
                  }`}
                >
                  {ev.kind === "primary" ? "PRIMARY RECORD" : en ? "FLASH" : "급보"}
                </span>
                <span className="min-w-0 flex-1">
                  {ev.url ? (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cv-termText underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                    >
                      {ev.title} ↗
                    </a>
                  ) : (
                    <span className="text-cv-termText">{ev.title}</span>
                  )}
                </span>
                {ev.source ? (
                  <span className="shrink-0 font-mono text-micro text-cv-termMuted">{ev.source}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-2 border-t border-cv-termLine pt-1.5" data-watch-dd-symbols>
        <p className={DESK_LABEL}>{en ? TRADER_WATCH_CAVEAT.en : TRADER_WATCH_CAVEAT.ko}</p>
        {drilldown.relatedSymbols.length === 0 ? (
          <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted" data-watch-dd-symbols-empty>
            {en ? TRADER_WATCH_NO_SYMBOLS.en : TRADER_WATCH_NO_SYMBOLS.ko}
          </p>
        ) : (
          <ul className="mt-1 flex flex-wrap gap-1" data-watch-dd-symbol-list>
            {drilldown.relatedSymbols.map((sym) => {
              const tone = tickerChangeTone(sym.changePercent);
              return (
                <li
                  key={sym.symbol}
                  data-watch-dd-symbol={sym.symbol}
                  className="inline-flex items-baseline gap-1 rounded-[2px] border border-cv-termLine/70 bg-cv-termPanel/80 px-1.5 py-0.5 font-mono text-micro leading-none"
                >
                  <span className="text-cv-termText">{sym.name}</span>
                  <span className="text-cv-termMuted">{sym.symbol}</span>
                  {sym.changePercent != null ? (
                    <span
                      className={`tabular-nums font-bold ${
                        tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted"
                      }`}
                    >
                      {formatTickerChangePercent(sym.changePercent)}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="mt-1.5 font-mono text-micro leading-snug text-cv-termMuted" data-watch-dd-caveat>
        {en ? TRADER_WATCH_NO_ADVICE.en : TRADER_WATCH_NO_ADVICE.ko}
      </p>
    </div>
  );
}

/**
 * 화면에 붙는 연결 부품. 핀이 있을 때만 자료를 요청한다.
 *   - 티커: `/api/stock-tickers` (모듈 캐시 60초)
 *   - 화약고: `/api/polymarket`·`/api/kalshi`·ADS-B·GPS·BGP·훈련·NAVAREA·NOTAM (레이더 6축, 무료 라우트)
 *   - Polymarket: `useBannerMarkets` (10분 캐시) / Kalshi: `useKalshiFeed` (5분)
 *   - 1차 원문: `/api/official-records?tier=1` (15분 캐시)
 */
export function TraderWatchlistStrip({
  lang,
  variant = "desktop",
  news,
}: {
  lang: LabelLanguage;
  variant?: TraderWatchlistStripVariant;
  /** 최근 속보 — 드릴다운 「급보」 연결에 쓴다 */
  news?: readonly StackItem[];
}) {
  const { pins, loaded, togglePin } = useTraderWatchlist();
  const hasTickers = pins.some((pin) => pin.kind === "ticker");
  const hasFlashpoints = pins.some((pin) => pin.kind === "flashpoint");
  const hasPolymarket = pins.some((pin) => pin.kind === "polymarket");
  const hasKalshi = pins.some((pin) => pin.kind === "kalshi");

  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [tickersLoading, setTickersLoading] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasTickers) return undefined;
    let alive = true;
    setTickersLoading(true);
    const pull = () => {
      void loadStockTickers()
        .then((snapshot) => {
          if (!alive) return;
          setTickers(snapshot.tickers);
          setTickersLoading(false);
        })
        .catch(() => {
          if (alive) setTickersLoading(false);
        });
    };
    pull();
    const timer = window.setInterval(pull, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [hasTickers]);

  const polymarkets = useBannerMarkets({ enabled: hasPolymarket });
  const kalshi = useKalshiFeed({ active: hasKalshi, limit: 20 });
  const { radar, loading: flashpointsLoading } = usePreConflictConvergence({
    enabled: hasFlashpoints && loaded,
    radarOnly: true,
  });
  const records = useOfficialRecords(loaded && pins.length > 0);

  const watchNews = useMemo<TraderWatchNews[]>(
    () =>
      (news ?? []).map((item) => ({
        id: item.id,
        title: item.title,
        text: [item.title, item.titleEn, item.detail, item.detailEn].filter(Boolean).join(" "),
        source: item.sourceLabel ?? item.source ?? null,
        at: item.at,
        url: item.url ?? null,
      })),
    [news],
  );

  const data = useMemo<TraderWatchData>(
    () => ({
      tickers,
      tickersLoading,
      flashpoints: radar.rows,
      flashpointWindowHours: radar.windowHours,
      flashpointsLoading,
      polymarkets,
      kalshiMarkets: kalshi.markets,
      marketsLoading: (hasPolymarket && polymarkets.length === 0) || (hasKalshi && kalshi.loading),
      records,
      news: watchNews,
    }),
    [
      tickers,
      tickersLoading,
      radar.rows,
      radar.windowHours,
      flashpointsLoading,
      polymarkets,
      kalshi.markets,
      kalshi.loading,
      hasPolymarket,
      hasKalshi,
      records,
      watchNews,
    ],
  );

  useEffect(() => {
    if (!openKey) return undefined;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpenKey(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenKey(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openKey]);

  return (
    <div ref={rootRef} className="w-full">
      <TraderWatchlistStripView
        lang={lang}
        pins={pins}
        data={data}
        openKey={openKey}
        onSelect={setOpenKey}
        onUnpin={(pin) => {
          togglePin(pin.kind, pin.id);
          setOpenKey(null);
        }}
        variant={variant}
      />
    </div>
  );
}

export default TraderWatchlistStrip;
