"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import { tickerDisplayName } from "@/lib/stockTickers";
import {
  SEC_FINANCIAL_BALANCE_METRICS,
  SEC_FINANCIAL_FILING_LABELS,
  SEC_FINANCIAL_INCOME_METRICS,
  SEC_FINANCIAL_METRIC_IDS,
  SEC_FINANCIAL_METRIC_LABELS,
  type SecFinancialMetricId,
  type SecFinancialPeriod,
  type SecFinancialsResponse,
} from "@/lib/secFinancials";
import {
  formatSecChangePercent,
  formatSecFinancialAmount,
  formatSecFinancialExact,
} from "@/components/globe/markets/SecFinancialsPanel";
import {
  resolveTraderFinancialsTarget,
  type TraderFinancialsTarget,
} from "@/lib/marketsAssetFinancials";
import {
  StockFinancialsClientError,
  loadStockFinancialsClient,
  peekStockFinancialsClientCache,
  type StockFinancialsClientErrorCode,
} from "@/lib/stockFinancialsClient";

/**
 * 「3 시장」 개별 주식 클릭 → 오른쪽에서 밀려 나오는 SEC EDGAR 재무제표 드로어.
 *
 *  - 미국 상장 개별주: `/api/sec-financials`의 XBRL 공식 값만 보여 준다. 없는 수치는
 *    「—」·「미제공」으로 두고 계산·추정하지 않는다.
 *  - 비미국 상장 개별주(005930.KS·0700.HK 등): 빈 창/에러 대신
 *    「SEC EDGAR(미국 상장사) 대상 외 종목」 안내 카드를 띄운다.
 *  - 거시·지수·선물·옵션·환율·원자재·코인·ETF: 이 컴포넌트를 열지 않는다(호출부에서 거른다).
 *
 * `Esc`·바깥 클릭·닫기 버튼으로 닫히고, `useDialog`로 포커스를 가둔다. 같은 종목을
 * 다시 열면 클라이언트 메모리 캐시(`loadStockFinancialsClient`)를 재사용한다.
 */

export type StockFinancialsFailureCode = StockFinancialsClientErrorCode | "failed";

export type StockFinancialsLoadState =
  | { status: "loading" }
  | { status: "ready"; data: SecFinancialsResponse }
  | { status: "failed"; code: StockFinancialsFailureCode; httpStatus?: number | null };

export type StockFinancialsDrawerViewProps = {
  symbol: string;
  lang: LabelLanguage;
  target: TraderFinancialsTarget;
  state: StockFinancialsLoadState;
  onClose: () => void;
  onRetry?: () => void;
  /** 테스트에서 분기/연간 표를 바로 확인할 때만 넘긴다 */
  initialBasis?: "quarter" | "annual";
};

function standardLabel(standard: SecFinancialsResponse["standard"], en: boolean): string {
  if (standard === "ifrs") return "IFRS (20-F)";
  if (standard === "mixed") return en ? "US-GAAP + IFRS" : "US-GAAP + IFRS";
  if (standard === "us-gaap") return "US-GAAP";
  return "—";
}

function foreignNotice(symbol: string, market: "KR" | "HK" | "OTHER", en: boolean): string {
  if (en) {
    if (market === "KR") return "Outside SEC EDGAR (US-listed companies) · Korean DART financials not connected";
    if (market === "HK") return "Outside SEC EDGAR (US-listed companies) · HKEX filings not connected";
    return "Outside SEC EDGAR (US-listed companies) · local exchange filings not connected";
  }
  if (market === "KR") return "SEC EDGAR(미국 상장사) 대상 외 종목 · 한국 DART 재무제표 미연결";
  if (market === "HK") return "SEC EDGAR(미국 상장사) 대상 외 종목 · 홍콩거래소 공시 미연결";
  return `SEC EDGAR(미국 상장사) 대상 외 종목 · 현지 거래소 공시 미연결 (${symbol})`;
}

function failureMessage(code: StockFinancialsFailureCode, en: boolean): string {
  switch (code) {
    case "rate_limited":
      return en
        ? "Too many requests right now (rate limit) — try again in a moment. No values are filled in."
        : "요청이 잠시 제한되었습니다(레이트 리밋) — 잠시 후 다시 시도하세요. 값을 지어내지 않습니다.";
    case "not_found":
      return en
        ? "SEC EDGAR could not find this ticker — unconfirmed."
        : "SEC EDGAR에서 이 종목을 찾지 못했습니다 — 미확인.";
    case "http":
    case "network":
    case "invalid":
    case "failed":
    default:
      return en
        ? "Could not load SEC EDGAR financials — unconfirmed. No values are filled in."
        : "SEC EDGAR 재무 자료를 불러오지 못했습니다 — 미확인. 값을 지어내지 않습니다.";
  }
}

function unsupportedMessage(data: SecFinancialsResponse | null, en: boolean): string {
  const reason = data?.reason;
  if (reason === "no_xbrl_financials") {
    return en
      ? "This ticker has no SEC EDGAR XBRL financial data — unconfirmed."
      : "이 종목은 SEC EDGAR XBRL 재무 자료가 없습니다 — 미확인.";
  }
  if (reason === "not_listed_equity") {
    return en
      ? "SEC EDGAR does not list this ticker as a US-listed company — unconfirmed."
      : "SEC EDGAR(미국 상장사)에서 이 티커를 찾지 못했습니다 — 미확인.";
  }
  if (reason === "etf_or_fund") {
    return en
      ? "ETFs and funds do not have company financial statements — unconfirmed."
      : "ETF·펀드는 개별 기업 재무제표가 없습니다 — 미확인.";
  }
  if (reason === "non_equity_symbol") {
    return en
      ? "This is not an individual company ticker — unconfirmed."
      : "개별 기업 티커가 아닙니다 — 미확인.";
  }
  return en
    ? "No SEC EDGAR XBRL financial data for this ticker — unconfirmed."
    : "이 종목은 SEC EDGAR XBRL 재무 자료가 없습니다 — 미확인.";
}

function statementPeriods(
  payload: SecFinancialsResponse,
  basis: "quarter" | "annual",
): readonly SecFinancialPeriod[] {
  return basis === "quarter" ? payload.quarters : payload.annuals;
}

function StockFinancialsSkeleton({ en }: { en: boolean }) {
  return (
    <div data-stock-financials-loading aria-busy="true" className="px-3 py-3">
      <div className="animate-pulse space-y-2 motion-reduce:animate-none" aria-hidden>
        <div className="h-3 w-36 rounded-[1px] bg-cv-termPanel" />
        <div className="h-2.5 w-full rounded-[1px] bg-cv-termPanel" />
        <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-14 rounded-[2px] border border-cv-termLine bg-cv-termPanel" />
          ))}
        </div>
        <div className="h-24 rounded-[2px] border border-cv-termLine bg-cv-termPanel" />
        <div className="h-16 rounded-[2px] border border-cv-termLine bg-cv-termPanel" />
      </div>
      <p className="mt-2 font-mono text-micro leading-snug text-cv-termMuted">
        {en ? "Loading SEC EDGAR financials…" : "SEC EDGAR 재무제표를 불러오는 중…"}
      </p>
    </div>
  );
}

function StockFinancialsFailure({
  code,
  en,
  onRetry,
}: {
  code: StockFinancialsFailureCode;
  en: boolean;
  onRetry?: () => void;
}) {
  return (
    <div data-stock-financials-failed={code} className="px-3 py-3">
      <p className="font-mono text-meta leading-relaxed text-cv-termText2">
        {failureMessage(code, en)}
      </p>
      {onRetry ? (
        <button
          type="button"
          data-stock-financials-retry
          onClick={onRetry}
          className="mt-2 rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-2 py-1 font-mono text-micro font-bold leading-none text-cv-amberText hover:bg-cv-amber/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
        >
          {en ? "Try again" : "다시 시도"}
        </button>
      ) : null}
    </div>
  );
}

function StockFinancialsUnsupported({
  data,
  symbol,
  lang,
}: {
  data: SecFinancialsResponse | null;
  symbol: string;
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  return (
    <div data-stock-financials-unsupported className="px-3 py-3">
      <p className="font-mono text-meta font-bold text-cv-termText">
        {en ? "No SEC EDGAR XBRL financials" : "SEC EDGAR XBRL 재무 자료 없음"}
      </p>
      <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termText2">
        {unsupportedMessage(data, en)}
      </p>
      <p className="mt-2 break-words font-mono text-micro text-cv-termMuted">
        {en ? "Ticker" : "티커"} {data?.ticker || symbol}
        {data?.cik ? ` · CIK ${data.cik}` : ""}
        {data?.reason ? ` · ${data.reason}` : ""}
      </p>
    </div>
  );
}

function StockFinancialsForeign({
  symbol,
  market,
  en,
}: {
  symbol: string;
  market: "KR" | "HK" | "OTHER";
  en: boolean;
}) {
  return (
    <div data-stock-financials-foreign={market} className="px-3 py-3">
      <p
        data-stock-financials-foreign-notice
        className="font-mono text-meta font-bold leading-snug text-cv-amberText"
      >
        {foreignNotice(symbol, market, en)}
      </p>
      <p className="mt-2 font-mono text-micro leading-relaxed text-cv-termText2">
        {en
          ? "SEC EDGAR XBRL statements cover US-listed companies only. This listing is not connected to a local filing feed, and no numbers are estimated or filled in."
          : "SEC EDGAR XBRL 재무제표는 미국 상장사만 제공합니다. 이 종목은 현지 공시 피드가 연결되지 않았으며 수치를 지어내지 않습니다."}
      </p>
      <p className="mt-2 font-mono text-micro leading-snug text-cv-termMuted">
        {en ? "Symbol" : "심볼"} {symbol}
      </p>
    </div>
  );
}

function StockFinancialsStatementsTable({
  periods,
  basis,
  currency,
  en,
}: {
  periods: readonly SecFinancialPeriod[];
  basis: "quarter" | "annual";
  currency: string | null;
  en: boolean;
}) {
  const groups: ReadonlyArray<{ title: string; metrics: readonly SecFinancialMetricId[] }> = [
    { title: en ? "Income statement" : "손익계산서", metrics: SEC_FINANCIAL_INCOME_METRICS },
    { title: en ? "Balance sheet" : "재무상태표", metrics: SEC_FINANCIAL_BALANCE_METRICS },
  ];
  return (
    <div data-stock-financials-table={basis} className="mt-3 overflow-hidden rounded-[2px] border border-cv-termLine">
      <div className="flex items-center justify-between gap-2 border-b border-cv-termLine bg-cv-termPanel px-2 py-1">
        <span className="font-mono text-micro font-bold uppercase tracking-[0.08em] text-cv-amberText">
          {basis === "quarter" ? (en ? "Quarterly statements" : "분기 재무제표") : en ? "Annual statements" : "연간 재무제표"}
        </span>
        <span className="shrink-0 font-mono text-micro tabular-nums text-cv-termMuted">{currency ?? "—"}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-left font-mono text-micro">
          <thead>
            <tr className="border-b border-cv-termLine">
              <th scope="col" className="py-1 pl-2 pr-2 font-semibold text-cv-termMuted">
                {en ? "Line item" : "항목"}
              </th>
              {periods.map((period) => (
                <th
                  key={period.endDate}
                  scope="col"
                  data-stock-financials-period-col={period.label}
                  className="px-2 py-1 text-right align-bottom font-semibold text-cv-termText"
                >
                  {period.sourceUrl ? (
                    <a
                      href={period.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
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
            {groups.map((group) => (
              <Fragment key={group.title}>
                <tr>
                  <td
                    colSpan={periods.length + 1}
                    className="border-y border-cv-termLine bg-cv-termPanel px-2 py-0.5 text-micro font-bold uppercase tracking-[0.08em] text-cv-termMuted"
                  >
                    {group.title}
                  </td>
                </tr>
                {group.metrics.map((metric) => (
                  <tr key={metric} data-stock-financials-row={metric} className="border-b border-cv-termLine">
                    <th scope="row" className="py-1 pl-2 pr-2 font-normal text-cv-text2">
                      {SEC_FINANCIAL_METRIC_LABELS[metric][en ? "en" : "ko"]}
                    </th>
                    {periods.map((period) => {
                      const value = period.values[metric] ?? null;
                      const exact = formatSecFinancialExact(value, currency);
                      return (
                        <td
                          key={period.endDate}
                          data-stock-financials-cell={`${metric}:${period.label}`}
                          data-stock-financials-cell-empty={value == null ? "1" : undefined}
                          title={exact || (en ? "not provided" : "미제공")}
                          className={`px-2 py-1 text-right tabular-nums ${
                            value == null ? "text-cv-termMuted" : value < 0 ? "text-cv-down" : "text-cv-termText"
                          }`}
                        >
                          {formatSecFinancialAmount(value, currency)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StockFinancialsReadyBody({
  payload,
  lang,
  initialBasis,
}: {
  payload: SecFinancialsResponse;
  lang: LabelLanguage;
  initialBasis?: "quarter" | "annual";
}) {
  const en = lang === "en";
  const summary = payload.summary;
  const [basis, setBasis] = useState<"quarter" | "annual">(
    initialBasis ?? summary?.basis ?? "quarter",
  );
  if (!summary) return null;

  const currency = payload.currency ?? null;
  const hasQuarters = payload.quarters.length > 0;
  const hasAnnuals = payload.annuals.length > 0;
  const canToggle = hasQuarters && hasAnnuals;
  const effectiveBasis: "quarter" | "annual" =
    basis === "quarter" && !hasQuarters ? "annual" : basis === "annual" && !hasAnnuals ? "quarter" : basis;
  const periods = statementPeriods(payload, effectiveBasis);
  const summaryById = new Map(summary.metrics.map((metric) => [metric.id, metric]));
  const filings = [...payload.filings].sort((a, b) =>
    a.filingDate !== b.filingDate ? (a.filingDate < b.filingDate ? 1 : -1) : b.id.localeCompare(a.id),
  );
  const priorLabel = summary.priorPeriod;

  return (
    <div data-stock-financials-ready>
      <div data-stock-financials-company-block className="border-b border-cv-termLine px-3 py-2">
        <p className="font-mono text-meta font-bold leading-snug text-cv-termText">
          {payload.companyName || tickerDisplayName(payload.ticker, lang)}
        </p>
        <p className="mt-0.5 break-words font-mono text-micro leading-snug text-cv-termMuted">
          <span data-stock-financials-company-ticker>{payload.ticker}</span>
          {" · "}
          <span data-stock-financials-cik>CIK {payload.cik ?? "—"}</span>
          {" · "}
          <span data-stock-financials-currency>{currency ?? "—"}</span>
          {" · "}
          <span data-stock-financials-standard>{standardLabel(payload.standard, en)}</span>
        </p>
      </div>

      <div className="space-y-3 px-3 py-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro text-cv-termMuted">
          <span data-stock-financials-period className="font-bold text-cv-termText">
            {summary.period.label}
          </span>
          {summary.period.form ? (
            <span
              data-stock-financials-form
              className="rounded-[1px] border border-cv-amber/60 px-1 py-0.5 font-bold leading-none text-cv-amberText"
            >
              {summary.period.form}
            </span>
          ) : null}
          <span>
            {en ? "filed" : "접수"} {summary.period.filedDate ?? "—"}
          </span>
          <span>
            {en ? "period end" : "기준일"} {summary.period.endDate ?? "—"}
          </span>
          <span className="ml-auto">
            {summary.basis === "quarter" ? (en ? "latest quarter" : "최근 분기") : en ? "latest annual" : "최근 연간"}
          </span>
        </div>

        <dl data-stock-financials-summary className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SEC_FINANCIAL_METRIC_IDS.map((id) => {
            const metric = summaryById.get(id);
            const value = metric?.value ?? summary.period.values[id] ?? null;
            const exact = formatSecFinancialExact(value, currency);
            const priorExact = formatSecFinancialExact(metric?.priorValue, currency);
            const change = metric?.changePercent ?? null;
            const label = SEC_FINANCIAL_METRIC_LABELS[id][en ? "en" : "ko"];
            const tone =
              value == null || change == null || change === 0
                ? "text-cv-termMuted"
                : change > 0
                  ? "text-cv-up"
                  : "text-cv-down";
            const changeText =
              value == null
                ? en
                  ? "not provided"
                  : "미제공"
                : change != null
                  ? `${summary.basis === "quarter" ? (en ? "YoY" : "전년 동기") : en ? "YoY" : "전년"} ${formatSecChangePercent(change)}`
                  : en
                    ? "YoY — unconfirmed"
                    : "전년 대비 — 미확인";
            const title = exact
              ? `${label}: ${exact}${priorExact ? ` · ${priorLabel ?? (en ? "prior" : "이전 기간")}: ${priorExact}` : ""}`
              : undefined;
            return (
              <div
                key={id}
                data-stock-financials-metric={id}
                className="min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1.5"
              >
                <dt className="font-mono text-micro font-bold uppercase tracking-[0.06em] text-cv-termMuted">
                  {label}
                </dt>
                <dd
                  data-stock-financials-metric-value={id}
                  title={title}
                  className={`mt-0.5 truncate font-mono text-caption font-bold tabular-nums ${
                    value == null ? "text-cv-termMuted" : "text-cv-termText"
                  }`}
                >
                  {formatSecFinancialAmount(value, currency)}
                </dd>
                <dd
                  data-stock-financials-metric-change={id}
                  className={`mt-0.5 truncate font-mono text-micro tabular-nums ${tone}`}
                >
                  {changeText}
                </dd>
              </div>
            );
          })}
        </dl>

        {canToggle ? (
          <div
            role="group"
            aria-label={en ? "Financial statement period" : "재무제표 기간"}
            data-stock-financials-basis-toggle
            className="flex flex-wrap items-center gap-1"
          >
            {(["quarter", "annual"] as const).map((nextBasis) => {
              const active = effectiveBasis === nextBasis;
              return (
                <button
                  key={nextBasis}
                  type="button"
                  data-stock-financials-basis={nextBasis}
                  aria-pressed={active}
                  onClick={() => setBasis(nextBasis)}
                  className={`rounded-[2px] border px-2 py-1 font-mono text-micro font-bold leading-none transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                    active
                      ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                      : "border-cv-termLine bg-cv-termPanel text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                  }`}
                >
                  {nextBasis === "quarter" ? (en ? "Quarterly" : "분기") : en ? "Annual" : "연간"}
                </button>
              );
            })}
            <span className="ml-auto font-mono text-micro text-cv-termMuted">
              {en ? "SEC XBRL tagged periods only" : "SEC XBRL 태깅 기간만"}
            </span>
          </div>
        ) : (
          <p data-stock-financials-basis-single className="font-mono text-micro leading-snug text-cv-termMuted">
            {effectiveBasis === "annual"
              ? en
                ? "Annual filings only — no quarterly XBRL tags."
                : "연차 공시만 확인됩니다 — 분기 XBRL 태그 없음."
              : en
                ? "Quarterly filings only — no annual XBRL tags."
                : "분기 공시만 확인됩니다 — 연차 XBRL 태그 없음."}
          </p>
        )}

        {periods.length > 0 ? (
          <StockFinancialsStatementsTable
            periods={periods}
            basis={effectiveBasis}
            currency={currency}
            en={en}
          />
        ) : (
          <p data-stock-financials-no-statements className="font-mono text-micro text-cv-termMuted">
            {en ? "No statement periods returned — unconfirmed." : "받은 재무제표 기간이 없습니다 — 미확인."}
          </p>
        )}

        <section data-stock-financials-filings className="pt-1">
          <h4 className="font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-amberText">
            {en ? "Recent SEC filings" : "최근 제출 공시"}
          </h4>
          {filings.length === 0 ? (
            <p data-stock-financials-filings-empty className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
              {en ? "No recent filings received — unconfirmed." : "받은 최근 공시가 없습니다 — 미확인."}
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-cv-termLine rounded-[2px] border border-cv-termLine">
              {filings.map((filing) => {
                const href = filing.documentUrl || filing.indexUrl;
                const safeHref = /^https?:\/\//i.test(href) ? href : null;
                const formLabel = filing.form === "4" || filing.form === "4/A" ? `Form ${filing.form}` : filing.form;
                const categoryLabel =
                  SEC_FINANCIAL_FILING_LABELS[filing.category]?.[en ? "en" : "ko"] ?? filing.category;
                return (
                  <li
                    key={filing.id}
                    data-stock-financials-filing-row={filing.form}
                    className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 px-2 py-1.5 font-mono text-micro leading-snug"
                  >
                    <span className="shrink-0 rounded-[1px] border border-cv-amber/60 px-1 py-0.5 font-bold leading-none text-cv-amberText">
                      {formLabel}
                    </span>
                    <span className="shrink-0 tabular-nums text-cv-termMuted">
                      {filing.filingDate || "—"}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-cv-termMuted" title={categoryLabel}>
                      {categoryLabel}
                    </span>
                    {safeHref ? (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-stock-financials-filing={filing.form}
                        className="shrink-0 font-bold text-cv-amberText underline-offset-2 hover:underline"
                      >
                        {en ? "Open ↗" : "원문 열기 ↗"}
                      </a>
                    ) : (
                      <span className="shrink-0 text-cv-termMuted">—</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? "Filing links open the original SEC EDGAR document in a new tab."
              : "공시 링크는 SEC EDGAR 원문을 새 탭에서 엽니다."}
          </p>
        </section>

        <footer
          data-stock-financials-source
          className="border-t border-cv-termLine pt-2 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {en
            ? "SEC EDGAR (official public filings · not investment advice)"
            : "SEC EDGAR (공식 공개 자료 · 투자 권유 아님)"}
        </footer>
      </div>
    </div>
  );
}

export function StockFinancialsDrawerView({
  symbol,
  lang,
  target,
  state,
  onClose,
  onRetry,
  initialBasis,
}: StockFinancialsDrawerViewProps) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({
    open: true,
    onClose,
    initialFocus: "[data-stock-financials-close]",
  });

  const normalized = target.ticker || symbol.trim().toUpperCase();
  const displayName = tickerDisplayName(normalized, lang);
  const data = state.status === "ready" ? state.data : null;
  const readyForStatements = Boolean(data?.ok && data.supported && data.summary);

  if (target.kind === "excluded") return null;

  const effectiveState =
    target.kind === "foreign-equity"
      ? "foreign"
      : state.status === "loading"
        ? "loading"
        : state.status === "failed" || (state.status === "ready" && !data?.ok)
          ? "failed"
          : readyForStatements
            ? "ready"
            : "unsupported";
  const headerCompany = data?.companyName || displayName;

  return (
    <div
      className={`fixed inset-0 ${zc("gate")} flex bg-black/70`}
      data-ui-dismiss
      data-map-overlay
      data-stock-financials-drawer-backdrop
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={
          en ? `${normalized} SEC EDGAR financials` : `${normalized} SEC EDGAR 재무제표`
        }
        data-stock-financials-drawer={normalized}
        data-stock-financials-target={target.kind}
        data-stock-financials-state={effectiveState}
        className="relative ml-auto flex h-full w-full min-w-0 max-w-[32rem] flex-col border-l border-cv-termLine bg-cv-termBg text-cv-termText shadow-2xl"
      >
        <header className="flex shrink-0 items-start gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                data-stock-financials-badge
                className="inline-flex shrink-0 items-center gap-1 border border-cv-amber/70 px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none tracking-[0.08em] text-cv-amberText"
              >
                <span aria-hidden className="inline-block h-1.5 w-1.5 shrink-0 bg-cv-amber" />
                {target.kind === "foreign-equity"
                  ? en
                    ? "SEC EDGAR · NOT LISTED"
                    : "SEC EDGAR · 대상 외"
                  : "PRIMARY RECORD · SEC EDGAR"}
              </span>
              <span className="truncate font-mono text-micro leading-none text-cv-termMuted">
                {en ? "SEC EDGAR filings · financials" : "SEC EDGAR 공시 · 재무제표"}
              </span>
            </div>
            <h2 className="mt-1 min-w-0 truncate font-mono text-caption font-bold leading-snug text-cv-termText">
              {headerCompany}{" "}
              <span className="font-normal text-cv-termMuted">{normalized}</span>
            </h2>
          </div>
          <button
            type="button"
            data-stock-financials-close
            aria-label={en ? "Close stock financials" : "재무제표 닫기"}
            onClick={onClose}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro leading-none text-cv-termMuted transition hover:border-cv-amber/60 hover:text-cv-amberText motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {target.kind === "foreign-equity" ? (
            <StockFinancialsForeign symbol={normalized} market={target.market} en={en} />
          ) : state.status === "loading" ? (
            <StockFinancialsSkeleton en={en} />
          ) : state.status === "failed" ? (
            <StockFinancialsFailure code={state.code} en={en} onRetry={onRetry} />
          ) : readyForStatements && data ? (
            <StockFinancialsReadyBody payload={data} lang={lang} initialBasis={initialBasis} />
          ) : (
            <StockFinancialsUnsupported data={data} symbol={normalized} lang={lang} />
          )}
        </div>
      </aside>
    </div>
  );
}

export function StockFinancialsDrawer({
  symbol,
  lang,
  onClose,
}: {
  symbol: string;
  lang: LabelLanguage;
  onClose: () => void;
}) {
  const target = useMemo(() => resolveTraderFinancialsTarget(symbol), [symbol]);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [state, setState] = useState<StockFinancialsLoadState>(() => {
    if (target.kind !== "sec") return { status: "loading" };
    const cached = peekStockFinancialsClientCache(target.ticker);
    if (!cached) return { status: "loading" };
    return cached.ok ? { status: "ready", data: cached } : { status: "failed", code: "failed" };
  });

  useEffect(() => {
    if (target.kind !== "sec") return undefined;
    let alive = true;
    const cached = peekStockFinancialsClientCache(target.ticker);
    if (cached) {
      setState(cached.ok ? { status: "ready", data: cached } : { status: "failed", code: "failed" });
      return undefined;
    }
    setState({ status: "loading" });
    void loadStockFinancialsClient(target.ticker)
      .then((payload) => {
        if (!alive) return;
        setState(
          payload && payload.ok
            ? { status: "ready", data: payload }
            : { status: "failed", code: "failed" },
        );
      })
      .catch((error: unknown) => {
        if (!alive) return;
        if (error instanceof StockFinancialsClientError) {
          setState({ status: "failed", code: error.code, httpStatus: error.status });
        } else {
          setState({ status: "failed", code: "network" });
        }
      });
    return () => {
      alive = false;
    };
  }, [target, reloadNonce]);

  const retry = useCallback(() => setReloadNonce((value) => value + 1), []);

  return (
    <StockFinancialsDrawerView
      symbol={symbol}
      lang={lang}
      target={target}
      state={state}
      onClose={onClose}
      onRetry={retry}
    />
  );
}

/** 드로어 안쪽에서만 쓰는 표시용 export — 테스트가 같은 문구를 확인한다 */
export { foreignNotice };
