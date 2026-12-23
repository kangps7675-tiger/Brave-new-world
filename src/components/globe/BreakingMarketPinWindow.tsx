"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  clearBreakingMarketFocus,
  getBreakingMarketFocus,
  subscribeBreakingMarketFocus,
} from "@/lib/breakingMarketFocus";
import {
  axisTimesWithQuote,
  breakingPinLabel,
  eventPinPoint,
  pinFraction,
  sparklinePoints,
} from "@/lib/breakingMarketLink";
import { loadStockTickers, type StockTickersSnapshot } from "@/lib/stockTickersClient";
import {
  formatTickerChangePercent,
  formatTickerPrice,
  tickerChangeTone,
  tickerDisplayName,
  type StockTickerItem,
} from "@/lib/stockTickers";
import { zc } from "@/lib/uiStack";

const CHART_W = 320;
const CHART_H = 96;

/** 한국 주식 관례 — 상승 빨강, 하락 파랑, 보합 회색 (좌측 자산 보드와 같은 색) */
const CHART_TONE_STROKE = {
  up: "#f87171",
  down: "#38bdf8",
  flat: "#64748b",
} as const;

const CHART_TONE_TEXT = {
  up: "text-rose-400",
  down: "text-sky-400",
  flat: "text-cv-text2",
} as const;

const PIN_COLOR = "#f59e0b";

/**
 * 속보 시점 시세 창 — 위쪽 속보 배너의 자산 칩이 부르면 열린다.
 *
 * `/api/stock-tickers`의 실제 일봉 종가 스파크라인을 크게 그리고, 속보가 들어온 시각이
 * 차트 시간축 안에 있으면 그 자리에 세로선 핀과 「속보 발생 · HH:MM」 라벨을 꽂는다.
 * 시간축이 없거나 시각이 범위 밖이면 선을 찍지 않고 그 사실만 적는다(없는 위치를 만들지 않는다).
 */
export function BreakingMarketPinWindow({ lang }: { lang: LabelLanguage }) {
  const en = lang === "en";
  const focus = useSyncExternalStore(
    subscribeBreakingMarketFocus,
    getBreakingMarketFocus,
    getBreakingMarketFocus,
  );
  const [mounted, setMounted] = useState(false);
  const [snapshot, setSnapshot] = useState<StockTickersSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!focus) return undefined;
    let cancelled = false;
    setFailed(false);
    loadStockTickers()
      .then((snap) => {
        if (!cancelled) setSnapshot(snap);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [focus]);

  useEffect(() => {
    if (!focus) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") clearBreakingMarketFocus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);

  if (!mounted || typeof document === "undefined" || !focus) return null;

  const ticker = snapshot?.tickers.find((item) => item.symbol === focus.symbol) ?? null;
  const closeLabel = en ? "Close chart" : "차트 닫기";
  const aria = en ? "Breaking-time chart" : "속보 시점 시세 차트";

  return createPortal(
    <aside
      role="dialog"
      aria-label={aria}
      data-breaking-market-window
      data-breaking-market-symbol={focus.symbol}
      className={`pointer-events-auto fixed inset-x-3 top-16 mx-auto w-auto max-w-[22rem] border border-cv-line bg-cv-layer/95 text-cv-text shadow-2xl sm:inset-x-auto sm:right-6 sm:top-24 sm:mx-0 sm:w-[22rem] ${zc("panel")}`}
    >
      <div className="flex items-start justify-between gap-2 border-b border-cv-line px-3 py-2">
        <div className="min-w-0">
          <p className="truncate font-sans text-meta font-bold leading-tight text-cv-text">
            {ticker ? tickerDisplayName(ticker.symbol, lang) : focus.symbol}
          </p>
          <p className="mt-0.5 font-mono text-micro leading-none text-cv-text3">
            {focus.symbol}
          </p>
        </div>
        <button
          type="button"
          onClick={clearBreakingMarketFocus}
          aria-label={closeLabel}
          className="shrink-0 px-1.5 py-0.5 font-mono text-caption leading-none text-cv-text3 hover:text-cv-text"
        >
          ✕
        </button>
      </div>

      {ticker ? (
        <TickerChartBody
          ticker={ticker}
          at={focus.at}
          quoteAt={snapshot?.receivedAt ?? null}
          title={focus.title}
          en={en}
          lang={lang}
        />
      ) : (
        <p
          className="px-3 py-4 font-sans text-meta leading-snug text-cv-text2"
          data-breaking-market-empty
        >
          {failed
            ? en
              ? "Could not load price data for this asset."
              : "이 자산의 시세를 지금 불러올 수 없습니다."
            : en
              ? "Loading price data…"
              : "시세를 불러오는 중입니다…"}
        </p>
      )}
    </aside>,
    document.body,
  );
}

/**
 * 창 본문 — 가격·등락률, 일봉 스파크라인, 속보 시점 핀.
 * SSR 테스트에서도 그대로 그릴 수 있게 순수 렌더만 한다.
 */
export function TickerChartBody({
  ticker,
  at,
  quoteAt,
  title,
  en,
  lang,
}: {
  ticker: StockTickerItem;
  at: number;
  /** 시세 응답의 약속 시각(epoch ms) — 있으면 차트 끝점을 이 시각으로 맞춘다 */
  quoteAt?: number | null;
  title?: string | null;
  en: boolean;
  lang: LabelLanguage;
}) {
  const tone = tickerChangeTone(ticker.changePercent);
  const points = sparklinePoints(ticker.sparkline, CHART_W, CHART_H, 6);
  const times = axisTimesWithQuote(ticker.sparklineAt, quoteAt);
  const pin = points ? eventPinPoint(ticker.sparkline, times, at, CHART_W, CHART_H, 6) : null;
  const fraction = pinFraction(times, at);
  const pinText = breakingPinLabel(at, en ? "en" : "ko");
  const labelAlign =
    fraction != null && fraction < 0.25
      ? "translateX(0)"
      : fraction != null && fraction > 0.75
        ? "translateX(-100%)"
        : "translateX(-50%)";

  return (
    <div className="px-3 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-base font-medium tabular-nums text-cv-text">
          {formatTickerPrice(ticker.price)}
        </span>
        <span className={`font-mono text-meta font-bold tabular-nums ${CHART_TONE_TEXT[tone]}`}>
          {formatTickerChangePercent(ticker.changePercent)}
        </span>
      </div>

      <div className="relative mt-2" data-breaking-market-chart>
        {points ? (
          <>
            <svg
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              className="block h-24 w-full"
              preserveAspectRatio="none"
              aria-hidden
            >
              <polyline
                fill="none"
                stroke={CHART_TONE_STROKE[tone]}
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                points={points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
              />
              {pin ? (
                <g data-breaking-market-pin>
                  <title>{pinText}</title>
                  <line
                    x1={pin.x}
                    x2={pin.x}
                    y1={0}
                    y2={CHART_H}
                    stroke={PIN_COLOR}
                    strokeWidth="1.25"
                    strokeDasharray="3 2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <circle cx={pin.x} cy={pin.y} r="3" fill={PIN_COLOR} />
                </g>
              ) : null}
            </svg>
            {pin && fraction != null ? (
              <span
                data-breaking-market-pin-label
                className="pointer-events-none absolute top-0 whitespace-nowrap border border-cv-line bg-cv-layer px-1 py-0.5 font-mono text-micro font-bold leading-none text-amber-300"
                style={{ left: `${(fraction * 100).toFixed(2)}%`, transform: labelAlign }}
              >
                {pinText}
              </span>
            ) : null}
          </>
        ) : (
          <p className="font-sans text-meta text-cv-text3" data-breaking-market-no-series>
            {en ? "No price series for this asset." : "이 자산의 가격 추이가 없습니다."}
          </p>
        )}
      </div>

      {points && !pin ? (
        <p
          className="mt-2 font-sans text-micro leading-snug text-cv-text3"
          data-breaking-market-pin-none
        >
          {en
            ? "The breaking time is outside this chart's time axis, so no marker is drawn."
            : "속보 시각이 차트 시간축 밖이라 표시를 생략했습니다."}
        </p>
      ) : null}

      <p className="mt-2 font-mono text-micro leading-none text-cv-text3">
        {en ? "vs previous close · daily closes" : "전일 대비 · 최근 일봉 종가"}
      </p>

      {title ? (
        <p
          className="mt-2 line-clamp-2 border-t border-cv-line pt-2 font-sans text-micro leading-snug text-cv-text2"
          data-breaking-market-title
        >
          {title}
        </p>
      ) : null}

      <p className="sr-only">{lang === "en" ? "Prices are not investment advice." : "투자 조언이 아닙니다."}</p>
    </div>
  );
}
