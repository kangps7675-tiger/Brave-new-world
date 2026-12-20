"use client";

import { useState } from "react";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import {
  OrderbookLadderRows,
  TerminalAreaChart,
  OB_DOWN,
  OB_MUTED,
  OB_UP,
  type LadderRowData,
} from "@/components/globe/markets/OrderbookChartParts";
import { CatalystMarkerDetail, CatalystMarkerOverlay } from "@/components/globe/markets/CatalystMarkers";
import { formatMarketAssetChange, marketAssetTone } from "@/lib/marketAssetBoard";
import type { CatalystMarker } from "@/lib/marketCatalysts";
import { areaChartGeometry, buildPriceLadder, priceSeriesStats } from "@/lib/orderbookChart";
import { formatTickerPrice, tickerDisplayName, type StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusOf } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 선물 · 옵션 · 환율 · 방산주식 행을 펼치면 나오는 호가창 스타일 차트.
 *
 *  - 가격 사다리: 최근 30일 일봉 종가를 9개(큰 카드 12개) 가격대로 나눠, 가격대마다 종가가
 *    몇 번 들어왔는지 막대로 그린다. 현재가 위 칸은 ask(빨강), 아래 칸은 bid(초록), 현재가가
 *    든 칸은 호박색이다. 실시간 호가·잔량이 아니라고 화면에 적는다.
 *  - 30일 가격 그래프: 일봉 종가 30점을 선+영역으로 그리고 고가·저가·현재가를 축에 적는다.
 *    그 아래 30일 변화율·범위·일간 변동성(σ)을 함께 적는다.
 *  - 큰 카드(variant="large")는 개별 자산 상세 카드 안에서 쓰는 넓은 판이다.
 *  - 촉발 마커(markers)가 있으면 그래프 위에 시각에 맞춰 얹는다. 누르면 그 사건이 펼쳐진다.
 *
 * 자료는 `/api/stock-tickers`가 이미 준 일봉 스파크라인을 그대로 쓴다. 값이 모자라면
 * 사다리·그래프를 각각 비워 두고 숫자를 지어내지 않는다.
 */

const WINDOW_POINTS = 30;

export function TickerOrderbookChartPanel({
  row,
  lang,
  onOpenBreaking,
  variant = "compact",
  markers = [],
}: {
  row: StockTickerItem;
  lang: LabelLanguage;
  onOpenBreaking?: () => void;
  variant?: "compact" | "large";
  markers?: readonly CatalystMarker[];
}) {
  const en = lang === "en";
  const large = variant === "large";
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const selectedMarker = markers.find((marker) => marker.id === selectedMarkerId) ?? null;
  const name = tickerDisplayName(row.symbol, lang);
  const closes = (Array.isArray(row.sparkline) ? row.sparkline : []).filter(
    (value) => typeof value === "number" && Number.isFinite(value),
  );
  const recent = closes.slice(-WINDOW_POINTS);
  const stats = priceSeriesStats(recent, row.price);
  const bins = large ? 12 : 9;
  const chartWidth = large ? 560 : 300;
  const chartHeight = large ? 168 : 88;
  const ladder = buildPriceLadder(recent, row.price, { bins });
  const geometry = areaChartGeometry(recent, {
    width: chartWidth,
    height: chartHeight,
    padLeft: 4,
    padRight: 42,
    padTop: 8,
    padBottom: 12,
  });

  const change = formatMarketAssetChange(stats?.changePct ?? null);
  const tone = marketAssetTone(change.direction);
  const stroke = tone === "up" ? OB_UP : tone === "down" ? OB_DOWN : OB_MUTED;
  const changeLabel = change.arrow ? `${change.arrow} ${change.text}` : change.text;

  const rows: LadderRowData[] = ladder
    ? ladder.levels.map((level, index) => ({
        key: `${index}-${level.price}`,
        priceLabel: formatTickerPrice(level.price),
        count: level.count,
        depth: level.depth,
        side: level.side,
        countLabel: String(level.count),
      }))
    : [];

  const fillId = `mkt-ob-fill-${row.symbol.replace(/[^a-zA-Z0-9]/g, "") || "asset"}`;

  return (
    <div
      data-orderbook-panel="ticker"
      data-ob-symbol={row.symbol}
      data-ob-variant={variant}
      className={`border-t border-cv-termLine/50 bg-cv-termBg/70 px-2.5 pb-2 pt-1.5 ${large ? "px-3 pb-2.5 pt-2" : ""}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className={DESK_LABEL}>{en ? "Orderbook-style chart" : "호가창 스타일 차트"}</span>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={`${DESK_NUM} truncate text-micro text-cv-termMuted`}>
            {name} · {row.symbol}
          </span>
          <QuoteStatusBadge status={quoteStatusOf(row)} lang={lang} />
        </span>
      </div>

      <div className={large ? "mt-2 grid gap-3 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]" : ""}>
        <div className="mt-1.5" data-ob-ladder>
          <div className="flex items-baseline justify-between gap-2">
            <span className={DESK_LABEL}>{en ? "Price ladder · 30d closes" : "가격 사다리 · 30일 종가"}</span>
            <span className="whitespace-nowrap font-mono text-micro text-cv-termMuted" data-ob-not-live>
              {en ? "not live quotes" : "실시간 호가 아님"}
            </span>
          </div>
          {ladder ? (
            <>
              <OrderbookLadderRows
                rows={rows}
                en={en}
                countTitle={
                  en
                    ? "Number of daily closes in this price band over the last 30 sessions"
                    : "최근 30일 일봉 종가가 이 가격대에 들어온 횟수"
                }
              />
              <p
                className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-mono text-micro text-cv-termMuted"
                data-ob-range
              >
                <span className="text-cv-text2">
                  {en ? "Now" : "현재"} {formatTickerPrice(ladder.current)}
                </span>
                <span>
                  {en ? "High" : "고가"} {formatTickerPrice(ladder.high)}
                </span>
                <span>
                  {en ? "Low" : "저가"} {formatTickerPrice(ladder.low)}
                </span>
              </p>
            </>
          ) : (
            <p className="text-micro leading-snug text-cv-termMuted" data-ob-ladder-missing>
              {en
                ? "Not enough daily closes to build a ladder — left blank."
                : "30일 종가가 모자라 사다리를 그리지 않습니다 — 비워 둡니다."}
            </p>
          )}
        </div>

        <div className="mt-1.5" data-ob-chart>
          <div className="flex items-baseline justify-between gap-2">
            <span className={DESK_LABEL}>{en ? "30-day price" : "최근 30일 가격"}</span>
            <span className={`${DESK_NUM} text-micro font-bold`} style={{ color: stroke }} data-ob-chart-delta>
              {changeLabel}
            </span>
          </div>
          {geometry ? (
            <>
              <div className="relative mt-1" data-catalyst-chart>
                <TerminalAreaChart
                  geometry={geometry}
                  stroke={stroke}
                  fillId={fillId}
                  ariaLabel={
                    en
                      ? `${name} ${row.symbol}, 30-day price chart`
                      : `${name} ${row.symbol} 최근 30일 가격 그래프`
                  }
                  formatValue={(value) => formatTickerPrice(value)}
                  dataAttr="ticker"
                />
                <CatalystMarkerOverlay
                  markers={markers}
                  plot={geometry.plot}
                  width={geometry.width}
                  height={geometry.height}
                  selectedId={selectedMarkerId}
                  onSelect={setSelectedMarkerId}
                  en={en}
                />
              </div>
              {markers.length > 0 ? (
                <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-catalyst-markers-count>
                  {en
                    ? `${markers.length} catalyst marker${markers.length === 1 ? "" : "s"} — click a line to read it`
                    : `촉발 마커 ${markers.length}개 · 선을 누르면 내용이 펼쳐집니다`}
                </p>
              ) : large ? (
                <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-catalyst-markers-empty>
                  {en
                    ? "No official dispatch or breaking hit matched this asset in the chart window."
                    : "이 차트 기간에 이 자산에 맞는 공식 문서·속보가 없습니다."}
                </p>
              ) : null}
              {selectedMarker ? (
                <CatalystMarkerDetail marker={selectedMarker} en={en} onClear={() => setSelectedMarkerId(null)} />
              ) : null}
            </>
          ) : (
            <p className="text-micro leading-snug text-cv-termMuted" data-ob-chart-missing>
              {en
                ? "No price history received — the chart is left blank."
                : "가격 이력을 받지 못했습니다 — 차트를 비워 둡니다."}
            </p>
          )}
          {stats ? (
            <p
              className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-mono text-micro text-cv-termMuted"
              data-ob-stats
            >
              <span>
                {en ? "High" : "고가"} {formatTickerPrice(stats.high)}
              </span>
              <span>
                {en ? "Low" : "저가"} {formatTickerPrice(stats.low)}
              </span>
              <span>
                {en ? "Range" : "범위"} {stats.rangePct == null ? "—" : `${stats.rangePct.toFixed(1)}%`}
              </span>
              <span>
                {en ? "Daily σ" : "일간 변동성 σ"}{" "}
                {stats.dailyVolPct == null ? "—" : `${stats.dailyVolPct.toFixed(2)}%`}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      {onOpenBreaking ? (
        <button
          type="button"
          onClick={onOpenBreaking}
          data-ob-open-breaking
          className="mt-1.5 font-mono text-micro text-cv-amberText underline decoration-dotted underline-offset-2 transition hover:text-amber-300"
        >
          {en ? "Open breaking-time chart →" : "속보 시점 차트 열기 →"}
        </button>
      ) : null}
      <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
        {en
          ? "Values: prior close, daily bars (Yahoo Finance · US Federal Reserve). Bars count daily closes, not order-book size."
          : "값: 전일 대비 일봉(Yahoo Finance · 미 연준 공식 통계). 막대는 일봉 종가 횟수이며 호가 잔량이 아닙니다."}
      </p>
    </div>
  );
}
