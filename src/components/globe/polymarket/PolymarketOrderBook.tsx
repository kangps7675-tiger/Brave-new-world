"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { BOOK_SHOW_LEVELS, type BookLevel, type OrderBook } from "@/lib/polymarket/clob";
import { DESK_HAIRLINE, DESK_NUM } from "@/components/globe/desk/DeskPanel";

/**
 * 호가창 — 사람들이 Yes를 몇 센트에 사려 하고 팔려 하는지 보여 준다.
 * 스프레드가 벌어져 있으면 확률을 한 값으로 말하기 어렵다는 뜻이라 같이 적는다.
 * 주문 화면이 아니다. 값을 눌러도 아무 일도 일어나지 않는다.
 */

function pct(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

function sizeLabel(size: number): string {
  if (size >= 100_000) return `${Math.round(size / 1000)}k`;
  if (size >= 10_000) return `${(size / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (size >= 1000) return `${(size / 1000).toFixed(2).replace(/\.?0+$/, "")}k`;
  return `${Math.round(size)}`;
}

function usd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1000) return `$${(value / 1000).toFixed(1)}k`;
  return `$${Math.round(value)}`;
}

function LadderRow({
  level,
  cumulative,
  maxCumulative,
  side,
  lang,
}: {
  level: BookLevel;
  cumulative: number;
  maxCumulative: number;
  side: "bid" | "ask";
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  const width = maxCumulative > 0 ? Math.max(2, Math.round((cumulative / maxCumulative) * 100)) : 0;
  const bar = side === "bid" ? "bg-emerald-400/15" : "bg-rose-400/15";
  const text = side === "bid" ? "text-emerald-200/90" : "text-rose-200/90";
  return (
    <div className="relative grid grid-cols-[3.4rem_1fr_auto] items-baseline gap-x-1 px-0.5 py-[1px]">
      <span
        aria-hidden
        className={`absolute inset-y-0 ${side === "bid" ? "left-0" : "right-0"} ${bar}`}
        style={{ width: `${width}%` }}
      />
      <span className={`relative ${DESK_NUM} text-micro font-semibold ${text}`}>{pct(level.price)}</span>
      <span className={`relative ${DESK_NUM} text-micro text-right text-amber-100/80`}>{sizeLabel(level.size)}</span>
      <span className="relative text-micro text-amber-200/40">{en ? "sh" : "주"}</span>
    </div>
  );
}

export function PolymarketOrderBook({
  lang,
  book,
  status,
}: {
  lang: LabelLanguage;
  book: OrderBook | null;
  status: "live" | "polling" | "connecting" | "offline" | "idle";
}) {
  const en = lang === "en";
  if (!book || (book.bids.length === 0 && book.asks.length === 0)) {
    return (
      <p className="px-2 py-1.5 text-micro text-amber-200/50">
        {status === "connecting"
          ? en
            ? "Connecting to the order book…"
            : "호가창에 연결하는 중…"
          : en
            ? "No order book received."
            : "호가창을 받지 못했습니다."}
      </p>
    );
  }

  const asks = book.asks.slice(0, BOOK_SHOW_LEVELS);
  const bids = book.bids.slice(0, BOOK_SHOW_LEVELS);
  const askCum = asks.reduce<number[]>((acc, level, i) => {
    acc.push((acc[i - 1] ?? 0) + level.size);
    return acc;
  }, []);
  const bidCum = bids.reduce<number[]>((acc, level, i) => {
    acc.push((acc[i - 1] ?? 0) + level.size);
    return acc;
  }, []);
  const maxCum = Math.max(askCum[askCum.length - 1] ?? 0, bidCum[bidCum.length - 1] ?? 0);

  return (
    <div className="px-1.5 pb-1">
      <div className="flex items-center justify-between px-0.5 pb-0.5 text-micro text-amber-200/45">
        <span>{en ? "Asks · price / size" : "팔려는 쪽 · 가격 / 잔량"}</span>
        <span className={`${DESK_NUM}`}>{book.asOf ? `${new Date(book.asOf * 1000).toISOString().slice(11, 19)}Z` : ""}</span>
      </div>
      <div className="flex flex-col">
        {[...asks].reverse().map((level, idx) => {
          const i = asks.length - 1 - idx;
          return (
            <LadderRow
              key={`ask-${level.price}`}
              level={level}
              cumulative={askCum[i] ?? 0}
              maxCumulative={maxCum}
              side="ask"
              lang={lang}
            />
          );
        })}
      </div>
      <div className={`my-0.5 flex items-center justify-between border-y ${DESK_HAIRLINE} px-1 py-0.5`}>
        <span className="text-micro text-amber-200/55">{en ? "Spread" : "스프레드"}</span>
        <span className={`${DESK_NUM} text-micro text-amber-50`}>
          {book.spread == null ? "—" : `${(book.spread * 100).toFixed(1)}¢`}
          {book.bestBid != null && book.bestAsk != null ? (
            <span className="ml-1.5 text-amber-200/55">
              {pct(book.bestBid)} / {pct(book.bestAsk)}
            </span>
          ) : null}
        </span>
      </div>
      <div className="flex flex-col">
        {bids.map((level, i) => (
          <LadderRow
            key={`bid-${level.price}`}
            level={level}
            cumulative={bidCum[i] ?? 0}
            maxCumulative={maxCum}
            side="bid"
            lang={lang}
          />
        ))}
      </div>
      <p className="mt-0.5 px-0.5 text-micro text-amber-200/40">
        {en ? `±${Math.round(book.depth.band * 100)}¢ depth: bids ${usd(book.depth.bidUsd)} · asks ${usd(book.depth.askUsd)}` : `±${Math.round(book.depth.band * 100)}¢ 깊이: 사려는 쪽 ${usd(book.depth.bidUsd)} · 팔려는 쪽 ${usd(book.depth.askUsd)}`}
      </p>
    </div>
  );
}
