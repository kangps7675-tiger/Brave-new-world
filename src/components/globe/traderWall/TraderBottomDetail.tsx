"use client";

import { memo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StockTickerItem } from "@/lib/stockTickers";
import { tickerDisplayName } from "@/lib/stockTickers";
import { quoteStatusOf, quoteStatusLabel } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import { TickerOrderbookChartPanel } from "@/components/globe/markets/TickerOrderbookChart";
import { TraderGlobalIndexTable } from "@/components/globe/traderWall/TraderGlobalIndexTable";
import { SecFinancialsSection } from "@/components/globe/markets/SecFinancialsPanel";
import { isSecFinancialsEligibleTicker } from "@/lib/secFinancials";
import {
  formatWallChangePct,
  formatWallNewsTime,
  formatWallPrice,
  wallQuoteTone,
  type TraderWallNewsItem,
} from "@/lib/traderWall";
import { relativeTime } from "@/lib/polymarket/spikeTrigger";

/**
 * 「3 트레이더창」 하단 상세 영역 — 「상세한 모든 것들은 트레이딩 창 아래로」.
 *
 * 첫 화면(3단 트레이딩 월)에는 시각적 핵심만 남기고, 자세한 것은 모두 여기 세 칸에 둔다.
 *   original  원문 — 좌·우 뉴스 불릿·FLASH [원문]을 누르면 제목·출처·시각·요약·원문 링크
 *   symbol    종목 상세 — 히트맵 타일·차트 행·기업 검색으로 고르면 기존 호가창 스타일 차트(TickerOrderbookChartPanel).
 *             미국 상장 개별주는 「재무제표」를 누르면 그 아래 SEC EDGAR 공식 재무(SecFinancialsSection,
 *             분기·연간 손익계산서·재무상태표)가 펼쳐진다. 한 번 펼치면 다른 종목을 골라도 펼친 채로 둔다.
 *   overview  심층·지수 — 글로벌 지수 전체 표 + 첫 화면 아래 「심층 보드」(옛 11카드 상황판)로 내려가는 단추
 *
 * 기본은 한 줄로 접혀 있다. props는 부모가 가진 상태만 받는 memo 조각이라 시세 폴링으로
 * 부모가 다시 그려도 열림·탭·고른 기사/종목·스크롤 위치가 그대로 남는다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export type TraderBottomTab = "original" | "symbol" | "overview";

const TABS: readonly { id: TraderBottomTab; ko: string; en: string }[] = [
  { id: "original", ko: "원문", en: "Original" },
  { id: "symbol", ko: "종목 상세", en: "Symbol" },
  { id: "overview", ko: "심층 · 지수", en: "Deep · indices" },
];

function linkHost(link: string): string | null {
  if (!link) return null;
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export const TraderBottomDetail = memo(function TraderBottomDetail({
  lang,
  open,
  tab,
  item,
  ticker,
  tickers,
  onSelectTab,
  onToggle,
  onClose,
  onOpenSignal,
  onOpenDeepBoard,
  onOpenFullWindow,
}: {
  lang: LabelLanguage;
  open: boolean;
  tab: TraderBottomTab;
  item: TraderWallNewsItem | null;
  ticker: StockTickerItem | null;
  tickers: ReadonlyMap<string, StockTickerItem>;
  onSelectTab: (tab: TraderBottomTab) => void;
  onToggle: () => void;
  onClose: () => void;
  onOpenSignal?: (item: NewsStreamItem) => void;
  onOpenDeepBoard: () => void;
  onOpenFullWindow?: () => void;
}) {
  const en = lang === "en";
  const now = Date.now();
  const [financialsOpen, setFinancialsOpen] = useState(false);
  const financialsEligible = ticker ? isSecFinancialsEligibleTicker(ticker.symbol) : false;

  // 원문 탭
  const bodyText = item ? item.bodyKo || item.summary || null : null;
  const ago = item?.at != null ? relativeTime(item.at, now, en) : "";
  const stamp = item ? formatWallNewsTime(item.pubDate) : null;
  const host = item ? linkHost(item.link) : null;

  const summary =
    tab === "symbol"
      ? ticker
        ? `${tickerDisplayName(ticker.symbol, lang)} ${ticker.symbol}`
        : en
          ? "Click a heatmap tile or chart row, or search a company."
          : "히트맵 타일·차트 행을 누르거나 기업을 검색하면 종목 상세가 열립니다."
      : tab === "overview"
        ? en
          ? "Global indices table · deep board"
          : "글로벌 지수 전체 표 · 심층 보드"
        : item
          ? item.title
          : en
            ? "Click a news bullet on the left or right."
            : "좌·우 뉴스 불릿을 누르면 원문이 열립니다.";
  const tickerStatus = ticker ? quoteStatusOf(ticker) : null;
  const tickerStatusText = quoteStatusLabel(tickerStatus, lang);

  return (
    <aside
      data-trader-bottom-detail
      data-bottom-detail-open={open ? "1" : "0"}
      data-bottom-detail-tab={tab}
      data-bottom-detail-item={item?.id ?? ""}
      data-bottom-detail-symbol={tab === "symbol" ? ticker?.symbol ?? "" : ""}
      aria-label={en ? "Detail panel: original, symbol, deep board" : "하단 상세 — 원문·종목·심층"}
      className="shrink-0 bg-cv-termBg text-cv-termText"
    >
      <div className="flex flex-wrap items-center gap-1 px-2 py-1">
        <button
          type="button"
          data-bottom-detail-toggle
          aria-expanded={open}
          aria-controls="trader-bottom-detail-body"
          onClick={onToggle}
          className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-1.5 py-1 font-mono text-micro font-bold leading-none text-cv-termText hover:border-cv-amber/60 hover:text-cv-amberText ${FOCUS_RING}`}
        >
          <span>{en ? "Details" : "하단 상세"}</span>
          <span className="font-normal text-cv-termMuted">
            {open ? (en ? "collapse ▾" : "접기 ▾") : en ? "expand ▴" : "펼치기 ▴"}
          </span>
        </button>

        <div
          role="tablist"
          aria-label={en ? "Detail tabs" : "하단 상세 탭"}
          className="flex shrink-0 items-center gap-1"
        >
          {TABS.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                data-bottom-tab={t.id}
                aria-selected={active}
                onClick={() => onSelectTab(t.id)}
                className={`rounded-[2px] border px-1.5 py-1 font-mono text-micro font-semibold leading-none transition motion-reduce:transition-none ${FOCUS_RING} ${
                  active
                    ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                }`}
              >
                {en ? t.en : t.ko}
              </button>
            );
          })}
        </div>

        <span
          data-bottom-detail-current
          title={summary}
          className="min-w-0 flex-1 truncate font-mono text-micro leading-none text-cv-termMuted"
        >
          {summary}
        </span>

        {open ? (
          <button
            type="button"
            data-bottom-detail-close
            onClick={onClose}
            aria-label={en ? "Collapse detail panel" : "하단 상세 접기"}
            className={`shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-1 font-mono text-micro leading-none text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText ${FOCUS_RING}`}
          >
            ✕
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          id="trader-bottom-detail-body"
          data-bottom-detail-body
          className={`overflow-y-auto border-t border-cv-termLine px-3 py-2 ${
            tab === "symbol" ? "max-h-[52vh]" : "max-h-[44vh]"
          }`}
        >
          {tab === "original" ? (
            item ? (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-micro leading-none text-cv-termMuted">
                  {item.macroCategoryLabel ? (
                    <span
                      data-bottom-detail-category
                      className="rounded-[2px] border border-cv-amber/60 px-1 py-0.5 text-cv-amberText"
                    >
                      {item.macroCategoryLabel}
                    </span>
                  ) : null}
                  <span data-bottom-detail-source className="text-cv-termText">
                    {item.source || (en ? "Unknown outlet" : "출처 미상")}
                  </span>
                  {stamp ? <span>{stamp}</span> : null}
                  {ago ? <span>{ago}</span> : null}
                  {item.trustTier ? (
                    <span
                      title={en ? "Source trust tier (1 highest)" : "출처 신뢰 등급(1이 가장 높음)"}
                      className="rounded-[2px] border border-cv-termLine px-1 py-0.5"
                    >
                      Tier {item.trustTier}
                    </span>
                  ) : null}
                </div>

                <h3
                  data-bottom-detail-title
                  className="mt-1.5 font-sans text-caption font-bold leading-snug text-cv-termText"
                >
                  {item.title}
                </h3>
                {item.titleOriginal && item.titleOriginal !== item.title ? (
                  <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted">
                    {item.titleOriginal}
                  </p>
                ) : null}

                {bodyText ? (
                  <p
                    data-bottom-detail-body-text
                    className="mt-1.5 whitespace-pre-line text-meta leading-relaxed text-cv-text2"
                  >
                    {bodyText}
                  </p>
                ) : (
                  <p className="mt-1.5 text-meta leading-snug text-cv-termMuted">
                    {en
                      ? "No summary came with this item. Open the original to read it."
                      : "받은 요약문이 없습니다. 원문에서 확인하세요."}
                  </p>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {item.link ? (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-bottom-detail-link
                      title={item.link}
                      className={`inline-flex items-center gap-1 rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-1.5 py-1 font-mono text-micro font-semibold leading-none text-cv-amberText hover:bg-cv-amber/20 ${FOCUS_RING}`}
                    >
                      {en ? "Open original ↗" : "원문 열기 ↗"}
                      {host ? <span className="font-normal text-cv-termMuted">{host}</span> : null}
                    </a>
                  ) : (
                    <span className="font-mono text-micro text-cv-termMuted">
                      {en ? "No original link" : "원문 링크 없음"}
                    </span>
                  )}
                  {onOpenSignal ? (
                    <button
                      type="button"
                      data-bottom-detail-dossier
                      onClick={() => onOpenSignal(item.raw)}
                      className={`rounded-[2px] border border-cv-termLine bg-cv-termPanel px-1.5 py-1 font-mono text-micro font-semibold leading-none text-cv-termText hover:border-cv-amber/60 hover:text-cv-amberText ${FOCUS_RING}`}
                    >
                      {en ? "Open case file" : "사건 파일 열기"}
                    </button>
                  ) : null}
                  <span className="font-mono text-micro leading-none text-cv-termMuted">
                    {en ? "Source excerpt as received · not investment advice" : "받은 요약·출처 그대로 · 투자 권유 아님"}
                  </span>
                </div>
              </>
            ) : (
              <p className="font-mono text-micro leading-snug text-cv-termMuted">
                {en
                  ? "No item selected yet. Click a news bullet to open its original text and source."
                  : "아직 고른 기사가 없습니다. 뉴스 불릿을 누르면 원문과 출처가 여기에 열립니다."}
              </p>
            )
          ) : null}

          {tab === "symbol" ? (
            ticker ? (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="font-mono text-caption font-bold text-cv-amberText">
                    {tickerDisplayName(ticker.symbol, lang)}{" "}
                    <span className="text-cv-termMuted">{ticker.symbol}</span>
                  </h3>
                  <span
                    data-bottom-symbol-price
                    className="font-mono text-meta font-bold tabular-nums text-cv-termText"
                  >
                    {formatWallPrice(ticker.price)}
                  </span>
                  <span
                    data-bottom-symbol-change
                    className={`font-mono text-meta font-bold tabular-nums ${
                      wallQuoteTone(ticker.stale ? null : ticker.changePercent) === "up"
                        ? "text-cv-up"
                        : wallQuoteTone(ticker.stale ? null : ticker.changePercent) === "down"
                          ? "text-cv-down"
                          : "text-cv-termMuted"
                    }`}
                  >
                    {formatWallChangePct(ticker.stale ? null : ticker.changePercent)}
                  </span>
                  {tickerStatus ? <QuoteStatusBadge status={tickerStatus} lang={lang} /> : null}
                  {tickerStatusText ? (
                    <span className="font-mono text-micro text-cv-termMuted">{tickerStatusText}</span>
                  ) : null}
                  {financialsEligible ? (
                    <button
                      type="button"
                      data-bottom-symbol-financials-toggle
                      aria-expanded={financialsOpen}
                      aria-controls="trader-bottom-financials"
                      onClick={() => setFinancialsOpen((v) => !v)}
                      className={`ml-auto rounded-[2px] border px-1.5 py-1 font-mono text-micro font-semibold leading-none ${FOCUS_RING} ${
                        financialsOpen
                          ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                          : "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText hover:bg-cv-amber/20"
                      }`}
                    >
                      {en
                        ? financialsOpen
                          ? "Financials ▴"
                          : "Financials ▾"
                        : financialsOpen
                          ? "재무제표 접기 ▴"
                          : "재무제표 ▾"}
                    </button>
                  ) : null}
                  {onOpenFullWindow ? (
                    <button
                      type="button"
                      data-bottom-symbol-full-window
                      onClick={onOpenFullWindow}
                      className={`${financialsEligible ? "" : "ml-auto "}rounded-[2px] border border-cv-termLine bg-cv-termPanel px-1.5 py-1 font-mono text-micro leading-none text-cv-text2 hover:border-cv-amber/60 hover:text-cv-amberText ${FOCUS_RING}`}
                    >
                      {en ? "Full orderbook window ↗" : "전체 호가창 창 ↗"}
                    </button>
                  ) : null}
                </div>
                {financialsEligible && financialsOpen ? (
                  <div
                    id="trader-bottom-financials"
                    data-bottom-symbol-financials={ticker.symbol}
                    className="mt-2"
                  >
                    {/* key — 종목이 바뀌면 재무 판을 새로 그려 이전 종목 값이 잠깐이라도 남지 않게 한다 */}
                    <SecFinancialsSection key={ticker.symbol} ticker={ticker.symbol} lang={lang} defaultExpanded />
                  </div>
                ) : null}
                <div className="mt-2">
                  <TickerOrderbookChartPanel row={ticker} lang={lang} variant="large" />
                </div>
                <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
                  {en
                    ? "Chart: recent closes from the existing stock history API · not live bid/ask depth · not investment advice"
                    : "차트는 기존 종목 이력 API의 최근 종가입니다 · 실시간 호가 잔량 아님 · 투자 권유 아님"}
                </p>
              </>
            ) : (
              <p className="font-mono text-micro leading-snug text-cv-termMuted">
                {en
                  ? "No symbol selected yet. Click a heatmap tile or a chart row, or search a company, to open its chart and financials here."
                  : "아직 고른 종목이 없습니다. 히트맵 타일·차트 행을 누르거나 기업을 검색하면 여기에 차트와 재무제표가 열립니다."}
              </p>
            )
          ) : null}

          {tab === "overview" ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-amberText">
                  {en ? "Global indices — full table" : "글로벌 지수 전체 표"}
                </h3>
                <span className="font-mono text-micro text-cv-termMuted">
                  {en ? "prev-day · delay/closed on badge" : "전일 대비 · 지연·휴장은 배지에 표시"}
                </span>
              </div>
              <div className="mt-1.5">
                <TraderGlobalIndexTable lang={lang} tickers={tickers} variant="bottom" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-cv-termLine pt-2">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-micro font-bold text-cv-termText">
                    {en ? "Deep board — 11 cards" : "심층 보드 — 11개 카드"}
                  </p>
                  <p className="font-mono text-micro leading-snug text-cv-termMuted">
                    {en
                      ? "Straits & logistics, energy, maritime, corridors, outages, macro desk, orderbook grid, prediction movers, triggers, filings, D-Day timeline. Scroll down from the first screen — it is already open below."
                      : "5대 해협·물류, 에너지, 해양, 회랑, 차단, 시장·거시, 원자재·국채·환율, 예측시장 급변, 공급망 트리거, 긴급공시, D-Day 타임라인. 첫 화면 아래로 스크롤하면 바로 보입니다."}
                  </p>
                </div>
                <button
                  type="button"
                  data-bottom-deep-open
                  onClick={onOpenDeepBoard}
                  className={`shrink-0 rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-2 py-1 font-mono text-micro font-semibold leading-none text-cv-amberText hover:bg-cv-amber/20 ${FOCUS_RING}`}
                >
                  {en ? "Go to deep board ▾" : "심층 보드로 내려가기 ▾"}
                </button>
              </div>

              <p className="mt-2 font-mono text-micro leading-snug text-cv-termMuted">
                {en
                  ? "All values come from the existing free APIs (Yahoo Finance, previously received streams). Missing values stay blank as unverified."
                  : "모든 값은 기존 무료 API(Yahoo Finance·이미 받은 스트림)에서만 옵니다. 없는 값은 미확인으로 비워 둡니다."}
              </p>
            </>
          ) : null}
        </div>
      ) : null}
    </aside>
  );
});
