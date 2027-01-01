"use client";

import { memo, useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import { formatTickerPrice, tickerDisplayName } from "@/lib/stockTickers";
import { changeTone, formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { TraderWatchlistStrip } from "@/components/globe/TraderWatchlistStrip";
import { useTraderCardArrival } from "@/components/globe/traderWall/useTraderCardArrival";
import { resolveTraderFinancialsTarget } from "@/lib/marketsAssetFinancials";
import {
  TRADER_WALL_MINI_TICKERS,
  formatWallChangePct,
  formatWallClock,
  formatWallNewsAgo,
  formatWallNewsTime,
  wallQuoteTone,
  type TraderWallNewsItem,
  type TraderWallNewsKind,
  type TraderWallNewsModel,
  type TraderWallTopBet,
} from "@/lib/traderWall";

/**
 * 「3 트레이더창」 좌·우 칼럼 조각들.
 *
 * 전부 `memo` 이고 props가 시세 폴링과 분리돼 있다(뉴스·폴리마켓은 뉴스 스트림이 바뀔 때만,
 * 시계는 자기 타이머로만). 그래서 30초 시세 폴링 때 이 칼럼들은 다시 그리지 않는다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

/* ── 기준 시각(KST / ET) + [속 보] 배지 ──────────────────────── */

export const TraderWallClock = memo(function TraderWallClock({
  lang,
  running = true,
}: {
  lang: LabelLanguage;
  running?: boolean;
}) {
  const en = lang === "en";
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!running) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const clock = formatWallClock(now);
  return (
    <div data-trader-wall-clock className="min-w-0" aria-label={en ? "Reference time" : "기준 시각"}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-micro font-semibold uppercase tracking-[0.1em] text-cv-termMuted">
          {en ? "Reference time" : "기준 시각"}
        </span>
        <span
          data-trader-breaking-badge
          className="shrink-0 rounded-[2px] bg-cv-amber px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-[#140c02]"
        >
          {en ? "FLASH" : "속 보"}
        </span>
      </div>
      <p
        data-wall-clock-kst
        suppressHydrationWarning
        className="mt-1 font-mono text-caption font-bold leading-tight tabular-nums text-cv-termText"
      >
        {clock.kstLine}
      </p>
      <p
        data-wall-clock-et
        suppressHydrationWarning
        className="font-mono text-micro leading-tight tabular-nums text-cv-termMuted"
      >
        {clock.etLine}
      </p>
    </div>
  );
});

/* ── 좌측: 카테고리별 1줄 속보 불릿 ─────────────────────────── */

const NEWS_KINDS: readonly { kind: TraderWallNewsKind; ko: string; en: string }[] = [
  { kind: "international", ko: "국제 뉴스", en: "World news" },
  { kind: "energy", ko: "에너지", en: "Energy" },
  { kind: "crypto", ko: "암호화폐", en: "Crypto" },
];

export const TraderNewsBullets = memo(function TraderNewsBullets({
  lang,
  model,
  onOpenDetail,
}: {
  lang: LabelLanguage;
  model: TraderWallNewsModel;
  onOpenDetail: (item: TraderWallNewsItem) => void;
}) {
  const en = lang === "en";
  const now = Date.now();
  /** 좌측 속보 불릿 id 들 — 뉴스 모델이 갱신돼 새 id가 들어온 것만 흰 깜빡임 → 적재 모션(초기 로드 0건) */
  const bulletIds = useMemo(
    () => NEWS_KINDS.flatMap(({ kind }) => model[kind].map((item) => item.id)),
    [model],
  );
  const arriving = useTraderCardArrival(bulletIds);
  return (
    <div data-trader-news-bullets className="flex min-h-0 flex-col gap-1.5">
      {NEWS_KINDS.map(({ kind, ko, en: enLabel }) => {
        const items = model[kind];
        return (
          <section key={kind} data-news-group={kind} className="min-w-0">
            <h2 className="font-mono text-micro font-bold leading-none text-cv-info">
              {en ? `[${enLabel}]` : `[${ko}]`}
            </h2>
            {items.length === 0 ? (
              <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted">
                {en ? "Nothing received yet." : "수신된 속보가 없습니다."}
              </p>
            ) : (
              <ul className="mt-0.5 space-y-0.5">
                {items.map((item) => (
                  <li
                    key={item.id}
                    data-trader-card-arrive={arriving.has(item.id) ? "1" : undefined}
                    className={`relative min-w-0 rounded-[2px] ${arriving.has(item.id) ? "cv-trader-card-arrive" : ""}`}
                  >
                    <button
                      type="button"
                      data-news-bullet={item.id}
                      data-news-kind={kind}
                      title={`${item.title}${item.source ? ` · ${item.source}` : ""}`}
                      onClick={() => onOpenDetail(item)}
                      className={`flex w-full min-w-0 items-baseline gap-1 text-left text-micro leading-snug text-cv-termText transition-colors hover:text-cv-amberText motion-reduce:transition-none ${FOCUS_RING}`}
                    >
                      <span aria-hidden className="shrink-0 text-cv-termMuted">
                        ›
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <p className="mt-auto truncate font-mono text-micro leading-none text-cv-termMuted" data-news-received>
        {en ? `${model.received} items received` : `받은 기사 ${model.received}건`}
        {model.international[0] ? (
          <>
            {" · "}
            {formatWallNewsAgo(model.international[0].at, now, lang)}
          </>
        ) : null}
      </p>
    </div>
  );
});

/* ── 좌측 하단: 핵심 종목 미니 카드 ─────────────────────────── */

export const TraderMiniTickers = memo(function TraderMiniTickers({
  lang,
  tickers,
  onSelectSymbol,
}: {
  lang: LabelLanguage;
  tickers: ReadonlyMap<string, StockTickerItem>;
  /** 개별 주식(미국 상장·비미국 상장 모두)을 누르면 재무제표/미지원 안내 드로어를 연다 */
  onSelectSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  return (
    <section data-trader-mini-tickers aria-label={en ? "Key tickers" : "핵심 종목"} className="min-w-0">
      <h2 className="font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-termMuted">
        {en ? "Key tickers" : "핵심 종목"}
      </h2>
      <ul className="mt-1 grid grid-cols-2 gap-px">
        {TRADER_WALL_MINI_TICKERS.map((symbol) => {
          const row = tickers.get(symbol);
          const pct = row && !row.stale ? row.changePercent : null;
          const tone = wallQuoteTone(pct);
          const toneClass =
            tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted";
          const target = resolveTraderFinancialsTarget(symbol);
          const canOpen = Boolean(onSelectSymbol) && target.kind !== "excluded";
          const body = (
            <>
              <p className="truncate font-mono text-micro font-semibold leading-tight text-cv-termText">
                {tickerDisplayName(symbol, lang)}
              </p>
              <p className="mt-0.5 flex items-baseline justify-between gap-1 font-mono text-micro leading-none">
                <span className="truncate tabular-nums text-cv-text2">
                  {row ? formatTickerPrice(row.price) : en ? "Unverified" : "미확인"}
                </span>
                <span data-mini-ticker-change className={`shrink-0 font-bold tabular-nums ${toneClass}`}>
                  {row ? formatWallChangePct(pct) : "—"}
                </span>
              </p>
            </>
          );
          return (
            <li
              key={symbol}
              data-mini-ticker={symbol}
              data-mini-ticker-target={target.kind}
              className="min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-1"
            >
              {canOpen ? (
                <button
                  type="button"
                  data-mini-ticker-open={symbol}
                  onClick={() => onSelectSymbol?.(symbol)}
                  aria-label={`${tickerDisplayName(symbol, lang)} ${symbol} — ${
                    target.kind === "foreign-equity"
                      ? en
                        ? "open SEC support notice"
                        : "SEC 지원 안내 열기"
                      : en
                        ? "open SEC EDGAR financials"
                        : "SEC EDGAR 재무제표 열기"
                  }`}
                  className={`block w-full min-w-0 rounded-[1px] text-left ${FOCUS_RING}`}
                >
                  {body}
                </button>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
});

/* ── 우측: #주요 뉴스 TOP 3 ─────────────────────────────────── */

export const TraderTopNews = memo(function TraderTopNews({
  lang,
  items,
  onOpenDetail,
}: {
  lang: LabelLanguage;
  items: readonly TraderWallNewsItem[];
  onOpenDetail: (item: TraderWallNewsItem) => void;
}) {
  const en = lang === "en";
  return (
    <section data-trader-top-news aria-label={en ? "Top news" : "주요 뉴스"} className="min-w-0">
      <h2 className="font-mono text-meta font-bold leading-none text-cv-termText"># {en ? "Top news" : "주요 뉴스"}</h2>
      {items.length === 0 ? (
        <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
          {en ? "No top news yet." : "아직 받은 주요 뉴스가 없습니다."}
        </p>
      ) : (
        <ol className="mt-1 space-y-1">
          {items.map((item, index) => {
            const stamp = formatWallNewsTime(item.pubDate);
            return (
              <li key={item.id} className="min-w-0">
                <button
                  type="button"
                  data-top-news={index + 1}
                  data-top-news-item={item.id}
                  title={item.title}
                  onClick={() => onOpenDetail(item)}
                  className={`flex w-full min-w-0 items-baseline gap-1.5 text-left transition-colors hover:text-cv-amberText motion-reduce:transition-none ${FOCUS_RING}`}
                >
                  <span className="shrink-0 font-mono text-caption font-bold leading-none tabular-nums text-cv-amberText">
                    {index + 1}.
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-micro font-semibold leading-snug text-cv-termText">
                      {item.title}
                    </span>
                    <span className="mt-0.5 block truncate font-mono text-micro leading-none text-cv-termMuted">
                      {[item.source, stamp].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
});

/* ── 우측: 폴리마켓 핵심 베팅 TOP ────────────────────────────── */

export const TraderPolymarketTop = memo(function TraderPolymarketTop({
  lang,
  bets,
  onOpenMarket,
  onOpenFullWindow,
}: {
  lang: LabelLanguage;
  bets: readonly TraderWallTopBet[];
  onOpenMarket: (marketId: string) => void;
  onOpenFullWindow?: () => void;
}) {
  const en = lang === "en";
  return (
    <section data-trader-polymarket aria-label={en ? "Polymarket top bets" : "폴리마켓 핵심 베팅"} className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-termMuted">
          Polymarket · 24h {en ? "volume top" : "거래대금 TOP"}
        </h2>
        {onOpenFullWindow ? (
          <button
            type="button"
            data-trader-polymarket-window
            onClick={onOpenFullWindow}
            className={`shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1 py-0.5 font-mono text-micro leading-none text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-amberText ${FOCUS_RING}`}
          >
            {en ? "Window ↗" : "전체 창 ↗"}
          </button>
        ) : null}
      </div>
      {bets.length === 0 ? (
        <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
          {en ? "No Polymarket markets received yet." : "받은 폴리마켓 마켓이 없습니다."}
        </p>
      ) : (
        <ul className="mt-1 space-y-1">
          {bets.map((bet) => {
            const tone = changeTone(bet.change24h);
            const deltaClass =
              tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted";
            return (
              <li key={bet.id} className="min-w-0">
                <button
                  type="button"
                  data-trader-polymarket-row={bet.id}
                  title={bet.question}
                  onClick={() => onOpenMarket(bet.id)}
                  className={`block w-full min-w-0 text-left transition-colors hover:text-cv-amberText motion-reduce:transition-none ${FOCUS_RING}`}
                >
                  <span className="flex items-baseline gap-1.5">
                    <span className="line-clamp-2 min-w-0 flex-1 text-micro font-semibold leading-snug text-cv-termText">
                      {bet.question}
                    </span>
                    <span className="shrink-0 font-mono text-meta font-bold leading-none tabular-nums text-cv-termText">
                      {formatProbabilityPercent(bet.probability)}
                    </span>
                    <span className={`shrink-0 font-mono text-micro font-bold leading-none tabular-nums ${deltaClass}`}>
                      {formatChangePoints(bet.change24h)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
        {en ? "Source Polymarket · not investment advice" : "출처 Polymarket · 투자 권유 아님"}
      </p>
    </section>
  );
});

/* ── 우측: 내 관심종목 (기존 스트립 재사용) ─────────────────── */

export const TraderWatchlistSection = memo(function TraderWatchlistSection({
  lang,
}: {
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  return (
    <section data-trader-watchlist-section aria-label={en ? "My watchlist" : "내 관심종목"} className="min-w-0">
      <h2 className="font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-termMuted">
        {en ? "My watchlist" : "내 관심종목"}
      </h2>
      <div className="mt-1 min-w-0">
        <TraderWatchlistStrip lang={lang} variant="desktop" />
      </div>
    </section>
  );
});
