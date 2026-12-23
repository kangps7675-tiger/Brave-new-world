"use client";

import { useEffect, useMemo, useState } from "react";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { TraderWatchlistPinButton } from "@/components/globe/TraderWatchlistPinButton";
import { TickerOrderbookChartPanel } from "@/components/globe/markets/TickerOrderbookChart";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import { VolFuturesContrastPanel } from "@/components/globe/markets/VolFuturesContrastPanel";
import { SecFinancialsSection } from "@/components/globe/markets/SecFinancialsPanel";
import { focusBreakingMarket } from "@/lib/breakingMarketFocus";
import { sparklinePoints } from "@/lib/breakingMarketLink";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  buildMarketAssetGroups,
  formatMarketAssetChangeFor,
  marketAssetTone,
  type MarketAssetGroupRows,
  type MarketAssetRow,
  type MarketAssetTone,
} from "@/lib/marketAssetBoard";
import { formatTickerPrice, tickerDisplayName, type StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusLabel, quoteStatusOf } from "@/lib/quoteStatus";
import { loadStockTickers } from "@/lib/stockTickersClient";

/**
 * 시장 큰 창의 「호가창」 칸 — 선물·옵션·환율·방산·주식 차트를 탭 없이 한 화면 격자로 깐다(2026-12-19).
 *
 * 트레이더가 여러 차트를 한 번에 훑게 하려는 화면이다. 자산 묶음은 소제목으로만 나누고, 자산마다
 * 이름·전일 대비 등락률·현재가·최근 일봉 차트를 한 칸에 놓는다. 칸을 누르면 그 묶음 아래에
 * 호가창 스타일 차트(`TickerOrderbookChartPanel`)가 창 폭 그대로 펼쳐진다.
 *
 * 왼쪽 독의 예측시장 보드(#947, 탭 있는 좁은 목록)는 그대로 두고, 이 격자는 그 보드의 「전체 창」에서
 * 연 큰 창 안에만 있다. 같은 창의 다른 칸은 Polymarket·Kalshi(`PolymarketPanel`)다.
 *
 * 가격이 없는 자산은 칸을 만들지 않고 묶음 머리에 미확인으로 센다. 숫자를 지어내지 않는다.
 */

const TICKER_REFRESH_MS = 60_000;

/** 터미널 관례 — 예측시장 보드와 같은 색(상승 초록·하락 빨강·보합 회색) */
const TONE_TEXT: Record<MarketAssetTone, string> = {
  up: "text-cv-up",
  down: "text-cv-down",
  flat: "text-cv-termMuted",
};

const TONE_STROKE: Record<MarketAssetTone, string> = {
  up: "#34d399",
  down: "#ef4444",
  flat: "#64748b",
};

const CHART_W = 120;
const CHART_H = 36;

export type MarketGridState = "loading" | "ready" | "failed";

/** 시세를 받아 격자를 그린다. `active`가 false면(창이 닫혔거나 다른 칸) 받지 않는다. */
export function MarketGridDesk({ lang, active }: { lang: LabelLanguage; active: boolean }) {
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [state, setState] = useState<MarketGridState>("loading");
  const [expandedSymbol, setExpandedSymbol] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const pull = () => {
      void loadStockTickers()
        .then((snapshot) => {
          if (!alive) return;
          setTickers(snapshot.tickers);
          setState("ready");
        })
        .catch(() => {
          if (!alive) return;
          // 한 번 받아 둔 시세가 있으면 그대로 둔다. 없을 때만 실패로 적는다.
          setState((prev) => (prev === "ready" ? prev : "failed"));
        });
    };
    pull();
    const timer = window.setInterval(pull, TICKER_REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [active]);

  const groups = useMemo(() => buildMarketAssetGroups(tickers, "all"), [tickers]);

  return (
    <>
      {/* 옵션 변동성 ↔ 선물 괴리 · 물리 신호 동반 대조 — 격자 맨 위에 먼저 둔다 */}
      <div className="p-2.5" data-market-grid-contrast>
        <VolFuturesContrastPanel lang={lang} enabled={active} />
      </div>
      <MarketAssetGridView
        lang={lang}
        groups={groups}
        state={state}
        expandedSymbol={expandedSymbol}
        onToggleSymbol={(symbol) => setExpandedSymbol((prev) => (prev === symbol ? null : symbol))}
        onSelect={(symbol) =>
          focusBreakingMarket({ symbol, at: Date.now(), title: tickerDisplayName(symbol, lang) })
        }
      />
    </>
  );
}

/** 격자 화면 — 훅 없음(테스트는 이걸 그린다) */
export function MarketAssetGridView({
  lang,
  groups,
  state,
  expandedSymbol = null,
  onToggleSymbol,
  onSelect,
}: {
  lang: LabelLanguage;
  groups: readonly MarketAssetGroupRows[];
  state: MarketGridState;
  expandedSymbol?: string | null;
  onToggleSymbol?: (symbol: string) => void;
  onSelect?: (symbol: string) => void;
}) {
  const en = lang === "en";
  const liveCount = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const total = groups.reduce((sum, group) => sum + group.total, 0);

  return (
    <section
      data-market-grid
      aria-label={en ? "Order book: futures, options, FX, defense stocks" : "호가창: 선물·옵션·환율·방산주식"}
      className="bg-cv-termBg text-cv-termText"
    >
      <div className={`flex items-baseline justify-between gap-3 border-b ${DESK_HAIRLINE} bg-cv-termPanel px-3 py-1.5`}>
        <span className={DESK_LABEL}>
          {en ? "Futures · Options · FX · Defense" : "선물 · 옵션 · 환율 · 방산주식"}
        </span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`} data-market-grid-count>
          {state === "ready"
            ? en
              ? `${liveCount}/${total} live · vs prev close`
              : `${liveCount}/${total}개 확인 · 전일 대비`
            : en
              ? "vs prev close"
              : "전일 대비"}
        </span>
      </div>

      {state === "loading" ? (
        <p className="px-3 py-3 font-mono text-micro text-cv-termMuted" data-market-grid-loading>
          {en ? "Checking prices… unconfirmed" : "가격을 확인하는 중… 미확인"}
        </p>
      ) : state === "failed" ? (
        <p className="px-3 py-3 font-mono text-micro text-cv-termMuted" data-market-grid-failed>
          {en
            ? "Price data is unavailable, so nothing is shown. Unconfirmed."
            : "가격 자료를 받지 못해 값을 비워 둡니다. 미확인."}
        </p>
      ) : liveCount === 0 ? (
        <p className="px-3 py-3 font-mono text-micro text-cv-termMuted" data-market-grid-empty>
          {en
            ? `No live price for these ${total} symbols. Unconfirmed.`
            : `이 ${total}개 심볼의 가격을 확인하지 못했습니다. 미확인.`}
        </p>
      ) : (
        groups.map((group) => {
          const expandedRow =
            expandedSymbol != null ? group.rows.find((row) => row.symbol === expandedSymbol) ?? null : null;
          return (
            <div key={group.id} data-market-grid-group={group.id}>
              <p className={`flex items-baseline justify-between gap-2 border-b ${DESK_HAIRLINE} bg-cv-termPanel/60 px-3 py-1`}>
                <span className={DESK_LABEL}>{en ? group.labelEn : group.labelKo}</span>
                <span className={`${DESK_NUM} flex shrink-0 items-baseline gap-2 text-micro text-cv-termMuted`}>
                  <span>
                    {group.rows.length}/{group.total}
                  </span>
                  {group.missing > 0 ? (
                    <span data-market-grid-unconfirmed={group.id}>
                      {en ? `unconfirmed ${group.missing}` : `미확인 ${group.missing}`}
                    </span>
                  ) : null}
                </span>
              </p>
              {group.rows.length > 0 ? (
                <ul
                  data-market-grid-cells={group.id}
                  className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-px border-b border-cv-termLine bg-cv-termLine/60"
                >
                  {group.rows.map((row) => (
                    <MarketGridCell
                      key={row.symbol}
                      row={row}
                      lang={lang}
                      expanded={expandedSymbol === row.symbol}
                      onToggle={() => onToggleSymbol?.(row.symbol)}
                    />
                  ))}
                </ul>
              ) : null}
              {expandedRow ? (
                <div className={`border-b ${DESK_HAIRLINE}`} data-market-grid-expanded={expandedRow.symbol}>
                  <TickerOrderbookChartPanel
                    row={expandedRow}
                    lang={lang}
                    onOpenBreaking={() => onSelect?.(expandedRow.symbol)}
                  />
                  <div className={`border-t ${DESK_HAIRLINE} px-3 pb-2.5 pt-2`}>
                    <SecFinancialsSection ticker={expandedRow.symbol} lang={lang} />
                  </div>
                </div>
              ) : null}
            </div>
          );
        })
      )}

      <p className="px-3 py-1.5 font-mono text-micro leading-snug text-cv-termMuted">
        {en
          ? "Charts are recent daily closes, not live quotes. Prices: Yahoo Finance."
          : "차트는 최근 일봉 종가이며 실시간 호가가 아닙니다. 시세 출처는 Yahoo Finance입니다."}
      </p>
    </section>
  );
}

/** 칸 안의 일봉 차트 — 선, 옅은 면, 첫 값 기준 점선. 점이 모자라면 「—」만 둔다. */
function MarketGridChart({ data, tone }: { data: readonly number[]; tone: MarketAssetTone }) {
  const points = sparklinePoints(data, CHART_W, CHART_H, 2);
  if (!points) {
    return (
      <span
        aria-hidden
        data-market-grid-chart-none
        className="flex h-9 items-center justify-end font-mono text-micro text-cv-termMuted"
      >
        —
      </span>
    );
  }
  const stroke = TONE_STROKE[tone];
  const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const baseY = points[0]!.y.toFixed(1);
  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      preserveAspectRatio="none"
      className="block h-9 w-full"
      aria-hidden
      data-market-grid-chart
      data-chart-tone={tone}
    >
      <polygon points={`0,${CHART_H} ${line} ${CHART_W},${CHART_H}`} fill={stroke} fillOpacity="0.1" />
      <line
        x1="0"
        x2={CHART_W}
        y1={baseY}
        y2={baseY}
        stroke="#64748b"
        strokeOpacity="0.5"
        strokeWidth="1"
        strokeDasharray="2 3"
        vectorEffect="non-scaling-stroke"
      />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        points={line}
      />
    </svg>
  );
}

function MarketGridCell({
  row,
  lang,
  expanded,
  onToggle,
}: {
  row: MarketAssetRow;
  lang: LabelLanguage;
  expanded: boolean;
  onToggle: () => void;
}) {
  const en = lang === "en";
  const name = tickerDisplayName(row.symbol, lang);
  const change = formatMarketAssetChangeFor(row, lang);
  const tone = marketAssetTone(change.direction);
  const price = formatTickerPrice(row.price);
  const changeLabel = change.arrow ? `${change.arrow} ${change.text}` : change.text;
  // 시세가 실시간인지, 지연·휴장 값인지 — 메타를 읽었을 때만 배지로 적는다
  const status = quoteStatusOf(row);
  const statusText = quoteStatusLabel(status, lang);

  return (
    <li
      className="relative min-w-0 bg-cv-termBg"
      data-market-grid-cell={row.symbol}
      data-asset-tone={tone}
      data-ob-expanded={expanded ? "1" : undefined}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-label={`${name} ${row.symbol}, ${price}, ${changeLabel}${statusText ? `, ${statusText}` : ""}`}
        title={`${name} · ${row.symbol} — ${en ? "open orderbook-style chart" : "호가창 스타일 차트 열기"}`}
        className={`flex w-full flex-col gap-0.5 px-2.5 pb-1.5 pr-7 pt-2 text-left transition hover:bg-cv-termPanel focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber ${
          expanded ? "bg-cv-termPanel shadow-[inset_0_-2px_0_0_rgb(var(--cv-amber))]" : ""
        }`}
      >
        <span className="flex w-full items-baseline gap-1.5">
          <span className="min-w-0 flex-1 truncate text-micro font-semibold leading-tight text-cv-termText">
            {name}
          </span>
          <span className={`${DESK_NUM} shrink-0 whitespace-nowrap text-micro font-bold leading-tight ${TONE_TEXT[tone]}`}>
            {changeLabel}
          </span>
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className={`${DESK_NUM} text-caption leading-tight text-cv-text2`}>{price}</span>
          <QuoteStatusBadge status={status} lang={lang} />
        </span>
        <MarketGridChart data={row.sparkline} tone={tone} />
      </button>
      <TraderWatchlistPinButton
        kind="ticker"
        id={row.symbol}
        label={name}
        lang={lang}
        className="absolute right-1 top-1.5"
      />
    </li>
  );
}
