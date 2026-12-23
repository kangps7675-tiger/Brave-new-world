"use client";

import { useEffect, useState } from "react";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { ChartTimeframeSelector } from "@/components/globe/charts/ChartTimeframeSelector";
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
import { timeRatio, type CatalystMarker } from "@/lib/marketCatalysts";
import { areaChartGeometry, buildPriceLadder, priceSeriesStats } from "@/lib/orderbookChart";
import { FRED_ONLY_TICKER_SYMBOLS, formatTickerPrice, tickerDisplayName, type StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusOf } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  DEFAULT_MARKET_TIMEFRAME,
  YAHOO_CHART_SPEC,
  chartTimeframeLabel,
  slicePointsByTimeframeTime,
  type ChartCadence,
  type ChartTimeframeKey,
} from "@/lib/chartRanges";
import type { StockHistoryPayload } from "@/lib/stockHistory";

/**
 * 선물 · 옵션 · 환율 · 방산주식 행을 펼치면 나오는 호가창 스타일 차트.
 *
 *  - 가격 사다리: 고른 기간의 봉 종가를 9개(큰 카드 12개) 가격대로 나눠, 가격대마다 종가가
 *    몇 번 들어왔는지 막대로 그린다. 현재가 위 칸은 ask(빨강), 아래 칸은 bid(초록), 현재가가
 *    든 칸은 호박색이다. 실시간 호가·잔량이 아니라고 화면에 적는다.
 *  - 가격 그래프: 고른 기간의 종가를 선+영역으로 그리고 고가·저가·현재가를 축에 적는다.
 *    그 아래 기간 변화율·범위·변동성(σ)을 함께 적는다.
 *  - 기간 10단(6시간 · 1일 · 1주 · 1개월 · 3개월 · 6개월 · 1년 · 3년 · 5년 · 10년) —
 *    기본은 1개월(목록의 일봉 스파크라인). 다른 기간을 누르면 `/api/stock-tickers/history`가
 *    Yahoo Finance 구간·간격으로 그 기간 봉을 받아 온다. 받은 봉이 2개 미만이면 비워 둔다.
 *  - 큰 카드(variant="large")는 개별 자산 상세 카드 안에서 쓰는 넓은 판이다.
 *  - 촉발 마커(markers)가 있으면 그래프 위에 시각에 맞춰 얹는다. 누르면 그 사건이 펼쳐진다.
 *
 * 자료는 `/api/stock-tickers`가 이미 준 일봉 스파크라인(1개월 기본)과 기간별 이력 API를 쓴다.
 * 값이 모자라면 사다리·그래프를 각각 비워 두고 숫자를 지어내지 않는다.
 */

const WINDOW_POINTS = 30;

type HistoryState =
  | { status: "idle" }
  | { status: "loading"; timeframe: ChartTimeframeKey }
  | { status: "ready"; timeframe: ChartTimeframeKey; payload: StockHistoryPayload }
  | { status: "failed"; timeframe: ChartTimeframeKey; reason: string };

function utcStampShort(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  return new Date(ms).toISOString().slice(5, 16).replace("T", " ");
}

/** 간격 이름 → 봉 종류(한/영). 변동성·설명 문장이 같은 말을 쓰게 한 곳에서 정한다 */
function barKind(interval: string): { ko: string; en: string; volKo: string; volEn: string } {
  if (interval === "1mo") {
    return { ko: "월봉 종가", en: "monthly closes", volKo: "월간 변동성 σ", volEn: "Monthly σ" };
  }
  if (interval === "1wk") {
    return { ko: "주봉 종가", en: "weekly closes", volKo: "주간 변동성 σ", volEn: "Weekly σ" };
  }
  if (interval === "1d") {
    return { ko: "일봉 종가", en: "daily closes", volKo: "일간 변동성 σ", volEn: "Daily σ" };
  }
  return { ko: "봉", en: "bars", volKo: "봉간 변동성 σ", volEn: "Bar σ" };
}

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
  /* FRED 월간 전용 심볼(FEDFUNDS)은 월간 주기로 잠그고 3년부터 연다 — 거래 자산은 장중 시세 10단 */
  const fredOnly = FRED_ONLY_TICKER_SYMBOLS.some((entry) => entry.symbol === row.symbol);
  const cadence: ChartCadence = fredOnly ? "monthly" : "intraday";
  const [timeframe, setTimeframe] = useState<ChartTimeframeKey>(
    fredOnly ? "3Y" : DEFAULT_MARKET_TIMEFRAME,
  );
  const [historyState, setHistoryState] = useState<HistoryState>({ status: "idle" });
  const name = tickerDisplayName(row.symbol, lang);
  /** 기본 1개월(거래 자산)은 목록 스파크라인(일봉)을 그대로 쓴다 */
  const isDefaultView = !fredOnly && timeframe === DEFAULT_MARKET_TIMEFRAME;

  /* 기본 1개월은 목록 스파크라인(일봉)을 그대로 쓰고, 다른 기간만 기간별 이력을 받는다 */
  useEffect(() => {
    if (!fredOnly && timeframe === DEFAULT_MARKET_TIMEFRAME) {
      setHistoryState({ status: "idle" });
      return;
    }
    let cancelled = false;
    setHistoryState({ status: "loading", timeframe });
    const url = `/api/stock-tickers/history?symbol=${encodeURIComponent(row.symbol)}&timeframe=${encodeURIComponent(timeframe)}`;
    fetch(url, { cache: "no-store" })
      .then(async (res) => {
        const payload = (await res.json()) as StockHistoryPayload;
        if (cancelled) return;
        if (!res.ok || !payload || typeof payload !== "object") {
          setHistoryState({ status: "failed", timeframe, reason: `HTTP ${res.status}` });
          return;
        }
        setHistoryState({ status: "ready", timeframe, payload });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setHistoryState({
          status: "failed",
          timeframe,
          reason: error instanceof Error ? error.message : "fetch failed",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [row.symbol, timeframe, fredOnly]);

  const rawSparkline = Array.isArray(row.sparkline) ? row.sparkline : [];
  const rowCloses = rawSparkline.filter((value) => typeof value === "number" && Number.isFinite(value));
  const rawTimes = Array.isArray(row.sparklineAt) ? row.sparklineAt : [];
  const rowTimesAligned = rawTimes.length === rawSparkline.length ? rawTimes : [];
  const defaultPoints = (() => {
    if (rowCloses.length === 0) return [] as Array<{ t: number; c: number }>;
    if (rowTimesAligned.length === rowCloses.length) {
      const points = rowCloses.map((c, index) => ({ c, t: rowTimesAligned[index]! }));
      const sliced = slicePointsByTimeframeTime(points, DEFAULT_MARKET_TIMEFRAME);
      if (sliced.length >= 2) return sliced;
    }
    return rowCloses.slice(-WINDOW_POINTS).map((c) => ({ c, t: Number.NaN }));
  })();

  const stateMatches = historyState.status !== "idle" && historyState.timeframe === timeframe;
  const loadingThis = !isDefaultView && (!stateMatches || historyState.status === "loading");
  const failedThis = !isDefaultView && stateMatches && historyState.status === "failed";
  const payload = !isDefaultView && stateMatches && historyState.status === "ready"
    ? historyState.payload
    : null;

  const activePoints = isDefaultView
    ? defaultPoints
    : payload && payload.ok
      ? payload.points
      : [];
  const closes = activePoints.map((p) => p.c);
  const times = activePoints.map((p) => p.t).filter((t) => Number.isFinite(t));

  const spec = YAHOO_CHART_SPEC[timeframe];
  const granularity = payload?.granularity || spec.interval;
  const kind = barKind(granularity);
  const tfLabel = chartTimeframeLabel(timeframe, en ? "en" : "ko");

  const recent = closes;
  const stats = priceSeriesStats(recent, row.price, { maxPoints: Math.max(2, recent.length) });
  const bins = large ? 12 : 9;
  const chartWidth = large ? 560 : 300;
  const chartHeight = large ? 168 : 88;
  const ladder = buildPriceLadder(recent, row.price, { bins, maxPoints: Math.max(2, recent.length) });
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

  /* 촉발 마커 — 기본 기간은 목록에서 만든 마커를 그대로, 다른 기간은 그 창의 시각 축으로 다시 놓는다 */
  const shownMarkers = isDefaultView
    ? markers
    : times.length >= 2
      ? markers
          .filter((marker) => marker.at >= times[0]! && marker.at <= times[times.length - 1]!)
          .map((marker) => {
            const ratio = timeRatio(times, marker.at);
            return ratio == null ? null : { ...marker, ratio };
          })
          .filter((marker): marker is CatalystMarker => marker != null)
      : [];
  const selectedMarker = shownMarkers.find((marker) => marker.id === selectedMarkerId) ?? null;

  /* 요청한 창보다 마지막 거래 구간이 짧으면(장 마감·주말) 그 사실을 적는다 */
  const windowTrimmed =
    payload != null &&
    payload.ok &&
    payload.from != null &&
    payload.to != null &&
    payload.from > payload.requestedFrom + 60_000;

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
  const showMissing = failedThis || (payload != null && !payload.ok) || (isDefaultView && recent.length < 2);
  const missingText = failedThis
    ? en
      ? "Could not load this timeframe — left blank."
      : "이 기간의 시세 이력을 불러오지 못했습니다 — 비워 둡니다."
    : payload && !payload.ok
      ? en
        ? "Fewer than 2 bars in this window — left blank. No values are filled in."
        : "이 구간에 받은 봉이 2개 미만입니다 — 비워 둡니다. 값을 지어내지 않습니다."
      : en
        ? "No price history received — the chart is left blank."
        : "가격 이력을 받지 못했습니다 — 차트를 비워 둡니다.";

  return (
    <div
      data-orderbook-panel="ticker"
      data-ob-symbol={row.symbol}
      data-ob-variant={variant}
      data-ob-timeframe={timeframe}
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

      <div className="mt-1.5" data-ob-timeframe-row>
        <ChartTimeframeSelector
          cadence={cadence}
          value={timeframe}
          onChange={setTimeframe}
          lang={lang}
        />
        {loadingThis ? (
          <p className="mt-1 font-mono text-micro text-cv-termMuted" data-ob-history-loading>
            {en ? `Loading ${tfLabel} history…` : `${tfLabel} 이력을 불러오는 중…`}
          </p>
        ) : windowTrimmed && payload?.from != null && payload.to != null ? (
          <p className="mt-1 font-mono text-micro leading-snug text-cv-warn" data-ob-window-note>
            {en
              ? `Market closed — showing the last traded window (${utcStampShort(payload.from)} ~ ${utcStampShort(payload.to)} UTC).`
              : `장 마감으로 마지막 거래 구간(${utcStampShort(payload.from)} ~ ${utcStampShort(payload.to)} UTC)을 보여 줍니다.`}
          </p>
        ) : null}
      </div>

      <div className={large ? "mt-2 grid gap-3 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]" : ""}>
        <div className="mt-1.5" data-ob-ladder>
          <div className="flex items-baseline justify-between gap-2">
            <span className={DESK_LABEL}>
              {en ? `Price ladder · ${tfLabel} closes` : `가격 사다리 · ${tfLabel} ${granularity === "1mo" || granularity === "1wk" || granularity === "1d" ? "종가" : "봉"}`}
            </span>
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
                    ? `Number of ${kind.en} in this price band over the selected ${tfLabel} window`
                    : `최근 ${tfLabel} ${kind.ko}가 이 가격대에 들어온 횟수`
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
              {loadingThis
                ? en
                  ? "Loading…"
                  : "불러오는 중…"
                : showMissing
                  ? missingText
                  : en
                    ? `Not enough ${kind.en} in this window to build a ladder — left blank.`
                    : `${tfLabel} 구간의 봉이 모자라 사다리를 그리지 않습니다 — 비워 둡니다.`}
            </p>
          )}
        </div>

        <div className="mt-1.5" data-ob-chart>
          <div className="flex items-baseline justify-between gap-2">
            <span className={DESK_LABEL}>
              {en ? `${tfLabel} price` : `최근 ${tfLabel} 가격`}
            </span>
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
                      ? `${name} ${row.symbol}, ${tfLabel} price chart`
                      : `${name} ${row.symbol} 최근 ${tfLabel} 가격 그래프`
                  }
                  formatValue={(value) => formatTickerPrice(value)}
                  dataAttr="ticker"
                />
                <CatalystMarkerOverlay
                  markers={shownMarkers}
                  plot={geometry.plot}
                  width={geometry.width}
                  height={geometry.height}
                  selectedId={selectedMarkerId}
                  onSelect={setSelectedMarkerId}
                  en={en}
                />
              </div>
              {shownMarkers.length > 0 ? (
                <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-catalyst-markers-count>
                  {en
                    ? `${shownMarkers.length} catalyst marker${shownMarkers.length === 1 ? "" : "s"} — click a line to read it`
                    : `촉발 마커 ${shownMarkers.length}개 · 선을 누르면 내용이 펼쳐집니다`}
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
              {loadingThis
                ? en
                  ? "Loading…"
                  : "불러오는 중…"
                : showMissing
                  ? missingText
                  : en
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
                {en ? kind.volEn : kind.volKo}{" "}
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
          ? `Values: prior close, ${tfLabel} ${kind.en} (Yahoo Finance · US Federal Reserve). Bars count closes, not order-book size.`
          : `값: 전일 대비, ${tfLabel} ${kind.ko}(Yahoo Finance · 미 연준 공식 통계). 막대는 봉 횟수이며 호가 잔량이 아닙니다.`}
      </p>
    </div>
  );
}
