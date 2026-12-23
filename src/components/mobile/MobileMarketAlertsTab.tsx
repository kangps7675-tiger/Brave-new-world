"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { OfficialRecord } from "@/lib/officialRecords";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import {
  MARKET_MACRO_FILTERS,
  filterMarketMacroEntries,
  marketMacroCategoryLabel,
  marketMacroFilterLabel,
  type MarketMacroFilter,
} from "@/lib/news/marketMacroNews";
import {
  ensureMarketMacroFeed,
  useMarketMacroFeed,
  type MarketMacroFeedSnapshot,
} from "@/lib/news/marketMacroStore";
import { mobileOfficialRecordsOrder } from "@/lib/mobileApp/signalStrip";
import { useTraderWatchlist } from "@/lib/useTraderWatchlist";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { tickerDisplayName, type StockTickerItem } from "@/lib/stockTickers";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { MT, MT_NUM } from "@/components/mobile/mobileTerminal";
import {
  alertDay,
  alertStamp,
  candidateAlertTickers,
  collectSecFilingAlerts,
  COMPANY_NEWS_MAX_AGE_HOURS,
  filterFreshCompanyNews,
  macroAlertTitle,
  mergeCompanyNews,
  type CompanyNewsFeedItem,
  type FilingAlertRow,
} from "@/lib/mobileApp/alerts";
import type { CompanyNewsItem } from "@/lib/companyNews";
import {
  coreCompanyLabel,
  coreSectorLabel,
  type CoreCompanyNewsItem,
  type CoreCompanyNewsPayload,
} from "@/lib/companyNewsCore";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import type { SecFinancialsResponse } from "@/lib/secFinancials";
import type { StackItem } from "@/lib/incidentStack/build";
import {
  selectMarketMovingGeopolitics,
  type GeoCatalystRow,
} from "@/lib/mobileApp/alerts";

/**
 * 모바일 첫 탭 「알림」 — 증시·거시 알림창 (2026-12-21 사용자 지시).
 *
 * 폰의 메인 알맹이는 거시경제 뉴스 · 기업 뉴스 · 관련 중요 1차 원문이다.
 *  - 급보: `/api/market-macro-news`의 `urgent`(즉시 충격이 큰 거시 속보)
 *  - 거시 뉴스: 같은 응답의 `items` — 금리·중앙은행 / 원자재·공급망 / 전략산업·대형 계약 /
 *    국부펀드·국책투자 / 무역·제재 갈래로 거른다
 *  - 기업 뉴스: 워치리스트에 핀 고정한 티커(없으면 오늘 많이 움직인 티커)의 `/api/company-news`
 *    확인 매체 보도만 합쳐 최신순으로 적는다
 *  - 중요 1차 원문: SEC EDGAR 8-K 중대 사건 · Form 4 내부자 공시 · 연방관보 정책·규제 문서,
 *    그리고 1등급 공식 원문 A4(누르면 원문 창)
 *
 * 값을 지어내지 않는다: 못 받았으면 「불러오는 중」·「미확인」으로 두고 0으로 채우지 않는다.
 * 매수·매도·추천 문구는 어느 줄에도 쓰지 않는다.
 */

const LABEL = "font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-amberText";
const PRESS = "active:bg-cv-termLine/40 motion-reduce:transition-none";
/** 카드 안 구분점 — 가로선을 늘리지 않고 한 줄 메타를 나눈다 */
const DOT_STYLE = { color: MT.muted } as const;
/** 모바일 홈 「기업 · 핵심 23개사」 섹션에 먼저 보여 주는 최신 기업보도 최대 건수 */
export const MOBILE_CORE_COMPANY_NEWS_LIMIT = 5;

/** 핵심 23개사 기업보도 한 장 — 제목 + 메타 한 줄 + [원문 ↗] 2줄 카드 (#1131 톤) */
function CoreCompanyNewsCard({
  item,
  en,
  lang,
}: {
  item: CoreCompanyNewsItem;
  en: boolean;
  lang: LabelLanguage;
}) {
  const safeLink = safeHttpUrl(item.link);
  const sectorText = coreSectorLabel(item.sector, lang);
  const company = coreCompanyLabel(item.ticker, lang);
  const body = (
    <>
      <span className="block line-clamp-2 text-body font-semibold leading-snug" style={{ color: MT.text }}>
        {item.title}
      </span>
      <span className="mt-2 flex items-center gap-1.5">
        <span
          data-mobile-alert-core-ticker
          className="shrink-0 rounded-[2px] border px-1 py-0.5 font-mono text-micro font-bold leading-none"
          style={{ borderColor: "rgba(56,189,248,0.55)", background: MT.infoWash, color: MT.info }}
        >
          {item.ticker}
        </span>
        <span className="min-w-0 truncate font-mono text-micro" style={{ color: MT.text3 }}>
          {sectorText} · {company} · {item.source}
        </span>
        <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
          ·
        </span>
        <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: MT.muted }}>
          {alertDay(item.publishedAt)}
        </span>
        <CtaTag label={en ? "Source ↗" : "원문 ↗"} />
      </span>
    </>
  );
  return safeLink ? (
    <a
      href={safeLink}
      target="_blank"
      rel="noopener noreferrer"
      className={`block min-h-[44px] px-3 py-3 ${PRESS}`}
      data-mobile-alert-core-item={item.ticker}
    >
      {body}
    </a>
  ) : (
    <div className="block min-h-[44px] px-3 py-3" data-mobile-alert-core-item={item.ticker}>
      {body}
    </div>
  );
}

/** 「기업 전체 보기」 시트 — 핵심 23개사 기업보도 전체 목록 */
function CoreCompanyNewsSheet({
  items,
  en,
  lang,
  onClose,
}: {
  items: readonly CoreCompanyNewsItem[];
  en: boolean;
  lang: LabelLanguage;
  onClose?: () => void;
}) {
  return (
    <div
      data-mobile-core-news-sheet
      role="dialog"
      aria-modal="true"
      aria-label={en ? "Companies · core 23" : "기업 · 핵심 23개사"}
      className="fixed inset-0 z-50 flex flex-col justify-end"
    >
      <button
        type="button"
        aria-label={en ? "Close" : "닫기"}
        onClick={onClose}
        data-mobile-core-sheet-backdrop
        className="absolute inset-0 bg-black/65"
      />
      <div
        className="relative flex max-h-[86vh] min-h-0 flex-col border-t"
        style={{ background: MT.panel, borderColor: MT.line }}
      >
        <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: MT.line }}>
          <h2 className={`min-w-0 truncate ${LABEL}`}>{en ? "Companies · core 23" : "기업 · 핵심 23개사"}</h2>
          <span className={`shrink-0 text-micro ${MT_NUM}`} style={{ color: MT.muted }}>
            {items.length}
            {en ? "" : "건"}
          </span>
          <button
            type="button"
            onClick={onClose}
            data-mobile-core-sheet-close
            className={`ml-auto flex min-h-[44px] shrink-0 items-center justify-center rounded-[2px] border px-2 font-mono text-micro font-semibold ${PRESS}`}
            style={{ borderColor: MT.line, color: MT.text2 }}
          >
            {en ? "Close" : "닫기"}
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {items.length === 0 ? (
            <p
              className="px-3 py-4 font-mono text-micro leading-snug"
              style={{ color: MT.muted }}
              data-mobile-core-sheet-empty
            >
              {en ? "No core-sector company news right now — unconfirmed." : "지금은 핵심 23개사 기업보도가 없습니다 — 미확인."}
            </p>
          ) : (
            <ul data-mobile-core-news-sheet-list>
              {items.map((item) => (
                <li key={item.id}>
                  <CoreCompanyNewsCard item={item} en={en} lang={lang} />
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="border-t px-3 py-2 text-micro leading-snug" style={{ color: MT.muted, borderColor: MT.line }}>
          {en
            ? "Core 23 listed companies (defense · semiconductors · energy · shipping) — free RSS only. Not investment advice."
            : "방산·반도체·에너지·해운 핵심 23개사 상장사 보도 — 무료 RSS만 씁니다. 투자 권유가 아닙니다."}
        </p>
      </div>
    </div>
  );
}

function SectionHead({
  title,
  right,
  children,
}: {
  title: string;
  right?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 px-3 pb-1 pt-2.5">
      <h2 className={`min-w-0 truncate ${LABEL}`}>{title}</h2>
      {right ? (
        <span className={`ml-auto shrink-0 font-mono text-micro tabular-nums ${MT_NUM}`} style={{ color: MT.muted }}>
          {right}
        </span>
      ) : null}
      {children}
    </div>
  );
}

function CategoryChip({ category, en }: { category: string; en: boolean }) {
  return (
    <span
      className="shrink-0 rounded-[2px] border px-1 py-0.5 font-mono text-micro font-semibold leading-none"
      style={{ borderColor: "rgba(245,158,11,0.55)", background: MT.amberWash, color: MT.amber }}
      data-mobile-alert-category={category}
    >
      {marketMacroCategoryLabel(category as Parameters<typeof marketMacroCategoryLabel>[0], en ? "en" : "ko")}
    </span>
  );
}

/** 카드 우측 슬림 CTA — 카드 전체가 링크/버튼이라 한 번에 누른다 */
function CtaTag({ label }: { label: string }) {
  return (
    <span
      data-mobile-alert-cta
      className="ml-auto inline-flex shrink-0 items-center whitespace-nowrap rounded-[2px] border px-1.5 py-1 font-mono text-micro font-bold leading-none"
      style={{ borderColor: "rgba(245,158,11,0.55)", background: MT.amberWash, color: MT.amber }}
    >
      {label}
    </span>
  );
}

/**
 * 뉴스·알림 카드 — 제목 1~2줄 + 하단 메타 1줄(카테고리 · 매체 · 시각) + 우측 CTA.
 * 회색 요약 본문은 카드에서 뺀다(원문·상세를 열었을 때 읽는다). 섹션 제목이 「급보」라
 * 같은 말의 빨간 배지도 다시 달지 않는다. 가로 구분선 대신 패딩으로 카드를 나눈다.
 */
function MacroRow({
  entry,
  en,
}: {
  entry: { item: { id: string; title: string; titleKo?: string; link: string; source: string; pubDate: string; summary?: string; bodyKo?: string }; category: string };
  en: boolean;
}) {
  const { item } = entry;
  const title = macroAlertTitle(item, en);
  return (
    <li data-mobile-alert-macro={item.id}>
      <a
        href={item.link}
        target="_blank"
        rel="noopener noreferrer"
        className={`block min-h-[44px] px-3 py-3 ${PRESS}`}
        data-mobile-alert-macro-link={item.id}
      >
        <span className="block line-clamp-2 text-body font-semibold leading-snug" style={{ color: MT.text }}>
          {title}
        </span>
        <span className="mt-2 flex items-center gap-1.5">
          <CategoryChip category={entry.category} en={en} />
          <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
            ·
          </span>
          <span className="min-w-0 truncate font-mono text-micro" style={{ color: MT.text3 }}>
            {item.source}
          </span>
          <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
            ·
          </span>
          <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: MT.muted }}>
            {alertStamp(item.pubDate)}
          </span>
          <CtaTag label={en ? "Source ↗" : "원문 ↗"} />
        </span>
      </a>
    </li>
  );
}

export type MobileMarketAlertsViewProps = {
  lang: LabelLanguage;
  macro: MarketMacroFeedSnapshot;
  filter: MarketMacroFilter;
  onFilterChange: (filter: MarketMacroFilter) => void;
  companyNews: readonly CompanyNewsFeedItem[];
  companyNewsState: "idle" | "loading" | "ready" | "failed";
  companyNewsNote: string;
  filingAlerts: readonly FilingAlertRow[];
  officialRecords: readonly OfficialRecord[];
  /** 시장에 바로 꽂히는 지정학 급보 — 트레이더 급보 필터를 통과한 것만 */
  geopolitics: readonly GeoCatalystRow[];
  /** 핵심 23개사(방산·반도체·에너지·해운) 최신 기업보도 — `/api/company-news/core` 재사용 */
  coreCompanyNews?: readonly CoreCompanyNewsItem[];
  coreCompanyNewsState?: "idle" | "loading" | "ready" | "failed";
  /** 「기업 전체 보기」 시트가 열려 있는가 */
  coreCompanySheetOpen?: boolean;
  onOpenCoreCompanySheet?: () => void;
  onCloseCoreCompanySheet?: () => void;
  onOpenCase?: (id: string) => void;
  /** 누른 행의 문서 인덱스(0부터)를 넘긴다 — A4 모달이 그 문서부터 연다 */
  onOpenOfficialA4: (index: number) => void;
  onRefresh: () => void;
};

/**
 * 「중요 1차 원문」 목록 — 훅 없는 순수 함수라 SSR·단위 테스트에서 행 클릭을 그대로 확인한다.
 * 행을 누르면 그 행의 인덱스를 넘긴다(예전에는 어느 행을 눌러도 1번째 문서가 열렸다).
 */
export function MobileOfficialRecordsList({
  en,
  records,
  onOpenOfficialA4,
}: {
  en: boolean;
  records: readonly OfficialRecord[];
  onOpenOfficialA4: (index: number) => void;
}) {
  if (records.length === 0) return null;
  return (
    <div>
      <ul data-mobile-alert-official-list>
        {records.map((record, index) => (
          <li key={record.id}>
            <button
              type="button"
              onClick={() => onOpenOfficialA4(index)}
              data-mobile-alert-official={record.id}
              className={`block min-h-[44px] w-full px-3 py-3 text-left ${PRESS}`}
            >
              <span className="block line-clamp-2 text-caption font-semibold leading-snug" style={{ color: MT.text }}>
                {record.title}
              </span>
              <span className="mt-2 flex items-center gap-1.5">
                <span
                  className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.4]"
                  style={{ borderColor: "rgba(245,158,11,0.55)", color: MT.amber }}
                >
                  A4
                </span>
                <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
                  ·
                </span>
                <span className="min-w-0 truncate font-mono text-micro" style={{ color: MT.text3 }}>
                  {record.agency || record.source}
                </span>
                <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
                  ·
                </span>
                <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: MT.muted }}>
                  {alertDay(record.publishedAt)}
                </span>
                <CtaTag label={en ? "View" : "보기"} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => onOpenOfficialA4(0)}
        data-mobile-alert-official-open
        className={`flex min-h-[44px] w-full items-center justify-center font-mono text-micro font-semibold ${PRESS}`}
        style={{ color: MT.amber }}
      >
        {en ? "Open primary records on A4 →" : "1차 공식 원문 A4로 열기 →"}
      </button>
    </div>
  );
}

/** 순수 화면 — 검사는 이 컴포넌트를 SSR로 그린다 */
export function MobileMarketAlertsView({
  lang,
  macro,
  filter,
  onFilterChange,
  companyNews,
  companyNewsState,
  companyNewsNote,
  filingAlerts,
  officialRecords,
  geopolitics,
  coreCompanyNews = [],
  coreCompanyNewsState = "loading",
  coreCompanySheetOpen = false,
  onOpenCoreCompanySheet,
  onCloseCoreCompanySheet,
  onOpenCase,
  onOpenOfficialA4,
  onRefresh,
}: MobileMarketAlertsViewProps) {
  const en = lang === "en";
  const freshDays = Math.round(COMPANY_NEWS_MAX_AGE_HOURS / 24);
  const [allMacro, setAllMacro] = useState(false);
  const entries = useMemo(() => filterMarketMacroEntries(macro.items, filter), [macro.items, filter]);
  const urgent = macro.urgent;
  const macroLoading = macro.pending && macro.items.length === 0;
  const shownEntries = allMacro ? entries.slice(0, 80) : entries.slice(0, 8);

  return (
    <div data-mobile-alerts-tab data-mobile-alert-view>
      {/* ── 급보 ── */}
      {urgent.length > 0 ? (
        <section data-mobile-alert-urgent className="border-b" style={{ borderColor: MT.line, background: "rgba(239,68,68,0.06)" }}>
          <SectionHead title={en ? "Urgent · market moving" : "급보 · 지금 시장을 움직이는 소식"} right={`${urgent.length}`} />
          <ul>
            {urgent.slice(0, 4).map((entry) => (
              <MacroRow key={entry.item.id} entry={entry} en={en} />
            ))}
          </ul>
        </section>
      ) : null}

      {/* ── 거시 뉴스 ── */}
      <section data-mobile-alert-macro-section>
        <SectionHead title={en ? "Macro news" : "거시 뉴스"} right={macro.fetchedAt ? alertStamp(macro.fetchedAt) : undefined}>
          <button
            type="button"
            onClick={onRefresh}
            data-mobile-alert-refresh
            className={`ml-1 flex min-h-[44px] shrink-0 items-center rounded-[2px] border px-2 font-mono text-micro font-semibold ${PRESS}`}
            style={{ borderColor: MT.line, color: MT.text2 }}
          >
            {en ? "Refresh" : "새로고침"}
          </button>
        </SectionHead>
        <div
          className="flex gap-1.5 overflow-x-auto px-3 pb-1.5 [scrollbar-width:none]"
          role="group"
          aria-label={en ? "Macro categories" : "거시 뉴스 갈래"}
        >
          {MARKET_MACRO_FILTERS.map((id) => {
            const on = filter === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => onFilterChange(id)}
                data-mobile-alert-filter={id}
                className={`flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-[2px] border px-2 font-mono text-micro font-semibold ${PRESS}`}
                style={{
                  borderColor: on ? "rgba(245,158,11,0.7)" : MT.line,
                  background: on ? MT.amberWash : MT.panel,
                  color: on ? MT.amber : MT.text3,
                }}
              >
                {marketMacroFilterLabel(id, lang)}
              </button>
            );
          })}
        </div>
        {macroLoading ? (
          <p className="px-3 py-3 font-mono text-micro leading-snug" style={{ color: MT.muted }} data-mobile-alert-macro-loading>
            {en ? "Collecting macro news…" : "거시 뉴스를 모으는 중…"}
          </p>
        ) : entries.length === 0 ? (
          <p className="px-3 py-3 font-mono text-micro leading-snug" style={{ color: MT.muted }} data-mobile-alert-macro-empty>
            {en
              ? "No verified macro news in the last 72 hours for this category."
              : "이 갈래에서 최근 72시간 확인된 거시 뉴스가 없습니다."}
          </p>
        ) : (
          <>
            <ul data-mobile-alert-macro-list>
              {shownEntries.map((entry) => (
                <MacroRow key={entry.item.id} entry={entry} en={en} />
              ))}
            </ul>
            {entries.length > 8 ? (
              <button
                type="button"
                onClick={() => setAllMacro((v) => !v)}
                aria-expanded={allMacro}
                data-mobile-alert-macro-more
                className={`flex min-h-[44px] w-full items-center justify-center font-mono text-micro font-semibold ${PRESS}`}
                style={{ color: MT.amber }}
              >
                {allMacro
                  ? en
                    ? "Show less ▴"
                    : "접기 ▴"
                  : en
                    ? `Show all ${entries.length} ▾`
                    : `${entries.length}건 모두 보기 ▾`}
              </button>
            ) : null}
          </>
        )}
      </section>

      {/* ── 지정학 급보 — 시장·자산에 바로 꽂히는 것만 ── */}
      <section className="mt-2 border-t" style={{ borderColor: MT.line }} data-mobile-alert-geo-section>
        <SectionHead
          title={en ? "Geopolitics · market impact" : "지정학 급보 · 시장 영향"}
          right={`${geopolitics.length}`}
        />
        {geopolitics.length === 0 ? (
          <p className="px-3 py-3 font-mono text-micro leading-snug" style={{ color: MT.muted }} data-mobile-alert-geo-empty>
            {en
              ? "No geopolitical flash meeting the trader-impact filter right now."
              : "지금 시장 영향이 확인된 지정학 급보가 없습니다."}
          </p>
        ) : (
          <ul data-mobile-alert-geo-list>
            {geopolitics.map((row) => (
              <li key={row.id} data-mobile-alert-geo={row.id}>
                <button
                  type="button"
                  onClick={() => onOpenCase?.(row.id)}
                  aria-label={en ? `Open case: ${row.title}` : `사건 파일 열기: ${row.title}`}
                  className={`block min-h-[44px] w-full px-3 py-3 text-left ${PRESS}`}
                >
                  <span className="block line-clamp-2 text-body font-semibold leading-snug" style={{ color: MT.text }}>
                    {row.title}
                  </span>
                  <span className="mt-2 flex items-center gap-1.5">
                    <span
                      className="shrink-0 rounded-[2px] border px-1 py-0.5 font-mono text-micro font-bold leading-none"
                      style={{ borderColor: "rgba(239,68,68,0.55)", background: MT.downWash, color: MT.down }}
                      data-mobile-alert-geo-kind={row.kinds[0]}
                    >
                      {en ? row.kindLabelEn : row.kindLabelKo}
                    </span>
                    <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
                      ·
                    </span>
                    <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: MT.muted }}>
                      {alertStamp(Number.isFinite(row.at) ? new Date(row.at).toISOString() : null)}
                    </span>
                    <CtaTag label={en ? "View" : "보기"} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="px-3 py-1.5 text-micro leading-snug" style={{ color: MT.muted }}>
          {en
            ? "Only executed, market-moving events: strait closures, supply force majeure, sanctions in force, NATO 4/5, nuclear or ICBM. Local skirmishes and rumours are left out."
            : "해협 봉쇄·우회, 에너지·공급 불가항력, 발효된 제재·수출통제, NATO 4·5조, 핵·ICBM처럼 실제로 실행된 것만 싣습니다. 단순 국지 교전과 루머는 뺍니다."}
        </p>
      </section>

      {/* ── 기업 뉴스 ── */}
      <section className="mt-2 border-t" style={{ borderColor: MT.line }} data-mobile-alert-company-section>
        <SectionHead title={en ? "Company news" : "기업 뉴스"} right={companyNewsNote || undefined} />
        {companyNewsState === "loading" ? (
          <p className="px-3 py-3 font-mono text-micro leading-snug" style={{ color: MT.muted }} data-mobile-alert-company-loading>
            {en ? "Loading verified company news…" : "확인 매체 기업 뉴스를 불러오는 중…"}
          </p>
        ) : companyNewsState === "failed" ? (
          <p className="px-3 py-3 font-mono text-micro leading-snug" style={{ color: MT.muted }} data-mobile-alert-company-failed>
            {en
              ? "Could not load company news — unconfirmed. No headlines are filled in."
              : "기업 뉴스를 불러오지 못했습니다 — 미확인. 제목을 지어내지 않습니다."}
          </p>
        ) : companyNews.length === 0 ? (
          <p className="px-3 py-3 font-mono text-micro leading-snug" style={{ color: MT.muted }} data-mobile-alert-company-empty>
            {en
              ? `No verified company news in the last ${freshDays} days — unconfirmed.`
              : `최근 ${freshDays}일 새 확인 매체 기업 뉴스가 없습니다 — 미확인.`}
          </p>
        ) : (
          <ul data-mobile-alert-company-list>
            {companyNews.map((item) => (
              <li key={`${item.ticker}:${item.id}`}>
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`block min-h-[44px] px-3 py-3 ${PRESS}`}
                  data-mobile-alert-company-item={item.ticker}
                >
                  <span className="block line-clamp-2 text-body font-semibold leading-snug" style={{ color: MT.text }}>
                    {item.title}
                  </span>
                  <span className="mt-2 flex items-center gap-1.5">
                    <span
                      className="shrink-0 rounded-[2px] border px-1 py-0.5 font-mono text-micro font-bold leading-none"
                      style={{ borderColor: "rgba(56,189,248,0.55)", background: MT.infoWash, color: MT.info }}
                    >
                      {item.ticker}
                    </span>
                    <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
                      ·
                    </span>
                    <span className="min-w-0 truncate font-mono text-micro" style={{ color: MT.text3 }}>
                      {item.source}
                      {typeof item.tier === "number" ? ` T${item.tier}` : ""}
                    </span>
                    <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
                      ·
                    </span>
                    <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: MT.muted }}>
                      {alertDay(item.publishedAt)}
                    </span>
                    <CtaTag label={en ? "Source ↗" : "원문 ↗"} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className="px-3 py-1.5 text-micro leading-snug" style={{ color: MT.muted }}>
          {en
            ? "Verified outlets only; rumour and advice wording filtered out. Not investment advice."
            : "확인 매체 보도만 싣고 루머·매매 의견 문구는 거릅니다. 투자 권유가 아닙니다."}
        </p>
      </section>

      {/* ── 기업 · 핵심 23개사 — 방산·반도체·에너지·해운 상장사 최신 기업보도(무료 `/api/company-news/core` 재사용) ── */}
      <section className="mt-2 border-t" style={{ borderColor: MT.line }} data-mobile-alert-core-section>
        <SectionHead
          title={en ? "Companies · core 23" : "기업 · 핵심 23개사"}
          right={coreCompanyNewsState === "ready" ? `${coreCompanyNews.length}${en ? "" : "건"}` : undefined}
        />
        {coreCompanyNewsState === "loading" || coreCompanyNewsState === "idle" ? (
          <p
            className="px-3 py-3 font-mono text-micro leading-snug"
            style={{ color: MT.muted }}
            data-mobile-alert-core-loading
          >
            {en ? "Loading core-sector company news…" : "핵심 23개사 기업보도를 불러오는 중…"}
          </p>
        ) : coreCompanyNewsState === "failed" ? (
          <p
            className="px-3 py-3 font-mono text-micro leading-snug"
            style={{ color: MT.muted }}
            data-mobile-alert-core-failed
          >
            {en
              ? "Could not load core-sector company news — unconfirmed. No headlines are filled in."
              : "핵심 23개사 기업보도를 불러오지 못했습니다 — 미확인. 제목을 지어내지 않습니다."}
          </p>
        ) : coreCompanyNews.length === 0 ? (
          <p
            className="px-3 py-3 font-mono text-micro leading-snug"
            style={{ color: MT.muted }}
            data-mobile-alert-core-empty
          >
            {en
              ? "No confirmed core-sector company news right now — unconfirmed."
              : "지금은 확인된 핵심 23개사 기업보도가 없습니다 — 미확인."}
          </p>
        ) : (
          <>
            <ul data-mobile-alert-core-list>
              {coreCompanyNews.slice(0, MOBILE_CORE_COMPANY_NEWS_LIMIT).map((item) => (
                <li key={item.id}>
                  <CoreCompanyNewsCard item={item} en={en} lang={lang} />
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onOpenCoreCompanySheet}
              data-mobile-alert-core-more
              className={`flex min-h-[44px] w-full items-center justify-center font-mono text-micro font-semibold ${PRESS}`}
              style={{ color: MT.amber }}
            >
              {en ? `All company news (${coreCompanyNews.length}) →` : `기업 전체 보기 (${coreCompanyNews.length}) →`}
            </button>
          </>
        )}
        <p className="px-3 py-1.5 text-micro leading-snug" style={{ color: MT.muted }}>
          {en
            ? "Core 23 listed companies (defense · semiconductors · energy · shipping) — free RSS only. Not investment advice."
            : "방산·반도체·에너지·해운 핵심 23개사 상장사 보도 — 무료 RSS만 씁니다. 투자 권유가 아닙니다."}
        </p>
      </section>

      {/* ── 중요 1차 원문 ── */}
      <section className="mt-2 border-t" style={{ borderColor: MT.line }} data-mobile-alert-primary-section>
        <SectionHead title={en ? "Primary records" : "중요 1차 원문"} right={en ? "SEC · Federal Register · official" : "SEC · 연방관보 · 공식 원문"} />

        {filingAlerts.length > 0 ? (
          <ul data-mobile-alert-filings>
            {filingAlerts.map((row) => (
              <li key={`${row.ticker}:${row.id}`}>
                <a
                  href={row.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`block min-h-[44px] px-3 py-3 ${PRESS}`}
                  data-mobile-alert-filing={row.ticker}
                  data-mobile-alert-filing-category={row.category}
                >
                  <span className="block line-clamp-2 text-caption font-semibold leading-snug" style={{ color: MT.text }}>
                    {row.title}
                  </span>
                  <span className="mt-2 flex items-center gap-1.5">
                    <span
                      className="shrink-0 rounded-[2px] border px-1 py-0.5 font-mono text-micro font-bold leading-none"
                      style={{
                        borderColor:
                          row.category === "material"
                            ? "rgba(245,158,11,0.6)"
                            : row.category === "insider"
                              ? "rgba(148,163,184,0.5)"
                              : "rgba(56,189,248,0.55)",
                        color: row.category === "material" ? MT.amber : row.category === "insider" ? MT.text3 : MT.info,
                      }}
                    >
                      {en ? row.kindLabelEn : row.kindLabelKo}
                    </span>
                    <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
                      ·
                    </span>
                    <span className="shrink-0 font-mono text-micro font-bold" style={{ color: MT.text }}>
                      {row.ticker}
                    </span>
                    <span className="min-w-0 truncate font-mono text-micro" style={{ color: MT.text3 }}>
                      {row.companyName ?? ""}
                    </span>
                    <span aria-hidden className="shrink-0 font-mono text-micro" style={DOT_STYLE}>
                      ·
                    </span>
                    <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: MT.muted }}>
                      {alertDay(row.date)}
                    </span>
                    <CtaTag label={en ? "Source ↗" : "원문 ↗"} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 pb-1 font-mono text-micro leading-snug" style={{ color: MT.muted }} data-mobile-alert-filings-empty>
            {en
              ? "No recent 8-K, Form 4 or Federal Register document for the pinned or top-moving tickers — unconfirmed."
              : "핀 고정·급변 티커의 최근 8-K · Form 4 · 연방관보 문서가 없습니다 — 미확인."}
          </p>
        )}

        <MobileOfficialRecordsList en={en} records={officialRecords} onOpenOfficialA4={onOpenOfficialA4} />

        <p className="px-3 py-2 text-micro leading-relaxed" style={{ color: MT.muted }}>
          {en
            ? "Primary records open from the original filing. Values are not filled in when missing. Not investment advice."
            : "1차 원문은 발행처 문서로만 엽니다. 값이 없으면 지어내지 않습니다. 투자 권유·매매 의견이 아닙니다."}
        </p>
      </section>

      {coreCompanySheetOpen ? (
        <CoreCompanyNewsSheet
          items={coreCompanyNews}
          en={en}
          lang={lang}
          onClose={onCloseCoreCompanySheet}
        />
      ) : null}
    </div>
  );
}

type CompanyNewsPayload = {
  ok?: boolean;
  ticker?: string;
  companyName?: string | null;
  items?: CompanyNewsItem[];
};

/**
 * 붙이는 쪽 — 자료를 받아 순수 화면에 넘긴다.
 * 거시 뉴스는 `marketMacroStore`가 폴링을 맡고, 기업 뉴스·SEC 공시는 후보 티커가 바뀔 때만 부른다.
 */
export function MobileMarketAlertsTab({
  lang,
  items = [],
  onOpenCase,
}: {
  lang: LabelLanguage;
  /** 사건 목록 — 시장에 바로 꽂히는 지정학 급보를 고른다 */
  items?: readonly StackItem[];
  onOpenCase?: (id: string) => void;
}) {
  const en = lang === "en";
  const macro = useMarketMacroFeed(lang);
  const { pins } = useTraderWatchlist();
  const [filter, setFilter] = useState<MarketMacroFilter>("all");
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [companyState, setCompanyState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [companyNews, setCompanyNews] = useState<CompanyNewsFeedItem[]>([]);
  const [companyNote, setCompanyNote] = useState("");
  const [secPayloads, setSecPayloads] = useState<{ ticker: string; payload: SecFinancialsResponse | null }[]>([]);
  const [a4Open, setA4Open] = useState<number | null>(null);

  const records = useOfficialRecords(true);
  const officialTop = useMemo(() => mobileOfficialRecordsOrder(records).slice(0, 4), [records]);

  /** 핵심 23개사 최신 기업보도 — 무료 `/api/company-news/core` 재사용(추가 유료 API 0원) */
  const [coreNews, setCoreNews] = useState<CoreCompanyNewsItem[]>([]);
  const [coreNewsState, setCoreNewsState] = useState<"loading" | "ready" | "failed">("loading");
  const [coreSheetOpen, setCoreSheetOpen] = useState(false);

  /**
   * 폴링으로 새 거시 뉴스가 와도 읽던 위치가 튀거나 탭 직전 리스트가 바뀌어 헛탭하지 않게 —
   * 스크롤을 내려 읽는 동안에는 화면 목록을 그대로 두고 「새 알림 도착」으로 보류한다(2026-12-21 감사).
   */
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [shownMacro, setShownMacro] = useState<MarketMacroFeedSnapshot>(macro);
  const [pendingMacro, setPendingMacro] = useState<MarketMacroFeedSnapshot | null>(null);
  useEffect(() => {
    if (shownMacro === macro) return undefined;
    const scroller = (rootRef.current?.closest("[data-mobile-alerts-tab]") ?? null) as HTMLElement | null;
    const scrolled = (scroller?.scrollTop ?? 0) > 24;
    if (scrolled) {
      setPendingMacro(macro);
      return undefined;
    }
    // 탭 중 리스트가 바뀌지 않게 잠깐 기다렸다 적용
    const timer = window.setTimeout(() => setShownMacro(macro), 350);
    return () => window.clearTimeout(timer);
  }, [macro, shownMacro]);
  useEffect(() => {
    const scroller = (rootRef.current?.closest("[data-mobile-alerts-tab]") ?? null) as HTMLElement | null;
    if (!scroller) return undefined;
    const onScroll = () => {
      if (scroller.scrollTop <= 4) {
        setPendingMacro((pending) => {
          if (pending) setShownMacro(pending);
          return null;
        });
      }
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);
  const applyPendingMacro = useCallback(() => {
    setPendingMacro((pending) => {
      if (pending) setShownMacro(pending);
      return null;
    });
  }, []);

  useEffect(() => {
    let alive = true;
    void loadStockTickers()
      .then((snapshot) => {
        if (alive) setTickers(snapshot.tickers);
      })
      .catch(() => {
        /* 시세를 못 받아도 워치리스트 티커로 기업 뉴스는 모은다 */
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  // 핵심 23개사 기업보도 — 무료 RSS 묶음(`/api/company-news/core`, 서버 30분 캐시)을 그대로 쓴다.
  // 실패하면 0건으로 채우지 않고 「미확인」 상태로 둔다.
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setCoreNewsState((prev) => (prev === "ready" ? prev : "loading"));
    fetch("/api/company-news/core", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`http_${res.status}`);
        return (await res.json()) as Partial<CoreCompanyNewsPayload>;
      })
      .then((data) => {
        if (!alive) return;
        if (!data || data.ok === false || !Array.isArray(data.items)) {
          setCoreNewsState("failed");
          setCoreNews([]);
          return;
        }
        setCoreNews(data.items);
        setCoreNewsState("ready");
      })
      .catch((error: unknown) => {
        if (!alive) return;
        if (error instanceof Error && error.name === "AbortError") return;
        setCoreNewsState("failed");
        setCoreNews([]);
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [refreshKey]);

  const candidates = useMemo(() => candidateAlertTickers(pins, tickers, 3), [pins, tickers]);
  const candidateKey = candidates.join(",");

  useEffect(() => {
    if (candidates.length === 0) {
      setCompanyState("idle");
      setCompanyNews([]);
      setCompanyNote("");
      setSecPayloads([]);
      return undefined;
    }
    let alive = true;
    setCompanyState("loading");
    const nameOf = (symbol: string) => {
      const item = tickers.find((t) => t.symbol === symbol);
      return item?.label || tickerDisplayName(symbol, "en");
    };
    void Promise.all(
      candidates.map(async (symbol) => {
        try {
          const params = new URLSearchParams({ ticker: symbol, name: nameOf(symbol) });
          const res = await fetch(`/api/company-news?${params.toString()}`, { cache: "no-store" });
          if (!res.ok) return { ticker: symbol, companyName: null, items: [] as CompanyNewsItem[], ok: false };
          const json = (await res.json()) as CompanyNewsPayload;
          return {
            ticker: symbol,
            companyName: json.companyName ?? null,
            items: Array.isArray(json.items) ? json.items : [],
            ok: json.ok !== false,
          };
        } catch {
          return { ticker: symbol, companyName: null, items: [] as CompanyNewsItem[], ok: false };
        }
      }),
    ).then((results) => {
      if (!alive) return;
      const anyOk = results.some((r) => r.ok);
      setCompanyState(anyOk ? "ready" : "failed");
      // 7일보다 오래된 기사는 지금 알림으로 싣지 않는다 — 걸러낸 뒤 최신 8건만 (2026-12-22 감사)
      setCompanyNews(filterFreshCompanyNews(mergeCompanyNews(results, 24), Date.now()).slice(0, 8));
      setCompanyNote(candidates.join(" · "));
    });
    void Promise.all(
      candidates.map(async (symbol) => {
        try {
          const res = await fetch(`/api/sec-financials?ticker=${encodeURIComponent(symbol)}`, { cache: "no-store" });
          if (!res.ok) return { ticker: symbol, payload: null };
          const json = (await res.json()) as SecFinancialsResponse;
          return { ticker: symbol, payload: json };
        } catch {
          return { ticker: symbol, payload: null };
        }
      }),
    ).then((results) => {
      if (alive) setSecPayloads(results);
    });
    return () => {
      alive = false;
    };
    // candidateKey가 바뀔 때만 다시 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateKey, refreshKey]);

  const filingAlerts = useMemo(() => collectSecFilingAlerts(secPayloads, 8), [secPayloads]);
  const geopolitics = useMemo(() => selectMarketMovingGeopolitics(items, 5), [items]);

  const onRefresh = useCallback(() => {
    void ensureMarketMacroFeed(lang, { force: true });
    setRefreshKey((k) => k + 1);
  }, [lang]);

  return (
    <div ref={rootRef} data-mobile-alert-root>
      {pendingMacro ? (
        <button
          type="button"
          onClick={applyPendingMacro}
          data-mobile-alert-pending
          className="sticky top-0 z-10 flex min-h-[44px] w-full items-center justify-center gap-1 border-b font-mono text-micro font-bold active:opacity-80 motion-reduce:transition-none"
          style={{ borderColor: "rgba(245,158,11,0.6)", background: "rgba(245,158,11,0.18)", color: MT.amber }}
        >
          {en ? "New alerts arrived · tap to show ↑" : "새 알림 도착 · 눌러서 보기 ↑"}
        </button>
      ) : null}
      <MobileMarketAlertsView
        lang={lang}
        macro={shownMacro}
        filter={filter}
        onFilterChange={setFilter}
        companyNews={companyNews}
        companyNewsState={companyState}
        companyNewsNote={companyNote || (en ? "pinned · top movers" : "핀 고정 · 급변 종목")}
        filingAlerts={filingAlerts}
        officialRecords={officialTop}
        geopolitics={geopolitics}
        coreCompanyNews={coreNews}
        coreCompanyNewsState={coreNewsState}
        coreCompanySheetOpen={coreSheetOpen}
        onOpenCoreCompanySheet={() => setCoreSheetOpen(true)}
        onCloseCoreCompanySheet={() => setCoreSheetOpen(false)}
        onOpenCase={onOpenCase}
        onOpenOfficialA4={(index) => setA4Open(index)}
        onRefresh={onRefresh}
      />
      {a4Open != null && officialTop.length > 0 ? (
        <OfficialRecordA4Modal en={en} records={officialTop} initialIndex={a4Open} onClose={() => setA4Open(null)} />
      ) : null}
    </div>
  );
}

export default MobileMarketAlertsTab;
