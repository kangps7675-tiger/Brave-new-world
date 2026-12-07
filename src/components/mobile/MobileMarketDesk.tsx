"use client";

import { useEffect, useMemo, useState } from "react";
import { FinintTicker } from "@/components/FinintTicker";
import { GscpiGaugeFromData } from "@/components/GscpiGaugeFromData";
import { SovereignRatesPanel } from "@/components/SovereignRatesPanel";
import { liveTickerPollMs } from "@/lib/liveRenderGuard";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  formatTickerChangePercent,
  formatTickerPrice,
  MARKET_GROUPS,
  pickRelatedTickers,
  tickerChangeTone,
  tickerDisplayName,
  type StockTickerItem,
} from "@/lib/stockTickers";

const PAPER = "#F5EFE4";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

/** 초크포인트 통과량이 이만큼(%) 이상 줄면 눈에 띄게 */
const STRESS_DROP_PCT = 12;

const SPARKLINE_STROKE = {
  up: "#1F7A4D",
  down: "#B03A2E",
  flat: "#6B6459",
} as const;

const TONE_TEXT = {
  up: "#1F7A4D",
  down: "#B03A2E",
  flat: "#5B4F3D",
} as const;

const CHOKE_LABELS: Record<string, { ko: string; en: string }> = {
  "choke-hormuz": { ko: "호르무즈 해협", en: "Strait of Hormuz" },
  "choke-suez": { ko: "수에즈 운하", en: "Suez Canal" },
  "choke-bab-el-mandeb": { ko: "바브엘만데브 해협", en: "Bab el-Mandeb" },
  "choke-malacca": { ko: "믈라카 해협", en: "Malacca Strait" },
  "choke-taiwan": { ko: "대만 해협", en: "Taiwan Strait" },
  "choke-panama": { ko: "파나마 운하", en: "Panama Canal" },
  "choke-bosporus": { ko: "보스포루스 해협", en: "Bosporus" },
  "choke-gibraltar": { ko: "지브롤터 해협", en: "Gibraltar" },
  "choke-good-hope": { ko: "희망봉", en: "Cape of Good Hope" },
};

type ChokeTransit = { changePct: number | null; latestDate?: string | null };
type PortWatchResp = { transits?: Record<string, ChokeTransit> };

function Sparkline({ data, tone }: { data: number[]; tone: keyof typeof SPARKLINE_STROKE }) {
  const width = 88;
  const height = 28;
  if (data.length < 2) {
    return <span className="block h-7 w-full max-w-[88px] rounded" style={{ background: RULE }} />;
  }
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data
    .map((value, index) => {
      const x = (index / (data.length - 1)) * width;
      const y = height - ((value - min) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const area = `0,${height} ${points} ${width},${height}`;
  const stroke = SPARKLINE_STROKE[tone];
  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="h-7 w-full max-w-[7.5rem]"
      aria-hidden
    >
      <polygon fill={stroke} fillOpacity="0.12" points={area} />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

function MarketRow({ item, lang }: { item: StockTickerItem; lang: LabelLanguage }) {
  const tone = tickerChangeTone(item.changePercent);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_minmax(4.5rem,7.5rem)_auto] items-center gap-2.5 px-3 py-2">
      <div className="min-w-0">
        <p className="truncate text-meta font-semibold leading-tight" style={{ color: INK }}>
          {tickerDisplayName(item.symbol, lang)}
        </p>
        <p className="mt-0.5 truncate text-micro" style={{ color: MUTED }}>
          {item.symbol}
        </p>
      </div>
      <div className="flex min-w-0 justify-center">
        <Sparkline data={item.sparkline} tone={tone} />
      </div>
      <div className="min-w-[4.25rem] text-right">
        <p className="text-meta font-semibold tabular-nums leading-tight" style={{ color: INK }}>
          {formatTickerPrice(item.price)}
        </p>
        <p
          className="mt-0.5 text-micro tabular-nums leading-tight"
          style={{ color: TONE_TEXT[tone] }}
        >
          {formatTickerChangePercent(item.changePercent)}
        </p>
      </div>
    </li>
  );
}

function Block({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="mt-2.5 overflow-hidden rounded-sm border" style={{ borderColor: RULE, background: "#FBF6EA" }}>
      <div className="border-b px-3 py-1.5" style={{ borderColor: RULE }}>
        <p className="text-micro font-bold uppercase tracking-wider" style={{ color: INK }}>
          {title}
        </p>
        {note ? (
          <p className="mt-0.5 text-micro" style={{ color: MUTED }}>
            {note}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export type MobileMarketDeskProps = { lang: LabelLanguage };

/**
 * 증시·물류 화면 — 더보기에서 연다.
 * 데스크톱의 증시·지경학 화면에서 폰에 필요한 것만 순서대로 모은 한 장이다.
 */
export function MobileMarketDesk({ lang }: MobileMarketDeskProps) {
  const en = lang === "en";
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [transits, setTransits] = useState<Record<string, ChokeTransit>>({});

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/stock-tickers", { cache: "no-store" });
        const data = (await res.json()) as { tickers?: StockTickerItem[] };
        if (!cancelled && Array.isArray(data.tickers)) setTickers(data.tickers);
      } catch {
        /* 지난 값을 그대로 둔다 */
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), liveTickerPollMs());
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/portwatch", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as PortWatchResp;
        if (!cancelled && data.transits) setTransits(data.transits);
      } catch {
        /* 화면은 나머지를 그린다 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const marketGroups = useMemo(() => {
    const bySymbol = new Map(tickers.map((t) => [t.symbol, t]));
    return MARKET_GROUPS.map((group) => ({
      ...group,
      items: group.symbols
        .map((symbol) => bySymbol.get(symbol))
        .filter((t): t is StockTickerItem => t != null),
    })).filter((group) => group.items.length > 0);
  }, [tickers]);

  const economyRelated = useMemo(() => pickRelatedTickers(tickers, "all", "conflict"), [tickers]);

  const stressedChokes = useMemo(
    () =>
      Object.entries(transits)
        .map(([id, t]) => ({ id, changePct: t.changePct }))
        .filter((c) => c.changePct != null && c.changePct <= -STRESS_DROP_PCT)
        .sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0)),
    [transits],
  );

  return (
    <div className="h-full overflow-y-auto px-3 pb-5 pt-1" style={{ background: PAPER }} data-mobile-market-desk>
      <Block
        title={en ? "Major equity indices" : "주요 주가지수"}
        note={en ? "Prices refresh about every 15 minutes (Yahoo delayed quotes)." : "주가는 약 15분마다 갱신됩니다 (Yahoo 지연 시세)."}
      >
        {marketGroups.length === 0 ? (
          <p className="px-3 py-5 text-center text-micro" style={{ color: MUTED }}>
            {en ? "Loading market data" : "증시 데이터 불러오는 중"}
          </p>
        ) : (
          <div>
            {marketGroups.map((group) => (
              <div key={group.id}>
                <p
                  className="border-b px-3 py-1 text-micro font-semibold uppercase tracking-wider"
                  style={{ borderColor: RULE, color: MUTED }}
                >
                  {en ? group.labelEn : group.label}
                </p>
                <ul className="divide-y" style={{ borderColor: RULE }}>
                  {group.items.map((item) => (
                    <MarketRow key={item.symbol} item={item} lang={lang} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Block>

      <Block title={en ? "Sovereign rates" : "국채 금리"}>
        <div className="px-3 py-2">
          <SovereignRatesPanel compact />
        </div>
      </Block>

      <Block title={en ? "Geo-economics gauge" : "지경학 지표"}>
        <div className="px-2 py-2">
          <GscpiGaugeFromData lang={lang} />
          <FinintTicker />
        </div>
      </Block>

      {economyRelated.length > 0 ? (
        <Block
          title={en ? "Related markets" : "연관 증시"}
          note={en ? "Energy, shipping, chips. About 15 minutes." : "에너지·해운·반도체. 약 15분 갱신."}
        >
          <ul className="divide-y" style={{ borderColor: RULE }}>
            {economyRelated.slice(0, 12).map((item) => (
              <MarketRow key={item.symbol} item={item} lang={lang} />
            ))}
          </ul>
        </Block>
      ) : null}

      {stressedChokes.length > 0 ? (
        <Block title={en ? "Chokepoint transits down" : "해협 통과량 감소"}>
          <ul className="divide-y" style={{ borderColor: RULE }}>
            {stressedChokes.slice(0, 6).map((c) => (
              <li key={c.id} className="flex items-center justify-between px-3 py-2 text-meta">
                <span style={{ color: INK }}>{CHOKE_LABELS[c.id]?.[en ? "en" : "ko"] ?? c.id}</span>
                <span className="font-semibold tabular-nums" style={{ color: "#B03A2E" }}>
                  {Math.round(c.changePct ?? 0)}%
                </span>
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
    </div>
  );
}

export default MobileMarketDesk;
