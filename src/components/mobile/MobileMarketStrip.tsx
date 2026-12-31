"use client";

import { useEffect, useMemo, useState } from "react";
import { useBannerMarkets } from "@/components/globe/polymarket/usePolymarketNewsLinks";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { visibleInterval } from "@/lib/visibleInterval";
import {
  buildMarketAssetGroups,
  formatMarketAssetChangeFor,
  marketAssetTone,
  topMovingAssets,
  type MarketAssetRow,
} from "@/lib/marketAssetBoard";
import { pickMarketMovers, type MarketMover } from "@/lib/marketMovers";
import { tickerDisplayName, type StockTickerItem } from "@/lib/stockTickers";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { MT, MT_NUM } from "@/components/mobile/mobileTerminal";

/**
 * 사건 탭 첫 화면의 「예측시장 · 자산」 스트립 — 2026-12-21.
 *
 * 데스크톱 첫 화면에는 있는 예측시장 급등·선물/옵션/환율 급변 줄이 폰에는 없어서,
 * 예측시장을 보려면 더보기 → 증시·물류까지 두 번 들어가야 했다. 이제 사건 탭 위쪽에서
 * 가장 크게 움직인 예측시장 한 건과 자산 세 건을 바로 보여 주고, 누르면 증시 탭으로 넘어간다.
 *
 * 값을 지어내지 않는다: 24시간 변동이 실제로 있는 마켓만 쓰고(`pickMarketMovers`),
 * 가격이 없는 자산은 빼고, 자료가 없으면 「불러오는 중」과 「자료 없음」을 가른다(0으로 채우지 않음).
 * 24시간 5%p 넘게 움직인 예측시장이 없으면 PM 줄은 숨긴다(2026-12-22 모바일 홈 다이어트).
 * 번역 요청은 보내지 않는다 — 예측시장 질문은 받은 원문 그대로 적는다.
 */

function deltaLabel(pp: number): string {
  const abs = Math.abs(pp);
  const text = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return `${pp >= 0 ? "+" : "−"}${text}%p`;
}

const TONE_TEXT = {
  up: "text-cv-up",
  down: "text-cv-down",
  flat: "text-cv-termMuted",
} as const;

export type MobileMarketStripViewProps = {
  lang: LabelLanguage;
  /** 아직 자료를 받는 중 — 빈 상태 문구를 「불러오는 중」과 「자료 없음」으로 가른다 */
  loading: boolean;
  /** 24시간 급변 1위 예측시장. 없으면 null */
  mover: MarketMover | null;
  /** 전일 대비 등락률 절댓값 상위 자산(최대 3) */
  assets: readonly MarketAssetRow[];
  onOpenMarkets: () => void;
};

/** 순수 화면 — 검사는 이 컴포넌트를 SSR로 그린다 */
export function MobileMarketStripView({
  lang,
  loading,
  mover,
  assets,
  onOpenMarkets,
}: MobileMarketStripViewProps) {
  const en = lang === "en";
  const up = mover ? mover.deltaPp >= 0 : false;

  return (
    <section
      aria-label={en ? "Prediction markets and assets" : "예측시장·자산"}
      data-mobile-market-strip
      className="shrink-0 border-b px-3 pb-1 pt-1.5"
      style={{ borderColor: MT.line, background: MT.bg }}
    >
      <div className="flex items-center gap-2">
        <h2 className={`min-w-0 truncate ${MT_NUM} text-micro font-bold uppercase tracking-[0.14em]`} style={{ color: MT.amber }}>
          {en ? "Prediction · Assets" : "예측시장 · 자산"}
        </h2>
        <button
          type="button"
          onClick={onOpenMarkets}
          data-mobile-market-strip-open
          className="ml-auto flex min-h-[44px] shrink-0 items-center gap-1 px-1 font-mono text-micro font-semibold text-cv-amberText active:opacity-80 motion-reduce:transition-none"
        >
          {en ? "Markets →" : "증시 전체 →"}
        </button>
      </div>

      {/* 24시간 5%p 이상 움직인 예측시장이 있을 때만 줄을 세운다 — 0건이면 빈 줄을 남기지 않고 숨긴다 */}
      {mover || loading ? (
        <button
          type="button"
          onClick={onOpenMarkets}
          data-mobile-market-strip-mover
          data-mobile-market-strip-state={mover ? "ready" : "loading"}
          className="flex min-h-[44px] w-full items-baseline gap-2 border-t px-0 py-1.5 text-left active:bg-cv-termLine/40 motion-reduce:transition-none"
          style={{ borderColor: MT.lineSoft }}
        >
          <span className="shrink-0 border border-cv-amber/60 px-1 font-mono text-micro font-bold leading-[1.4] text-cv-amberText">
            PM
          </span>
          {mover ? (
            <>
              <span className="min-w-0 flex-1 truncate text-micro font-semibold" style={{ color: MT.text }}>
                {mover.market.question}
              </span>
              <span className={`${MT_NUM} shrink-0 text-micro`} style={{ color: MT.text2 }}>
                Yes {Math.round(mover.market.probability * 100)}%
              </span>
              <span
                className={`${MT_NUM} shrink-0 text-micro font-bold ${up ? "text-cv-up" : "text-cv-down"}`}
                data-mobile-market-strip-delta
              >
                {deltaLabel(mover.deltaPp)} · 24h
              </span>
            </>
          ) : (
            <span className="min-w-0 flex-1 truncate font-mono text-micro" style={{ color: MT.muted }} data-mobile-market-strip-loading>
              {en ? "Loading prediction markets…" : "예측시장을 불러오는 중…"}
            </span>
          )}
        </button>
      ) : null}

      <button
        type="button"
        onClick={onOpenMarkets}
        data-mobile-market-strip-assets
        aria-label={en ? "Open markets: futures, options and FX" : "증시 열기: 선물·옵션·환율"}
        className="flex min-h-[44px] w-full items-center gap-2 overflow-x-auto whitespace-nowrap border-t pb-1 pt-1 text-left active:bg-cv-termLine/40 motion-reduce:transition-none [scrollbar-width:none]"
        style={{ borderColor: MT.lineSoft }}
      >
        <span className="shrink-0 font-mono text-micro font-bold uppercase tracking-[0.08em]" style={{ color: MT.muted }}>
          {en ? "FUT·FX" : "선물·환율"}
        </span>
        {assets.length > 0 ? (
          assets.map((row) => {
            const change = formatMarketAssetChangeFor(row, lang);
            const tone = marketAssetTone(change.direction);
            return (
              <span
                key={row.symbol}
                data-mobile-market-strip-asset={row.symbol}
                className="inline-flex shrink-0 items-baseline gap-1"
              >
                <span className="text-micro font-semibold" style={{ color: MT.text2 }}>
                  {tickerDisplayName(row.symbol, lang)}
                </span>
                <span className={`${MT_NUM} text-micro font-bold ${TONE_TEXT[tone]}`}>
                  {change.arrow ? `${change.arrow} ` : ""}
                  {change.text}
                </span>
              </span>
            );
          })
        ) : (
          <span className="shrink-0 font-mono text-micro" style={{ color: MT.muted }} data-mobile-market-strip-assets-empty>
            {loading
              ? en
                ? "Loading prices… unconfirmed"
                : "시세를 불러오는 중… 미확인"
              : en
                ? "No price available — unconfirmed"
                : "시세 자료 없음 — 미확인"}
          </span>
        )}
      </button>
    </section>
  );
}

/**
 * 사건 탭 첫 화면의 스트립(붙이는 쪽).
 * 첫 화면이 그려진 뒤 잠깐 뒤에 요청을 보내 첫 부팅의 사건 목록·지도 요청과 겹치지 않게 한다.
 */
export function MobileMarketStrip({
  lang,
  onOpenMarkets,
}: {
  lang: LabelLanguage;
  onOpenMarkets: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [tickersState, setTickersState] = useState<"loading" | "ready" | "failed">("loading");
  const [marketsWaited, setMarketsWaited] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  const markets = useBannerMarkets({ enabled: ready });

  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    const pull = () => {
      void loadStockTickers()
        .then((snapshot) => {
          if (!alive) return;
          setTickers(snapshot.tickers);
          setTickersState("ready");
        })
        .catch(() => {
          if (!alive) return;
          setTickersState((prev) => (prev === "ready" ? prev : "failed"));
        });
    };
    pull();
    const stop = visibleInterval(pull, 60_000);
    return () => {
      alive = false;
      stop();
    };
  }, [ready]);

  useEffect(() => {
    if (markets.length > 0) {
      setMarketsWaited(true);
      return undefined;
    }
    const timer = window.setTimeout(() => setMarketsWaited(true), 6_000);
    return () => window.clearTimeout(timer);
  }, [markets.length]);

  const mover = useMemo(() => {
    if (markets.length === 0) return null;
    return pickMarketMovers(markets, [], tickers, Date.now(), 1)[0] ?? null;
  }, [markets, tickers]);

  const assets = useMemo(() => {
    const all = buildMarketAssetGroups(tickers, "all").flatMap((group) => group.rows);
    return topMovingAssets(all, 3);
  }, [tickers]);

  if (!ready) return null;

  const loading = !marketsWaited || (tickersState === "loading" && assets.length === 0);

  return (
    <MobileMarketStripView
      lang={lang}
      loading={loading}
      mover={mover}
      assets={assets}
      onOpenMarkets={onOpenMarkets}
    />
  );
}

export default MobileMarketStrip;
