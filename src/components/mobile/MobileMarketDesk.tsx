"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { FinintTicker } from "@/components/FinintTicker";
import { GscpiGaugeFromData } from "@/components/GscpiGaugeFromData";
import { LegalDisclaimerFooter } from "@/components/LegalDisclaimerFooter";
import { SovereignRatesPanel } from "@/components/SovereignRatesPanel";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { LiquidityCotBody } from "@/components/globe/macro/LiquidityCotStrip";
import { useLiquidityCotFeed } from "@/components/globe/macro/useLiquidityCotFeed";
import { MacroDeskBody, indicatorHeadline } from "@/components/globe/macro/MacroDeskStrip";
import { useMacroDeskFeed } from "@/components/globe/macro/useMacroDeskFeed";
import {
  M2LiquidityChartBody,
  formatM2SignedPct,
  formatM2Trillion,
} from "@/components/globe/macro/M2LiquidityChart";
import { useM2Liquidity } from "@/components/globe/macro/useM2Liquidity";
import { PolymarketOrderbookDrawer, usePolymarketHistory } from "@/components/globe/markets/PolymarketOrderbookChart";
import { TraderWatchlistPinButton } from "@/components/globe/TraderWatchlistPinButton";
import { useKalshiFeed } from "@/components/globe/kalshi/useKalshiFeed";
import { useKalshiHistory } from "@/components/globe/kalshi/useKalshiHistory";
import { kalshiEvidenceLabel } from "@/lib/kalshi/evidence";
import { COMMODITY_OVERLAY_CONFIGS, openCommodityOverlay } from "@/lib/commodityPolymarketOverlay";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import { MobileSparkline } from "@/components/mobile/MobileSparkline";
import { MobileStockDetail } from "@/components/mobile/MobileStockDetail";
import { MobileTrackRecordLive } from "@/components/mobile/MobileTrackRecord";

/** 워치리스트 스트립은 사건 탭과 같은 청크를 나눠 쓴다 — 폰 첫 번들에 레이더·시세를 얹지 않는다 */
const TraderWatchlistStrip = dynamic(
  () => import("@/components/globe/TraderWatchlistStrip").then((m) => m.TraderWatchlistStrip),
  { ssr: false },
);
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import { VolFuturesContrastPanel } from "@/components/globe/markets/VolFuturesContrastPanel";
import { useBannerMarkets } from "@/components/globe/polymarket/usePolymarketNewsLinks";
import { useTr } from "@/hooks/useTr";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StackItem } from "@/lib/incidentStack/build";
import type { M2LiquidityPayload } from "@/lib/m2Liquidity";
import type { DollarLiquidityPayload } from "@/lib/dollarLiquidity";
import type { MacroDeskIndicatorId, MacroDeskPayload } from "@/lib/macroDeskSignals";
import {
  buildMarketAssetGroups,
  formatMarketAssetChangeFor,
  marketAssetTone,
  topMovingAssets,
  type MarketAssetFilter,
  type MarketAssetRow,
  type MarketAssetTone,
} from "@/lib/marketAssetBoard";

/** 첫 화면 시장 스트립과 같은 정렬 함수를 쓴다 — 기존 호출부 호환을 위해 다시 내보낸다 */
export { topMovingAssets };
import { pickMarketMovers, type MarketMover, type MoverNews } from "@/lib/marketMovers";
import { flashMatchText } from "@/lib/news/matchText";
import {
  MARKET_GROUPS,
  formatTickerChangePercent,
  formatTickerPrice,
  pickRelatedTickers,
  tickerChangeTone,
  tickerDisplayName,
  type MarketGroupId,
  type StockTickerItem,
} from "@/lib/stockTickers";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { quoteStatusLabel, quoteStatusOf } from "@/lib/quoteStatus";

/**
 * 폰 「증시·물류」 — PC 시장 창(PR #910~#940)의 핵심만 옮긴다.
 *
 * Figma 색 정리 시안의 터미널 팔레트(#02040a 바탕 · #0f172a 표면 · #1e293b 올린 표면 ·
 * #334155 헤어라인 · 2px 모서리)를 쓰고, 첫 화면에는 **핵심만** 둔다.
 *  1. 맨 위 한 줄 핵심 수치: M2 유동성 · 순유동성 · MOVE (탭하면 아래 상세가 펼쳐진다)
 *  2. 핵심 급변 시장: 폴리마켓 급변 TOP + 선물·옵션·환율 TOP. 탭 한 번에 호가창 스타일 차트가 펼쳐진다
 *  3. M2 그래프 · 달러 유동성(TGA·역레포·SOFR)+미 국채 입찰+COT · 기관 매크로 데스크(순유동성·MOVE·HY·금리차·기대인플레·구리/금+래더)
 *  4. 기존 블록(주요 주가지수·국채 금리·지경학·연관 증시·해협 통과량)은 접어 둔다
 *
 * 표·차트는 사용자가 탭할 때만 펼쳐지고, 접힌 블록의 데이터는 그 블록을 열 때만 받는다.
 * 출처는 API 약어가 아니라 원문 기관 이름으로 적는다(PR #940).
 */

const TERM_TONE_TEXT: Record<MarketAssetTone, string> = {
  up: "text-cv-up",
  down: "text-cv-down",
  flat: "text-cv-termMuted",
};

export type MobileMarketTab = "all" | "prediction" | "futures" | "options" | "fx";

const MARKET_TABS: readonly { id: MobileMarketTab; ko: string; en: string }[] = [
  { id: "all", ko: "전체", en: "All" },
  { id: "prediction", ko: "예측시장", en: "Prediction" },
  { id: "futures", ko: "선물", en: "Futures" },
  { id: "options", ko: "옵션", en: "Options" },
  { id: "fx", ko: "환율", en: "FX" },
];

/** 한 화면에 접힌 채로 두는 상세 묶음 */
type MacroFold = "m2" | "liquidity" | "macro";
type LegacyFold = "indices" | "rates" | "geo" | "related" | "chokes";

const MACRO_FOLD_IDS: Record<MacroFold, string> = {
  m2: "mobile-macro-m2",
  liquidity: "mobile-macro-liquidity",
  macro: "mobile-macro-desk",
};

/** 초크포인트 통과량이 이만큼(%) 이상 줄면 눈에 띄게 */
const STRESS_DROP_PCT = 12;

const CHOKE_LABELS: Record<string, { ko: string; en: string }> = {
  "choke-hormuz": { ko: "호르무즈 해협", en: "Strait of Hormuz" },
  "choke-suez": { ko: "수에즈 운하", en: "Suez Canal" },
  "choke-bab-el-mandeb": { ko: "바브엘만데브 해협", en: "Bab el-Mandeb" },
  "choke-malacca": { ko: "말라카 해협", en: "Malacca Strait" },
  "choke-taiwan": { ko: "대만 해협", en: "Taiwan Strait" },
  "choke-panama": { ko: "파나마 운하", en: "Panama Canal" },
  "choke-bosporus": { ko: "보스포루스 해협", en: "Bosporus" },
  "choke-gibraltar": { ko: "지브롤터 해협", en: "Gibraltar" },
  "choke-good-hope": { ko: "희망봉", en: "Cape of Good Hope" },
};

type ChokeTransit = { changePct: number | null; latestDate?: string | null };
type PortWatchResp = { transits?: Record<string, ChokeTransit> };

function deltaLabel(pp: number): string {
  const abs = Math.abs(pp);
  const text = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return `${pp >= 0 ? "+" : "−"}${text}%p`;
}

export type MobileMarketCoreSummaryProps = {
  lang: LabelLanguage;
  m2: M2LiquidityPayload | null;
  macro: MacroDeskPayload | null;
  liquidity: DollarLiquidityPayload | null;
  loading: boolean;
  open: Record<MacroFold, boolean>;
  onSelect: (fold: MacroFold) => void;
};

/**
 * 맨 위 핵심 수치 한 줄 — M2 유동성 · 순유동성 · MOVE.
 * 각 칸을 누르면 아래의 해당 상세(M2 그래프 / 달러 유동성·입찰·COT / 기관 매크로 데스크)가 펼쳐진다.
 */
export function MobileMarketCoreSummary({
  lang,
  m2,
  macro,
  liquidity,
  loading,
  open,
  onSelect,
}: MobileMarketCoreSummaryProps) {
  const en = lang === "en";
  const tbd = "…";
  const none = en ? "no data" : "자료 없음";

  const m2Ok = Boolean(m2 && m2.ok && m2.latest);
  const m2Value = m2Ok && m2?.latest ? formatM2Trillion(m2.latest.valueTrillion) : loading ? tbd : none;
  const m2Sub = m2Ok ? `YoY ${formatM2SignedPct(m2?.yoyPct)}` : " ";

  const liquidityIndicator = macro?.indicators?.find((indicator) => indicator.id === "liquidity") ?? null;
  const liquidityHeadline = liquidityIndicator ? indicatorHeadline(liquidityIndicator, en) : null;
  let netValue: string;
  let netSub = " ";
  if (liquidityHeadline && liquidityHeadline.primary !== (en ? "no data" : "자료 없음")) {
    netValue = liquidityHeadline.primary;
    netSub = liquidityHeadline.secondary || " ";
  } else if (liquidity && liquidity.ok && liquidity.net?.ok && liquidity.net.weeklyDrainBn != null && liquidity.net.direction) {
    const dir = liquidity.net.direction;
    const label = en
      ? dir === "drain"
        ? "Drain"
        : dir === "supply"
          ? "Supply"
          : "Flat"
      : dir === "drain"
        ? "흡수"
        : dir === "supply"
          ? "공급"
          : "변화 없음";
    const bn = liquidity.net.weeklyDrainBn;
    netValue = `${label} ${bn > 0 ? "+" : bn < 0 ? "−" : ""}${Math.abs(bn).toFixed(1)}B`;
    netSub = en ? "weekly" : "전주";
  } else {
    netValue = loading ? tbd : none;
  }

  const riskIndicator = macro?.indicators?.find((indicator) => indicator.id === "risk") ?? null;
  const riskHeadline = riskIndicator ? indicatorHeadline(riskIndicator, en) : null;
  let moveValue: string;
  let moveSub = " ";
  if (riskHeadline && riskHeadline.primary !== (en ? "no data" : "자료 없음")) {
    const parts = riskHeadline.primary.split(" · ");
    moveValue = parts[0] ?? riskHeadline.primary;
    moveSub = parts.slice(1).join(" · ") || " ";
  } else {
    moveValue = loading ? tbd : none;
  }

  const cells: Array<{
    fold: MacroFold;
    label: string;
    value: string;
    sub: string;
    valueClass?: string;
  }> = [
    {
      fold: "m2",
      label: en ? "M2 liquidity" : "M2 유동성",
      value: m2Value,
      sub: m2Sub,
      valueClass: m2Ok && m2?.yoyPct != null ? (m2.yoyPct >= 0 ? "text-cv-up" : "text-cv-down") : "text-cv-termText",
    },
    { fold: "liquidity", label: en ? "Net liquidity" : "순유동성", value: netValue, sub: netSub, valueClass: "text-cv-termText" },
    { fold: "macro", label: "MOVE", value: moveValue, sub: moveSub, valueClass: "text-cv-termText" },
  ];

  return (
    <section
      aria-label={en ? "Core market readings" : "핵심 시장 수치"}
      data-mobile-market-core-summary
      className="grid grid-cols-3 gap-1"
    >
      {cells.map((cell) => (
        <button
          key={cell.fold}
          type="button"
          onClick={() => onSelect(cell.fold)}
          aria-expanded={open[cell.fold]}
          data-mobile-market-core-cell={cell.fold}
          className={`min-w-0 rounded-[2px] border px-2 py-1.5 text-left transition-colors ${
            open[cell.fold] ? "border-cv-amber/60 bg-cv-termRaised" : "border-cv-termLine bg-cv-termPanel"
          }`}
        >
          <span className={`${DESK_LABEL} block truncate`}>{cell.label}</span>
          <span className={`${DESK_NUM} mt-0.5 block truncate text-caption font-semibold ${cell.valueClass ?? "text-cv-termText"}`}>
            {cell.value}
          </span>
          <span className={`${DESK_NUM} mt-0.5 block truncate text-micro text-cv-termMuted`}>{cell.sub}</span>
        </button>
      ))}
    </section>
  );
}

function MobileMoverRow({
  mover,
  en,
  lang,
  tr,
  expanded,
  onToggle,
}: {
  mover: MarketMover;
  en: boolean;
  lang: LabelLanguage;
  tr: (s: string) => string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { market, deltaPp, cause } = mover;
  const up = deltaPp >= 0;
  /** 30일 확률 이력 — 있을 때만 스파크라인, 없으면 「차트 대기」(가짜 그래프 금지) */
  const history = usePolymarketHistory(market.tokenId);
  const sparkValues = history.points.map((pt) => pt.p);
  return (
    <li
      data-mobile-mover={market.id}
      data-ob-expanded={expanded ? "1" : undefined}
      className="relative border-t border-cv-termLine/60"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="block w-full px-2.5 py-2 pr-8 text-left active:bg-cv-termLine/40"
        title={en ? "Open orderbook-style chart" : "호가창 스타일 차트 열기"}
      >
        <span className="block text-caption font-semibold leading-snug text-cv-termText">
          {tr(market.question)}
        </span>
        <span className={`${DESK_NUM} mt-1 flex items-center gap-2 text-micro leading-none`}>
          <span className="text-cv-text2">Yes {Math.round(market.probability * 100)}%</span>
          <span className={`font-bold tabular-nums ${up ? "text-cv-up" : "text-cv-down"}`}>
            {deltaLabel(deltaPp)}
          </span>
          <span className="text-cv-termMuted">{en ? "24h" : "24시간"}</span>
          <MobileSparkline
            values={sparkValues}
            width={54}
            height={16}
            className="ml-auto"
            waitingLabel={en ? "chart pending" : "차트 대기"}
            ariaLabel={en ? `${market.question} 30-day probability sparkline` : `${market.question} 30일 확률 스파크라인`}
          />
          <span aria-hidden className="shrink-0 text-cv-termMuted">
            {expanded ? "▾" : "▸"}
          </span>
        </span>
        <span className="mt-1 block truncate text-micro leading-snug text-cv-termMuted">
          {cause
            ? `${en ? "Headline in the same window" : "같은 시간대 속보"} · ${tr(cause.title)}`
            : `${en ? "No data" : "자료 없음"} · ${en ? "no linked headline in 24h" : "24시간 안에 걸린 속보 없음"}`}
        </span>
      </button>
      <TraderWatchlistPinButton
        kind="polymarket"
        id={market.id}
        label={market.question}
        lang={lang}
        className="absolute right-1 top-1.5"
      />
      {expanded ? <PolymarketOrderbookDrawer market={market} lang={lang} /> : null}
    </li>
  );
}

function MobileAssetRow({
  row,
  lang,
  onOpen,
}: {
  row: MarketAssetRow;
  lang: LabelLanguage;
  /** 종목 상세(차트·SEC 재무제표·공시·기업 뉴스) 열기 */
  onOpen: (symbol: string) => void;
}) {
  const en = lang === "en";
  const name = tickerDisplayName(row.symbol, lang);
  const change = formatMarketAssetChangeFor(row, lang);
  const tone = marketAssetTone(change.direction);
  const changeLabel = change.arrow ? `${change.arrow} ${change.text}` : change.text;
  // 시세가 실시간인지, 지연·휴장 값인지 — 메타를 읽었을 때만 배지로 적는다
  const status = quoteStatusOf(row);
  const statusText = quoteStatusLabel(status, lang);
  return (
    <li
      data-mobile-asset={row.symbol}
      data-asset-tone={tone}
      className="relative border-t border-cv-termLine/60"
    >
      <button
        type="button"
        onClick={() => onOpen(row.symbol)}
        aria-label={`${name} ${row.symbol}, ${formatTickerPrice(row.price)}, ${changeLabel}${statusText ? `, ${statusText}` : ""} — ${en ? "open detail" : "상세 열기"}`}
        className="flex min-h-[44px] w-full items-center gap-2 px-2.5 py-1.5 pr-10 text-left active:bg-cv-termLine/40 motion-reduce:transition-none"
        title={en ? "Open stock detail: chart, SEC financials, filings, company news" : "종목 상세 열기: 차트·SEC 재무제표·공시·기업 뉴스"}
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="min-w-0 truncate text-caption font-semibold leading-tight text-cv-termText">
            {name}
          </span>
          <QuoteStatusBadge status={status} lang={lang} />
        </span>
        <MobileSparkline
          values={Array.isArray(row.sparkline) ? row.sparkline : []}
          width={48}
          height={16}
          directionOverride={tone === "up" ? "up" : tone === "down" ? "down" : "flat"}
          waitingLabel={en ? "chart pending" : "차트 대기"}
          showWaiting={false}
        />
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-text2`}>{formatTickerPrice(row.price)}</span>
        <span className={`${DESK_NUM} w-[4.6rem] shrink-0 text-right text-micro font-bold ${TERM_TONE_TEXT[tone]}`}>
          {changeLabel}
        </span>
        <span aria-hidden className="shrink-0 font-mono text-micro text-cv-termMuted">
          ›
        </span>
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

/** Kalshi 예측시장 한 줄 — Polymarket과 같은 자리에 터미널 톤으로 놓는다 */
export function MobileKalshiRow({
  market,
  lang,
  tr,
}: {
  market: import("@/lib/kalshi/types").KalshiMarket;
  lang: LabelLanguage;
  /** 제목 현지화 — Polymarket 급변 행과 같은 useTr 지도를 넘겨받는다(없으면 원문 그대로) */
  tr?: (s: string) => string;
}) {
  const en = lang === "en";
  const yes = formatProbabilityPercent(market.probability);
  const volume =
    market.volume24h == null || !Number.isFinite(market.volume24h)
      ? null
      : market.volume24h >= 1_000_000
        ? `$${(market.volume24h / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
        : market.volume24h >= 1000
          ? `$${(market.volume24h / 1000).toFixed(1).replace(/\.0$/, "")}k`
          : `$${Math.round(market.volume24h)}`;
  const question = market.question || market.eventTitle;
  // 한국어 화면에서는 Polymarket 제목과 같은 번역 지도를 탄다 — 번역 전·영어 화면은 원문 그대로
  const questionShown = tr ? tr(question) : question;
  // Kalshi 공개 캔들 30일 실제 체결 종가 — 2점 미만이면 MobileSparkline이 「차트 대기」로 둔다
  const history = useKalshiHistory(market.ticker, "1m", market.seriesTicker);
  const sparkValues = history.points.map((point) => point.p);
  return (
    <li
      data-mobile-kalshi={market.ticker}
      className="relative border-t border-cv-termLine/60"
    >
      <a
        href={market.url || undefined}
        target="_blank"
        rel="noopener noreferrer"
        className="block min-h-[44px] px-2.5 py-2 pr-10 active:bg-cv-termLine/40 motion-reduce:transition-none"
      >
        <span className="block text-caption font-semibold leading-snug text-cv-termText">
          {questionShown}
        </span>
        <span className={`${DESK_NUM} mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-micro leading-none`}>
          <span className="text-cv-text2">Yes {yes}</span>
          {volume ? <span className="text-cv-termMuted">24h {volume}</span> : null}
          {market.daysToClose != null ? (
            <span className="text-cv-termMuted">
              {market.daysToClose <= 0 ? (en ? "past close" : "마감 지남") : `D-${market.daysToClose}`}
            </span>
          ) : null}
          <MobileSparkline
            values={sparkValues}
            width={48}
            height={16}
            waitingLabel={en ? "chart pending" : "차트 대기"}
            ariaLabel={en ? `${questionShown} 30-day Yes probability sparkline` : `${questionShown} 30일 Yes 확률 스파크라인`}
          />
        </span>
        <span className="mt-1 block truncate font-mono text-micro leading-snug text-cv-termMuted">
          {kalshiEvidenceLabel(market, en)}
        </span>
      </a>
      <TraderWatchlistPinButton
        kind="kalshi"
        id={market.ticker}
        label={question}
        lang={lang}
        className="absolute right-1 top-1.5"
      />
    </li>
  );
}

function FoldBlock({
  id,
  title,
  note,
  open,
  onToggle,
  children,
}: {
  id: LegacyFold;
  title: string;
  note?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section
      data-mobile-market-fold={id}
      className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        data-mobile-market-fold-toggle={id}
        className="flex w-full items-center gap-2 bg-cv-termPanel px-2.5 py-1.5 text-left"
      >
        <span className={`min-w-0 ${DESK_LABEL}`}>{title}</span>
        {note ? <span className="min-w-0 truncate font-mono text-micro text-cv-termMuted">{note}</span> : null}
        <span aria-hidden className="ml-auto shrink-0 font-mono text-micro text-cv-termMuted">
          {open ? "▾" : "▸"}
        </span>
      </button>
      {open ? <div className="border-t border-cv-termLine/60">{children}</div> : null}
    </section>
  );
}

function LegacyMarketRow({
  item,
  lang,
  onOpen,
}: {
  item: StockTickerItem;
  lang: LabelLanguage;
  onOpen?: (symbol: string) => void;
}) {
  const tone = tickerChangeTone(item.changePercent);
  return (
    <li className="relative flex items-center gap-2 border-t border-cv-termLine/40 px-2.5 py-1.5 pr-10">
      <button
        type="button"
        onClick={() => onOpen?.(item.symbol)}
        className="flex min-h-[36px] min-w-0 flex-1 items-center gap-2 text-left active:bg-cv-termLine/40 motion-reduce:transition-none"
        aria-label={`${tickerDisplayName(item.symbol, lang)} ${item.symbol} ${lang === "en" ? "open detail" : "상세 열기"}`}
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="min-w-0 truncate text-caption font-semibold leading-tight text-cv-termText">
            {tickerDisplayName(item.symbol, lang)}
          </span>
          <QuoteStatusBadge status={quoteStatusOf(item)} lang={lang} />
        </span>
        <MobileSparkline
          values={Array.isArray(item.sparkline) ? item.sparkline : []}
          width={44}
          height={16}
          directionOverride={tone === "up" ? "up" : tone === "down" ? "down" : "flat"}
          showWaiting={false}
        />
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-text2`}>{formatTickerPrice(item.price)}</span>
        <span
          className={`${DESK_NUM} w-[4.6rem] shrink-0 text-right text-micro font-bold ${
            tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted"
          }`}
        >
          {formatTickerChangePercent(item.changePercent)}
        </span>
      </button>
      <TraderWatchlistPinButton
        kind="ticker"
        id={item.symbol}
        label={tickerDisplayName(item.symbol, lang)}
        lang={lang}
        className="absolute right-1 top-1.5"
      />
    </li>
  );
}


export type MobileMarketDeskProps = {
  lang: LabelLanguage;
  /** 사건 목록 — 폴리마켓 급변에 붙는 같은 시간대 속보를 찾는다 */
  items?: readonly StackItem[];
  /**
   * 처음 열 때 보여 줄 갈래 — 기본 「전체」. 시장 Flash로 「증시」 탭이 깜빡이다 눌렸을 때는
   * 「예측시장」을 바로 연다(2026-12-22 지시 "예측시장은 바로 큰창이 열리도록").
   * 폰에는 따로 띄우는 보조 창이 없으므로, 이 화면의 갈래 단추(전체·예측시장·선물·옵션·환율)가
   * 큰 창 옆에 두던 보조 창 몫을 그대로 맡는다.
   */
  initialTab?: MobileMarketTab;
};

/**
 * 폰 「증시·물류」 화면 — 더보기에서 연다(탭을 열 때 마운트되므로 첫 부팅에는 영향이 없다).
 */
export function MobileMarketDesk({ lang, items = [], initialTab = "all" }: MobileMarketDeskProps) {
  const en = lang === "en";
  const [tab, setTab] = useState<MobileMarketTab>(initialTab);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  /** 종목 상세 전체 화면(차트·SEC 재무제표·공시·기업 뉴스) */
  const [detailSymbol, setDetailSymbol] = useState<string | null>(null);
  /** 전체 93개 심볼 검색어·그룹 */
  const [symbolQuery, setSymbolQuery] = useState("");
  const [symbolGroup, setSymbolGroup] = useState<MarketGroupId | "all">("all");
  const openDetail = (symbol: string) => setDetailSymbol(symbol);
  const [showAllAssets, setShowAllAssets] = useState(false);
  const [openMacro, setOpenMacro] = useState<Record<MacroFold, boolean>>({
    m2: false,
    liquidity: false,
    macro: false,
  });
  const [macroExpanded, setMacroExpanded] = useState<MacroDeskIndicatorId[]>([]);
  const [openFold, setOpenFold] = useState<LegacyFold | null>(null);
  const [focusMacro, setFocusMacro] = useState<MacroFold | null>(null);
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [tickersState, setTickersState] = useState<"loading" | "ready" | "failed">("loading");
  const [now, setNow] = useState(() => Date.now());
  const [transits, setTransits] = useState<Record<string, ChokeTransit>>({});
  const [marketsWaited, setMarketsWaited] = useState(false);

  const markets = useBannerMarkets({ enabled: true });
  /** Kalshi 예측시장 — 증시 탭이 열려 있을 때만 받는다 */
  const kalshi = useKalshiFeed({ active: true, limit: 20 });
  const m2 = useM2Liquidity();
  const liq = useLiquidityCotFeed();
  const macro = useMacroDeskFeed();

  /** 시세 — 60초마다. 모듈 캐시(loadStockTickers)라 다른 화면과 요청을 나눠 쓴다 */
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
          setTickersState((prev) => (prev === "ready" ? prev : "failed"));
        });
    };
    pull();
    const timer = window.setInterval(() => {
      pull();
      setNow(Date.now());
    }, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  /** 예측시장 목록이 처음부터 비어 있을 때 「불러오는 중」과 「급변 없음」을 가른다 */
  useEffect(() => {
    if (markets.length > 0) {
      setMarketsWaited(true);
      return undefined;
    }
    const timer = window.setTimeout(() => setMarketsWaited(true), 6_000);
    return () => window.clearTimeout(timer);
  }, [markets.length]);

  /** 해협 통과량 — 그 블록을 열 때만 받는다 */
  useEffect(() => {
    if (openFold !== "chokes") return undefined;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/portwatch", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as PortWatchResp;
        if (!cancelled && data.transits) setTransits(data.transits);
      } catch {
        /* 화면은 나머지를 그린다 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [openFold]);

  /** 핵심 수치 칸을 눌러 펼친 상세로 화면을 데려간다 */
  useEffect(() => {
    if (!focusMacro) return;
    const el = typeof document !== "undefined" ? document.getElementById(MACRO_FOLD_IDS[focusMacro]) : null;
    if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
    setFocusMacro(null);
  }, [focusMacro, openMacro]);

  const moverNews = useMemo<MoverNews[]>(
    () =>
      items.map((item) => ({
        id: item.id,
        title: item.title,
        at: item.at,
        source: item.sourceLabel ?? null,
        text: flashMatchText(item),
      })),
    [items],
  );

  const movers = useMemo(
    () => pickMarketMovers(markets, moverNews, tickers, now, 6),
    [markets, moverNews, tickers, now],
  );

  const tr = useTr(
    [
      ...movers.flatMap((mover) => [mover.market.question, mover.cause?.title]),
      // Kalshi 질문도 Polymarket 제목과 같은 현지화 지도를 탄다(2026-12-22 감사 — 증시 탭 영문 질문)
      ...kalshi.markets.slice(0, 6).map((market) => market.question || market.eventTitle),
    ],
    lang,
  );

  const assetFilter: MarketAssetFilter =
    tab === "futures" || tab === "options" || tab === "fx" ? tab : "all";
  const assetGroups = useMemo(
    () => buildMarketAssetGroups(tickers, assetFilter),
    [tickers, assetFilter],
  );

  /** 지금 탭에 보여 줄 자산 행 — 탭별 상위 몇 줄만 */
  const assetRowsShown = useMemo(() => {
    if (tab === "all") {
      const all = assetGroups.flatMap((group) => group.rows);
      return topMovingAssets(all, 3);
    }
    const group = assetGroups.find((g) => g.id === tab);
    if (!group) return [];
    const sorted = topMovingAssets(group.rows, group.rows.length);
    return showAllAssets ? sorted : sorted.slice(0, 5);
  }, [tab, assetGroups, showAllAssets]);

  const assetGroupTotal = useMemo(() => {
    if (tab === "all") return assetGroups.reduce((sum, g) => sum + g.rows.length, 0);
    return assetGroups.find((g) => g.id === tab)?.rows.length ?? 0;
  }, [tab, assetGroups]);

  const missingAssets = useMemo(() => {
    if (tab === "all") return assetGroups.reduce((sum, g) => sum + g.missing, 0);
    return assetGroups.find((g) => g.id === tab)?.missing ?? 0;
  }, [tab, assetGroups]);

  const marketGroups = useMemo(() => {
    const bySymbol = new Map(tickers.map((ticker) => [ticker.symbol, ticker]));
    return MARKET_GROUPS.map((group) => ({
      ...group,
      items: group.symbols
        .map((symbol) => bySymbol.get(symbol))
        .filter((t): t is StockTickerItem => t != null),
    })).filter((group) => group.items.length > 0);
  }, [tickers]);

  const economyRelated = useMemo(() => pickRelatedTickers(tickers, "all", "conflict"), [tickers]);

  const stressedChokes = useMemo(
    () =>
      Object.entries(transits)
        .map(([id, t]) => ({ id, changePct: t.changePct }))
        .filter((c) => c.changePct != null && c.changePct <= -STRESS_DROP_PCT)
        .sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0)),
    [transits],
  );

  const toggleExpanded = (key: string) => {
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  const selectTab = (next: MobileMarketTab) => {
    setTab(next);
    setExpandedKey(null);
    setShowAllAssets(false);
  };

  const selectMacroFold = (fold: MacroFold) => {
    const willOpen = !openMacro[fold];
    setOpenMacro((prev) => ({ ...prev, [fold]: !prev[fold] }));
    if (willOpen) setFocusMacro(fold);
  };

  const toggleLegacyFold = (fold: LegacyFold) => {
    setOpenFold((prev) => (prev === fold ? null : fold));
  };

  const showMovers = tab === "all" || tab === "prediction";
  const moverLimit = tab === "all" ? 3 : 6;
  const moversShown = movers.slice(0, moverLimit);
  const showAssets = tab === "all" || tab === "futures" || tab === "options" || tab === "fx";
  const kalshiShown = kalshi.markets.slice(0, tab === "all" ? 3 : 6);

  /** 전체 시장 심볼 — 그룹·검색어로 거른다. 값이 없는 심볼도 「미확인」으로 남긴다 */
  const symbolLookup = useMemo(() => new Map(tickers.map((t) => [t.symbol, t])), [tickers]);
  const symbolTotal = useMemo(
    () => MARKET_GROUPS.reduce((sum, group) => sum + group.symbols.length, 0),
    [],
  );
  const symbolGroupsShown = useMemo(() => {
    const q = symbolQuery.trim().toLowerCase();
    return MARKET_GROUPS.filter((group) => symbolGroup === "all" || group.id === symbolGroup)
      .map((group) => ({
        ...group,
        rows: group.symbols
          .map((symbol) => ({ symbol, ticker: symbolLookup.get(symbol) ?? null }))
          .filter(({ symbol, ticker }) => {
            if (!q) return true;
            return `${symbol} ${ticker?.label ?? ""} ${tickerDisplayName(symbol, lang)}`
              .toLowerCase()
              .includes(q);
          }),
      }))
      .filter((group) => group.rows.length > 0);
  }, [symbolQuery, symbolGroup, symbolLookup, lang]);
  const symbolShownCount = symbolGroupsShown.reduce((sum, group) => sum + group.rows.length, 0);

  return (
    <div
      className="h-full overflow-y-auto overscroll-contain bg-cv-termBg px-2 pb-6 pt-2 text-cv-termText"
      style={{ background: "#02040a", color: "#f1f5f9" }}
      data-mobile-market-desk
      data-mobile-market-palette="figma-terminal"
    >
      <div className="mb-2">
        <TraderWatchlistStrip lang={lang} variant="mobile" news={items} />
      </div>

      <section
        className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
        data-mobile-market-board
        aria-label={en ? "Markets that moved today" : "오늘 시장이 움직인 사안"}
      >
        <div className="flex items-baseline gap-2 bg-cv-termPanel px-2.5 py-1.5">
          <h3 className={`min-w-0 truncate ${DESK_LABEL}`}>
            {en ? "Top movers · 24h" : "핵심 급변 시장 · 24시간"}
          </h3>
          <span className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`}>
            {tickersState === "ready" ? (en ? "prev-day %" : "전일 대비") : en ? "unconfirmed" : "미확인"}
          </span>
        </div>

        <div
          role="group"
          aria-label={en ? "Market tabs" : "시장 갈래"}
          className="flex gap-1 overflow-x-auto border-y border-cv-termLine/60 px-2.5 py-1.5"
          data-mobile-market-tabs
        >
          {MARKET_TABS.map((item) => {
            const on = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                data-mobile-market-tab={item.id}
                onClick={() => selectTab(item.id)}
                className={`shrink-0 rounded-[2px] border px-2 py-0.5 font-mono text-micro leading-none transition-colors ${
                  on
                    ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                    : "border-cv-termLine bg-transparent text-cv-text2"
                }`}
              >
                {en ? item.en : item.ko}
              </button>
            );
          })}
        </div>

        {showMovers ? (
          <div data-mobile-market-movers>
            <p className={`${DESK_LABEL} flex items-baseline gap-2 bg-cv-termPanel/40 px-2.5 py-1`}>
              <span>{en ? "Prediction markets" : "예측시장"}</span>
              <span className={`${DESK_NUM} ml-auto font-normal normal-case tracking-normal text-cv-termMuted`}>
                Polymarket
              </span>
            </p>
            {moversShown.length > 0 ? (
              <ul>
                {moversShown.map((mover) => (
                  <MobileMoverRow
                    key={mover.market.id}
                    mover={mover}
                    en={en}
                    lang={lang}
                    tr={tr}
                    expanded={expandedKey === `pm:${mover.market.id}`}
                    onToggle={() => toggleExpanded(`pm:${mover.market.id}`)}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted" data-mobile-market-movers-empty>
                {!marketsWaited
                  ? en
                    ? "Loading prediction markets…"
                    : "예측시장을 불러오는 중…"
                  : en
                    ? "No prediction market moved more than 5%p in 24 hours."
                    : "24시간 안에 5%p 넘게 움직인 예측시장이 없습니다."}
              </p>
            )}
          </div>
        ) : null}

        {showMovers ? (
          <div data-mobile-market-kalshi>
            <p className={`${DESK_LABEL} flex items-baseline gap-2 border-t border-cv-termLine/60 bg-cv-termPanel/40 px-2.5 py-1`}>
              <span>{en ? "Kalshi prediction markets" : "Kalshi 예측시장"}</span>
              <span className={`${DESK_NUM} ml-auto font-normal normal-case tracking-normal text-cv-termMuted`}>
                Kalshi
              </span>
            </p>
            {kalshiShown.length > 0 ? (
              <ul>
                {kalshiShown.map((market) => (
                  <MobileKalshiRow key={market.ticker} market={market} lang={lang} tr={tr} />
                ))}
              </ul>
            ) : (
              <p
                className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted"
                data-mobile-market-kalshi-empty
              >
                {kalshi.loading
                  ? en
                    ? "Loading Kalshi prediction markets…"
                    : "Kalshi 예측시장을 불러오는 중…"
                  : en
                    ? "No Kalshi market to show right now — unconfirmed."
                    : "지금 보여 줄 Kalshi 마켓이 없습니다 — 미확인."}
              </p>
            )}
          </div>
        ) : null}

        {showAssets ? (
          <div data-mobile-market-assets>
            {tab === "all" ? (
              <p className={`${DESK_LABEL} flex items-baseline gap-2 border-t border-cv-termLine/60 bg-cv-termPanel/40 px-2.5 py-1`}>
                <span>{en ? "Futures · options · FX top" : "선물·옵션·환율 TOP"}</span>
              </p>
            ) : null}
            {tickersState === "loading" ? (
              <p className="border-t border-cv-termLine/60 px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted">
                {en ? "Checking prices… unconfirmed" : "가격을 확인하는 중… 미확인"}
              </p>
            ) : tickersState === "failed" && tickers.length === 0 ? (
              <p className="border-t border-cv-termLine/60 px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted" data-mobile-market-assets-failed>
                {en
                  ? "Price data is unavailable — unconfirmed. No values are filled in."
                  : "가격 자료를 받을 수 없습니다 — 미확인. 값을 지어내지 않습니다."}
              </p>
            ) : assetRowsShown.length === 0 ? (
              <p className="border-t border-cv-termLine/60 px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted" data-mobile-market-assets-empty>
                {en ? "No live price for this tab — unconfirmed." : "이 갈래의 가격을 확인하지 못했습니다 — 미확인."}
              </p>
            ) : (
              <ul>
                {assetRowsShown.map((row) => (
                  <MobileAssetRow key={row.symbol} row={row} lang={lang} onOpen={openDetail} />
                ))}
              </ul>
            )}
            {tab !== "all" && assetGroupTotal > 5 ? (
              <button
                type="button"
                onClick={() => setShowAllAssets((v) => !v)}
                aria-expanded={showAllAssets}
                className="w-full border-t border-cv-termLine/60 px-2.5 py-1.5 text-left font-mono text-micro text-cv-text2"
                data-mobile-market-assets-more
              >
                {showAllAssets
                  ? en
                    ? "Show top 5"
                    : "상위 5개만 보기"
                  : en
                    ? `Show all ${assetGroupTotal}`
                    : `${assetGroupTotal}개 모두 보기`}
              </button>
            ) : null}
            {missingAssets > 0 && tickersState === "ready" ? (
              <p className="border-t border-cv-termLine/60 px-2.5 py-1 font-mono text-micro text-cv-termMuted" data-mobile-market-assets-missing>
                {en ? `${missingAssets} without data (unconfirmed)` : `응답 없음 ${missingAssets}개 (미확인)`}
              </p>
            ) : null}
            <p className="border-t border-cv-termLine/60 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted">
              {en
                ? "Tap a row to open the stock detail: chart, SEC EDGAR financials, 8-K/Form 4 filings and company news. Values: prior-day change, Yahoo Finance daily bars and US Federal Reserve data (not live quotes)."
                : "줄을 누르면 종목 상세(차트·SEC EDGAR 재무제표·8-K/Form 4 공시·기업 뉴스)가 열립니다. 값: 전일 대비, 야후 파이낸스 일봉 · 미 연준 공식 통계(실시간 호가 아님)."}
            </p>
          </div>
        ) : null}
      </section>

      {/* ── 선행 적중 기록 — 데스크톱 예측시장 패널의 Track Record를 폰에서도 한눈에 ── */}
      <div className="mt-2" data-mobile-market-track-record-host>
        <MobileTrackRecordLive lang={lang} />
      </div>

      {/* ── 원자재 × 폴리마켓 겹침 차트 — 누를 때만 두 시계열을 불러온다(부팅 호출 0) ── */}
      <section
        className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
        data-mobile-commodity-overlay-links
        aria-label={en ? "Commodity and Polymarket overlay chart" : "원자재 × 폴리마켓 상관 차트"}
      >
        <div className="flex items-baseline gap-2 bg-cv-termPanel px-2.5 py-1.5">
          <h3 className={`min-w-0 truncate ${DESK_LABEL}`}>
            {en ? "Commodity × Polymarket overlay" : "원자재 × 폴리마켓 상관 차트"}
          </h3>
          <span className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`}>Yahoo · Polymarket</span>
        </div>
        <div className="flex flex-wrap gap-1.5 border-t border-cv-termLine/60 px-2.5 py-2">
          {COMMODITY_OVERLAY_CONFIGS.map((config) => (
            <button
              key={config.symbol}
              type="button"
              onClick={() => openCommodityOverlay(config.symbol)}
              data-mobile-commodity-overlay-open={config.symbol}
              className="min-h-[44px] shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2.5 font-mono text-micro leading-none text-cv-termText transition-colors active:bg-cv-termLine/40 motion-reduce:transition-none"
              aria-label={en ? `Open ${config.name.en} and Polymarket overlay chart` : `${config.name.ko} · 폴리마켓 상관 차트 열기`}
            >
              {en ? config.name.en : config.name.ko}
            </button>
          ))}
        </div>
        <p className="border-t border-cv-termLine/60 px-2.5 py-1.5 font-mono text-micro leading-snug text-cv-termMuted">
          {en
            ? "Tap a pair to load its Yahoo daily closes and the linked Polymarket probability together. No request until tapped."
            : "누르면 원자재 일봉 종가와 연결된 Polymarket 확률을 그때만 같이 불러옵니다."}
        </p>
      </section>

      {/* ── 전체 시장 심볼 — 검색·그룹으로 93개를 훑고, 누르면 종목 상세(차트·재무제표) ── */}
      <section
        className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
        data-mobile-market-symbols
        aria-label={en ? "All market symbols" : "전체 시장 심볼"}
      >
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 bg-cv-termPanel px-2.5 py-1.5">
          <h3 className={`min-w-0 truncate ${DESK_LABEL}`}>
            {en ? "All market symbols" : "전체 시장 심볼"}
          </h3>
          <span className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`} data-mobile-market-symbols-count>
            {symbolShownCount}/{symbolTotal}
          </span>
        </div>
        <div className="border-t border-cv-termLine/60 px-2.5 py-1.5">
          <input
            type="search"
            value={symbolQuery}
            onChange={(e) => setSymbolQuery(e.target.value)}
            placeholder={en ? "Search 93 symbols by name or ticker" : "종목 이름·티커로 검색 (예: NVDA, 호르무즈, 원유)"}
            aria-label={en ? "Search market symbols" : "시장 심볼 검색"}
            data-mobile-market-symbol-search
            className="min-h-[44px] w-full rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 font-mono text-meta text-cv-termText placeholder:text-cv-termMuted"
          />
        </div>
        <div
          role="group"
          aria-label={en ? "Symbol groups" : "종목 묶음"}
          className="flex gap-1.5 overflow-x-auto border-t border-cv-termLine/60 px-2.5 py-1.5 [scrollbar-width:none]"
          data-mobile-market-symbol-groups
        >
          {([{ id: "all", labelKo: en ? "All" : "전체", labelEn: en ? "All" : "전체" }] as { id: MarketGroupId | "all"; labelKo: string; labelEn: string }[])
            .concat(MARKET_GROUPS.map((g) => ({ id: g.id, labelKo: g.label, labelEn: g.labelEn })))
            .map((group) => {
              const on = symbolGroup === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSymbolGroup(group.id)}
                  data-mobile-market-symbol-group={group.id}
                  className={`flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-[2px] border px-2 font-mono text-micro font-semibold transition-colors motion-reduce:transition-none ${
                    on
                      ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                      : "border-cv-termLine bg-transparent text-cv-text2"
                  }`}
                >
                  {en ? group.labelEn : group.labelKo}
                </button>
              );
            })}
        </div>
        {symbolGroupsShown.length === 0 ? (
          <p
            className="border-t border-cv-termLine/60 px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted"
            data-mobile-market-symbols-empty
          >
            {en ? "No symbol matches this search." : "검색어에 맞는 종목이 없습니다."}
          </p>
        ) : (
          <div data-mobile-market-symbol-list>
            {symbolGroupsShown.map((group) => (
              <div key={group.id} data-mobile-market-symbol-block={group.id}>
                <p className="flex items-baseline justify-between gap-2 border-t border-cv-termLine/60 bg-cv-termPanel/40 px-2.5 py-1 font-mono text-micro uppercase tracking-[0.1em] text-cv-termMuted">
                  <span>{en ? group.labelEn : group.label}</span>
                  <span className={`${DESK_NUM} tabular-nums`}>{group.rows.length}</span>
                </p>
                <ul>
                  {group.rows.map(({ symbol, ticker }) =>
                    ticker ? (
                      <LegacyMarketRow key={symbol} item={ticker} lang={lang} onOpen={openDetail} />
                    ) : (
                      <li
                        key={symbol}
                        data-mobile-market-symbol-missing={symbol}
                        className="relative flex min-h-[44px] items-center gap-2 border-t border-cv-termLine/40 px-2.5 py-1.5 pr-10"
                      >
                        <button
                          type="button"
                          onClick={() => openDetail(symbol)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left active:bg-cv-termLine/40 motion-reduce:transition-none"
                          aria-label={`${tickerDisplayName(symbol, lang)} ${symbol} ${en ? "open detail" : "상세 열기"}`}
                        >
                          <span className="min-w-0 flex-1 truncate text-caption font-semibold leading-tight text-cv-termText">
                            {tickerDisplayName(symbol, lang)}
                          </span>
                          <span className="shrink-0 font-mono text-micro text-cv-termMuted">—</span>
                          <span className="w-[4.6rem] shrink-0 text-right font-mono text-micro text-cv-termMuted">
                            {en ? "unconfirmed" : "미확인"}
                          </span>
                        </button>
                        <TraderWatchlistPinButton
                          kind="ticker"
                          id={symbol}
                          label={tickerDisplayName(symbol, lang)}
                          lang={lang}
                          className="absolute right-1 top-1.5"
                        />
                      </li>
                    ),
                  )}
                </ul>
              </div>
            ))}
          </div>
        )}
        <p className="border-t border-cv-termLine/60 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted">
          {en
            ? "Tap any symbol for its chart, SEC EDGAR financials, 8-K/Form 4 filings and company news. Values: prior-day change, daily bars (not live quotes)."
            : "종목을 누르면 차트·SEC EDGAR 재무제표·8-K/Form 4 공시·기업 뉴스가 열립니다. 값: 전일 대비 일봉 기준(실시간 호가 아님)."}
        </p>
      </section>

      {/* ── 핵심 수치 · 변동성↔선물 괴리 — 급변 시장·전체 종목 아래로 내렸다(첫 화면 서열) ── */}
      <div className="mt-2" data-mobile-market-contrast>
        <VolFuturesContrastPanel lang={lang} />
      </div>

      <div className="mt-2">
        <MobileMarketCoreSummary
          lang={lang}
          m2={m2.payload}
          macro={macro.payload}
          liquidity={liq.liquidity}
          loading={m2.loading && !m2.payload}
          open={openMacro}
          onSelect={selectMacroFold}
        />
      </div>

      {/* ── 상세: 기본은 접힘. 맨 위 핵심 수치 칸을 눌러도 여기서 펼쳐진다 ── */}
      <div id={MACRO_FOLD_IDS.m2} className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine">
        <M2LiquidityChartBody
          lang={lang}
          payload={m2.payload}
          loading={m2.loading}
          open={openMacro.m2}
          onToggle={() => selectMacroFold("m2")}
        />
      </div>

      <div id={MACRO_FOLD_IDS.liquidity} className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine">
        <LiquidityCotBody
          lang={lang}
          liquidity={liq.liquidity}
          cot={liq.cot}
          auctions={liq.auctions}
          loading={liq.loading}
          open={openMacro.liquidity}
          onToggle={() => selectMacroFold("liquidity")}
          tasteLock
        />
      </div>

      <div id={MACRO_FOLD_IDS.macro} className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine">
        <MacroDeskBody
          lang={lang}
          payload={macro.payload}
          loading={macro.loading}
          open={openMacro.macro}
          onToggle={() => selectMacroFold("macro")}
          expanded={macroExpanded}
          onToggleIndicator={(id) =>
            setMacroExpanded((prev) => (prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]))
          }
          tasteLock
        />
      </div>

      {/* ── 기존 블록: 접어 둔다. 열 때만 받는다 ── */}
      <FoldBlock
        id="indices"
        title={en ? "Major equity indices" : "주요 주가지수"}
        note={en ? "Yahoo Finance · ~15 min" : "야후 파이낸스 · 약 15분"}
        open={openFold === "indices"}
        onToggle={() => toggleLegacyFold("indices")}
      >
        {marketGroups.length === 0 ? (
          <p className="px-2.5 py-3 text-center font-mono text-micro text-cv-termMuted">
            {en ? "Loading market data" : "증시 데이터 불러오는 중"}
          </p>
        ) : (
          <div>
            {marketGroups.map((group) => (
              <div key={group.id}>
                <p className="bg-cv-termPanel/40 px-2.5 py-1 font-mono text-micro uppercase tracking-wider text-cv-termMuted">
                  {en ? group.labelEn : group.label}
                </p>
                <ul>
                  {group.items.map((item) => (
                    <LegacyMarketRow key={item.symbol} item={item} lang={lang} onOpen={openDetail} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </FoldBlock>

      <FoldBlock
        id="rates"
        title={en ? "Sovereign rates" : "국채 금리"}
        open={openFold === "rates"}
        onToggle={() => toggleLegacyFold("rates")}
      >
        <div className="px-2 py-2">
          <SovereignRatesPanel compact />
        </div>
      </FoldBlock>

      <FoldBlock
        id="geo"
        title={en ? "Geo-economics gauge" : "지경학 지표"}
        open={openFold === "geo"}
        onToggle={() => toggleLegacyFold("geo")}
      >
        <div className="px-2 py-2">
          <GscpiGaugeFromData lang={lang} />
          <FinintTicker />
        </div>
      </FoldBlock>

      {economyRelated.length > 0 ? (
        <FoldBlock
          id="related"
          title={en ? "Related markets" : "연관 증시"}
          note={en ? "Energy · shipping · chips" : "에너지·해운·반도체"}
          open={openFold === "related"}
          onToggle={() => toggleLegacyFold("related")}
        >
          <ul>
            {economyRelated.slice(0, 12).map((item) => (
              <LegacyMarketRow key={item.symbol} item={item} lang={lang} onOpen={openDetail} />
            ))}
          </ul>
        </FoldBlock>
      ) : null}

      <FoldBlock
        id="chokes"
        title={en ? "Chokepoint transits down" : "해협 통과량 감소"}
        open={openFold === "chokes"}
        onToggle={() => toggleLegacyFold("chokes")}
      >
        {stressedChokes.length === 0 ? (
          <p className="px-2.5 py-2 font-mono text-micro text-cv-termMuted" data-mobile-market-chokes-empty>
            {en ? "No chokepoint fell 12% or more." : "12% 넘게 줄어든 해협이 없습니다."}
          </p>
        ) : (
          <ul>
            {stressedChokes.slice(0, 6).map((c) => (
              <li key={c.id} className="flex items-center justify-between border-t border-cv-termLine/40 px-2.5 py-1.5 text-meta">
                <span className="text-cv-termText">{CHOKE_LABELS[c.id]?.[en ? "en" : "ko"] ?? c.id}</span>
                <span className={`${DESK_NUM} font-semibold text-cv-down`}>{Math.round(c.changePct ?? 0)}%</span>
              </li>
            ))}
          </ul>
        )}
      </FoldBlock>
      {/* 상시 면책 한 줄 — 데스크톱은 지구본 아래 기둥, 폰은 시장 화면 맨 아래 */}
      <div className="px-2.5 pb-3 pt-2">
        <LegalDisclaimerFooter lang={lang} />
      </div>

      {detailSymbol ? (
        <MobileStockDetail
          symbol={detailSymbol}
          row={symbolLookup.get(detailSymbol) ?? null}
          lang={lang}
          onBack={() => setDetailSymbol(null)}
        />
      ) : null}
    </div>
  );
}

export default MobileMarketDesk;
