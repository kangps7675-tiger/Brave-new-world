"use client";

import { useEffect, useState } from "react";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { StockWindowCluesView } from "@/components/globe/markets/StockWindowClues";
import { isCoreCompanyTicker } from "@/lib/companyNewsCore";
import { loadStockTickers } from "@/lib/stockTickersClient";
import {
  equityMoveBadgeLabel,
  equityMoveHorizonLabel,
  equityMoveLongTermUnconfirmed,
  equityMoveTriggerLabel,
  evaluateEquityMove,
  equityMoveReadingOf,
  formatEquityMovePercent,
  type EquityMoveReading,
  type EquityMoveVerdict,
} from "@/lib/markets/equityMoveFilter";
import { useDialog } from "@/hooks/useDialog";
import { useOfficialRecordsState } from "@/hooks/useOfficialRecords";
import { useSecDscaLive, type DscaFeedState } from "@/components/globe/hooks/useSecDscaLive";
import { DefenseAwardsLinks } from "@/components/globe/markets/DefenseAwardsLinks";
import type { DefenseFeedStatus } from "@/lib/defenseCompanyLinks";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { OfficialRecord } from "@/lib/officialRecords";
import { secItemLabel } from "@/lib/secFilings";
import { zc } from "@/lib/uiStack";
import { loadPerfPrefs } from "@/lib/ultraLiteMode";
import {
  SEC_FINANCIAL_BALANCE_METRICS,
  SEC_FINANCIAL_INCOME_METRICS,
  SEC_FINANCIAL_METRIC_IDS,
  SEC_FINANCIAL_METRIC_LABELS,
  SEC_FINANCIAL_SUMMARY_METRICS,
  isSecFinancialsEligibleTicker,
  type SecFinancialFiling,
  type SecFinancialFilingCategory,
  type SecFinancialMetricId,
  type SecFinancialPeriod,
  type SecFinancialsResponse,
  type SecFinancialSummaryMetric,
} from "@/lib/secFinancials";
import type { CompanyNewsItem } from "@/lib/companyNews";
import {
  loadStockFinancialsClient,
  peekStockFinancialsClientCache,
} from "@/lib/stockFinancialsClient";

/**
 * 「SEC EDGAR 공식 재무 요약」 — 미국 상장 개별주 자산 카드 안에 붙는 1차 공시 수치 판.
 *
 * 기본 화면(5초 스캔): PRIMARY RECORD · SEC EDGAR 배지, 「최근 24~72h 동시간대 확인된 단서」
 * (같은 창의 8-K(6-K)·Form 4 공시, Federal Register·DoD 계약 등 1등급 공식 원문, 확인 매체 보도 —
 * 「상승 이유」 같은 인과 단정 없이 같은 시간대 자료만 나란히), 최신 기준 기간, 핵심 5개 지표
 * (매출·영업이익·순이익·현금성자산·총부채)와 전년 동기 대비 증감, 최근 10-K/10-Q 원문 열기 버튼.
 * 「재무제표 더보기」를 누르면 최근 4개 분기(10-Q·6-K에 분기로 태깅된 기간만)와 최근 3개년
 * (10-K·20-F) 손익계산서·재무상태표 비교표와 함께 「중요 문서 · OSINT 공시 메뉴」 탭
 * (정기 보고서 / 중대 사건 8-K / 내부자 Form 4 / 정책·규제 연방관보)이 펼쳐지고,
 * 판 하단에는 확인 매체만 추린 「기업 뉴스」가 붙는다.
 *
 * 값은 SEC EDGAR XBRL 공식 태그에서 읽은 것만 적는다. 없는 항목은 「—」(미확인)로 두고
 * 추정·보간하지 않는다. 이 판은 1차 공시 데이터 원문 대조용이며 투자 권유·매매 의견이 아니다.
 */

const CURRENCY_PREFIX: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  TWD: "NT$",
  KRW: "₩",
  CNY: "CN¥",
  HKD: "HK$",
  CAD: "C$",
  AUD: "A$",
  CHF: "CHF ",
  SGD: "S$",
  INR: "₹",
  BRL: "R$",
};

const FORBIDDEN_ADVICE_WORDING =
  /(매수|매도|추천|수혜|유망|저평가|고평가|목표가|투자의견|\bbuy\b|\bsell\b|\brecommend(?:ation|ed)?\b|\bundervalued\b|\btarget price\b)/i;

/** 이 판의 문구에 매매 의견 뉘앙스가 섞이지 않았는지 테스트가 그대로 쓴다 */
export function containsAdviceWording(text: string): boolean {
  return FORBIDDEN_ADVICE_WORDING.test(text);
}

export function formatSecFinancialAmount(value: number | null | undefined, currency: string | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  const prefix = currency ? CURRENCY_PREFIX[currency] ?? `${currency} ` : "";
  // 부동소수점 .845 같은 경계값이 내림되지 않게 단위별로 반올림한다
  const scaled = (unit: number, digits: number) =>
    (Math.round((abs / unit) * 10 ** digits) / 10 ** digits).toFixed(digits);
  let body: string;
  if (abs >= 1e12) body = `${scaled(1e12, 2)}T`;
  else if (abs >= 1e9) body = `${scaled(1e9, 2)}B`;
  else if (abs >= 1e6) body = `${scaled(1e6, 1)}M`;
  else if (abs >= 1e3) body = `${Math.round(abs / 1e3)}K`;
  else body = `${Math.round(abs)}`;
  return `${sign}${prefix}${body}`;
}

/** 표 셀 title에 넣는 정확한 원값 — "$20.71B"가 실제로는 20,711,000,000 USD 임을 밝힌다 */
export function formatSecFinancialExact(
  value: number | null | undefined,
  currency: string | null | undefined,
): string {
  if (value == null || !Number.isFinite(value)) return "";
  const sign = value < 0 ? "−" : "";
  const digits = Math.round(Math.abs(value)).toLocaleString("en-US");
  return `${sign}${digits}${currency ? ` ${currency}` : ""}`;
}

export function formatSecChangePercent(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return "—";
  const abs = Math.abs(pct);
  const num = abs >= 100 ? abs.toFixed(0) : abs.toFixed(1);
  if (pct > 0) return `+${num}%`;
  if (pct < 0) return `−${num}%`;
  return `${num}%`;
}

function changeToneClass(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct) || pct === 0) return "text-cv-termMuted";
  return pct > 0 ? "text-cv-up" : "text-cv-down";
}

function standardLabel(standard: SecFinancialsResponse["standard"], en: boolean): string {
  if (standard === "ifrs") return "IFRS (20-F)";
  if (standard === "mixed") return en ? "US-GAAP + IFRS" : "US-GAAP + IFRS";
  if (standard === "us-gaap") return "US-GAAP";
  return "—";
}

/** 이 값이 어느 XBRL 태그에서 왔는지 (title·각주용) */
function conceptOf(payload: SecFinancialsResponse, metric: SecFinancialMetricId): string | null {
  return payload.concepts?.[metric] ?? null;
}

/**
 * 지정학·안보 공시 요약 — 기본(접힘) 화면 맨 위에 먼저 보이는 것만 추린다.
 *  - 미 연방관보 BIS 수출통제 문서
 *  - 미 국방부 DSCA/해외무기판매(Arms Sales) 공고
 *  - 최근 중대 사건 8-K 공시(핵심 항목 배지)
 * 없는 데이터는 지어내지 않는다.
 */
export type SecGeoDisclosureDigest = {
  bis: NonNullable<SecFinancialsResponse["policyDocs"]>;
  dsca: NonNullable<SecFinancialsResponse["policyDocs"]>;
  eightK: NonNullable<SecFinancialsResponse["filings"]>;
};

const DSCA_DOC_RE = /arms sales?|foreign military sale|defense security cooperation|dsca|무기\s?수출|해외\s?무기/i;

export function secGeoDisclosureDigest(data: SecFinancialsResponse | null | undefined): SecGeoDisclosureDigest {
  if (!data) return { bis: [], dsca: [], eightK: [] };
  const policy = data.policyDocs ?? [];
  const bis = policy.filter((doc) => doc.bisExportControl);
  const bisIds = new Set(bis.map((doc) => doc.id));
  const dsca = policy.filter(
    (doc) =>
      !bisIds.has(doc.id) &&
      (DSCA_DOC_RE.test(`${doc.title} ${doc.summary ?? ""}`) || /defense department/i.test(doc.agency ?? "")),
  );
  const eightK = [...(data.filings ?? [])]
    .filter((filing) => filing.category === "material")
    .sort((a, b) => (b.filingDate ?? "").localeCompare(a.filingDate ?? ""))
    .slice(0, 2);
  return { bis, dsca, eightK };
}

export type SecFinancialsViewState = "loading" | "failed" | "ready";

function moveToneClass(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct) || pct === 0) return "text-cv-termMuted";
  return pct > 0 ? "text-cv-up" : "text-cv-down";
}

/**
 * 「주목 변동」 배지 — 핵심 기업 주식(23개사)이 일간 |1d| ≥ 4.0% 또는
 * 장기 추세(|1m| ≥ 15% · |3m| ≥ 25%)를 넘었을 때만 붙는다.
 * 임계치 미만이면 등락 배지를 그리지 않는다(조용히 숨김 — 전체 목록은 [기업] 탭 「전체 보기」).
 */
export function EquityMoveBadgeRow({
  verdict,
  reading,
  lang,
}: {
  verdict: EquityMoveVerdict;
  reading: EquityMoveReading;
  lang: LabelLanguage;
}) {
  if (!verdict.major) return null;
  const cells: Array<{ horizon: "1d" | "1m" | "3m"; value: number | null }> = [
    { horizon: "1d", value: reading.dayPercent },
    { horizon: "1m", value: reading.monthPercent },
    { horizon: "3m", value: reading.quarterPercent },
  ];
  return (
    <div
      data-equity-move-banner
      data-equity-move-banner-major="1"
      className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-cv-termLine/70 bg-cv-termPanel px-2.5 py-1 font-mono text-micro"
    >
      <span
        data-equity-move-banner-badge
        className="shrink-0 rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-1.5 py-0.5 font-bold uppercase leading-none tracking-[0.06em] text-cv-amberText"
      >
        {equityMoveBadgeLabel(lang)}
      </span>
      {verdict.triggers.map((horizon) => (
        <span
          key={horizon}
          data-equity-move-banner-trigger={horizon}
          className="shrink-0 border border-cv-termLine px-1 leading-none text-cv-text2"
        >
          {equityMoveTriggerLabel(horizon, lang)}
        </span>
      ))}
      <span className="flex flex-wrap items-baseline gap-x-2">
        {cells.map(({ horizon, value }) => (
          <span key={horizon} className="inline-flex items-baseline gap-1">
            <span className="text-cv-termMuted">{equityMoveHorizonLabel(horizon, lang)}</span>
            {value == null ? (
              <span data-equity-move-banner-unconfirmed={horizon} className="text-cv-termMuted">
                {equityMoveLongTermUnconfirmed(lang)}
              </span>
            ) : (
              <span data-equity-move-banner-value={horizon} className={`font-bold tabular-nums ${moveToneClass(value)}`}>
                {formatEquityMovePercent(value)}
              </span>
            )}
          </span>
        ))}
      </span>
    </div>
  );
}

export function SecFinancialsPanelView({
  ticker,
  lang,
  state,
  payload,
  expanded = false,
  onToggle,
  initialFilingTab = "periodic",
  clueOfficialRecords = [],
  clueNews = [],
  clueNewsStatus = "ready",
  clueNow,
  clueUltraLite = false,
  defenseOfficialStatus,
  defenseDscaState,
  equityMove,
}: {
  ticker: string;
  lang: LabelLanguage;
  state: SecFinancialsViewState;
  payload?: SecFinancialsResponse | null;
  expanded?: boolean;
  onToggle?: () => void;
  initialFilingTab?: SecFilingTabId;
  /** 「동시간대 확인된 단서」에 함께 쓰는 1등급 공식 원문(DoD 계약·OFAC 등) */
  clueOfficialRecords?: readonly OfficialRecord[];
  /** 「동시간대 확인된 단서」에 함께 쓰는 확인 매체 기사 (/api/company-news) */
  clueNews?: readonly CompanyNewsItem[];
  clueNewsStatus?: CompanyNewsViewStatus;
  /** 창 기간(epoch ms). 없으면 응답의 fetchedAt을 기준으로 삼는다(테스트 결정론) */
  clueNow?: number;
  /** 경량(Ultra-Lite) 모드 — 이미 받은 SEC 공시만 쓰고 추가 조회분은 표시하지 않는다 */
  clueUltraLite?: boolean;
  /** 종목 → 국방부 계약·DSCA 연결 요약에 쓰는 공식 원문 피드 상태 */
  defenseOfficialStatus?: DefenseFeedStatus;
  /** 종목 → 국방부 계약·DSCA 연결 요약에 쓰는 DSCA 무기판매 피드 상태 */
  defenseDscaState?: DscaFeedState;
  /** 핵심 기업 주식(23개사) 등락 읽기 — 주목 변동(임계치 이상)일 때만 배지가 붙는다 */
  equityMove?: EquityMoveReading | null;
}) {
  const en = lang === "en";
  const data = payload && payload.ok ? payload : null;
  const supported = data?.supported === true && data.summary != null;
  const effectiveState: SecFinancialsViewState =
    state === "ready" && !data ? "failed" : state;
  const summary = supported ? data!.summary! : null;
  const currency = data?.currency ?? null;
  const geoDigest = secGeoDisclosureDigest(data);
  const fetchedMs = data?.fetchedAt ? Date.parse(data.fetchedAt) : NaN;
  const clueNowMs = clueNow ?? (Number.isFinite(fetchedMs) ? fetchedMs : Date.now());
  const equityVerdict = equityMove ? evaluateEquityMove(ticker, equityMove) : null;

  return (
    <section
      data-sec-financials
      data-sec-financials-ticker={ticker}
      data-sec-financials-state={effectiveState}
      data-sec-financials-equity-move={equityVerdict ? (equityVerdict.major ? "major" : "minor") : undefined}
      aria-label={en ? `${ticker} SEC EDGAR official financial summary` : `${ticker} SEC EDGAR 공식 재무 요약`}
      className="overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel/70"
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-cv-termLine/70 bg-cv-termPanel px-2.5 py-1.5">
        <span
          data-sec-financials-badge
          className="inline-flex shrink-0 items-center gap-1 rounded-none border-2 border-double px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none tracking-[0.08em]"
          style={{ borderColor: "#f59e0b", color: "#f59e0b" }}
        >
          <span aria-hidden className="inline-block h-1.5 w-1.5 shrink-0" style={{ background: "#f59e0b" }} />
          PRIMARY RECORD · SEC EDGAR
        </span>
        <span className={`min-w-0 truncate ${DESK_LABEL}`}>
          {en ? "SEC EDGAR official financial summary" : "SEC EDGAR 공식 재무 요약"}
        </span>
      </header>

      {equityVerdict && equityMove ? (
        <EquityMoveBadgeRow verdict={equityVerdict} reading={equityMove} lang={lang} />
      ) : null}

      {effectiveState === "loading" ? (
        <p
          data-sec-financials-loading
          className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {en ? "Loading SEC EDGAR filings…" : "SEC EDGAR 공시를 불러오는 중…"}
        </p>
      ) : effectiveState === "failed" ? (
        <p
          data-sec-financials-failed
          className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {en
            ? "Could not load SEC EDGAR financials — unconfirmed. No values are filled in."
            : "SEC EDGAR 재무 자료를 불러오지 못했습니다 — 미확인. 값을 지어내지 않습니다."}
        </p>
      ) : !supported || !data || !summary ? (
        <p
          data-sec-financials-unsupported
          className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {en
            ? "No SEC EDGAR XBRL financial data for this ticker — unconfirmed."
            : "이 종목은 SEC EDGAR XBRL 재무 자료가 없습니다 — 미확인."}
        </p>
      ) : (
        <>
          <div className="px-2.5 pb-2 pt-2">
            {/* 최근 24~72h 동시간대 확인된 단서 — 「상승 이유」 없이 같은 창의 공시·공식 원문·보도만 나란히 */}
            <StockWindowCluesView
              ticker={ticker}
              lang={lang}
              filings={data.filings ?? []}
              policyDocs={data.policyDocs ?? []}
              officialRecords={clueOfficialRecords}
              news={clueNews}
              newsStatus={clueNewsStatus}
              ultraLite={clueUltraLite}
              now={clueNowMs}
            />
            <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro text-cv-termMuted">
              <span data-sec-financials-period className="font-bold text-cv-termText">
                {summary.period.label}
              </span>
              {summary.period.form ? <span data-sec-financials-form>{summary.period.form}</span> : null}
              {summary.period.filedDate ? (
                <span>
                  {en ? "filed" : "접수"} {summary.period.filedDate}
                </span>
              ) : null}
              {currency ? <span data-sec-financials-currency>{currency}</span> : null}
              <span data-sec-financials-standard>{standardLabel(data.standard, en)}</span>
              {data.companyName ? (
                <span className="min-w-0 truncate" data-sec-financials-company>
                  {data.companyName}
                </span>
              ) : null}
            </div>

            {/* 지정학·안보 공시 요약 — 야후파이낸스식 기업 요약보다 이 배지들이 먼저 보인다 */}
            <div data-sec-geo-digest className="mt-2 border-y border-cv-termLine/60 py-1.5">
              <p className={`${DESK_LABEL} font-bold text-cv-amberText`}>
                {en ? "Geopolitics · security disclosure digest" : "지정학·안보 공시 요약"}
              </p>
              {geoDigest.bis.length === 0 && geoDigest.dsca.length === 0 && geoDigest.eightK.length === 0 ? (
                <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-sec-geo-digest-empty>
                  {data.policyDocsStatus === "unavailable"
                    ? en
                      ? "Federal Register lookup failed — unconfirmed."
                      : "연방관보 조회 실패 — 미확인."
                    : en
                      ? "No recent geopolitics/security disclosure — unconfirmed."
                      : "최근 지정학·안보 공시 없음 — 미확인."}
                </p>
              ) : (
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {geoDigest.bis.slice(0, 1).map((doc) => (
                    <a
                      key={doc.id}
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-sec-geo-badge="bis"
                      data-sec-geo-doc={doc.id}
                      title={doc.title}
                      className="inline-flex max-w-full items-center gap-1 border border-cv-amber/60 px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-cv-amberText hover:bg-cv-amber/10"
                    >
                      <span>{en ? "BIS export control" : "BIS 수출통제"}</span>
                      <span className="font-normal text-cv-termMuted">{doc.publishedDate}</span>
                    </a>
                  ))}
                  {geoDigest.dsca.slice(0, 1).map((doc) => (
                    <a
                      key={doc.id}
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-sec-geo-badge="dsca"
                      data-sec-geo-doc={doc.id}
                      title={doc.title}
                      className="inline-flex max-w-full items-center gap-1 border border-sky-400/55 px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-sky-200 hover:bg-sky-400/10"
                    >
                      <span>{en ? "DSCA arms sale" : "DSCA 무기수출"}</span>
                      <span className="font-normal text-cv-termMuted">{doc.publishedDate}</span>
                    </a>
                  ))}
                  {geoDigest.eightK.map((filing) => {
                    const items = filing.items.slice(0, 2).map((code) => secItemLabel(code, en)).join(" · ");
                    return (
                      <a
                        key={filing.id}
                        href={filing.documentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-sec-geo-badge="8k"
                        data-sec-geo-8k-items={filing.items.join(",")}
                        title={filing.items.join(", ")}
                        className="inline-flex max-w-full items-center gap-1 border border-cv-termLine px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termText hover:border-cv-amber/50"
                      >
                        <span className="font-bold text-cv-amberText">8-K</span>
                        <span>{filing.filingDate}</span>
                        {items ? <span className="truncate text-cv-termMuted">· {items}</span> : null}
                      </a>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 종목 ↔ 국방부 계약·DSCA 무기판매 양방향 연결 — 원문에 겹친 회사명·티커·체계명만 센다 */}
            {clueUltraLite || defenseDscaState !== undefined || clueOfficialRecords.length > 0 || defenseOfficialStatus !== undefined ? (
              <DefenseAwardsLinks
                ticker={ticker}
                lang={lang}
                companyName={data.companyName ?? null}
                officialRecords={clueOfficialRecords}
                officialRecordsStatus={defenseOfficialStatus}
                dscaState={defenseDscaState}
                ultraLite={clueUltraLite}
              />
            ) : null}

            <dl
              data-sec-financials-summary
              className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-5"
            >
              {SEC_FINANCIAL_SUMMARY_METRICS.map((id) => {
                const metric: SecFinancialSummaryMetric | undefined = summary.metrics.find(
                  (item) => item.id === id,
                );
                const value = metric?.value ?? null;
                const priorValue = metric?.priorValue ?? null;
                const changePercent = metric?.changePercent ?? null;
                const concept = conceptOf(data, id);
                const exact = formatSecFinancialExact(value, currency);
                const label = SEC_FINANCIAL_METRIC_LABELS[id][en ? "en" : "ko"];
                const titleParts: string[] = [];
                if (value != null) {
                  titleParts.push(`${label}: ${exact || value}`);
                  if (priorValue != null) {
                    titleParts.push(
                      en
                        ? `prior ${metric?.priorPeriod ?? "period"}: ${formatSecFinancialExact(priorValue, currency)}`
                        : `${metric?.priorPeriod ?? "이전 기간"} 값: ${formatSecFinancialExact(priorValue, currency)}`,
                    );
                  }
                }
                if (concept) titleParts.push(concept);
                const changeText =
                  value == null
                    ? "—"
                    : changePercent != null
                      ? en
                        ? `vs ${metric?.priorPeriod ?? "prior"} ${formatSecChangePercent(changePercent)}`
                        : `${metric?.priorPeriod ?? "이전 기간"} 대비 ${formatSecChangePercent(changePercent)}`
                      : en
                        ? "vs year-ago — unconfirmed"
                        : "전년 동기 대비 — 미확인";
                return (
                  <div
                    key={id}
                    data-sec-financials-metric={id}
                    className="min-w-0 border-l-2 border-cv-termLine/80 pl-1.5"
                  >
                    <dt className={`${DESK_LABEL}`}>{label}</dt>
                    <dd
                      data-sec-metric-value={id}
                      title={titleParts.join(" · ") || undefined}
                      className={`${DESK_NUM} mt-0.5 truncate text-body font-semibold leading-tight ${
                        value == null ? "text-cv-termMuted" : "text-cv-termText"
                      }`}
                    >
                      {formatSecFinancialAmount(value, currency)}
                    </dd>
                    <dd
                      data-sec-metric-change={id}
                      className={`${DESK_NUM} mt-0.5 truncate text-micro leading-tight ${changeToneClass(
                        value == null ? null : changePercent,
                      )}`}
                    >
                      {changeText}
                    </dd>
                  </div>
                );
              })}
            </dl>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {onToggle ? (
                <button
                  type="button"
                  onClick={onToggle}
                  aria-expanded={expanded}
                  data-sec-financials-toggle
                  className="shrink-0 rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-2 py-0.5 font-mono text-micro font-bold leading-none text-cv-amberText transition hover:bg-cv-amber/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                >
                  {expanded
                    ? en
                      ? "Hide financials & company news ▴"
                      : "재무제표 · 기업 뉴스 접기 ▴"
                    : en
                      ? "More financials & company news ▾"
                      : "재무제표 · 기업 뉴스 더보기 ▾"}
                </button>
              ) : null}
              {data.primaryFiling ? (
                <a
                  href={data.primaryFiling.documentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-sec-financials-primary-filing={data.primaryFiling.form}
                  className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-0.5 font-mono text-micro font-bold leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText"
                >
                  {en
                    ? `Open latest ${data.primaryFiling.form} ↗`
                    : `최근 ${data.primaryFiling.form} 원문 열기 ↗`}
                </a>
              ) : null}
              <span className="min-w-0 font-mono text-micro leading-tight text-cv-termMuted">
                {en ? "XBRL company facts · SEC EDGAR" : "SEC EDGAR XBRL company facts"}
              </span>
            </div>

            <p
              data-sec-financials-disclaimer
              className="mt-1.5 font-mono text-micro leading-snug text-cv-termMuted"
            >
              {en
                ? "Primary SEC EDGAR filing data for factual reference only — not investment advice."
                : "SEC EDGAR 1차 공시 데이터 원문 대조용이며 투자 권유·매매 의견이 아닙니다"}
            </p>

            {expanded ? (
              <div data-sec-financials-detail className="mt-2 space-y-2 border-t border-cv-termLine/70 pt-2">
                {data.quarters.length > 0 ? (
                  <PeriodTable
                    kind="quarters"
                    title={en ? "Last 4 quarters" : "최근 4분기"}
                    periods={data.quarters}
                    currency={currency}
                    en={en}
                  />
                ) : (
                  <p
                    data-sec-financials-no-quarters
                    className="font-mono text-micro leading-snug text-cv-termMuted"
                  >
                    {en
                      ? "No quarterly XBRL tags — annual filings only (20-F/10-K). Quarterly figures are not derived."
                      : "SEC XBRL에 분기 태그가 없습니다 — 연차 공시만 확인됩니다. 분기 값을 계산해 채우지 않습니다."}
                  </p>
                )}
                {data.annuals.length > 0 ? (
                  <PeriodTable
                    kind="annuals"
                    title={en ? "Last 3 fiscal years" : "최근 3개년"}
                    periods={data.annuals}
                    currency={currency}
                    en={en}
                  />
                ) : null}
                {data.quarters.length > 0 ? (
                  <p
                    data-sec-financials-quarters-note
                    className="font-mono text-micro leading-snug text-cv-termMuted"
                  >
                    {en
                      ? "Quarterly columns are periods SEC XBRL tags as quarters on 10-Q/6-K. 10-K/20-F tag the fiscal year only, so a fourth quarter is not filled in."
                      : "분기 표는 10-Q·6-K에 분기 단위로 태깅된 기간만 싣습니다. 10-K·20-F는 연차만 태깅하므로 4분기를 계산해 채우지 않습니다."}
                  </p>
                ) : null}

                <SecFilingOsintTabs data={data} en={en} initialTab={initialFilingTab} />

                <p
                  data-sec-financials-concepts
                  className="break-words font-mono text-micro leading-snug text-cv-termMuted"
                >
                  {en ? "Official XBRL tags: " : "공식 XBRL 태그: "}
                  {SEC_FINANCIAL_METRIC_IDS.filter((id) => conceptOf(data, id))
                    .map(
                      (id) =>
                        `${SEC_FINANCIAL_METRIC_LABELS[id][en ? "en" : "ko"]} ${
                          conceptOf(data, id) as string
                        }`,
                    )
                    .join(" · ")}
                </p>

                {/* 기업 뉴스 — 상세를 펼쳤을 때만, 맨 아래에 붙인다(첫 뷰가 일반 기업 뉴스앱처럼 보이지 않게) */}
                <div data-sec-financials-company-news-slot className="border-t border-cv-termLine/70 pt-2">
                  <CompanyNewsSection ticker={ticker} lang={lang} companyName={data.companyName ?? null} />
                </div>
              </div>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
/* ── 중요 문서 · OSINT 공시 메뉴 탭 ─────────────────────── */

export type SecFilingTabId = SecFinancialFilingCategory | "policy";

const SEC_FILING_TAB_LABELS: Record<SecFilingTabId, { ko: string; en: string; shortKo: string; shortEn: string }> = {
  periodic: { ko: "정기 보고서", en: "Periodic reports", shortKo: "정기 보고서", shortEn: "Periodic" },
  material: { ko: "중대 사건 공시 (8-K)", en: "Material events (8-K)", shortKo: "중대 사건 · 8-K", shortEn: "Material 8-K" },
  insider: { ko: "내부자 지분 변동 (Form 4)", en: "Insider transactions (Form 4)", shortKo: "내부자 · Form 4", shortEn: "Insider Form 4" },
  policy: { ko: "정책·규제 · 연방관보", en: "Policy · Fed. Register", shortKo: "정책·규제", shortEn: "Policy" },
};

const SEC_FILING_TAB_ORDER: readonly SecFilingTabId[] = ["periodic", "material", "insider", "policy"];

export function SecFilingOsintTabs({
  data,
  en,
  initialTab = "periodic",
}: {
  data: SecFinancialsResponse;
  en: boolean;
  initialTab?: SecFilingTabId;
}) {
  const [tab, setTab] = useState<SecFilingTabId>(initialTab);
  const filings = data.filings ?? [];
  const policyDocs = data.policyDocs ?? [];
  const countOf = (id: SecFilingTabId) =>
    id === "policy" ? policyDocs.length : filings.filter((filing) => filing.category === id).length;
  return (
    <div data-sec-financials-filings data-sec-osint-menu>
      <div className="flex items-baseline justify-between gap-2">
        <span className={DESK_LABEL}>
          {en ? "Important filings · OSINT menu" : "중요 문서 · OSINT 공시 메뉴"}
        </span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
          {filings.length + policyDocs.length}
        </span>
      </div>
      <div role="tablist" aria-label={en ? "SEC filing categories" : "SEC 공시 분류"} className="mt-1 flex flex-wrap gap-1">
        {SEC_FILING_TAB_ORDER.map((id) => {
          const selected = tab === id;
          const label = SEC_FILING_TAB_LABELS[id];
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-sec-filing-tab={id}
              onClick={() => setTab(id)}
              className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-bold leading-none transition ${
                selected
                  ? "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText"
                  : "border-cv-termLine bg-cv-termBg text-cv-termMuted hover:border-cv-amber/50 hover:text-cv-termText"
              }`}
            >
              {en ? label.shortEn : label.shortKo}{" "}
              <span className={DESK_NUM}>{countOf(id)}</span>
            </button>
          );
        })}
      </div>
      <div role="tabpanel" data-sec-filing-panel={tab} className="mt-1">
        {tab === "policy" ? (
          <PolicyDocList data={data} en={en} />
        ) : (
          <FilingCategoryList
            category={tab}
            filings={filings.filter((filing) => filing.category === tab)}
            en={en}
          />
        )}
      </div>
    </div>
  );
}

function filingEmptyText(category: SecFinancialFilingCategory, en: boolean): string {
  if (category === "periodic") {
    return en ? "No recent periodic reports loaded — unconfirmed." : "최근 정기 보고서 공시 없음 — 미확인.";
  }
  if (category === "material") {
    return en ? "No recent 8-K material filings — unconfirmed." : "최근 8-K 중대 사건 공시 없음 — 미확인.";
  }
  return en ? "No recent Form 4 insider filings — unconfirmed." : "최근 Form 4 내부자 공시 없음 — 미확인.";
}

function FilingCategoryList({
  category,
  filings,
  en,
}: {
  category: SecFinancialFilingCategory;
  filings: readonly SecFinancialFiling[];
  en: boolean;
}) {
  const heading = SEC_FILING_TAB_LABELS[category];
  if (filings.length === 0) {
    return (
      <p
        data-sec-financials-filings-empty
        data-sec-filings-empty={category}
        className="font-mono text-micro leading-snug text-cv-termMuted"
      >
        {filingEmptyText(category, en)}
      </p>
    );
  }
  return (
    <>
      <p className="font-mono text-micro leading-snug text-cv-termMuted">{en ? heading.en : heading.ko}</p>
      <ul data-sec-filings-list={category} className="mt-1 divide-y divide-cv-termLine/50 border-y border-cv-termLine/60">
        {filings.map((filing) => (
          <li
            key={filing.id}
            data-sec-filing={filing.id}
            data-sec-filing-form={filing.form}
            data-sec-filing-category={filing.category}
            className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-1 font-mono text-micro"
          >
            <span className="shrink-0 border border-cv-termLine px-1 font-bold leading-none text-cv-amberText">
              {filing.form}
            </span>
            <span className="shrink-0 text-cv-text2">{filing.filingDate}</span>
            {filing.reportDate && filing.reportDate !== filing.filingDate ? (
              <span className="shrink-0 text-cv-termMuted">
                {en ? "period" : "기준일"} {filing.reportDate}
              </span>
            ) : null}
            {filing.category === "material" && filing.items.length > 0 ? (
              <span
                data-sec-filing-items={filing.items.join(",")}
                className="min-w-0 truncate text-cv-termMuted"
              >
                {filing.items
                  .slice(0, 3)
                  .map((code) => secItemLabel(code, en))
                  .join(" · ")}
              </span>
            ) : null}
            {filing.category === "material" && filing.items.length === 0 ? (
              <span className="min-w-0 truncate text-cv-termMuted">
                {en ? "No item codes" : "항목 코드 없음"}
              </span>
            ) : null}
            {filing.category === "insider" ? (
              <span className="min-w-0 truncate text-cv-termMuted">
                {en ? "Officer / insider beneficial ownership report" : "임원·내부자 지분 변동 보고서"}
              </span>
            ) : null}
            <a
              href={filing.documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-sec-filing-link={filing.id}
              className="ml-auto shrink-0 text-cv-amberText underline-offset-2 hover:underline"
            >
              {en ? "Original ↗" : "원문 ↗"}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

function PolicyDocList({ data, en }: { data: SecFinancialsResponse; en: boolean }) {
  const docs = data.policyDocs ?? [];
  if (docs.length === 0) {
    const failed = data.policyDocsStatus === "unavailable";
    return (
      <p
        data-sec-financials-policy-empty
        data-sec-policy-status={data.policyDocsStatus ?? "unavailable"}
        className="font-mono text-micro leading-snug text-cv-termMuted"
      >
        {failed
          ? en
            ? "Federal Register lookup failed — unconfirmed."
            : "연방관보 조회 실패 — 미확인."
          : en
            ? "No matching Federal Register policy documents found — unconfirmed."
            : "관련 연방관보 규제·정책 문서 없음 — 미확인."}
      </p>
    );
  }
  return (
    <>
      <p className="font-mono text-micro leading-snug text-cv-termMuted">
        {en ? "US Federal Register · recent matches by company name" : "미 연방관보 Federal Register · 회사 이름 최근 검색분"}
      </p>
      <ul data-sec-policy-list className="mt-1 divide-y divide-cv-termLine/50 border-y border-cv-termLine/60">
        {docs.map((doc) => (
          <li key={doc.id} data-sec-policy-doc={doc.id} className="py-1 font-mono text-micro">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="min-w-0 flex-1 text-cv-termText">{doc.title}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-cv-termMuted">
              <span>{doc.publishedDate}</span>
              {doc.type ? <span>{doc.type}</span> : null}
              <span className="min-w-0 truncate">{doc.agency}</span>
              {doc.bisExportControl ? (
                <span
                  data-sec-policy-bis
                  className="shrink-0 border border-cv-amber/60 px-1 font-bold leading-none text-cv-amberText"
                >
                  {en ? "BIS export control" : "BIS 수출통제"}
                </span>
              ) : null}
              <a
                href={doc.url}
                target="_blank"
                rel="noopener noreferrer"
                data-sec-policy-link={doc.id}
                className="ml-auto shrink-0 text-cv-amberText underline-offset-2 hover:underline"
              >
                {en ? "Original ↗" : "원문 ↗"}
              </a>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ── 기업 뉴스(모달 하단) ───────────────────────────────── */

export type CompanyNewsViewStatus = "loading" | "ready" | "failed";

function companyNewsProviderLabel(provider: string | null, en: boolean): string {
  if (provider === "google") return "Google News RSS";
  if (provider === "bing") return "Bing News RSS";
  if (provider === "google+bing") return "Google News + Bing News RSS";
  return en ? "Public RSS" : "공개 RSS";
}

/** 모달 하단 「기업 뉴스」 순수 뷰 — 확인 매체만 추린 3~5건, 없으면 미확인 안내 */
export function CompanyNewsList({
  ticker,
  lang,
  status,
  items,
  provider,
}: {
  ticker: string;
  lang: LabelLanguage;
  status: CompanyNewsViewStatus;
  items: readonly CompanyNewsItem[];
  provider: string | null;
}) {
  const en = lang === "en";
  return (
    <div
      data-company-news
      data-company-news-ticker={ticker}
      data-company-news-status={status}
      className="border-t border-cv-termLine/70"
    >
      <div className="flex items-baseline justify-between gap-2 px-2.5 pb-1 pt-1.5">
        <span className={DESK_LABEL}>{en ? "Company news" : "기업 뉴스"}</span>
        <span className="shrink-0 font-mono text-micro text-cv-termMuted">
          {status === "ready" && items.length > 0 ? companyNewsProviderLabel(provider, en) : ""}
        </span>
      </div>
      {status === "loading" ? (
        <p data-company-news-loading className="px-2.5 pb-2 font-mono text-micro leading-snug text-cv-termMuted">
          {en ? "Checking latest company news…" : "기업 뉴스 확인 중…"}
        </p>
      ) : status === "failed" || items.length === 0 ? (
        <p data-company-news-empty className="px-2.5 pb-2 font-mono text-micro leading-snug text-cv-termMuted">
          {en ? "No confirmed recent company news" : "확인된 최신 기업 뉴스 없음"}
        </p>
      ) : (
        <ul data-company-news-list className="divide-y divide-cv-termLine/40 border-t border-cv-termLine/50">
          {items.map((item) => {
            const safeLink = /^https?:\/\//i.test(item.link) ? item.link : null;
            const date = item.publishedAt ? item.publishedAt.slice(0, 10) : null;
            return (
              <li
                key={item.id}
                data-company-news-item
                className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-2.5 py-1 font-mono text-micro"
              >
                <span className="min-w-0 flex-1 leading-snug text-cv-termText">
                  <span data-company-news-title>{item.title}</span>
                </span>
                <span className="shrink-0 text-cv-termMuted">{item.source}</span>
                {date ? <span className={`${DESK_NUM} shrink-0 text-cv-termMuted`}>{date}</span> : null}
                {safeLink ? (
                  <a
                    href={safeLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-company-news-link
                    className="shrink-0 text-cv-amberText underline-offset-2 hover:underline"
                  >
                    {en ? "Open original ↗" : "원문 열기 ↗"}
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

type CompanyNewsState = {
  status: CompanyNewsViewStatus;
  items: CompanyNewsItem[];
  provider: string | null;
};

/**
 * `/api/company-news` 클라이언트 캐시 — 같은 종목을 「동시간대 확인된 단서」와
 * 펼친 「기업 뉴스」가 함께 쓸 때 요청이 두 번 나가지 않게 묶는다(무료 RSS·30분 서버 캐시).
 */
const COMPANY_NEWS_CLIENT_TTL_MS = 3 * 60_000;
const COMPANY_NEWS_CLIENT_FAIL_TTL_MS = 30_000;
const companyNewsClientCache = new Map<string, { at: number; state: CompanyNewsState }>();
const companyNewsInflight = new Map<string, Promise<CompanyNewsState>>();

function companyNewsKey(symbol: string, companyName: string | null): string {
  return `${symbol}|${(companyName ?? "").trim().toLowerCase()}`;
}

function freshCompanyNews(key: string): CompanyNewsState | null {
  const hit = companyNewsClientCache.get(key);
  if (!hit) return null;
  const ttl = hit.state.status === "ready" ? COMPANY_NEWS_CLIENT_TTL_MS : COMPANY_NEWS_CLIENT_FAIL_TTL_MS;
  return Date.now() - hit.at < ttl ? hit.state : null;
}

function loadCompanyNewsClient(symbol: string, companyName: string | null): Promise<CompanyNewsState> {
  const key = companyNewsKey(symbol, companyName);
  const running = companyNewsInflight.get(key);
  if (running) return running;
  const params = new URLSearchParams({ ticker: symbol });
  if (companyName) params.set("name", companyName);
  const job = fetch(`/api/company-news?${params.toString()}`, { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) throw new Error(`http_${res.status}`);
      return (await res.json()) as {
        ok?: boolean;
        items?: CompanyNewsItem[];
        provider?: string | null;
      };
    })
    .then((data): CompanyNewsState => {
      if (!data || data.ok === false) return { status: "failed", items: [], provider: null };
      return {
        status: "ready",
        items: Array.isArray(data.items) ? data.items : [],
        provider: data.provider ?? null,
      };
    })
    .catch((): CompanyNewsState => ({ status: "failed", items: [], provider: null }))
    .then((next) => {
      companyNewsClientCache.set(key, { at: Date.now(), state: next });
      return next;
    })
    .finally(() => {
      companyNewsInflight.delete(key);
    });
  companyNewsInflight.set(key, job);
  return job;
}

/** 최신 기업 뉴스 상태 — enabled=false면 부르지 않고 loading 상태로 둔다(경량 모드) */
function useCompanyNews(
  ticker: string,
  companyName: string | null,
  enabled: boolean,
): CompanyNewsState {
  const symbol = ticker.trim().toUpperCase();
  const [state, setState] = useState<CompanyNewsState>(() => {
    return freshCompanyNews(companyNewsKey(symbol, companyName)) ?? { status: "loading", items: [], provider: null };
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const key = companyNewsKey(symbol, companyName);
    const cached = freshCompanyNews(key);
    if (cached) {
      setState(cached);
      return undefined;
    }
    let alive = true;
    setState({ status: "loading", items: [], provider: null });
    void loadCompanyNewsClient(symbol, companyName).then((next) => {
      if (alive) setState(next);
    });
    return () => {
      alive = false;
    };
  }, [symbol, companyName, enabled]);

  return state;
}

/** 모달 하단 「기업 뉴스」 실데이터 판 — `/api/company-news?ticker=…&name=…`를 한 번 부른다 */
export function CompanyNewsSection({
  ticker,
  lang,
  companyName,
}: {
  ticker: string;
  lang: LabelLanguage;
  companyName: string | null;
}) {
  const symbol = ticker.trim().toUpperCase();
  const state = useCompanyNews(symbol, companyName, true);

  return (
    <CompanyNewsList
      ticker={symbol}
      lang={lang}
      status={state.status}
      items={state.items}
      provider={state.provider}
    />
  );
}

function PeriodTable({
  kind,
  title,
  periods,
  currency,
  en,
}: {
  kind: "quarters" | "annuals";
  title: string;
  periods: readonly SecFinancialPeriod[];
  currency: string | null;
  en: boolean;
}) {
  return (
    <div data-sec-financials-table={kind}>
      <div className="flex items-baseline justify-between gap-2">
        <span className={DESK_LABEL}>{title}</span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>{currency ?? "—"}</span>
      </div>
      <div className="mt-1 overflow-x-auto">
        <table className="w-full min-w-[28rem] border-collapse text-left font-mono text-micro">
          <thead>
            <tr className="border-b border-cv-termLine">
              <th scope="col" className="py-1 pr-2 font-semibold text-cv-termMuted">
                {en ? "Line item" : "항목"}
              </th>
              {periods.map((period) => (
                <th
                  key={period.endDate}
                  scope="col"
                  data-sec-period={period.label}
                  className="px-2 py-1 text-right align-bottom font-semibold text-cv-termText"
                >
                  {period.sourceUrl ? (
                    <a
                      href={period.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-sec-period-link={period.label}
                      className="underline-offset-2 hover:text-cv-amberText hover:underline"
                    >
                      {period.label} ↗
                    </a>
                  ) : (
                    period.label
                  )}
                  <span className="mt-0.5 block font-normal text-cv-termMuted">
                    {[period.form, period.endDate].filter(Boolean).join(" · ")}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SEC_FINANCIAL_INCOME_METRICS.map((metric) => (
              <PeriodRow key={metric} metric={metric} periods={periods} currency={currency} en={en} />
            ))}
            <tr>
              <td
                colSpan={periods.length + 1}
                className="border-y border-cv-termLine/60 bg-cv-termPanel/60 py-0.5 text-micro font-semibold uppercase tracking-[0.08em] text-cv-termMuted"
              >
                {en ? "Balance sheet" : "재무상태표"}
              </td>
            </tr>
            {SEC_FINANCIAL_BALANCE_METRICS.map((metric) => (
              <PeriodRow key={metric} metric={metric} periods={periods} currency={currency} en={en} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PeriodRow({
  metric,
  periods,
  currency,
  en,
}: {
  metric: SecFinancialMetricId;
  periods: readonly SecFinancialPeriod[];
  currency: string | null;
  en: boolean;
}) {
  const label = SEC_FINANCIAL_METRIC_LABELS[metric][en ? "en" : "ko"];
  return (
    <tr data-sec-row={metric} className="border-b border-cv-termLine/30">
      <th scope="row" className="py-1 pr-2 font-normal text-cv-text2">
        {label}
      </th>
      {periods.map((period) => {
        const value = period.values[metric] ?? null;
        const exact = formatSecFinancialExact(value, currency);
        return (
          <td
            key={period.endDate}
            data-sec-cell={`${metric}:${period.label}`}
            data-sec-cell-empty={value == null ? "1" : undefined}
            title={exact ? `${exact}${period.form ? ` · ${period.form}` : ""}` : en ? "unconfirmed" : "미확인"}
            className={`px-2 py-1 text-right tabular-nums ${
              value == null ? "text-cv-termMuted" : value < 0 ? "text-cv-down" : "text-cv-termText"
            }`}
          >
            {formatSecFinancialAmount(value, currency)}
          </td>
        );
      })}
    </tr>
  );
}

type LoadState = {
  status: SecFinancialsViewState;
  data: SecFinancialsResponse | null;
};

/**
 * 자산 카드 안에서 쓰는 실데이터 판 — 열릴 때 `/api/sec-financials?ticker=…`를 한 번 부른다.
 * 선물·옵션·환율·암호화폐·ETF·한국 종목은 심볼 단계에서 거르고, 상장 개별주는 티커를 동적으로
 * SEC company_tickers.json에 매칭한다. API가 supported:false라 하면(신탁·XBRL 없는 종목) 아무것도 그리지 않는다.
 */
export function SecFinancialsSection({
  ticker,
  lang,
  defaultExpanded = false,
}: {
  ticker: string;
  lang: LabelLanguage;
  defaultExpanded?: boolean;
}) {
  const symbol = ticker.trim().toUpperCase();
  const eligible = isSecFinancialsEligibleTicker(symbol);
  const [state, setState] = useState<LoadState>(() => {
    const cached = eligible ? peekStockFinancialsClientCache(symbol) : null;
    if (!cached) return { status: "loading", data: null };
    return { status: cached.ok ? "ready" : "failed", data: cached };
  });
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [ultraLite, setUltraLite] = useState(false);
  const [equityMove, setEquityMove] = useState<EquityMoveReading | null>(null);

  useEffect(() => {
    setUltraLite(loadPerfPrefs().ultraLite);
  }, []);

  // 핵심 기업 주식 23개사만 — 이미 받아 둔 /api/stock-tickers 캐시에서 1일·1개월·3개월 등락을 읽는다.
  // 임계치를 넘으면 「주목 변동」 배지가 붙고, 미만이면 배지를 그리지 않는다(등락 배지 숨김).
  useEffect(() => {
    if (!eligible || !isCoreCompanyTicker(symbol)) {
      setEquityMove(null);
      return undefined;
    }
    let alive = true;
    void loadStockTickers()
      .then((snapshot) => {
        if (!alive) return;
        const quote = snapshot.tickers.find((item) => item.symbol.trim().toUpperCase() === symbol) ?? null;
        setEquityMove(quote ? equityMoveReadingOf(quote) : null);
      })
      .catch(() => {
        if (alive) setEquityMove(null);
      });
    return () => {
      alive = false;
    };
  }, [symbol, eligible]);

  useEffect(() => {
    if (!eligible) return undefined;
    let alive = true;
    setExpanded(defaultExpanded);
    const cached = peekStockFinancialsClientCache(symbol);
    if (cached) {
      setState({ status: cached.ok ? "ready" : "failed", data: cached });
      return undefined;
    }
    setState({ status: "loading", data: null });
    void loadStockFinancialsClient(symbol)
      .then((data) => {
        if (!alive) return;
        setState({ status: data && data.ok ? "ready" : "failed", data });
      })
      .catch(() => {
        if (alive) setState({ status: "failed", data: null });
      });
    return () => {
      alive = false;
    };
  }, [symbol, eligible, defaultExpanded]);

  // 「동시간대 확인된 단서」 — SEC 응답을 받은 뒤에만 보도·1등급 공식 원문을 곁들인다
  // (경량 모드에서는 추가 조회 없이 이미 받은 SEC 공시만 쓴다)
  const secReady = eligible && state.status === "ready" && state.data?.ok === true && state.data.supported === true;
  const officialRecordsState = useOfficialRecordsState(secReady && !ultraLite);
  const clueOfficialRecords = officialRecordsState.records;
  const { dsca: defenseDsca } = useSecDscaLive(secReady && !ultraLite);
  const clueNews = useCompanyNews(symbol, state.data?.companyName ?? null, secReady && !ultraLite);

  if (!eligible) return null;
  // 선물·ETF·비상장으로 API가 확인해 준 뒤에는 빈 껍데기 판을 남기지 않는다
  if (state.status === "ready" && state.data && state.data.ok && !state.data.supported) return null;
  return (
    <SecFinancialsPanelView
      ticker={symbol}
      lang={lang}
      state={state.status}
      payload={state.data}
      expanded={expanded}
      onToggle={() => setExpanded((prev) => !prev)}
      clueOfficialRecords={clueOfficialRecords}
      defenseOfficialStatus={secReady && !ultraLite ? officialRecordsState.status : undefined}
      defenseDscaState={secReady && !ultraLite ? defenseDsca : undefined}
      clueNews={clueNews.items}
      clueNewsStatus={clueNews.status}
      clueNow={Date.now()}
      clueUltraLite={ultraLite}
      equityMove={equityMove}
    />
  );
}

/**
 * 테마 기업 카드처럼 모달로 띄우는 자리용 — 다이얼로그 안에서 펼친 상세까지 바로 연다.
 */
export function SecFinancialsDialog({
  ticker,
  lang,
  onClose,
}: {
  ticker: string;
  lang: LabelLanguage;
  onClose: () => void;
}) {
  const en = lang === "en";
  const symbol = ticker.trim().toUpperCase();
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  return (
    <div
      className={`fixed inset-0 ${zc("immersive")} flex items-start justify-center overflow-y-auto bg-black/70 p-2 sm:p-6`}
      data-ui-dismiss
      data-map-overlay
      data-sec-financials-dialog-backdrop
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
        aria-label={en ? `${symbol} SEC EDGAR financials` : `${symbol} SEC EDGAR 공식 재무`}
        data-sec-financials-dialog={symbol}
        className="relative my-auto w-full max-w-[46rem] overflow-hidden rounded-[2px] border border-cv-termLine bg-[#02040a] text-cv-termText shadow-2xl"
      >
        <header className="flex items-center gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2">
          <span className={`min-w-0 flex-1 truncate ${DESK_LABEL}`}>
            {en ? "SEC EDGAR filings · financial summary" : "SEC EDGAR 공시 · 재무 요약"}
          </span>
          <button
            type="button"
            onClick={onClose}
            data-sec-financials-dialog-close
            aria-label={en ? "Close SEC financials" : "SEC 재무 요약 닫기"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-0.5 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/60 hover:text-cv-amberText"
          >
            ✕
          </button>
        </header>
        <div className="px-3 py-2.5">
          <SecFinancialsSection ticker={symbol} lang={lang} defaultExpanded />
        </div>
      </div>
    </div>
  );
}
