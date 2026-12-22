"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import {
  formatTickerChangePercent,
  formatTickerPrice,
  tickerChangeTone,
  tickerDisplayName,
} from "@/lib/stockTickers";
import { quoteStatusLabel, quoteStatusOf } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import { TickerOrderbookChartPanel } from "@/components/globe/markets/TickerOrderbookChart";
import { SecFinancialsSection } from "@/components/globe/markets/SecFinancialsPanel";
import { FlowFactPanel } from "@/components/globe/markets/FlowFactPanel";
import { HistoricalReactionSummary } from "@/components/globe/markets/HistoricalReactionSummary";
import { TraderWatchlistPinButton } from "@/components/globe/TraderWatchlistPinButton";
import { commodityOverlayConfig, openCommodityOverlay } from "@/lib/commodityPolymarketOverlay";
import { zc } from "@/lib/uiStack";

/**
 * 모바일 개별 종목 상세 — 증시 탭에서 종목 한 줄을 누르면 전체 화면으로 연다(2026-12-21).
 *
 * 종목이 열 줄 안팎으로 접혀 있던 자리에 재무제표·공시가 붙으면 390px 폭에서는 읽기 어렵다.
 * 그래서 종목 하나를 누르면 화면을 통째로 써서:
 *   ① 시세 머리 — 이름·티커·실시간/프리·애프터/지연 배지·가격·전일 대비·핀 고정
 *   ② 호가창 스타일 가격 차트 (일봉 기준 — 실시간 호가 아님을 그대로 적는다)
 *   ③ SEC EDGAR 공식 재무 요약 — 맨 위에는 「최근 24~72h 동시간대 확인된 단서」(공시·공식 원문·보도만,
 *      인과 단정 없음)가 붙고, 「재무제표 · 기업 뉴스 더보기」를 누르면
 *      최근 4분기·3개년 손익·재무상태표 표, 중요 문서 탭(정기 보고서 / 8-K 중대 사건 /
 *      Form 4 내부자 / 연방관보 정책·규제), 확인 매체 기업 뉴스가 펼쳐진다.
 * 값이 없으면 「—」·「미확인」으로 둔다. 투자 권유·매매 의견은 쓰지 않는다.
 */
export function MobileStockDetail({
  symbol,
  row,
  lang,
  onBack,
}: {
  symbol: string;
  /** 지금 받아 둔 시세 행. 없으면 null — 값을 지어내지 않는다 */
  row: StockTickerItem | null;
  lang: LabelLanguage;
  onBack: () => void;
}) {
  const en = lang === "en";
  const name = tickerDisplayName(symbol, lang);
  const change = row ? formatTickerChangePercent(row.changePercent) : "—";
  const tone = row ? tickerChangeTone(row.changePercent) : "flat";
  const status = row ? quoteStatusOf(row) : null;
  const statusText = quoteStatusLabel(status, lang);
  // WTI·브렌트·금·달러 인덱스·미 10년물은 연결된 Polymarket 확률과 겹침 차트를 열 수 있다
  // (누를 때만 /api/commodity-overlay를 부른다)
  const overlayConfig = commodityOverlayConfig(symbol);

  return (
    <section
      data-mobile-stock-detail
      data-mobile-stock-detail-ticker={symbol}
      aria-label={en ? `${name} details` : `${name} 상세`}
      className={`fixed inset-0 ${zc("gate")} flex flex-col bg-cv-termBg text-cv-termText`}
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <header
        className="flex shrink-0 items-center gap-2 border-b border-cv-termLine px-2 py-1.5"
        style={{ background: "#0f172a" }}
      >
        <button
          type="button"
          onClick={onBack}
          data-mobile-stock-detail-back
          className="tap-target flex min-h-[44px] shrink-0 items-center gap-1 rounded-[2px] border border-cv-termLine px-2 font-mono text-micro font-semibold text-cv-termText active:bg-cv-termLine/40 motion-reduce:transition-none"
        >
          <span aria-hidden>←</span>
          <span>{en ? "Markets" : "증시"}</span>
        </button>
        <p className="min-w-0 truncate font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-amberText">
          {en ? "Stock detail" : "종목 상세"} · {symbol}
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
        {/* ① 시세 머리 */}
        <div
          data-mobile-stock-detail-quote
          className="relative rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2.5 py-2 pr-10"
        >
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <h2 className="min-w-0 truncate text-caption font-bold text-cv-termText">{name}</h2>
            <span className="shrink-0 font-mono text-micro text-cv-termMuted">{symbol}</span>
            <QuoteStatusBadge status={status} lang={lang} />
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono tabular-nums">
            <span className="text-body font-bold text-cv-termText">
              {row ? formatTickerPrice(row.price) : "—"}
            </span>
            <span
              className={`text-caption font-bold ${
                tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted"
              }`}
            >
              {change}
            </span>
            <span className="text-micro text-cv-termMuted">
              {en ? "prior-day change" : "전일 대비"}
              {statusText ? ` · ${statusText}` : ""}
            </span>
          </div>
          {row?.asOf ? (
            <p className="mt-0.5 font-mono text-micro text-cv-termMuted">
              {en ? "as of" : "기준"} {row.asOf}
            </p>
          ) : null}
          <TraderWatchlistPinButton
            kind="ticker"
            id={symbol}
            label={name}
            lang={lang}
            className="absolute right-1 top-1.5"
          />
        </div>

        {/* ② 호가창 스타일 차트 */}
        <div
          data-mobile-stock-detail-chart
          className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine"
        >
          {row ? (
            <TickerOrderbookChartPanel row={row} lang={lang} />
          ) : (
            <p className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted">
              {en
                ? "No price data for this symbol — unconfirmed. No chart is drawn."
                : "이 종목의 가격 자료가 없습니다 — 미확인. 차트를 지어내지 않습니다."}
            </p>
          )}
        </div>

        {overlayConfig ? (
          <button
            type="button"
            onClick={() => openCommodityOverlay(overlayConfig.symbol)}
            data-mobile-stock-overlay-open={overlayConfig.symbol}
            className="mt-2 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2.5 py-2 text-left transition-colors active:bg-cv-termLine/40 motion-reduce:transition-none"
          >
            <span className="min-w-0">
              <span className="block font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-amberText">
                {en ? "Commodity × Polymarket overlay" : "원자재 × 폴리마켓 상관 차트"}
              </span>
              <span className="mt-0.5 block truncate font-mono text-micro leading-snug text-cv-termMuted">
                {en
                  ? `${overlayConfig.name.en} daily closes + linked Polymarket probability`
                  : `${overlayConfig.name.ko} 일봉 종가 + 연결된 Polymarket ${overlayConfig.polymarket.label.ko}`}
              </span>
            </span>
            <span aria-hidden className="shrink-0 font-mono text-caption text-cv-termMuted">
              ›
            </span>
          </button>
        ) : null}

        {/* ③ SEC EDGAR 재무제표 · 더보기 · 8-K/Form 4 · 기업 뉴스 */}
        <div className="mt-2" data-mobile-stock-detail-sec>
          <SecFinancialsSection ticker={symbol} lang={lang} />
        </div>

        {/* ④ 수급·포지션 팩트 카드 · 과거 유사 사건 실측 반응표(PR #1066) — 데스크톱 자산 상세 카드와 같은 자리 */}
        <div className="mt-2 space-y-1.5" data-mobile-stock-detail-flow-history>
          <FlowFactPanel ticker={symbol} lang={lang} />
          <HistoricalReactionSummary symbol={symbol} lang={lang} />
        </div>

        <p className="mt-2 px-1 font-mono text-micro leading-snug text-cv-termMuted">
          {en
            ? "Press 「More financials & company news」 above to open the last 4 quarters, 3 fiscal years, 8-K and Form 4 filings, Federal Register policy documents and verified company news."
            : "위 「재무제표 · 기업 뉴스 더보기」를 누르면 최근 4분기·3개년 재무제표, 8-K·Form 4 공시, 연방관보 정책 문서, 확인 매체 기업 뉴스가 펼쳐집니다."}
        </p>
        <p className="mt-1 px-1 pb-2 font-mono text-micro leading-snug text-cv-termMuted">
          {en
            ? "Prices are prior-day daily bars (not live quotes). SEC data is primary-filing reference only — not investment advice."
            : "가격은 전일 일봉 기준(실시간 호가 아님)입니다. SEC 자료는 1차 공시 원문 대조용이며 투자 권유·매매 의견이 아닙니다."}
        </p>
      </div>
    </section>
  );
}

export default MobileStockDetail;
