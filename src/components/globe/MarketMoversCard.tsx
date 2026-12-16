"use client";

import { useEffect, useMemo, useState } from "react";
import { BreakingAssetChip } from "@/components/globe/FlashAlertOverlay";
import { LineIcon } from "@/components/ui/LineIcon";
import { useLeadPrices } from "@/hooks/useLeadPrices";
import { useTr } from "@/hooks/useTr";
import { focusBreakingMarket } from "@/lib/breakingMarketFocus";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { pickLeadSignals, type LeadReason, type LeadSignal } from "@/lib/marketLeadSignals";
import { hasTiming, leadTimingOf, TIMING_LOOKBACK_HOURS } from "@/lib/marketLeadTiming";
import { useKalshiFeed } from "@/components/globe/kalshi/useKalshiFeed";
import { formatSpreadPoints } from "@/lib/kalshi/match";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import { pickMarketMovers, pickSpreadBadges, type MarketMover, type MoverNews } from "@/lib/marketMovers";
import type { PolymarketHistoryPoint, PolymarketMarket } from "@/lib/polymarket/types";
import type { StockTickerItem } from "@/lib/stockTickers";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { zc } from "@/lib/uiStack";

/**
 * 첫 화면 「오늘 시장이 움직인 사안」 카드.
 *
 * 24시간 동안 예측시장 확률이 크게 움직인 사안 1~3건과, 같은 시간대에 그 질문에 걸린 속보,
 * 그 사안에 걸리는 자산 칩을 한 줄씩 보여 준다. 속보가 원인이라고 말하지 않고, 걸린 속보가
 * 없으면 「자료 없음」으로 적는다. 무엇을 사라는 말은 하지 않는다.
 * 고르는 규칙은 `lib/marketMovers`에 있다.
 */

const COLLAPSE_KEY = "straitdesk-market-movers-collapsed";
const TICKER_REFRESH_MS = 60_000;

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean): void {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0");
  } catch {
    /* 저장소가 막혀 있어도 카드는 그대로 동작한다 */
  }
}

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
}: {
  markets: readonly PolymarketMarket[];
  news: readonly MoverNews[];
  lang: LabelLanguage;
  onOpenMarket: (marketId: string) => void;
}) {
  const en = lang === "en";
  const [collapsed, setCollapsed] = useState(false);
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setCollapsed(readCollapsed());
  }, []);

  useEffect(() => {
    let alive = true;
    const pull = () => {
      void loadStockTickers()
        .then((snapshot) => {
          if (alive) setTickers(snapshot.tickers);
        })
        .catch(() => {});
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
  const kalshi = useKalshiFeed({ active: true });
  const spreads = useMemo(() => pickSpreadBadges(kalshi.matches, now), [kalshi.matches, now]);

  const tr = useTr(
    [
      ...movers.flatMap((m) => [m.market.question, m.cause?.title]),
      ...leads.flatMap((l) => [l.market.question, l.news.title]),
      ...spreads.map((m) => m.polymarketQuestion),
    ],
    lang,
  );

  if (movers.length === 0 && leads.length === 0 && spreads.length === 0) return null;

  const toggle = () => {
    setCollapsed((prev) => {
      writeCollapsed(!prev);
      return !prev;
    });
  };

  return (
    <aside
      data-market-movers
      aria-label={en ? "Markets that moved today" : "오늘 시장이 움직인 사안"}
      className={`cv-desktop-only pointer-events-auto fixed left-16 top-16 w-[19.5rem] border border-cv-line/50 bg-cv-layer/90 text-cv-text shadow-xl backdrop-blur-xl ${zc("mapControl")}`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        className="flex w-full items-center gap-1.5 px-2.5 py-2 text-left"
      >
        <LineIcon name="trend" size={14} />
        <span className="min-w-0 flex-1 text-caption font-bold leading-none">
          {en ? "Markets that moved in 24h" : "오늘 시장이 움직인 사안"}
        </span>
        <span className="font-mono text-micro text-cv-text3">{movers.length + leads.length + spreads.length}</span>
      </button>
      {collapsed ? null : (
        <div className="border-t border-cv-line/40">
          {leads.length > 0 ? (
            <ul className="divide-y divide-cv-info/25 border-b border-cv-line/30 bg-cv-info/10" data-market-leads>
              {leads.map((lead) => (
                <LeadRow
                  key={lead.market.id}
                  lead={lead}
                  prices={leadPrices[lead.market.id]}
                  en={en}
                  lang={lang}
                  tr={tr}
                  now={now}
                  onOpenMarket={onOpenMarket}
                />
              ))}
            </ul>
          ) : null}
          {spreads.length > 0 ? (
            <ul className="divide-y divide-cv-warn/25 border-b border-cv-line/30 bg-cv-warn/10" data-market-spreads>
              {spreads.map((match) => (
                <SpreadRow key={match.polymarketId} match={match} en={en} tr={tr} onOpenMarket={onOpenMarket} />
              ))}
            </ul>
          ) : null}
          <ul className="divide-y divide-cv-line/30">
            {movers.map((mover) => (
              <MoverRow
                key={mover.market.id}
                mover={mover}
                en={en}
                lang={lang}
                tr={tr}
                now={now}
                onOpenMarket={onOpenMarket}
              />
            ))}
          </ul>
          <p className="border-t border-cv-line/30 px-2.5 py-1.5 text-micro leading-snug text-cv-text3">
            {en
              ? "A linked headline is not proof it moved the price. The reason and timing lines are facts read from the data, not a verdict on cause. Headline time is when we received it, which can be later than the report. Sources: Polymarket, Kalshi."
              : "붙은 속보가 가격을 움직였다는 뜻은 아닙니다. 잠잠한 이유·시점 줄은 자료에서 읽은 사실이며 원인을 단정하지 않습니다. 속보 시각은 우리가 받은 시각이라 실제 보도보다 늦을 수 있습니다. 출처는 Polymarket과 Kalshi입니다."}
          </p>
        </div>
      )}
    </aside>
  );
}

function MoverRow({
  mover,
  en,
  lang,
  tr,
  now,
  onOpenMarket,
}: {
  mover: MarketMover;
  en: boolean;
  lang: LabelLanguage;
  tr: (s: string) => string;
  now: number;
  onOpenMarket: (marketId: string) => void;
}) {
  const { market, deltaPp, cause, chips } = mover;
  const up = deltaPp >= 0;
  return (
    <li className="px-2.5 py-2" data-market-mover={market.id}>
      <button
        type="button"
        onClick={() => onOpenMarket(market.id)}
        className="block w-full text-left"
        title={en ? "Open this market" : "이 마켓 열기"}
      >
        <span className="block text-caption font-semibold leading-snug text-cv-text">
          {tr(market.question)}
        </span>
        <span className="mt-1 flex items-baseline gap-2 font-mono text-micro leading-none">
          <span className="text-cv-text2">
            Yes {Math.round(market.probability * 100)}%
          </span>
          <span className={`font-bold tabular-nums ${up ? "text-cv-ok" : "text-cv-danger"}`}>
            {deltaLabel(deltaPp)}
          </span>
          <span className="text-cv-text3">{en ? "24h" : "24시간"}</span>
        </span>
      </button>
      <p className="mt-1.5 text-micro leading-snug text-cv-text2">
        {cause ? (
          <>
            <span className="font-bold text-cv-text">
              {en ? "Headline in the same window" : "같은 시간대 속보"}
            </span>
            <span className="text-cv-text3">
              {" · "}
              {[cause.source, ageLabel(cause.ageHours, en)].filter(Boolean).join(" · ")}
            </span>
            <span className="mt-0.5 block text-cv-text2">{tr(cause.title)}</span>
          </>
        ) : (
          <>
            <span className="font-bold text-cv-text">{en ? "No data" : "자료 없음"}</span>
            <span className="text-cv-text3">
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
function LeadRow({
  lead,
  prices,
  en,
  lang,
  tr,
  now,
  onOpenMarket,
}: {
  lead: LeadSignal;
  prices: PolymarketHistoryPoint[] | null | undefined;
  en: boolean;
  lang: LabelLanguage;
  tr: (s: string) => string;
  now: number;
  onOpenMarket: (marketId: string) => void;
}) {
  const { market, news, deltaPp, chips, reasons } = lead;
  const timing = timingLines(prices, news.at, now, en);
  const age = news.ageMinutes < 60 ? (en ? `${news.ageMinutes}m ago` : `${news.ageMinutes}분 전`) : ageLabel(news.ageMinutes / 60, en);
  return (
    <li className="px-2.5 py-2" data-market-lead={market.id}>
      <span className="font-mono text-micro font-bold leading-none text-cv-info">
        {en ? "Headline first, market still quiet" : "속보는 떴고 마켓은 아직 잠잠"}
      </span>
      <p className="mt-1 text-micro leading-snug text-cv-text2">
        <span className="text-cv-text3">{[news.source, age].filter(Boolean).join(" · ")}</span>
        <span className="mt-0.5 block text-caption font-semibold text-cv-text">{tr(news.title)}</span>
      </p>
      <button
        type="button"
        onClick={() => onOpenMarket(market.id)}
        className="mt-1.5 block w-full text-left"
        title={en ? "Open this market" : "이 마켓 열기"}
      >
        <span className="block text-micro leading-snug text-cv-text2">{tr(market.question)}</span>
        <span className="mt-0.5 flex items-baseline gap-2 font-mono text-micro leading-none">
          <span className="text-cv-text2">Yes {Math.round(market.probability * 100)}%</span>
          <span className="tabular-nums text-cv-text3">{deltaLabel(deltaPp)}</span>
          <span className="text-cv-text3">{en ? "24h" : "24시간"}</span>
        </span>
      </button>
      {timing ? (
        <ul className="mt-1 space-y-0.5 font-mono text-micro leading-snug text-cv-text2" data-lead-timing>
          {timing.map((line) => (
            <li key={line}>· {line}</li>
          ))}
        </ul>
      ) : null}
      <ul className="mt-1 space-y-0.5 text-micro leading-snug text-cv-text3" data-lead-reasons>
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
function SpreadRow({
  match,
  en,
  tr,
  onOpenMarket,
}: {
  match: KalshiSpreadMatch;
  en: boolean;
  tr: (s: string) => string;
  onOpenMarket: (marketId: string) => void;
}) {
  const pct = (p: number) => `${Math.round(p * 100)}%`;
  return (
    <li className="px-2.5 py-2" data-market-spread={match.polymarketId}>
      <span className="font-mono text-micro font-bold leading-none text-cv-warn">
        {en ? "Two markets disagree" : "두 시장 값이 벌어짐"}
      </span>
      <button
        type="button"
        onClick={() => onOpenMarket(match.polymarketId)}
        className="mt-1 block w-full text-left text-caption font-semibold leading-snug text-cv-text"
        title={en ? "Open this market" : "이 마켓 열기"}
      >
        {tr(match.polymarketQuestion)}
      </button>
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
