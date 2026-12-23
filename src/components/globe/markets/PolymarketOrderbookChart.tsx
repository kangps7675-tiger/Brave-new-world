"use client";

import { useEffect, useState } from "react";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { usePolymarketMarketWhales } from "@/hooks/usePolymarketMarketWhales";
import { CatalystMarkerDetail, CatalystMarkerOverlay, WhaleTape, type WhaleTapeState } from "@/components/globe/markets/CatalystMarkers";
import type { LeadLagNewsItem } from "@/lib/marketLeadLag";
import { buildPolymarketCatalysts } from "@/lib/marketCatalysts";
import type { OfficialRecord } from "@/lib/officialRecords";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import {
  OrderbookLadderRows,
  TerminalAreaChart,
  OB_DOWN,
  OB_MUTED,
  OB_UP,
  type LadderRowData,
} from "@/components/globe/markets/OrderbookChartParts";
import {
  annotateDepth,
  bookMetrics,
  BOOK_SHOW_LEVELS,
  type DepthLevel,
  type OrderBook,
} from "@/lib/polymarket/clob";
import {
  areaChartGeometry,
  buildPriceLadder,
  summarizeProbabilityHistory,
} from "@/lib/orderbookChart";
import type { PolymarketHistoryPoint, PolymarketMarket } from "@/lib/polymarket/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { PredictionLiquidityBadge } from "@/components/globe/polymarket/PredictionLiquidityBadge";

/**
 * Polymarket 마켓 행을 펼치면 나오는 호가창 스타일 차트.
 *
 *  - 호가창(YES): `/api/polymarket/book`으로 받은 실제 CLOB 매수·매도호가를 %로 그린다.
 *    위가 팔려는 쪽(빨강 #ef4444), 아래가 사려는 쪽(초록 #34d399), 막대는 최우선가부터
 *    쌓인 누적 잔량(달러)이다. NO 토큰 호가가 있으면 최우선 매수·매도만 한 줄 덧붙인다.
 *  - 호가창을 못 받으면 확률 이력의 분포 사다리를 «실시간 호가 아님»으로 대신한다.
 *  - 30일 확률 그래프: `/api/polymarket/history` 1개월 점을 선+영역으로 그리고
 *    고가·저가·현재 확률과 변동(%p)·24시간 거래대금·유동성을 적는다.
 *
 * 받은 값만 쓴다. 호가·이력이 없으면 그 칸을 비워 두고 숫자를 지어내지 않는다.
 */

const TOKEN_RE = /^\d{20,90}$/;
const HISTORY_MAX_POINTS = 90;
const LADDER_BINS = 9;

export type BookFetchState = { status: "loading" | "ready" | "failed"; book: OrderBook | null };
export type HistoryFetchState = { status: "loading" | "ready" | "failed"; points: PolymarketHistoryPoint[] };

function pctLabel(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

function centsLabel(cents: number | null): string {
  if (cents == null) return "—";
  return `${cents.toFixed(1).replace(/\.0$/, "")}¢`;
}

function usdLabel(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 10_000) return `$${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (value >= 1000) return `$${(value / 1000).toFixed(2).replace(/\.?0+$/, "")}k`;
  return `$${Math.round(value)}`;
}

function sizeLabel(size: number): string {
  if (size >= 1_000_000) return `${(size / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (size >= 100_000) return `${Math.round(size / 1000)}k`;
  if (size >= 10_000) return `${(size / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (size >= 1000) return `${(size / 1000).toFixed(2).replace(/\.?0+$/, "")}k`;
  return `${Math.round(size)}`;
}

/** `/api/polymarket/book`으로 YES(또는 NO) 토큰의 지금 호가창을 읽는다. */
export function usePolymarketBook(tokenId: string | null | undefined): BookFetchState {
  const valid = typeof tokenId === "string" && TOKEN_RE.test(tokenId);
  const [state, setState] = useState<BookFetchState>(() => ({
    status: valid ? "loading" : "failed",
    book: null,
  }));

  useEffect(() => {
    if (!valid || !tokenId) {
      setState({ status: "failed", book: null });
      return undefined;
    }
    let alive = true;
    setState({ status: "loading", book: null });
    void fetch(`/api/polymarket/book?tokenId=${encodeURIComponent(tokenId)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: unknown) => {
        if (!alive) return;
        const rec = json && typeof json === "object" ? (json as { ok?: unknown; book?: unknown }) : null;
        const raw = rec && rec.ok === true ? rec.book : null;
        const book =
          raw && typeof raw === "object" && Array.isArray((raw as OrderBook).bids) && Array.isArray((raw as OrderBook).asks)
            ? (raw as OrderBook)
            : null;
        setState(book ? { status: "ready", book } : { status: "failed", book: null });
      })
      .catch(() => {
        if (alive) setState({ status: "failed", book: null });
      });
    return () => {
      alive = false;
    };
  }, [valid, tokenId]);

  return state;
}

/** `/api/polymarket/history` 1개월(1m) 확률 이력을 읽는다. 핀·근거는 붙이지 않는다(pins=0). */
export function usePolymarketHistory(tokenId: string | null | undefined): HistoryFetchState {
  const valid = typeof tokenId === "string" && TOKEN_RE.test(tokenId);
  const [state, setState] = useState<HistoryFetchState>(() => ({
    status: valid ? "loading" : "failed",
    points: [],
  }));

  useEffect(() => {
    if (!valid || !tokenId) {
      setState({ status: "failed", points: [] });
      return undefined;
    }
    let alive = true;
    setState({ status: "loading", points: [] });
    void fetch(
      `/api/polymarket/history?tokenId=${encodeURIComponent(tokenId)}&interval=1m&pins=0`,
      { cache: "no-store" },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json: unknown) => {
        if (!alive) return;
        const rec = json && typeof json === "object" ? (json as { ok?: unknown; points?: unknown }) : null;
        const rawPoints = rec && Array.isArray(rec.points) ? rec.points : [];
        const points: PolymarketHistoryPoint[] = [];
        for (const raw of rawPoints) {
          if (!raw || typeof raw !== "object") continue;
          const row = raw as { t?: unknown; p?: unknown };
          if (typeof row.t === "number" && Number.isFinite(row.t) && typeof row.p === "number" && Number.isFinite(row.p)) {
            points.push({ t: row.t, p: row.p });
          }
        }
        setState(points.length > 0 ? { status: "ready", points } : { status: "failed", points: [] });
      })
      .catch(() => {
        if (alive) setState({ status: "failed", points: [] });
      });
    return () => {
      alive = false;
    };
  }, [valid, tokenId]);

  return state;
}

/** 마켓 하나에 붙는 연결 몸통 — 훅으로 호가창(YES·NO)과 1개월 이력, $50K 이상 고래 체결을 읽는다. */
function PolymarketOrderbookConnected({
  market,
  lang,
  onOpenMarket,
  dispatches,
  news,
  now,
}: {
  market: PolymarketMarket;
  lang: LabelLanguage;
  onOpenMarket?: (marketId: string) => void;
  dispatches?: readonly OfficialRecord[];
  news?: readonly LeadLagNewsItem[];
  now?: number;
}) {
  const yesBook = usePolymarketBook(market.tokenId);
  const noBook = usePolymarketBook(market.noTokenId);
  const history = usePolymarketHistory(market.tokenId);
  const officialRecords = useOfficialRecords(true);
  const whales = usePolymarketMarketWhales(market.conditionId);
  return (
    <PolymarketOrderbookPanel
      market={market}
      lang={lang}
      yesBook={yesBook}
      noBook={noBook}
      history={history}
      onOpenMarket={onOpenMarket}
      dispatches={dispatches ?? officialRecords}
      news={news}
      now={now}
      whales={whales}
    />
  );
}

/** 펼친 행 아래에 붙는 연결 래퍼. 마켓 객체가 없으면 빈 안내만 그린다. */
export function PolymarketOrderbookDrawer({
  market,
  lang,
  onOpenMarket,
  dispatches,
  news,
  now,
}: {
  market: PolymarketMarket | null;
  lang: LabelLanguage;
  onOpenMarket?: (marketId: string) => void;
  dispatches?: readonly OfficialRecord[];
  news?: readonly LeadLagNewsItem[];
  now?: number;
}) {
  const en = lang === "en";
  if (!market) {
    return (
      <div
        data-orderbook-panel="polymarket-missing"
        className="border-t border-cv-termLine/50 bg-cv-termBg/70 px-2.5 py-1.5"
      >
        <p className="text-micro leading-snug text-cv-termMuted">
          {en
            ? "This market's data was not found, so no chart is drawn."
            : "이 마켓의 자료를 찾지 못해 차트를 열지 못했습니다."}
        </p>
      </div>
    );
  }
  return (
    <PolymarketOrderbookConnected
      market={market}
      lang={lang}
      onOpenMarket={onOpenMarket}
      dispatches={dispatches}
      news={news}
      now={now}
    />
  );
}

function BookDepthRow({
  row,
  side,
  maxUsd,
  en,
}: {
  row: DepthLevel;
  side: "ask" | "bid";
  maxUsd: number;
  en: boolean;
}) {
  const width = maxUsd > 0 ? Math.max(1, Math.round((row.cumulativeUsd / maxUsd) * 100)) : 0;
  const ink = side === "ask" ? OB_DOWN : OB_UP;
  const fill = row.wall
    ? "rgba(245,158,11,0.26)"
    : side === "ask"
      ? "rgba(239,68,68,0.24)"
      : "rgba(52,211,153,0.24)";
  return (
    <li
      className="relative grid grid-cols-[3.1rem_1fr_3.1rem] items-baseline gap-x-1 px-0.5 py-[1px]"
      data-ob-level={side}
      data-ob-book-price={row.price}
      data-ob-wall={row.wall ? "1" : undefined}
    >
      <span
        aria-hidden
        className={`absolute inset-y-[1px] rounded-[1px] ${side === "ask" ? "right-0" : "left-0"}`}
        style={{ width: `${width}%`, background: fill }}
      />
      <span className={`relative ${DESK_NUM} text-micro font-semibold`} style={{ color: ink }}>
        {pctLabel(row.price)}
      </span>
      <span className={`relative ${DESK_NUM} text-micro text-cv-termMuted`}>
        {en ? "cum." : "누적"} {usdLabel(row.cumulativeUsd)}
      </span>
      <span className={`relative ${DESK_NUM} text-right text-micro text-cv-text2`}>{sizeLabel(row.size)}</span>
    </li>
  );
}

function LiveBookLadder({
  book,
  noBook,
  en,
}: {
  book: OrderBook;
  noBook?: BookFetchState | null;
  en: boolean;
}) {
  const asks = annotateDepth(book.asks.slice(0, BOOK_SHOW_LEVELS), "ask");
  const bids = annotateDepth(book.bids.slice(0, BOOK_SHOW_LEVELS), "bid");
  const metrics = bookMetrics(book);
  const maxUsd = Math.max(
    asks[asks.length - 1]?.cumulativeUsd ?? 0,
    bids[bids.length - 1]?.cumulativeUsd ?? 0,
  );
  const mid = book.mid;
  const no = noBook?.book ?? null;
  const noHasQuote = no != null && (no.bestBid != null || no.bestAsk != null);

  return (
    <div data-ob-book-rows="yes">
      <div
        className="flex flex-wrap items-baseline justify-between gap-x-2 font-mono text-micro text-cv-termMuted"
        data-ob-spread
      >
        <span>
          {en ? "Spread" : "스프레드"}{" "}
          <span className="text-cv-text2" data-ob-spread-value>
            {centsLabel(metrics.spreadCents)}
          </span>
          {metrics.spreadPct != null ? <span> · {metrics.spreadPct.toFixed(1)}%</span> : null}
        </span>
        <span>
          {en ? "mid" : "중간값"} <span className="text-cv-text2">{mid == null ? "—" : pctLabel(mid)}</span>
          {book.asOf ? <span> · {new Date(book.asOf * 1000).toISOString().slice(11, 19)}Z</span> : null}
        </span>
      </div>

      <ul className="mt-0.5 flex flex-col" data-ob-asks aria-label={en ? "Asks, cumulative depth" : "팔려는 쪽 호가"}>
        {[...asks].reverse().map((row) => (
          <BookDepthRow key={`ask-${row.price}`} row={row} side="ask" maxUsd={maxUsd} en={en} />
        ))}
      </ul>
      <div className="my-0.5 flex items-center gap-1">
        <span aria-hidden className="h-[1px] flex-1 bg-cv-termLine/60" />
        <span className={`${DESK_NUM} text-micro text-cv-termText`}>{mid == null ? "—" : pctLabel(mid)}</span>
        <span aria-hidden className="h-[1px] flex-1 bg-cv-termLine/60" />
      </div>
      <ul className="flex flex-col" data-ob-bids aria-label={en ? "Bids, cumulative depth" : "사려는 쪽 호가"}>
        {bids.map((row) => (
          <BookDepthRow key={`bid-${row.price}`} row={row} side="bid" maxUsd={maxUsd} en={en} />
        ))}
      </ul>
      <p className="mt-0.5 font-mono text-micro text-cv-termMuted" data-ob-depth>
        ±{Math.round(book.depth.band * 100)}¢ {en ? "depth" : "깊이"}: {en ? "bids" : "사려는 쪽"}{" "}
        {usdLabel(book.depth.bidUsd)} · {en ? "asks" : "팔려는 쪽"} {usdLabel(book.depth.askUsd)}
      </p>
      {noHasQuote && no ? (
        <p className="mt-0.5 font-mono text-micro text-cv-termMuted" data-ob-no-book>
          NO {en ? "bid" : "매수"} {no.bestBid == null ? "—" : pctLabel(no.bestBid)} · {en ? "ask" : "매도"}{" "}
          {no.bestAsk == null ? "—" : pctLabel(no.bestAsk)} · ±{Math.round(no.depth.band * 100)}¢{" "}
          {usdLabel(no.depth.bidUsd)}/{usdLabel(no.depth.askUsd)}
        </p>
      ) : null}
    </div>
  );
}

export type PolymarketOrderbookPanelProps = {
  market: PolymarketMarket;
  lang: LabelLanguage;
  yesBook: BookFetchState;
  noBook?: BookFetchState | null;
  history: HistoryFetchState;
  onOpenMarket?: (marketId: string) => void;
  /** 1차 공식 문서 — 차트 촉발 마커용 */
  dispatches?: readonly OfficialRecord[];
  /** 속보 — 차트 촉발 마커용(사안으로 걸리는 것만) */
  news?: readonly LeadLagNewsItem[];
  /** 지금 시각 — 마커·테이프의 상대 시각 계산용 */
  now?: number;
  /** $50K 이상 큰손 체결 상태 — 주면 차트 아래에 고래 체결 테이프를 그린다 */
  whales?: WhaleTapeState | null;
};

/** 받은 값만 그리는 몸통 — 테스트가 고정 호가창·이력으로 직접 그려 본다 */
export function PolymarketOrderbookPanel({
  market,
  lang,
  yesBook,
  noBook = null,
  history,
  onOpenMarket,
  dispatches = [],
  news = [],
  now: nowProp,
  whales = null,
}: PolymarketOrderbookPanelProps) {
  const en = lang === "en";
  const now = typeof nowProp === "number" && Number.isFinite(nowProp) ? nowProp : Date.now();
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const book = yesBook.book;
  const hasBook =
    yesBook.status === "ready" && book != null && (book.bids.length > 0 || book.asks.length > 0);
  const hist = history.status === "ready" ? summarizeProbabilityHistory(history.points, { maxPoints: HISTORY_MAX_POINTS }) : null;
  const ladder = hist ? buildPriceLadder(hist.values, market.probability, { bins: LADDER_BINS }) : null;

  const currentProb = Number.isFinite(market.probability) ? market.probability : null;
  const chartValues = hist
    ? currentProb != null
      ? [...hist.values.slice(0, -1), currentProb]
      : hist.values
    : [];
  const geometry = areaChartGeometry(chartValues, {
    width: 300,
    height: 88,
    padLeft: 4,
    padRight: 42,
    padTop: 8,
    padBottom: 12,
  });
  const changePp = hist && currentProb != null ? Math.round((currentProb - hist.first) * 1000) / 10 : null;
  const tone = changePp == null ? "flat" : changePp > 0.05 ? "up" : changePp < -0.05 ? "down" : "flat";
  const stroke = tone === "up" ? OB_UP : tone === "down" ? OB_DOWN : OB_MUTED;
  const changeLabel =
    changePp == null ? "—" : `${changePp >= 0 ? "+" : "−"}${Math.abs(changePp).toFixed(1)}%p`;

  const markers = history.status === "ready"
    ? buildPolymarketCatalysts({
        market,
        points: history.points,
        dispatches,
        news,
        whales: whales?.status === "ready" && whales.payload ? whales.payload.trades : [],
        now,
        lang: en ? "en" : "ko",
      })
    : [];
  const selectedMarker = markers.find((marker) => marker.id === selectedMarkerId) ?? null;

  const fallbackRows: LadderRowData[] = ladder
    ? ladder.levels.map((level, index) => ({
        key: `${index}-${level.price}`,
        priceLabel: pctLabel(level.price),
        count: level.count,
        depth: level.depth,
        side: level.side,
        countLabel: String(level.count),
      }))
    : [];

  const fillId = `pm-ob-fill-${market.id.replace(/[^a-zA-Z0-9]/g, "") || "market"}`;

  return (
    <div
      data-orderbook-panel="polymarket"
      data-ob-market={market.id}
      className="border-t border-cv-termLine/50 bg-cv-termBg/70 px-2.5 pb-2 pt-1.5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className={DESK_LABEL}>{en ? "Orderbook-style chart" : "호가창 스타일 차트"}</span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
          YES {currentProb == null ? "—" : pctLabel(currentProb)}
        </span>
      </div>
      {/* 유동성 얇음 경고 + 24시간 거래대금·유동성 — 호가 깊이를 보고 판단하도록 */}
      <PredictionLiquidityBadge market={market} en={en} showOkDetail className="mt-1" />

      <div className="mt-1.5" data-ob-book data-ob-book-state={hasBook ? "live" : yesBook.status}>
        <div className="flex items-baseline justify-between gap-2">
          <span className={DESK_LABEL}>{en ? "Order book · YES" : "호가창 · YES"}</span>
          <span className="whitespace-nowrap font-mono text-micro text-cv-termMuted" data-ob-book-source>
            {hasBook
              ? "Polymarket CLOB"
              : yesBook.status === "loading"
                ? en
                  ? "loading…"
                  : "불러오는 중…"
                : en
                  ? "not received"
                  : "받지 못함"}
          </span>
        </div>

        {hasBook && book ? (
          <LiveBookLadder book={book} noBook={noBook} en={en} />
        ) : yesBook.status === "loading" ? (
          <p className="text-micro text-cv-termMuted" data-ob-book-loading>
            {en ? "Loading the order book…" : "호가창을 불러오는 중…"}
          </p>
        ) : ladder ? (
          <div data-ob-ladder-fallback>
            <p className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-micro text-cv-termMuted">
                {en ? "Probability history distribution" : "확률 이력 분포"}
              </span>
              <span className="whitespace-nowrap font-mono text-micro text-cv-termMuted" data-ob-not-live>
                {en ? "not live quotes" : "실시간 호가 아님"}
              </span>
            </p>
            <OrderbookLadderRows
              rows={fallbackRows}
              en={en}
              countTitle={
                en
                  ? "Number of probability-history samples in this band over the last month"
                  : "최근 1개월 확률 이력 점이 이 구간에 들어온 수"
              }
            />
            <p className="mt-0.5 text-micro leading-snug text-cv-termMuted">
              {en
                ? "The live order book was not received, so this shows the distribution of actual probability history instead."
                : "실시간 호가창을 받지 못해 실제 확률 이력의 분포로 대신합니다."}
            </p>
          </div>
        ) : history.status === "loading" ? (
          <p className="text-micro text-cv-termMuted" data-ob-book-loading>
            {en ? "Loading the order book…" : "호가창을 불러오는 중…"}
          </p>
        ) : (
          <p className="text-micro leading-snug text-cv-termMuted" data-ob-book-missing>
            {en
              ? "No order book received — left blank. No quote values are filled in."
              : "호가창을 받지 못했습니다 — 비워 둡니다. 호가 값을 지어내지 않습니다."}
          </p>
        )}
      </div>

      <div className="mt-1.5" data-ob-chart>
        <div className="flex items-baseline justify-between gap-2">
          <span className={DESK_LABEL}>{en ? "30-day probability" : "최근 30일 확률"}</span>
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
                    ? `Polymarket probability over the last month, now ${currentProb == null ? "unknown" : pctLabel(currentProb)}`
                    : `Polymarket 최근 1개월 확률, 현재 ${currentProb == null ? "미확인" : pctLabel(currentProb)}`
                }
                formatValue={(value) => pctLabel(value)}
                dataAttr="polymarket"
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
            ) : null}
            {selectedMarker ? (
              <CatalystMarkerDetail marker={selectedMarker} en={en} onClear={() => setSelectedMarkerId(null)} />
            ) : null}
            {hist ? (
              <p
                className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-mono text-micro text-cv-termMuted"
                data-ob-stats
              >
                <span>
                  {en ? "High" : "고가"} {pctLabel(hist.high)}
                </span>
                <span>
                  {en ? "Low" : "저가"} {pctLabel(hist.low)}
                </span>
                <span>
                  {en ? "Range" : "범위"} {hist.rangePp.toFixed(1)}%p
                </span>
                {market.volume24h != null ? (
                  <span>
                    {en ? "24h vol" : "24시 거래대금"} {usdLabel(market.volume24h)}
                  </span>
                ) : null}
                {market.liquidity != null ? (
                  <span>
                    {en ? "liq" : "유동성"} {usdLabel(market.liquidity)}
                  </span>
                ) : null}
              </p>
            ) : null}
          </>
        ) : history.status === "loading" ? (
          <p className="text-micro text-cv-termMuted" data-ob-chart-loading>
            {en ? "Loading the probability history…" : "확률 시계열을 불러오는 중…"}
          </p>
        ) : (
          <p className="text-micro leading-snug text-cv-termMuted" data-ob-chart-missing>
            {en
              ? "No probability history received — the chart is left blank."
              : "확률 시계열을 받지 못했습니다 — 차트를 비워 둡니다."}
          </p>
        )}
      </div>

      {whales ? <WhaleTape state={whales} lang={lang} now={now} /> : null}

      {onOpenMarket ? (
        <button
          type="button"
          onClick={() => onOpenMarket(market.id)}
          data-ob-open-market
          className="mt-1.5 font-mono text-micro text-cv-amberText underline decoration-dotted underline-offset-2 transition hover:text-amber-300"
        >
          {en ? "Open this market →" : "이 마켓 열기 →"}
        </button>
      ) : null}
      <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
        {en
          ? "Book: Polymarket CLOB (YES token, real bids/asks in %). Chart: Polymarket Data API 1-month price history."
          : "호가창: Polymarket CLOB(YES 토큰 실제 매수·매도호가, %). 차트: Polymarket Data API 1개월 가격 이력."}
      </p>
    </div>
  );
}
