"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { SecFinancialsDialog } from "@/components/globe/markets/SecFinancialsPanel";
import { isSecFinancialsEligibleTicker } from "@/lib/secFinancials";
import {
  formatTickerChangePercent,
  formatTickerPrice,
  MARKET_GROUPS,
  pickRelatedTickers,
  STOCK_TICKER_SYMBOLS,
  theaterMarketBlurb,
  tickerChangeTone,
  tickerDisplayName,
  yahooQuoteUrl,
  tradingViewSymbolUrl,
  type StockTickerItem,
  type TheaterMarketFilter,
} from "@/lib/stockTickers";
import { theaterAssetNote } from "@/lib/theaterAssets";
import { THEATER_CHIP_LABELS, type IntelTheaterFilter } from "@/lib/news/theaterMap";
import {
  pickDiverseTickerNews,
  viewpointLabel,
  type TickerRelatedNewsPick,
} from "@/lib/news/tickerRelatedNews";
import type { NewsStreamItem } from "@/lib/news/types";
import { liveTickerPollMs } from "@/lib/liveRenderGuard";
import { loadWatchSymbols, toggleWatchSymbol } from "@/lib/watchlistPrefs";
import { useLocale } from "@/contexts/LocaleContext";
import { useNewsStreamContext } from "@/components/BottomIntelStack";
import { SovereignRatesPanel } from "@/components/SovereignRatesPanel";
import { listDatabentoSpikes } from "@/lib/tickerSpikeTelegraph";
import { TICKER_SPIKE_THRESHOLD_PERCENT } from "@/lib/news/intelStackMode";
import { SHOW_INVESTMENT_UI } from "@/lib/investmentUi";
import {
  getBreakingMarketFocus,
  subscribeBreakingMarketFocus,
} from "@/lib/breakingMarketFocus";
import {
  axisTimesWithQuote,
  breakingPinLabel,
  eventPinPoint,
  pinFraction,
  sparklinePoints,
} from "@/lib/breakingMarketLink";

type StockTickersResponse = {
  tickers?: StockTickerItem[];
  receivedAt?: string;
  error?: string;
};

const TONE_CLASS = {
  up: "text-emerald-400",
  down: "text-rose-400",
  flat: "text-slate-400",
} as const;

const SPARKLINE_STROKE = {
  up: "#34d399",
  down: "#fb7185",
  flat: "#94a3b8",
} as const;

function TickerSparkline({
  data,
  tone,
  large,
  pinAt,
  pinTimes,
  lang = "ko",
}: {
  data: number[];
  tone: keyof typeof SPARKLINE_STROKE;
  large?: boolean;
  /** 속보 핀 시각(epoch ms) — 이 카드가 지금 가리키는 자산일 때만 넘어온다 */
  pinAt?: number | null;
  pinTimes?: number[];
  lang?: "ko" | "en";
}) {
  const width = large ? 120 : 72;
  const height = large ? 36 : 28;

  if (data.length < 2) {
    return <span className={`block w-full rounded bg-white/5 ${large ? "h-9" : "h-7"}`} />;
  }

  const points = sparklinePoints(data, width, height, 2);
  if (!points) {
    return <span className={`block w-full rounded bg-white/5 ${large ? "h-9" : "h-7"}`} />;
  }
  const pin =
    pinAt != null && large
      ? eventPinPoint(data, pinTimes, pinAt, width, height, 2)
      : null;
  const fraction = pinAt != null ? pinFraction(pinTimes, pinAt) : null;
  const pinLabel = pinAt != null ? breakingPinLabel(pinAt, lang) : null;
  const pointList = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <div className="relative">
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full"
        aria-hidden
      >
        <polyline
          fill="none"
          stroke={SPARKLINE_STROKE[tone]}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pointList}
        />
        {pin ? (
          <g data-market-card-pin>
            <title>{pinLabel}</title>
            <line
              x1={pin.x}
              x2={pin.x}
              y1={0}
              y2={height}
              stroke="#f59e0b"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
            <circle cx={pin.x} cy={pin.y} r="2.4" fill="#f59e0b" />
          </g>
        ) : null}
      </svg>
      {pin && fraction != null && pinLabel ? (
        <span
          data-market-card-pin-label
          className="pointer-events-none absolute -top-0.5 whitespace-nowrap text-micro font-bold leading-none text-amber-300"
          style={{
            left: `${(fraction * 100).toFixed(2)}%`,
            transform:
              fraction < 0.25 ? "translateX(0)" : fraction > 0.75 ? "translateX(-100%)" : "translateX(-50%)",
          }}
        >
          {pinLabel}
        </span>
      ) : null}
    </div>
  );
}

const VIEWPOINT_CHIP: Record<TickerRelatedNewsPick["viewpoint"], string> = {
  bullish: "bg-emerald-400/15 text-emerald-200",
  bearish: "bg-rose-400/15 text-rose-200",
  macro: "bg-sky-400/15 text-sky-200",
};

function MarketCardNewsDropdown({
  picks,
  lang,
}: {
  picks: TickerRelatedNewsPick[];
  lang: "ko" | "en";
}) {
  const { localizedTitle } = useNewsStreamContext();
  const [open, setOpen] = useState(false);
  const count = picks.length;
  const label =
    lang === "en"
      ? count > 0
        ? `Key news · ${count} viewpoints`
        : "Key news"
      : count > 0
        ? `핵심 뉴스 · 시각 ${count}`
        : "핵심 뉴스";

  return (
    <div className="mt-1 border-t border-white/5 pt-1.5">
      <button
        type="button"
        aria-expanded={open}
        disabled={count === 0}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-1 rounded-md px-1 py-1 text-left text-micro font-medium text-emerald-200/75 transition hover:bg-white/5 hover:text-emerald-100 disabled:cursor-default disabled:opacity-45"
      >
        <span className="truncate">{label}</span>
        <span aria-hidden className="shrink-0 text-emerald-300/50">
          {count === 0 ? "—" : open ? "▴" : "▾"}
        </span>
      </button>
      {open && count > 0 ? (
        <ul className="mt-1 space-y-1.5">
          {picks.map(({ item, viewpoint }) => (
            <li key={item.id}>
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-lg border border-emerald-400/10 bg-black/30 px-2 py-1.5 transition hover:border-emerald-300/25 hover:bg-emerald-950/40"
              >
                <div className="flex flex-wrap items-center gap-1">
                  <span
                    className={`rounded px-1 py-px text-micro font-semibold ${VIEWPOINT_CHIP[viewpoint]}`}
                  >
                    {viewpointLabel(viewpoint, lang)}
                  </span>
                  <span className="truncate text-micro text-slate-500">{item.source}</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-meta leading-snug text-slate-100/90">
                  {localizedTitle(item)}
                </p>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {open && count === 0 ? (
        <p className="px-1 py-1 text-micro text-slate-500">
          {lang === "en" ? "No related headlines yet." : "관련 헤드라인이 아직 없습니다."}
        </p>
      ) : null}
    </div>
  );
}

function MarketCard({
  item,
  highlight,
  watched,
  onToggleWatch,
  watchLabel,
  unwatchLabel,
  yahooLabel,
  lang,
  relatedNews,
  pin,
}: {
  item: StockTickerItem;
  highlight?: boolean;
  watched?: boolean;
  onToggleWatch?: (symbol: string) => void;
  watchLabel: string;
  unwatchLabel: string;
  yahooLabel: string;
  lang: "ko" | "en";
  relatedNews: TickerRelatedNewsPick[];
  /** 속보 배너의 자산 칩에서 부른 자산이면 그 속보 시점 — 스파크라인에 핀을 꽂는다 */
  pin?: { at: number; times: number[] } | null;
}) {
  const tone = tickerChangeTone(item.changePercent);
  const name = tickerDisplayName(item.symbol, lang);
  const [secOpen, setSecOpen] = useState(false);

  return (
    <div
      className={`flex min-w-0 flex-col gap-2 rounded-xl border px-3 py-3 ${
        highlight
          ? "border-emerald-400/35 bg-emerald-950/30 shadow-[0_0_20px_rgba(52,211,153,0.08)]"
          : "border-emerald-400/15 bg-black/25"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-emerald-50/95" title={item.symbol}>
          {name}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {onToggleWatch ? (
            <button
              type="button"
              onClick={() => onToggleWatch(item.symbol)}
              aria-label={watched ? unwatchLabel : watchLabel}
              className={`rounded px-1.5 py-0.5 text-xs transition ${
                watched
                  ? "bg-amber-400/20 text-amber-200"
                  : "text-slate-500 hover:bg-white/10 hover:text-amber-200"
              }`}
            >
              {watched ? "★" : "☆"}
            </button>
          ) : null}
          <span className={`text-xs font-mono font-semibold ${TONE_CLASS[tone]}`}>
            {formatTickerChangePercent(item.changePercent)}
          </span>
        </div>
      </div>
      <TickerSparkline
        data={item.sparkline}
        tone={tone}
        large
        lang={lang}
        pinAt={pin?.at ?? null}
        pinTimes={pin?.times}
      />
      <div className="flex items-end justify-between gap-2">
        <span className="font-mono text-base font-medium text-slate-50">
          {formatTickerPrice(item.price)}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {isSecFinancialsEligibleTicker(item.symbol) ? (
            <button
              type="button"
              onClick={() => setSecOpen(true)}
              data-sec-financials-open={item.symbol}
              aria-haspopup="dialog"
              className="shrink-0 rounded border border-emerald-400/30 px-1.5 py-0.5 text-micro font-medium text-emerald-200/90 transition hover:border-emerald-300/60 hover:text-emerald-100"
            >
              {lang === "en" ? "SEC financials" : "SEC 재무 요약"}
            </button>
          ) : null}
          <a
            href={yahooQuoteUrl(item.symbol)}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-micro text-emerald-300/80 underline-offset-2 hover:text-emerald-200 hover:underline"
            title={`${yahooLabel} · ${item.symbol}`}
          >
            Yahoo ↗
          </a>
          <a
            href={tradingViewSymbolUrl(item.symbol)}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-micro text-sky-300/75 underline-offset-2 hover:text-sky-200 hover:underline"
            title={`TradingView · ${item.symbol} · not advice`}
          >
            TV ↗
          </a>
        </div>
      </div>
      <MarketCardNewsDropdown picks={relatedNews} lang={lang} />
      {secOpen && typeof document !== "undefined"
        ? createPortal(
            <SecFinancialsDialog ticker={item.symbol} lang={lang} onClose={() => setSecOpen(false)} />,
            document.body,
          )
        : null}
    </div>
  );
}

function SkeletonGrid({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="h-[108px] animate-pulse rounded-xl bg-white/5" />
      ))}
    </div>
  );
}

type IntelRelatedMarketsPanelProps = {
  theaterFilter: IntelTheaterFilter;
  fullPage?: boolean;
  /** 경제 뉴스 시트 상단 — 증시 + RSS 통합 */
  embedInNews?: boolean;
  /** 키워드 필터 (symbol·label) */
  searchQuery?: string;
  /** 카드 드롭다운용 뉴스 풀 (verified + stateMedia) */
  newsItems?: NewsStreamItem[];
};

function matchesTickerSearch(item: StockTickerItem, query: string, lang: "ko" | "en" = "ko"): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const name = tickerDisplayName(item.symbol, lang).toLowerCase();
  return (
    name.includes(q) ||
    item.label.toLowerCase().includes(q) ||
    item.symbol.toLowerCase().includes(q)
  );
}

function IntelRelatedMarketsPanelInner({
  theaterFilter,
  fullPage = false,
  embedInNews = false,
  searchQuery = "",
  newsItems = [],
}: IntelRelatedMarketsPanelProps) {
  const { lang, t } = useLocale();
  const [tickers, setTickers] = useState<StockTickerItem[] | null>(null);
  const [quoteAt, setQuoteAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [watchSymbols, setWatchSymbols] = useState<string[]>([]);
  const marketFocus = useSyncExternalStore(
    subscribeBreakingMarketFocus,
    getBreakingMarketFocus,
    getBreakingMarketFocus,
  );

  useEffect(() => {
    setWatchSymbols(loadWatchSymbols());
  }, []);

  const handleToggleWatch = useCallback((symbol: string) => {
    setWatchSymbols(toggleWatchSymbol(symbol));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/stock-tickers", { cache: "no-store" });
      const data = (await res.json()) as StockTickersResponse;
      if (res.ok && Array.isArray(data.tickers) && data.tickers.length > 0) {
        setTickers(data.tickers);
        const receivedAtMs = data.receivedAt ? Date.parse(data.receivedAt) : NaN;
        setQuoteAt(Number.isFinite(receivedAtMs) ? receivedAtMs : null);
      }
    } catch {
      // keep last good values
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), liveTickerPollMs());
    return () => window.clearInterval(timer);
  }, [refresh]);

  const newsPool = useMemo(() => {
    const economy = newsItems.filter((i) => i.feedTopic === "economy");
    return economy.length > 0 ? economy : newsItems;
  }, [newsItems]);
  const newsBySymbol = useMemo(() => {
    const map = new Map<string, TickerRelatedNewsPick[]>();
    for (const entry of STOCK_TICKER_SYMBOLS) {
      map.set(entry.symbol, pickDiverseTickerNews(entry.symbol, newsPool, 3));
    }
    return map;
  }, [newsPool]);

  const marketFilter = theaterFilter as TheaterMarketFilter;
  const allTickers = useMemo(
    () =>
      tickers ??
      STOCK_TICKER_SYMBOLS.map((item) => ({
        ...item,
        price: null,
        changePercent: null,
        sparkline: [],
        sparklineAt: [],
      })),
    [tickers],
  );

  const bySymbol = useMemo(() => new Map(allTickers.map((t) => [t.symbol, t])), [allTickers]);
  const related = pickRelatedTickers(allTickers, marketFilter, "economy");
  const relatedSet = useMemo(() => new Set(related.map((t) => t.symbol)), [related]);
  const filteredRelated = useMemo(
    () => related.filter((item) => matchesTickerSearch(item, searchQuery, lang)),
    [related, searchQuery, lang],
  );
  const watchItems = useMemo(
    () =>
      watchSymbols
        .map((symbol) => bySymbol.get(symbol))
        .filter((t): t is StockTickerItem => t != null),
    [watchSymbols, bySymbol],
  );
  const hasSearch = searchQuery.trim().length > 0;

  const spikeItems = useMemo(() => {
    const spikes = listDatabentoSpikes(allTickers, TICKER_SPIKE_THRESHOLD_PERCENT);
    return spikes
      .map((s) => bySymbol.get(s.symbol))
      .filter((t): t is StockTickerItem => t != null);
  }, [allTickers, bySymbol]);

  const titleSuffix =
    theaterFilter === "all" ? "" : ` · ${THEATER_CHIP_LABELS[theaterFilter]}`;

  const cardPropsFor = useCallback(
    (symbol: string) => {
      const focused = marketFocus && marketFocus.symbol === symbol ? marketFocus : null;
      return {
        onToggleWatch: handleToggleWatch,
        watchLabel: t("addWatch"),
        unwatchLabel: t("removeWatch"),
        yahooLabel: t("openYahoo"),
        lang,
        relatedNews: newsBySymbol.get(symbol) ?? [],
        pin: focused
          ? {
              at: focused.at,
              times: axisTimesWithQuote(bySymbol.get(symbol)?.sparklineAt, quoteAt),
            }
          : null,
      };
    },
    [handleToggleWatch, t, lang, newsBySymbol, marketFocus, bySymbol, quoteAt],
  );

  const marketBody = (
    <>
      <div
        className={`border-b border-emerald-400/15 px-4 py-3 ${
          embedInNews ? "bg-emerald-950/30" : "bg-emerald-950/25"
        }`}
      >
        <p className={`font-semibold text-emerald-50 ${embedInNews ? "text-sm" : "text-sm"}`}>
          {embedInNews ? "증시 · 매크로" : `지경학 연관 시세${titleSuffix}`}
        </p>
        <p className="mt-1 text-xs leading-5 text-emerald-200/60">
          {theaterAssetNote(marketFilter, lang, "economy")}
          {embedInNews
            ? " · 카드 ▾에서 상승·하락·매크로 시각 뉴스 3건"
            : " · 공급망·회랑과 나란히 보는 선물·매크로"}
        </p>
        <p className="mt-1 text-micro text-slate-500">{t("marketsNotAdvice")}</p>
      </div>

      <div className={`space-y-5 ${embedInNews ? "px-3 py-3" : "px-4 py-4"}`}>
        {!hasSearch && spikeItems.length > 0 ? (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-rose-300/90">
              {t("marketsSpikeNow")}
            </h3>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {spikeItems.map((item) => (
                <MarketCard
                  key={`spike-${item.symbol}`}
                  item={item}
                  highlight
                  watched={watchSymbols.includes(item.symbol)}
                  {...cardPropsFor(item.symbol)}
                />
              ))}
            </div>
          </section>
        ) : null}

        {!hasSearch ? <SovereignRatesPanel compact /> : null}

        {!hasSearch ? (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-300/90">
              {t("watchlistLabel")}
            </h3>
            {watchItems.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {watchItems.map((item) => (
                  <MarketCard
                    key={`watch-${item.symbol}`}
                    item={item}
                    highlight
                    watched
                    {...cardPropsFor(item.symbol)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-meta text-slate-500">{t("watchlistEmpty")}</p>
            )}
          </section>
        ) : null}

        {hasSearch ? (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
              검색 결과
            </h3>
            {loading && !tickers ? (
              <SkeletonGrid count={4} />
            ) : filteredRelated.length > 0 ||
              allTickers.some((t) => matchesTickerSearch(t, searchQuery, lang)) ? (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {allTickers
                  .filter((item) => matchesTickerSearch(item, searchQuery, lang))
                  .map((item) => (
                    <MarketCard
                      key={item.symbol}
                      item={item}
                      highlight={relatedSet.has(item.symbol)}
                      watched={watchSymbols.includes(item.symbol)}
                      {...cardPropsFor(item.symbol)}
                    />
                  ))}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500">
                &quot;{searchQuery.trim()}&quot; 검색 결과가 없습니다.
              </p>
            )}
          </section>
        ) : null}

        {!hasSearch && theaterFilter !== "all" && related.length > 0 ? (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
              이 전장 핵심 연관
            </h3>
            {loading && !tickers ? (
              <SkeletonGrid count={related.length} />
            ) : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                {related.map((item) => (
                  <MarketCard
                    key={item.symbol}
                    item={item}
                    highlight
                    watched={watchSymbols.includes(item.symbol)}
                    {...cardPropsFor(item.symbol)}
                  />
                ))}
              </div>
            )}
          </section>
        ) : null}

        {!hasSearch
          ? MARKET_GROUPS.map((group) => {
              const items = group.symbols
                .map((symbol) => bySymbol.get(symbol))
                .filter((t): t is StockTickerItem => t != null);
              if (items.length === 0) return null;

              return (
                <section key={group.id}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {lang === "en" ? group.labelEn : group.label}
                  </h3>
                  {loading && !tickers ? (
                    <SkeletonGrid count={items.length} />
                  ) : (
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                      {items.map((item) => (
                        <MarketCard
                          key={item.symbol}
                          item={item}
                          highlight={theaterFilter !== "all" && relatedSet.has(item.symbol)}
                          watched={watchSymbols.includes(item.symbol)}
                          {...cardPropsFor(item.symbol)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })
          : null}
      </div>

      <p className={`text-micro text-slate-500 ${embedInNews ? "px-3 pb-3" : "px-4 pb-4"}`}>
        {t("marketsDatabentoFooter")}
      </p>
    </>
  );

  if (fullPage || embedInNews) {
    return (
      <div
        className={
          embedInNews
            ? "intel-scroll-y"
            : "intel-scroll-y flex min-h-0 flex-1 flex-col"
        }
      >
        {marketBody}
      </div>
    );
  }

  return (
    <section className="shrink-0 border-t-2 border-emerald-400/25 bg-emerald-950/20">
      <div className="border-b border-emerald-400/15 px-4 py-2.5">
        <p className="text-xs font-semibold text-emerald-100">주요 연관 시세{titleSuffix}</p>
        <p className="mt-0.5 text-meta text-emerald-200/55">{theaterMarketBlurb(marketFilter, "economy")}</p>
      </div>
      <div className="px-4 py-3">
        {loading && !tickers ? (
          <SkeletonGrid count={6} />
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {related.map((item) => (
              <MarketCard
                key={item.symbol}
                item={item}
                watched={watchSymbols.includes(item.symbol)}
                {...cardPropsFor(item.symbol)}
              />
            ))}
          </div>
        )}
        <p className="mt-2 text-micro text-slate-500">Yahoo · Databento · 10분 캐시</p>
      </div>
    </section>
  );
}

/** 투자·시장 화면은 일단 숨긴다 — `SHOW_INVESTMENT_UI`(실험실 플래그)일 때만 보인다. */
export function IntelRelatedMarketsPanel(props: IntelRelatedMarketsPanelProps) {
  if (!SHOW_INVESTMENT_UI) return null;
  return <IntelRelatedMarketsPanelInner {...props} />;
}
