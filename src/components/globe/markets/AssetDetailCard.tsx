"use client";

import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { TraderWatchlistPinButton } from "@/components/globe/TraderWatchlistPinButton";
import { TickerOrderbookChartPanel } from "@/components/globe/markets/TickerOrderbookChart";
import { SecFinancialsSection } from "@/components/globe/markets/SecFinancialsPanel";
import { FlowFactPanel } from "@/components/globe/markets/FlowFactPanel";
import { HistoricalReactionSummary } from "@/components/globe/markets/HistoricalReactionSummary";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import { useDialog } from "@/hooks/useDialog";
import {
  deepReportTargetForAsset,
  evaluateAssetLeadLag,
  signalsForAsset,
  type AssetDeepReportTarget,
} from "@/lib/assetSignalLink";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatMarketAssetChangeFor, MARKET_ASSET_GROUPS, marketAssetTone } from "@/lib/marketAssetBoard";
import { buildTickerCatalysts, relativeAgeLabel } from "@/lib/marketCatalysts";
import type { LeadLagNewsItem, LeadLagSignal, LeadLagSignalKind } from "@/lib/marketLeadLag";
import { BaselineChip } from "@/components/globe/BaselineChip";
import type { OfficialRecord } from "@/lib/officialRecords";
import { formatTickerPrice, tickerDisplayName, type StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusOf } from "@/lib/quoteStatus";
import { zc } from "@/lib/uiStack";

/**
 * 개별 자산 상세 카드 — 선물·옵션·환율·방산주식 한 줄을 누르면 여는 넓은 판.
 *
 * 위에서부터: 자산 이름·현재가·전일 대비 → 인사이트 한 줄(걸린 선행신호의 사실과 그날 등락률)
 * → 큰 호가창 스타일 차트(30일 가격 사다리 + 일봉 그래프 + 촉발 마커) → 이 자산에 바로 닿는
 * 지정학·물리·공시 신호 목록 → 「심층 보고서 열기 →」.
 *
 * 인사이트와 신호는 받아 온 피드에서 자산에 맞는 것만 골라 쓴다. 맞는 신호가 없으면 없다고 적고,
 * 값이나 이유를 지어내지 않는다. 매매를 권하지 않는다.
 */

const KIND_LABEL: Record<LeadLagSignalKind, { ko: string; en: string }> = {
  chokepoint: { ko: "해협 통항", en: "Chokepoint transit" },
  energy: { ko: "가스 저장", en: "Gas storage" },
  power: { ko: "전력 도매가", en: "Power price" },
  dispatch: { ko: "공식 문서", en: "Official dispatch" },
  frontline: { ko: "전선 속보", en: "Frontline report" },
  macro: { ko: "거시", en: "Macro" },
  treasury: { ko: "국채 입찰", en: "Treasury auction" },
};

const KIND_STYLE: Record<LeadLagSignalKind, string> = {
  chokepoint: "#38bdf8",
  energy: "#34d399",
  power: "#f59e0b",
  dispatch: "#f59e0b",
  frontline: "#38bdf8",
  macro: "#a78bfa",
  treasury: "#a78bfa",
};

function groupLabelOf(symbol: string, lang: LabelLanguage): string | null {
  const group = MARKET_ASSET_GROUPS.find((g) => g.symbols.includes(symbol));
  if (!group) return null;
  return lang === "en" ? group.labelEn : group.labelKo;
}

export function AssetDetailCard({
  row,
  lang,
  signals,
  dispatches = [],
  news = [],
  now,
  onClose,
  onOpenBreaking,
  onOpenDeepReport,
}: {
  row: StockTickerItem;
  lang: LabelLanguage;
  signals: readonly LeadLagSignal[];
  dispatches?: readonly OfficialRecord[];
  news?: readonly LeadLagNewsItem[];
  now: number;
  onClose: () => void;
  onOpenBreaking?: () => void;
  onOpenDeepReport: (target: AssetDeepReportTarget) => void;
}) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  const name = tickerDisplayName(row.symbol, lang);
  const groupLabel = groupLabelOf(row.symbol, lang);
  const change = formatMarketAssetChangeFor(row, lang);
  const tone = marketAssetTone(change.direction);
  const changeText = change.arrow ? `${change.arrow} ${change.text}` : change.text;
  const toneClass = tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted";
  // 현재 숫자가 실시간·지연·프리/애프터마켓·휴장 어느 값인지 — 메타를 읽었을 때만 배지로 적는다
  const status = quoteStatusOf(row);

  const leadLag = evaluateAssetLeadLag(row.symbol, row, signals, en ? "en" : "ko");
  const matched = signalsForAsset(row.symbol, signals, 5);
  const target = deepReportTargetForAsset(row.symbol, signals);
  const targetAttr = target ? `${target.kind}:${target.id}` : "list";
  const markers = buildTickerCatalysts({
    symbol: row.symbol,
    sparklineAt: Array.isArray(row.sparklineAt) ? row.sparklineAt : [],
    dispatches,
    news,
    now,
    lang: en ? "en" : "ko",
  });

  return (
    <div
      className={`fixed inset-0 ${zc("immersive")} flex items-start justify-center overflow-y-auto bg-black/70 p-2 sm:p-6`}
      data-ui-dismiss
      data-map-overlay
      data-asset-detail-backdrop
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={en ? `${name} asset detail` : `${name} 자산 상세`}
        data-asset-detail-card={row.symbol}
        className="relative my-auto w-full max-w-[52rem] overflow-hidden rounded-[2px] border border-cv-termLine bg-[#02040a] text-cv-termText shadow-2xl"
      >
        <header className="flex items-start gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              {groupLabel ? (
                <span className="border border-cv-termLine px-1 font-mono text-micro leading-none text-cv-termMuted">
                  {groupLabel}
                </span>
              ) : null}
              <span className={`${DESK_NUM} text-micro text-cv-termMuted`}>{row.symbol}</span>
            </div>
            <h2 className="mt-0.5 truncate text-body font-semibold leading-snug text-cv-termText">{name}</h2>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-mono text-micro">
              <span className="text-meta font-semibold text-cv-termText" data-asset-detail-price>
                {formatTickerPrice(row.price)}
              </span>
              <span className={`font-bold ${toneClass}`} data-asset-detail-change>
                {changeText}
              </span>
              <span className="text-cv-termMuted">{en ? "vs prior close" : "전일 대비"}</span>
              <QuoteStatusBadge status={status} lang={lang} compact={false} className="self-center" />
            </div>
          </div>
          <TraderWatchlistPinButton
            kind="ticker"
            id={row.symbol}
            label={name}
            lang={lang}
            className="mt-0.5"
          />
          <button
            type="button"
            onClick={onClose}
            data-asset-detail-close
            aria-label={en ? "Close asset detail" : "자산 상세 닫기"}
            title={en ? "Close" : "닫기"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-0.5 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/60 hover:text-cv-amberText"
          >
            ✕
          </button>
        </header>

        <div className="space-y-2 px-3 py-2.5">
          {leadLag ? (
            <section
              data-asset-insight
              className="border-l-2 border-cv-info/70 bg-cv-info/10 px-2 py-1.5"
            >
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className={DESK_LABEL}>{en ? "Lead–lag read" : "선행신호 ↔ 자산"}</span>
                <span data-leadlag-badge="muted" className="font-mono text-micro font-bold text-cv-info">
                  {leadLag.badge}
                </span>
              </div>
              <p className="mt-1 text-caption leading-snug text-cv-termText" data-asset-insight-text>
                {leadLag.insight}
              </p>
            </section>
          ) : (
            <section data-asset-insight-empty className="border-l-2 border-cv-termLine bg-cv-termPanel/60 px-2 py-1.5">
              <span className={DESK_LABEL}>{en ? "Lead–lag read" : "선행신호 ↔ 자산"}</span>
              <p className="mt-1 text-micro leading-snug text-cv-termMuted">
                {en
                  ? "No physical, official or macro signal loaded right now points to this asset. Prices are shown as received."
                  : "지금 받아 온 물리·공시·거시 피드에서 이 자산에 바로 닿는 선행신호가 없습니다. 시세는 받은 값만 적었습니다."}
              </p>
            </section>
          )}

          <SecFinancialsSection ticker={row.symbol} lang={lang} />

          <FlowFactPanel ticker={row.symbol} lang={lang} />

          <HistoricalReactionSummary symbol={row.symbol} lang={lang} />

          <TickerOrderbookChartPanel
            row={row}
            lang={lang}
            variant="large"
            markers={markers}
            onOpenBreaking={onOpenBreaking}
          />

          <section data-asset-signals aria-label={en ? "Related geopolitical, physical and official signals" : "연관 지정학·물리·공시 신호"}>
            <div className="flex items-baseline justify-between gap-2">
              <span className={DESK_LABEL}>
                {en ? "Related geopolitical · physical · official signals" : "연관 지정학·물리·공시 신호"}
              </span>
              <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>{matched.length}</span>
            </div>
            {matched.length === 0 ? (
              <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted" data-asset-signals-empty>
                {en
                  ? "Nothing matched this asset class in the loaded feeds (chokepoint transits, EU gas, UK/DE power, official dispatches, frontline reports, macro)."
                  : "받아 온 피드(해협 통항·EU 가스·영국·독일 전력·공식 문서·전선 속보·거시)에서 이 자산 묶음에 맞는 신호가 없습니다."}
              </p>
            ) : (
              <ul className="mt-1 divide-y divide-cv-termLine/50 border-y border-cv-termLine/60" data-asset-signals-list>
                {matched.map((sig) => (
                  <li key={sig.id} className="py-1.5" data-asset-signal={sig.kind} data-asset-signal-id={sig.id}>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span
                        className="shrink-0 font-mono text-micro font-bold leading-none"
                        style={{ color: KIND_STYLE[sig.kind] }}
                      >
                        {KIND_LABEL[sig.kind][en ? "en" : "ko"]}
                      </span>
                      {sig.badge ? (
                        <span className="shrink-0 border border-cv-amber/50 px-1 font-mono text-micro leading-none text-cv-amberText">
                          {sig.badge}
                        </span>
                      ) : null}
                      <span className="min-w-0 text-caption font-semibold leading-snug text-cv-termText">{sig.label}</span>
                      <span className="ml-auto shrink-0 font-mono text-micro text-cv-termMuted">{sig.source}</span>
                    </div>
                    <p className="mt-0.5 text-micro leading-snug text-cv-text2">{sig.detail}</p>
                    {sig.baseline ? (
                      <span className="mt-1 block" data-asset-signal-baseline>
                        <BaselineChip baseline={sig.baseline} lang={en ? "en" : "ko"} />
                      </span>
                    ) : null}
                    {sig.at !== null && Number.isFinite(sig.at) ? (
                      <span className="mt-0.5 block font-mono text-micro text-cv-termMuted">
                        {relativeAgeLabel(sig.at, now, en)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? "Prices: Yahoo Finance · US Federal Reserve prior close. Signals are read from the loaded feeds only. Not trading advice."
              : "시세는 Yahoo Finance와 미 연준 공식 통계의 전일 기준입니다. 신호는 지금 받아 온 피드에서만 읽었습니다. 매매를 권하지 않습니다."}
          </p>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-cv-termLine bg-cv-termPanel px-3 py-2">
          <span className="text-micro leading-snug text-cv-termMuted">
            {en
              ? "Charts are recent daily closes, not live quotes."
              : "차트는 최근 일봉 종가이며 실시간 호가가 아닙니다."}
          </span>
          <button
            type="button"
            data-asset-open-deep-report
            data-deep-report-target={targetAttr}
            onClick={() => onOpenDeepReport(target)}
            className="shrink-0 rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-2.5 py-1 font-mono text-micro font-bold text-cv-amberText transition hover:bg-cv-amber/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "Open deep report →" : "심층 보고서 열기 →"}
          </button>
        </footer>
      </div>
    </div>
  );
}
