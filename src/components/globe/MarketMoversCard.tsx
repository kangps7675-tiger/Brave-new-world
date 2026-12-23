"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { BreakingAssetChip } from "@/components/globe/FlashAlertOverlay";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { LineIcon } from "@/components/ui/LineIcon";
import { LiquidityCotStrip } from "@/components/globe/macro/LiquidityCotStrip";
import { ConditionalAlertsPanel } from "@/components/globe/ConditionalAlertsPanel";
import { MacroDeskStrip } from "@/components/globe/macro/MacroDeskStrip";
import { M2LiquidityChart } from "@/components/globe/macro/M2LiquidityChart";
import type { MacroDeskSection } from "@/components/globe/macro/MacroDeskTerminal";
import { PolymarketOrderbookDrawer } from "@/components/globe/markets/PolymarketOrderbookChart";
import { TickerOrderbookChartPanel } from "@/components/globe/markets/TickerOrderbookChart";
import { AssetDetailCard } from "@/components/globe/markets/AssetDetailCard";
import { LeadLagBadge, LeadLagRadarStrip } from "@/components/globe/markets/LeadLagRadarStrip";
import { VolFuturesContrastPanel } from "@/components/globe/markets/VolFuturesContrastPanel";
import { useLeadPrices } from "@/hooks/useLeadPrices";
import { useLeadLagSignals } from "@/hooks/useLeadLagSignals";
import { useDeferredMount } from "@/hooks/useDeferredMount";
import { useTr } from "@/hooks/useTr";
import { focusBreakingMarket } from "@/lib/breakingMarketFocus";
import { getAssetCardRequest, subscribeAssetCard } from "@/lib/assetCardFocus";
import { openDeepReport } from "@/lib/deepReportOpen";
import type { AssetDeepReportTarget } from "@/lib/assetSignalLink";
import {
  evaluateLeadLagForMarkets,
  leadLagByMarketId,
  type LeadLagNewsItem,
  type MarketLeadLag,
} from "@/lib/marketLeadLag";
import { sparklinePoints } from "@/lib/breakingMarketLink";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  buildMarketAssetGroups,
  formatMarketAssetChangeFor,
  marketAssetFilterCount,
  marketAssetFilterLabel,
  marketAssetTone,
  MARKET_ASSET_FILTERS,
  type MarketAssetFilter,
  type MarketAssetGroupRows,
  type MarketAssetRow,
  type MarketAssetTone,
} from "@/lib/marketAssetBoard";
import { pickLeadSignals, type LeadReason, type LeadSignal } from "@/lib/marketLeadSignals";
import { hasTiming, leadTimingOf, TIMING_LOOKBACK_HOURS } from "@/lib/marketLeadTiming";
import { useKalshiFeed } from "@/components/globe/kalshi/useKalshiFeed";
import { formatSpreadPoints } from "@/lib/kalshi/match";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import { pickMarketMovers, pickSpreadBadges, type MarketMover, type MoverNews } from "@/lib/marketMovers";
import type { PolymarketHistoryPoint, PolymarketMarket } from "@/lib/polymarket/types";
import {
  formatTickerPrice,
  tickerDisplayName,
  type StockTickerItem,
} from "@/lib/stockTickers";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { quoteStatusLabel, quoteStatusOf } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import { z, zc } from "@/lib/uiStack";

/**
 * 예측시장 보드 — 왼쪽 독의 「예측시장」 칸이 여닫는 「오늘 시장이 움직인 사안」 창.
 *
 * 2026-12-19: 전에는 왼쪽 아래에 늘 떠 있던 카드였는데, 필성 지시로 왼쪽 독의
 * 「예측시장」 아이콘이 이 창(시장 호가창)을 여닫게 옮기고, 하단 뉴스 시트의 「방산」 탭에
 * 있던 방산 종목도 이 창의 「방산·주식」 탭으로 옮겼다. 닫혀 있으면 왼쪽 화면에 아무것도
 * 남지 않는다.
 *
 * 위쪽은 예전 그대로 24시간 동안 예측시장 확률이 크게 움직인 사안 1~3건과, 같은 시간대에
 * 그 질문에 걸린 속보, 그 사안에 걸리는 자산 칩을 보여 준다. 속보가 원인이라고 말하지 않고,
 * 걸린 속보가 없으면 「자료 없음」으로 적는다. 무엇을 사라는 말은 하지 않는다.
 *
 * 아래쪽에는 「선물 · 옵션 · 환율 · 방산주식」 보드를 붙인다. 자산마다 이름·현재가·일봉 스파크라인·
 * 전일 대비 등락률을 한 줄에 놓고, 블룸버그 터미널 관례대로 상승은 초록·하락은 빨강으로 칠한다.
 * 가격이 없는 자산은 행을 만들지 않고 미확인으로 센다.
 *
 * 어느 행이든 누르면 그 자리에서 호가창 스타일 차트가 펼쳐진다. Polymarket 줄은 실제 CLOB
 * 호가창과 1개월 확률 이력, 선물·옵션·환율·방산 주식 줄은 최근 30일 일봉 종가 분포 사다리와 가격
 * 그래프다. 실시간 호가가 아닌 값은 «실시간 호가 아님»으로 밝힌다. 보드 아래에는 M2 통화량
 * 유동성 그래프를 붙인다.
 *
 * 2026-12-19 트레이더 보드 1단계 — 세 가지를 더 붙였다.
 *  - 「실물 선행신호 ↔ 시장 시차」 띠: 해협 통항·EU 가스·영국·독일 전력·1차 공식 문서·전선 속보가
 *    걸린 마켓의 24시간 변동이 아직 작으면 「선행신호 N건 · 시장 +1.1%p」로, 이미 함께 움직였으면
 *    「동반 반응」으로 가른다. 신호 개수는 지금 받아 온 피드에서만 센다.
 *  - 차트 촉발 마커와 고래 체결 테이프: 호가창 차트 위에 공식 문서·속보·$50K 이상 체결을 시각에
 *    맞춰 꽂고, 차트 아래에 「$84K YES @ 64¢ · 3분 전」 꼴의 체결을 적는다.
 *  - 개별 자산 상세 카드: 선물·옵션·환율·방산주식 줄을 누르면 넓은 판이 열린다. 큰 차트,
 *    그 자산에 바로 닿는 신호, 「심층 보고서 열기 →」(장기 사안)까지 한 화면에 둔다.
 *
 * 자리는 왼쪽 독 바로 오른쪽(4.5rem — 왼쪽 아이콘 도크를 가리지 않는 자리)이다 — 독과 같이 화면 높이 가운데에 서고,
 * 안에서 스크롤한다(2026-12-19 왼쪽 HUD 겹침 수정과 같은 왼쪽 기준).
 * `stacked`로 부르면 부모 기둥 안에 들어가 스스로 fixed 되지 않는다.
 *
 * 머리 오른쪽 「전체 창」은 가운데 큰 창을 연다. 그 창은 세 칸이다(2026-12-19): 「호가창」은
 * 선물·옵션·환율·방산주식 차트를 탭 없이 격자로 깐 화면(`MarketGridDesk`), 「폴리마켓·칼시」는
 * 예전 예측시장 전체 창(PolymarketPanel, 20건 목록·칼시 괴리·거시 신호), 「매크로 데스크」는
 * 아래 세 매크로 줄(M2 · 달러 유동성·COT · 기관 매크로)을 전체 폭으로 보는 화면(`MacroDeskTerminal`)이다.
 * 보드에서 열면 호가창부터 보인다. 각 매크로 줄 머리의 「전체 창」은 그 줄의 칸을 바로 연다.
 */

const TICKER_REFRESH_MS = 60_000;

/** 터미널 관례 — 상승 초록(#34d399), 하락 빨강(#ef4444), 보합 회색 */
export const ASSET_TONE_TEXT: Record<MarketAssetTone, string> = {
  up: "text-cv-up",
  down: "text-cv-down",
  flat: "text-cv-termMuted",
};

export const ASSET_SPARK_STROKE: Record<MarketAssetTone, string> = {
  up: "#34d399",
  down: "#ef4444",
  flat: "#64748b",
};

const SPARK_W = 46;
const SPARK_H = 16;

type StockTickersState = "loading" | "ready" | "failed";

function ageLabel(hours: number, en: boolean): string {
  if (hours < 1) return en ? "under 1h ago" : "1시간 안";
  const h = Math.round(hours);
  return en ? `${h}h ago` : `${h}시간 전`;
}

function deltaLabel(pp: number): string {
  const abs = Math.abs(pp);
  const text = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return `${pp >= 0 ? "+" : "−"}${text}%p`;
}

export function MarketMoversCard({
  markets,
  news,
  lang,
  onOpenMarket,
  onClose,
  onOpenPolymarket,
  onOpenMacroDesk,
  stacked = false,
  elevated = false,
}: {
  markets: readonly PolymarketMarket[];
  news: readonly MoverNews[];
  lang: LabelLanguage;
  onOpenMarket: (marketId: string) => void;
  /** 보드 닫기 — 왼쪽 독 「예측시장」 칸을 다시 누르거나 머리의 ✕로도 닫힌다 */
  onClose?: () => void;
  /** 큰 창(호가창 격자 · 폴리마켓·칼시 · 매크로 데스크) 열기 — 머리 오른쪽 「전체 창」 */
  onOpenPolymarket?: () => void;
  /** 매크로 줄 머리의 「전체 창」 — 큰 창의 매크로 데스크 칸을 그 구분으로 연다 */
  onOpenMacroDesk?: (section: MacroDeskSection) => void;
  /** true면 부모 기둥 안에 놓인다 — 스스로 fixed 되지 않는다 */
  stacked?: boolean;
  /**
   * 큰 창(예측시장 전체 창)이 열린 채 보조 창으로 함께 떠 있는가 — 스크림·큰 창(z 500·600) 위로 올린다.
   * 2026-12-22 지시 "기존 작은 창은 큰 창의 보조창으로 킬 수 있게".
   */
  elevated?: boolean;
}) {
  const en = lang === "en";
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [tickersState, setTickersState] = useState<StockTickersState>("loading");
  const [assetFilter, setAssetFilter] = useState<MarketAssetFilter>("all");
  // 펼쳐 둔 호가창 스타일 차트 한 줄 — 같은 줄을 다시 누르면 접힌다
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  // 개별 자산 상세 카드로 크게 연 심볼
  const [detailSymbol, setDetailSymbol] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Flash 배너(개별 자산 급등락·물리 신호의 참고 자산)에서 요청한 자산 상세 카드를 바로 연다
  useEffect(() => {
    const open = () => {
      const req = getAssetCardRequest();
      if (req) setDetailSymbol(req.symbol);
    };
    open();
    return subscribeAssetCard(open);
  }, []);

  useEffect(() => {
    let alive = true;
    const pull = () => {
      void loadStockTickers()
        .then((snapshot) => {
          if (!alive) return;
          setTickers(snapshot.tickers);
          setTickersState("ready");
        })
        .catch(() => {
          if (!alive) return;
          // 한 번 받아 둔 시세가 있으면 그대로 둔다. 없을 때만 실패로 적는다.
          setTickersState((prev) => (prev === "ready" ? prev : "failed"));
        });
    };
    pull();
    const timer = window.setInterval(() => {
      pull();
      setNow(Date.now());
    }, TICKER_REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const movers = useMemo(
    () => pickMarketMovers(markets, news, tickers, now),
    [markets, news, tickers, now],
  );

  const leads = useMemo(
    () => pickLeadSignals(markets, news, tickers, now, new Set(movers.map((m) => m.market.id))),
    [markets, news, tickers, now, movers],
  );

  // 잠잠한 줄만 분 단위 가격 이력을 받아 속보 앞뒤를 따로 잰다. 못 받으면 그 줄만 «자료 없음»이다.
  const leadTargets = useMemo(
    () => leads.map((l) => ({ marketId: l.market.id, tokenId: l.market.tokenId })),
    [leads],
  );
  const leadPrices = useLeadPrices(leadTargets);

  // 칼시는 따로 받는다. 늦거나 실패하면 괴리 줄만 빠지고 나머지는 그대로 뜬다.
  // 첫 화면이 그려진 뒤로 미룬다 — 첫 페인트에 요청을 하나라도 덜 겹치게(2026-12-19).
  const lateFeed = useDeferredMount({ delayMs: 2_000, timeoutMs: 5_000 });
  const kalshi = useKalshiFeed({ active: lateFeed });
  const spreads = useMemo(() => pickSpreadBadges(kalshi.matches, now), [kalshi.matches, now]);

  const tr = useTr(
    [
      ...movers.flatMap((m) => [m.market.question, m.cause?.title]),
      ...leads.flatMap((l) => [l.market.question, l.news.title]),
      ...spreads.map((m) => m.polymarketQuestion),
    ],
    lang,
  );

  const assetGroups = useMemo(
    () => buildMarketAssetGroups(tickers, assetFilter),
    [tickers, assetFilter],
  );
  const marketById = useMemo(() => new Map(markets.map((market) => [market.id, market])), [markets]);

  // 실물 선행신호(Lead-Lag) — 받아 온 피드에서만 세고, 마켓별로 묶어 띠와 줄 배지에 쓴다
  const leadLag = useLeadLagSignals({ enabled: true, lang, news });
  const leadLagSignalKey = leadLag.signals;
  const leadLagTop = useMemo(
    () => evaluateLeadLagForMarkets(markets, leadLagSignalKey, now, en ? "en" : "ko", 3),
    [markets, leadLagSignalKey, now, en],
  );
  const leadLagByMarket = useMemo(
    () => leadLagByMarketId(markets, leadLagSignalKey, now, en ? "en" : "ko"),
    [markets, leadLagSignalKey, now, en],
  );

  const toggleExpand = (key: string) => {
    setExpandedKey((prev) => (prev === key ? null : key));
  };
  const expandedSymbol = expandedKey?.startsWith("asset:") ? expandedKey.slice("asset:".length) : null;

  const total = movers.length + leads.length + spreads.length;
  const hasMarketBlock = total > 0;

  const selectAsset = (symbol: string) => {
    focusBreakingMarket({
      symbol,
      at: Date.now(),
      title: tickerDisplayName(symbol, lang),
    });
  };

  return (
    <aside
      data-market-movers
      data-market-board-elevated={elevated && !stacked ? "1" : undefined}
      aria-label={en ? "Prediction market board — markets that moved today, orderbook, defense stocks" : "예측시장 보드 — 오늘 시장이 움직인 사안 · 호가창 · 방산주식"}
      className={`cv-desktop-only pointer-events-auto flex max-h-[min(62dvh,36rem)] min-h-0 w-[min(22rem,calc(100vw-5.5rem))] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_10px_28px_rgba(0,0,0,0.6)] ${
        stacked
          ? "relative"
          : `fixed left-[4.5rem] top-1/2 -translate-y-1/2 ${zc("mapControl")}`
      }`}
      style={elevated && !stacked ? { zIndex: z("panel") + 1 } : undefined}
    >
      <div
        data-market-board-head
        className={`flex w-full shrink-0 items-center gap-1.5 border-b ${DESK_HAIRLINE} bg-cv-termPanel px-2.5 py-1.5 text-left`}
      >
        <LineIcon name="trend" size={13} />
        <span className={`min-w-0 flex-1 truncate ${DESK_LABEL}`}>
          {en ? "Markets that moved in 24h" : "오늘 시장이 움직인 사안"}
        </span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>{total}</span>
        {onOpenPolymarket ? (
          <button
            type="button"
            onClick={onOpenPolymarket}
            data-market-board-full
            aria-haspopup="dialog"
            aria-label={en ? "Open the full window: order book grid, Polymarket · Kalshi and macro desks" : "큰 창 열기: 호가창 격자 · 폴리마켓·칼시 · 매크로 데스크"}
            title={en ? "Open the full window: order book grid, Polymarket · Kalshi and macro desks" : "큰 창 열기: 호가창 격자 · 폴리마켓·칼시 · 매크로 데스크"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "Full view ↗" : "전체 창"}
          </button>
        ) : null}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            data-market-board-close
            aria-label={en ? "Close the market board" : "시장 보드 닫기"}
            title={en ? "Close the market board" : "시장 보드 닫기"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termMuted transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            ✕
          </button>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
          {/* 교차 조건 경보 — 트레이더가 세운 조합이 맞선 순간을 보드 안에서 세운다 */}
          <ConditionalAlertsPanel lang={lang} />
          <LeadLagRadarStrip
            evaluations={leadLagTop}
            lang={lang}
            variant="terminal"
            onOpenMarket={onOpenMarket}
            tr={tr}
          />
          {/* 옵션 변동성 ↔ 선물 괴리 · 물리 신호 동반 대조 — 선행신호 띠 바로 밑에 둔다 */}
          <VolFuturesContrastPanel lang={lang} flush />
          {leads.length > 0 ? (
            <ul className="divide-y divide-cv-info/25 border-b border-cv-termLine/60 bg-cv-info/10" data-market-leads>
              {leads.map((lead) => (
                <LeadRow
                  key={lead.market.id}
                  lead={lead}
                  prices={leadPrices[lead.market.id]}
                  en={en}
                  lang={lang}
                  tr={tr}
                  now={now}
                  expanded={expandedKey === `lead:${lead.market.id}`}
                  onToggle={() => toggleExpand(`lead:${lead.market.id}`)}
                  onOpenMarket={onOpenMarket}
                  leadLag={leadLagByMarket.get(lead.market.id) ?? null}
                  catalystNews={news}
                />
              ))}
            </ul>
          ) : null}
          {spreads.length > 0 ? (
            <ul className="divide-y divide-cv-warn/25 border-b border-cv-termLine/60 bg-cv-warn/10" data-market-spreads>
              {spreads.map((match) => (
                <SpreadRow
                  key={match.polymarketId}
                  match={match}
                  market={marketById.get(match.polymarketId) ?? null}
                  en={en}
                  lang={lang}
                  tr={tr}
                  expanded={expandedKey === `spread:${match.polymarketId}`}
                  onToggle={() => toggleExpand(`spread:${match.polymarketId}`)}
                  onOpenMarket={onOpenMarket}
                  leadLag={leadLagByMarket.get(match.polymarketId) ?? null}
                  catalystNews={news}
                />
              ))}
            </ul>
          ) : null}
          {movers.length > 0 ? (
            <ul className="divide-y divide-cv-termLine/60">
              {movers.map((mover) => (
                <MoverRow
                  key={mover.market.id}
                  mover={mover}
                  en={en}
                  lang={lang}
                  tr={tr}
                  now={now}
                  expanded={expandedKey === `mover:${mover.market.id}`}
                  onToggle={() => toggleExpand(`mover:${mover.market.id}`)}
                  onOpenMarket={onOpenMarket}
                  leadLag={leadLagByMarket.get(mover.market.id) ?? null}
                  catalystNews={news}
                />
              ))}
            </ul>
          ) : null}
          {hasMarketBlock ? (
            <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1.5 text-micro leading-snug text-cv-termMuted`}>
              {en
                ? "A linked headline is not proof it moved the price. The reason and timing lines are facts read from the data, not a verdict on cause. Headline time is when we received it, which can be later than the report. Sources: Polymarket, Kalshi."
                : "붙은 속보가 가격을 움직였다는 뜻은 아닙니다. 잠잠한 이유·시점 줄은 자료에서 읽은 사실이며 원인을 단정하지 않습니다. 속보 시각은 우리가 받은 시각이라 실제 보도보다 늦을 수 있습니다. 출처는 Polymarket과 Kalshi입니다."}
            </p>
          ) : null}
          <MarketAssetBoardView
            lang={lang}
            filter={assetFilter}
            groups={assetGroups}
            state={tickersState}
            onFilterChange={setAssetFilter}
            onSelect={selectAsset}
            onOpenDetail={setDetailSymbol}
            expandedSymbol={expandedSymbol}
            onToggleSymbol={(symbol) => toggleExpand(`asset:${symbol}`)}
          />
          {detailSymbol
            ? (() => {
                const detailRow = tickers.find((ticker) => ticker.symbol === detailSymbol && ticker.price != null) ?? null;
                if (!detailRow || typeof document === "undefined") return null;
                return createPortal(
                  <AssetDetailCard
                    row={detailRow}
                    lang={lang}
                    signals={leadLag.signals}
                    dispatches={leadLag.records}
                    news={news}
                    now={now}
                    onClose={() => setDetailSymbol(null)}
                    onOpenBreaking={() => {
                      const symbol = detailRow.symbol;
                      setDetailSymbol(null);
                      selectAsset(symbol);
                    }}
                    onOpenDeepReport={(target: AssetDeepReportTarget) => {
                      setDetailSymbol(null);
                      openDeepReport(target);
                    }}
                  />,
                  document.body,
                );
              })()
            : null}
          {/* 미국 M2 통화량 — 미 연준 공식 통계 24개월 영역 그래프 */}
          <M2LiquidityChart
            lang={lang}
            onOpenFull={onOpenMacroDesk ? () => onOpenMacroDesk("m2") : undefined}
          />
          {/* 달러 유동성(TGA·ON RRP·SOFR)과 CFTC COT 극단치 — 접히는 Intel 줄 */}
          <LiquidityCotStrip
            lang={lang}
            onOpenFull={onOpenMacroDesk ? () => onOpenMacroDesk("liquidity") : undefined}
          />
          {/* 기관 매크로 데스크 — 순유동성·MOVE·금리차·기대인플레(호가창형 레짐 래더 + 다중 시계열 차트) */}
          <MacroDeskStrip
            lang={lang}
            onOpenFull={onOpenMacroDesk ? () => onOpenMacroDesk("institutional") : undefined}
          />
          {/* 주요국 금리 · 운임 · 공급망 — 표가 넓어 보드 안에 펼치지 않고 큰 창 매크로 데스크로 바로 연다 */}
          {onOpenMacroDesk ? (
            <div
              className="flex items-center gap-1.5 border-t border-cv-termLine/30 bg-cv-termPanel/40 px-2.5 py-1.5"
              data-macro-desk-launchers
            >
              {(
                [
                  { id: "rates", ko: "주요국 금리", en: "Sovereign rates" },
                  { id: "freight", ko: "운임 · 공급망", en: "Freight · supply chain" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenMacroDesk(item.id)}
                  data-macro-desk-launcher={item.id}
                  aria-haspopup="dialog"
                  className="min-w-0 flex-1 truncate rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-1 text-left font-mono text-micro leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                >
                  {lang === "en" ? `${item.en} ↗` : `${item.ko} ↗`}
                </button>
              ))}
            </div>
          ) : null}
      </div>
    </aside>
  );
}

/**
 * 「선물 · 옵션 · 환율 · 방산주식」 보드 — 순수 화면(훅 없음).
 * 탭으로 전체/선물/옵션/환율/방산·주식을 고르고, 가격이 있는 자산만 한 줄씩 그린다.
 * 방산·주식 탭은 하단 뉴스 시트 「방산」 탭에 있던 방산 종목을 옮겨 온 것이다(2026-12-19).
 */
export function MarketAssetBoardView({
  lang,
  filter,
  groups,
  state,
  onFilterChange,
  onSelect,
  onOpenDetail,
  expandedSymbol = null,
  onToggleSymbol,
}: {
  lang: LabelLanguage;
  filter: MarketAssetFilter;
  groups: readonly MarketAssetGroupRows[];
  state: StockTickersState;
  onFilterChange: (filter: MarketAssetFilter) => void;
  onSelect: (symbol: string) => void;
  /** 자산 줄을 누르면 개별 자산 상세 카드를 연다 — 없으면 그 자리에서 펼친다 */
  onOpenDetail?: (symbol: string) => void;
  /** 호가창 스타일 차트를 펼쳐 둔 심볼 */
  expandedSymbol?: string | null;
  onToggleSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  const liveCount = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const missingCount = groups.reduce((sum, group) => sum + group.missing, 0);
  const shownTotal = groups.reduce((sum, group) => sum + group.total, 0);

  return (
    <section
      data-market-asset-board
      aria-label={en ? "Futures, options, FX and defense stocks" : "선물·옵션·환율·방산주식"}
      className={`border-t ${DESK_HAIRLINE}`}
    >
      <div className="flex items-baseline justify-between gap-2 bg-cv-termPanel px-2.5 py-1">
        <span className={DESK_LABEL}>
          {en ? "Futures · Options · FX · Defense" : "선물 · 옵션 · 환율 · 방산주식"}
        </span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
          {state === "ready"
            ? en
              ? `${liveCount} live`
              : `${liveCount}개 확인`
            : en
              ? "prev-day %"
              : "전일 대비"}
        </span>
      </div>

      <div
        aria-label={en ? "Asset class" : "자산 분류"}
        className="flex flex-wrap gap-1 px-2.5 py-1.5"
        data-market-asset-filters
      >
        {MARKET_ASSET_FILTERS.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              data-asset-filter={item.id}
              onClick={() => onFilterChange(item.id)}
              className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-micro leading-none transition ${
                active
                  ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                  : "border-cv-termLine bg-transparent text-cv-text2 hover:border-cv-amber/60 hover:text-cv-termText"
              }`}
            >
              {marketAssetFilterLabel(item.id, lang)}{" "}
              <span className={`${DESK_NUM} text-cv-termMuted`}>{marketAssetFilterCount(item.id)}</span>
            </button>
          );
        })}
      </div>

      {state === "loading" ? (
        <p className="px-2.5 pb-2 font-mono text-micro leading-snug text-cv-termMuted" data-market-asset-loading>
          {en ? "Checking prices… unconfirmed" : "가격을 확인하는 중… 미확인"}
        </p>
      ) : state === "failed" ? (
        <p className="px-2.5 pb-2 font-mono text-micro leading-snug text-cv-termMuted" data-market-asset-failed>
          {en
            ? "Price data is unavailable — unconfirmed. No values are filled in."
            : "가격 자료를 받을 수 없습니다 — 미확인. 값을 지어내지 않습니다."}
        </p>
      ) : liveCount === 0 ? (
        <p className="px-2.5 pb-2 font-mono text-micro leading-snug text-cv-termMuted" data-market-asset-empty>
          {en
            ? `No live price for these ${shownTotal} symbols — unconfirmed.`
            : `이 ${shownTotal}개 심볼의 가격을 확인하지 못했습니다 — 미확인.`}
        </p>
      ) : (
        groups.map((group) => (
          <div key={group.id} data-market-asset-group={group.id}>
            {group.rows.length > 0 ? (
              <>
                <p className="flex items-baseline justify-between gap-2 border-y border-cv-termLine/60 bg-cv-termPanel px-2.5 py-1">
                  <span className={DESK_LABEL}>{en ? group.labelEn : group.labelKo}</span>
                  <span className={`${DESK_NUM} text-micro text-cv-termMuted`}>
                    {group.rows.length}/{group.total}
                  </span>
                </p>
                <ul className="divide-y divide-cv-termLine/40">
                  {group.rows.map((row) => (
                    <MarketAssetRowView
                      key={row.symbol}
                      row={row}
                      lang={lang}
                      onSelect={onSelect}
                      expanded={expandedSymbol === row.symbol}
                      onToggle={() => onToggleSymbol?.(row.symbol)}
                      onOpenDetail={onOpenDetail ? () => onOpenDetail(row.symbol) : undefined}
                    />
                  ))}
                </ul>
              </>
            ) : null}
            {group.missing > 0 ? (
              <p
                className={`px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted ${
                  group.rows.length > 0 ? "border-t border-cv-termLine/40" : "border-y border-cv-termLine/60"
                }`}
                data-market-asset-unconfirmed={group.id}
              >
                {en ? `unconfirmed ${group.missing}` : `미확인 ${group.missing}`}
              </p>
            ) : null}
          </div>
        ))
      )}

      {state === "ready" && liveCount > 0 && missingCount > 0 ? (
        <p
          className="border-t border-cv-termLine/60 px-2.5 py-1 font-mono text-micro text-cv-termMuted"
          data-market-asset-missing
        >
          {en ? `${missingCount} without data (unconfirmed)` : `응답 없음 ${missingCount}개 (미확인)`}
        </p>
      ) : null}
    </section>
  );
}

function MarketAssetSparkline({ data, tone }: { data: readonly number[]; tone: MarketAssetTone }) {
  const points = sparklinePoints(data, SPARK_W, SPARK_H, 1.5);
  if (!points) {
    return (
      <span
        aria-hidden
        data-market-asset-spark-none
        className="inline-block w-[46px] shrink-0 text-right font-mono text-micro leading-none text-cv-termMuted"
      >
        —
      </span>
    );
  }
  return (
    <svg
      width={SPARK_W}
      height={SPARK_H}
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      className="shrink-0"
      aria-hidden
      data-market-asset-spark
      data-spark-tone={tone}
    >
      <polyline
        fill="none"
        stroke={ASSET_SPARK_STROKE[tone]}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
      />
    </svg>
  );
}

function MarketAssetRowView({
  row,
  lang,
  onSelect,
  expanded = false,
  onToggle,
  onOpenDetail,
}: {
  row: MarketAssetRow;
  lang: LabelLanguage;
  onSelect: (symbol: string) => void;
  expanded?: boolean;
  onToggle?: () => void;
  onOpenDetail?: () => void;
}) {
  const en = lang === "en";
  const name = tickerDisplayName(row.symbol, lang);
  const change = formatMarketAssetChangeFor(row, lang);
  const tone = marketAssetTone(change.direction);
  const price = formatTickerPrice(row.price);
  const changeLabel = change.arrow ? `${change.arrow} ${change.text}` : change.text;
  const title = `${name} · ${row.symbol} — ${
    en ? "open orderbook-style chart" : "호가창 스타일 차트 열기"
  }`;
  // 시세가 실시간인지, 지연·휴장 값인지 — 메타를 읽었을 때만 배지로 적는다
  const status = quoteStatusOf(row);
  const statusText = quoteStatusLabel(status, lang);

  return (
    <li
      data-market-asset={row.symbol}
      data-asset-tone={tone}
      data-ob-expanded={expanded ? "1" : undefined}
    >
      <button
        type="button"
        onClick={() => (onOpenDetail ? onOpenDetail() : onToggle?.())}
        title={title}
        aria-expanded={expanded}
        aria-haspopup={onOpenDetail ? "dialog" : undefined}
        aria-label={`${name} ${row.symbol}, ${price}, ${changeLabel}${statusText ? `, ${statusText}` : ""}`}
        className={`flex w-full items-center gap-2 px-2.5 py-1 text-left transition hover:bg-cv-termLine/40 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
          expanded ? "bg-cv-termPanel/70" : ""
        }`}
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="min-w-0 truncate text-caption font-semibold leading-tight text-cv-termText">
            {name}
          </span>
          <QuoteStatusBadge status={status} lang={lang} />
        </span>
        <MarketAssetSparkline data={row.sparkline} tone={tone} />
        <span className={`${DESK_NUM} w-[4.4rem] shrink-0 text-right text-micro text-cv-text2`}>{price}</span>
        <span
          className={`${DESK_NUM} w-[4.7rem] shrink-0 whitespace-nowrap text-right text-micro font-bold ${ASSET_TONE_TEXT[tone]}`}
        >
          {changeLabel}
        </span>
      </button>
      {expanded ? (
        <TickerOrderbookChartPanel row={row} lang={lang} onOpenBreaking={() => onSelect(row.symbol)} />
      ) : null}
    </li>
  );
}

export function MoverRow({
  mover,
  en,
  lang,
  tr,
  now,
  expanded = false,
  onToggle,
  onOpenMarket,
  leadLag = null,
  catalystNews,
}: {
  mover: MarketMover;
  en: boolean;
  lang: LabelLanguage;
  tr: (s: string) => string;
  now: number;
  expanded?: boolean;
  onToggle?: () => void;
  onOpenMarket: (marketId: string) => void;
  /** 실물 선행신호 ↔ 시장 시차 평가 — 걸린 신호가 있을 때만 배지·인사이트가 붙는다 */
  leadLag?: MarketLeadLag | null;
  catalystNews?: readonly LeadLagNewsItem[];
}) {
  const { market, deltaPp, cause, chips } = mover;
  const up = deltaPp >= 0;
  return (
    <li
      className="px-2.5 py-2"
      data-market-mover={market.id}
      data-ob-expanded={expanded ? "1" : undefined}
    >
      <button
        type="button"
        onClick={() => onToggle?.()}
        aria-expanded={expanded}
        className="block w-full text-left"
        title={en ? "Open orderbook-style chart" : "호가창 스타일 차트 열기"}
      >
        <span className="block text-caption font-semibold leading-snug text-cv-termText">
          {tr(market.question)}
        </span>
        <span className="mt-1 flex items-baseline gap-2 font-mono text-micro leading-none">
          <span className="text-cv-text2">
            Yes {Math.round(market.probability * 100)}%
          </span>
          <span className={`font-bold tabular-nums ${up ? "text-cv-up" : "text-cv-down"}`}>
            {deltaLabel(deltaPp)}
          </span>
          <span className="text-cv-termMuted">{en ? "24h" : "24시간"}</span>
        </span>
      </button>
      <LeadLagBadge evaluation={leadLag} lang={lang} variant="terminal" />
      {expanded ? (
        <PolymarketOrderbookDrawer market={market} lang={lang} onOpenMarket={onOpenMarket} news={catalystNews} now={now} />
      ) : null}
      <p className="mt-1.5 text-micro leading-snug text-cv-text2">
        {cause ? (
          <>
            <span className="font-bold text-cv-termText">
              {en ? "Headline in the same window" : "같은 시간대 속보"}
            </span>
            <span className="text-cv-termMuted">
              {" · "}
              {[cause.source, ageLabel(cause.ageHours, en)].filter(Boolean).join(" · ")}
            </span>
            <span className="mt-0.5 block text-cv-text2">{tr(cause.title)}</span>
          </>
        ) : (
          <>
            <span className="font-bold text-cv-termText">{en ? "No data" : "자료 없음"}</span>
            <span className="text-cv-termMuted">
              {" · "}
              {en ? "no linked headline in 24h" : "24시간 안에 이 질문에 걸린 속보가 없습니다"}
            </span>
          </>
        )}
      </p>
      {chips.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {chips.map((chip) => (
            <BreakingAssetChip
              key={chip.symbol}
              chip={chip}
              lang={lang === "en" ? "en" : "ko"}
              onOpen={() =>
                focusBreakingMarket({
                  symbol: chip.symbol,
                  at: cause?.at ?? now,
                  title: cause?.title ?? market.question,
                })
              }
            />
          ))}
        </div>
      ) : null}
    </li>
  );
}

/** 안 움직인 이유가 될 수 있는 사실 한 줄. 단정하지 않는다. */
function reasonText(reason: LeadReason, en: boolean): string {
  switch (reason.kind) {
    case "week-move":
      return en
        ? `Moved ${reason.pp > 0 ? "+" : ""}${reason.pp}pp over the past week, so the news may already be priced in.`
        : `지난 1주에 ${reason.pp > 0 ? "+" : ""}${reason.pp}%p 움직인 뒤라 이미 값에 들어 있을 수 있습니다.`;
    case "region-only":
      return en
        ? "The headline names only the region, not the subject of the question."
        : "속보에는 질문의 주체가 없고 지역만 겹칩니다.";
    case "few-keywords":
      return en
        ? `Only ${reason.count} keyword${reason.count === 1 ? "" : "s"} overlap with the headline, so the link is weak.`
        : `속보와 겹친 핵심어가 ${reason.count}개뿐이라 관련이 약합니다.`;
    case "far-close":
      return en
        ? `Closes in ${reason.days} days, so a single headline may matter little.`
        : `마감이 ${reason.days}일 남아 속보 하나의 영향이 작을 수 있습니다.`;
    default:
      return en
        ? "No reason found in the data. Only that the price did not move."
        : "자료에서 찾은 이유가 없습니다. 값이 안 움직였다는 사실만 확인됩니다.";
  }
}

function ppLabel(pp: number): string {
  if (pp === 0) return "0%p";
  return deltaLabel(pp);
}

/** 속보 앞뒤 가격 변동 한 줄 묶음. 값을 못 읽은 구간은 그렇다고 적는다. */
function timingLines(
  prices: PolymarketHistoryPoint[] | null | undefined,
  newsAt: number,
  now: number,
  en: boolean,
): string[] | null {
  if (prices === undefined) return null; // 받는 중에는 줄을 세우지 않는다
  if (prices === null) {
    return [en ? "Minute-level prices were not available." : "분 단위 가격 자료를 받지 못했습니다."];
  }
  const timing = leadTimingOf(prices, newsAt, now);
  if (!hasTiming(timing)) {
    return [en ? "Too few price points around the headline to read." : "속보 앞뒤로 읽을 가격 점이 모자랍니다."];
  }
  const lines: string[] = [];
  if (timing.beforePp !== null) {
    lines.push(
      en
        ? `${TIMING_LOOKBACK_HOURS}h before the headline: ${ppLabel(timing.beforePp)}${timing.movedBefore ? ", it had already moved" : ""}.`
        : `속보 ${TIMING_LOOKBACK_HOURS}시간 전부터 속보 시각까지 ${ppLabel(timing.beforePp)}${timing.movedBefore ? ", 속보 전에 이미 움직였습니다" : ""}.`,
    );
  } else {
    lines.push(en ? "Before the headline: no price data." : "속보 이전 구간은 가격 자료가 없습니다.");
  }
  if (timing.afterPp !== null && timing.afterMinutes !== null) {
    lines.push(
      en
        ? `After the headline, ${timing.afterMinutes} min: ${ppLabel(timing.afterPp)}.`
        : `속보 뒤 ${timing.afterMinutes}분 동안 ${ppLabel(timing.afterPp)}.`,
    );
  }
  return lines;
}

/** 속보는 먼저 떴고 그 질문의 마켓은 24시간 동안 거의 안 움직인 사안 한 줄 */
export function LeadRow({
  lead,
  prices,
  en,
  lang,
  tr,
  now,
  expanded = false,
  onToggle,
  onOpenMarket,
  leadLag = null,
  catalystNews,
}: {
  lead: LeadSignal;
  prices: PolymarketHistoryPoint[] | null | undefined;
  en: boolean;
  lang: LabelLanguage;
  tr: (s: string) => string;
  now: number;
  expanded?: boolean;
  onToggle?: () => void;
  onOpenMarket: (marketId: string) => void;
  leadLag?: MarketLeadLag | null;
  catalystNews?: readonly LeadLagNewsItem[];
}) {
  const { market, news, deltaPp, chips, reasons } = lead;
  const timing = timingLines(prices, news.at, now, en);
  const age = news.ageMinutes < 60 ? (en ? `${news.ageMinutes}m ago` : `${news.ageMinutes}분 전`) : ageLabel(news.ageMinutes / 60, en);
  return (
    <li
      className="px-2.5 py-2"
      data-market-lead={market.id}
      data-ob-expanded={expanded ? "1" : undefined}
    >
      <span className="font-mono text-micro font-bold leading-none text-cv-info">
        {en ? "Headline first, market still quiet" : "속보는 떴고 마켓은 아직 잠잠"}
      </span>
      <p className="mt-1 text-micro leading-snug text-cv-text2">
        <span className="text-cv-termMuted">{[news.source, age].filter(Boolean).join(" · ")}</span>
        <span className="mt-0.5 block text-caption font-semibold text-cv-termText">{tr(news.title)}</span>
      </p>
      <button
        type="button"
        onClick={() => onToggle?.()}
        aria-expanded={expanded}
        className="mt-1.5 block w-full text-left"
        title={en ? "Open orderbook-style chart" : "호가창 스타일 차트 열기"}
      >
        <span className="block text-micro leading-snug text-cv-text2">{tr(market.question)}</span>
        <span className="mt-0.5 flex items-baseline gap-2 font-mono text-micro leading-none">
          <span className="text-cv-text2">Yes {Math.round(market.probability * 100)}%</span>
          <span className="tabular-nums text-cv-termMuted">{deltaLabel(deltaPp)}</span>
          <span className="text-cv-termMuted">{en ? "24h" : "24시간"}</span>
        </span>
      </button>
      <LeadLagBadge evaluation={leadLag} lang={lang} variant="terminal" />
      {expanded ? (
        <PolymarketOrderbookDrawer market={market} lang={lang} onOpenMarket={onOpenMarket} news={catalystNews} now={now} />
      ) : null}
      {timing ? (
        <ul className="mt-1 space-y-0.5 font-mono text-micro leading-snug text-cv-text2" data-lead-timing>
          {timing.map((line) => (
            <li key={line}>· {line}</li>
          ))}
        </ul>
      ) : null}
      <ul className="mt-1 space-y-0.5 text-micro leading-snug text-cv-termMuted" data-lead-reasons>
        {reasons.map((reason) => (
          <li key={reason.kind}>· {reasonText(reason, en)}</li>
        ))}
      </ul>
      {chips.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {chips.map((chip) => (
            <BreakingAssetChip
              key={chip.symbol}
              chip={chip}
              lang={lang === "en" ? "en" : "ko"}
              onOpen={() => focusBreakingMarket({ symbol: chip.symbol, at: news.at || now, title: news.title })}
            />
          ))}
        </div>
      ) : null}
    </li>
  );
}


/** 같은 질문을 두 시장이 다르게 값 매긴 짝 한 줄. 어느 쪽이 맞는지는 적지 않는다. */
export function SpreadRow({
  match,
  market,
  en,
  lang,
  tr,
  expanded = false,
  onToggle,
  onOpenMarket,
  leadLag = null,
  catalystNews,
  now,
}: {
  match: KalshiSpreadMatch;
  /** 폴리마켓 tokenId를 얻기 위한 마켓 — 목록에 없으면 null */
  market: PolymarketMarket | null;
  en: boolean;
  lang: LabelLanguage;
  tr: (s: string) => string;
  expanded?: boolean;
  onToggle?: () => void;
  onOpenMarket: (marketId: string) => void;
  leadLag?: MarketLeadLag | null;
  catalystNews?: readonly LeadLagNewsItem[];
  /** 차트 촉발 마커·테이프의 상대 시각 기준 */
  now?: number;
}) {
  const pct = (p: number) => `${Math.round(p * 100)}%`;
  return (
    <li
      className="px-2.5 py-2"
      data-market-spread={match.polymarketId}
      data-ob-expanded={expanded ? "1" : undefined}
    >
      <span className="font-mono text-micro font-bold leading-none text-cv-warn">
        {en ? "Two markets disagree" : "두 시장 값이 벌어짐"}
      </span>
      <button
        type="button"
        onClick={() => onToggle?.()}
        aria-expanded={expanded}
        className="mt-1 block w-full text-left text-caption font-semibold leading-snug text-cv-termText"
        title={en ? "Open orderbook-style chart" : "호가창 스타일 차트 열기"}
      >
        {tr(match.polymarketQuestion)}
      </button>
      {expanded ? (
        <PolymarketOrderbookDrawer market={market} lang={lang} onOpenMarket={onOpenMarket} news={catalystNews} now={now} />
      ) : null}
      <LeadLagBadge evaluation={leadLag} lang={lang} variant="terminal" />
      <span className="mt-1 flex flex-wrap items-baseline gap-x-2 font-mono text-micro leading-snug">
        <span className="text-cv-text2">
          {en ? "Polymarket" : "폴리마켓"} {pct(match.polymarketProbability)}
        </span>
        <a
          href={match.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-cv-text2 underline decoration-dotted underline-offset-2"
          title={en ? "Open on Kalshi" : "Kalshi에서 열기"}
        >
          {en ? "Kalshi" : "칼시"} {pct(match.kalshiProbability)}
        </a>
        <span className="font-bold tabular-nums text-cv-warn">{formatSpreadPoints(match.spreadPp)}</span>
      </span>
    </li>
  );
}
