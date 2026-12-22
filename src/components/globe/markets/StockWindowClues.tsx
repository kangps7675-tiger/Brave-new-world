"use client";

import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import type { CompanyNewsItem } from "@/lib/companyNews";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { SecFinancialFiling, SecPolicyDocument } from "@/lib/secFinancials";
import {
  buildStockWindowClues,
  formatStockClueTime,
  stockWindowCluesEmpty,
  stockWindowCluesLiteNote,
  stockWindowCluesLoading,
  stockWindowCluesNewsFailed,
  stockWindowCluesNote,
  stockWindowCluesTitle,
  stockWindowCluesTruncatedCopy,
  stockWindowCluesWindowLabel,
} from "@/lib/stockWindowClues";

/**
 * 「최근 24~72h 동시간대 확인된 단서」 — 종목 등락 옆에 같은 시간대에 나온
 * SEC 8-K(6-K)·Form 4 공시, Federal Register·DoD 계약·OFAC 제재 등 공식 원문,
 * 확인 매체 기사(최신 2~3건)를 나란히 붙인다.
 *
 * 「상승 이유 · 하락 이유」 같은 인과 문구는 만들지 않는다. 72시간 창 밖 항목은
 * 아예 빼고, 남는 것이 없으면 「동시간대 확인된 공시·보도 없음」만 적는다.
 * 지어내는 값은 없다 — 항목마다 원문의 날짜/시각·출처·링크를 그대로 옮긴다.
 *
 * 자리: `SecFinancialsPanel.tsx`(데스크톱 자산 상세 카드·모바일 종목 상세·테마 기업 모달·
 * 시장 표 펼침 행이 모두 공유)의 요약 바로 위.
 */
export function StockWindowCluesView({
  ticker,
  lang,
  filings,
  policyDocs,
  officialRecords,
  news,
  newsStatus = "ready",
  ultraLite = false,
  now,
  maxItems,
  maxNews,
  windowMs,
}: {
  ticker: string;
  lang: LabelLanguage;
  filings?: readonly SecFinancialFiling[];
  policyDocs?: readonly SecPolicyDocument[];
  officialRecords?: readonly OfficialRecord[];
  news?: readonly CompanyNewsItem[];
  newsStatus?: "loading" | "ready" | "failed";
  ultraLite?: boolean;
  now: number | string | Date;
  maxItems?: number;
  maxNews?: number;
  windowMs?: number;
}) {
  const en = lang === "en";
  const symbol = ticker.trim().toUpperCase();
  // 경량 모드에서는 추가로 받아 오지 않은 보도·공식 피드를 빼고 이미 받은 SEC 공시만 쓴다
  const effectiveNews = ultraLite ? [] : news;
  const effectiveOfficialRecords = ultraLite ? [] : officialRecords;
  const clues = buildStockWindowClues({
    ticker: symbol,
    lang,
    filings,
    policyDocs,
    officialRecords: effectiveOfficialRecords,
    news: effectiveNews,
    now,
    maxItems,
    maxNews,
    windowMs,
  });

  const pendingNews = !ultraLite && newsStatus === "loading";
  const stateAttr =
    clues.items.length > 0 ? "ready" : pendingNews ? "loading" : "empty";

  return (
    <section
      data-stock-window-clues
      data-stock-window-clues-ticker={symbol}
      data-stock-window-clues-state={stateAttr}
      data-stock-window-clues-count={clues.items.length}
      aria-label={stockWindowCluesTitle(lang)}
      className="overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
    >
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-cv-termLine/70 bg-cv-termPanel px-2.5 py-1.5">
        <span className={DESK_LABEL}>{stockWindowCluesTitle(lang)}</span>
        <span className="font-mono text-micro text-cv-termMuted">
          {stockWindowCluesWindowLabel(lang)}
        </span>
        <span
          data-stock-window-clues-count-chip
          className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`}
        >
          {clues.items.length}
        </span>
      </header>

      {ultraLite ? (
        <p
          data-stock-window-clues-lite
          className="border-b border-cv-termLine/50 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {stockWindowCluesLiteNote(lang)}
        </p>
      ) : null}

      {clues.items.length > 0 ? (
        <ul data-stock-window-clues-list className="divide-y divide-cv-termLine/50">
          {clues.items.map((item) => {
            const safeLink = /^https?:\/\//i.test(item.url) ? item.url : null;
            return (
              <li
                key={item.id}
                data-stock-clue-item
                data-stock-clue-kind={item.kind}
                data-stock-clue-precision={item.precision}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-2.5 py-1 font-mono text-micro"
              >
                <span
                  data-stock-clue-badge
                  className="shrink-0 border border-cv-termLine px-1 font-bold leading-none text-cv-amberText"
                >
                  {item.badge}
                </span>
                <span className="min-w-0 flex-1 leading-snug text-cv-termText">
                  <span data-stock-clue-title>{item.title}</span>
                  {item.detail ? (
                    <span data-stock-clue-detail className="ml-1 text-cv-termMuted">
                      · {item.detail}
                    </span>
                  ) : null}
                </span>
                <span data-stock-clue-source className="shrink-0 text-cv-text2">
                  {item.source}
                </span>
                <time
                  dateTime={item.publishedAt}
                  data-stock-clue-time
                  className={`${DESK_NUM} shrink-0 text-cv-termMuted`}
                >
                  {formatStockClueTime(item.publishedAt, item.precision)}
                </time>
                {safeLink ? (
                  <a
                    href={safeLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-stock-clue-link
                    className="shrink-0 text-cv-amberText underline-offset-2 hover:underline"
                  >
                    {en ? "Open original ↗" : "원문 열기 ↗"}
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : pendingNews ? (
        <p
          data-stock-window-clues-loading
          className="px-2.5 py-1.5 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {stockWindowCluesLoading(lang)}
        </p>
      ) : (
        <div className="px-2.5 py-1.5">
          <p
            data-stock-window-clues-empty
            className="font-mono text-micro leading-snug text-cv-termMuted"
          >
            {stockWindowCluesEmpty(lang)}
          </p>
          {newsStatus === "failed" && !ultraLite ? (
            <p
              data-stock-window-clues-news-failed
              className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted"
            >
              {stockWindowCluesNewsFailed(lang)}
            </p>
          ) : null}
        </div>
      )}

      {clues.truncated ? (
        <p
          data-stock-window-clues-truncated
          className="border-t border-cv-termLine/50 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {stockWindowCluesTruncatedCopy(clues.items.length, clues.totalInWindow, lang)}
        </p>
      ) : null}

      {pendingNews && clues.items.length > 0 ? (
        <p
          data-stock-window-clues-news-loading
          className="border-t border-cv-termLine/50 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {stockWindowCluesLoading(lang)}
        </p>
      ) : null}

      <p
        data-stock-window-clues-note
        className="border-t border-cv-termLine/60 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted"
      >
        {stockWindowCluesNote(lang)}
      </p>
    </section>
  );
}

export default StockWindowCluesView;
