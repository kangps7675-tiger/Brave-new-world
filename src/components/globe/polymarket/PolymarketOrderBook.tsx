"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  annotateDepth,
  bookMetrics,
  BOOK_SHOW_LEVELS,
  WALL_USD,
  type DepthLevel,
  type OrderBook,
} from "@/lib/polymarket/clob";
import { DESK_NUM } from "@/components/globe/desk/DeskPanel";

/**
 * 호가창 — 프로 트레이딩 터미널처럼 읽는다.
 *
 * 위에서부터: 스프레드(¢·%) → 사려는 쪽과 팔려는 쪽 잔량 쏠림 바 → 팔려는 쪽 누적 깊이
 * → 중간값 → 사려는 쪽 누적 깊이 → ±2¢ 깊이·벽 요약.
 *
 * 막대는 그 칸 하나의 잔량이 아니라 **최우선가에서 그 칸까지 쌓인 누적 잔량**이다.
 * $10k가 넘는 한 칸은 «벽», 벽은 아니어도 여러 칸을 합쳐 $10k를 넘는 지점은 «$10k 누적»
 * 으로 표시한다. 값은 Polymarket CLOB이 준 그대로이고, 여기서 추정해 채우는 값은 없다.
 *
 * 주문 화면이 아니다. 값을 눌러도 아무 일도 일어나지 않는다.
 */

const BID_INK = "#1F6B62";
const ASK_INK = "#8E2A20";
const BID_FILL = "rgba(31,107,98,0.16)";
const ASK_FILL = "rgba(142,42,32,0.14)";
const WALL_FILL = "rgba(169,99,27,0.22)";

function pct(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

function sizeLabel(size: number): string {
  if (size >= 1_000_000) return `${(size / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (size >= 100_000) return `${Math.round(size / 1000)}k`;
  if (size >= 10_000) return `${(size / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (size >= 1000) return `${(size / 1000).toFixed(2).replace(/\.?0+$/, "")}k`;
  return `${Math.round(size)}`;
}

function usd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 10_000) return `$${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (value >= 1000) return `$${(value / 1000).toFixed(2).replace(/\.?0+$/, "")}k`;
  return `$${Math.round(value)}`;
}

function cents(value: number | null): string {
  if (value == null) return "—";
  return `${value.toFixed(1).replace(/\.0$/, "")}¢`;
}

function DepthRow({
  row,
  maxUsd,
  side,
  en,
}: {
  row: DepthLevel;
  maxUsd: number;
  side: "bid" | "ask";
  en: boolean;
}) {
  const width = maxUsd > 0 ? Math.max(1, Math.round((row.cumulativeUsd / maxUsd) * 100)) : 0;
  const ink = side === "bid" ? BID_INK : ASK_INK;
  const fill = row.wall ? WALL_FILL : side === "bid" ? BID_FILL : ASK_FILL;
  return (
    <div
      className="relative grid grid-cols-[2.9rem_1fr_3.1rem] items-baseline gap-x-1 px-1 py-[1px]"
      data-pm-depth={`${side}-${row.price}`}
      data-pm-wall={row.wall ? "1" : undefined}
      data-pm-sweep={row.sweep ? "1" : undefined}
    >
      <span
        aria-hidden
        className={`absolute inset-y-[1px] rounded-[1px] ${side === "bid" ? "left-0" : "right-0"}`}
        style={{ width: `${width}%`, background: fill }}
      />
      <span className={`relative ${DESK_NUM} text-micro font-semibold`} style={{ color: ink }}>
        {pct(row.price)}
      </span>
      <span className={`relative ${DESK_NUM} flex items-baseline gap-1 text-micro`} style={{ color: "#3A362E" }}>
        <span>{usd(row.cumulativeUsd)}</span>
        {row.wall ? (
          <span
            className="border px-1 font-mono text-micro font-bold"
            style={{ borderColor: "#A9631B", color: "#7A4713" }}
            title={en ? `One level of ${usd(row.usd)} or more` : `${usd(row.usd)} 이상 한 칸`}
          >
            {en ? `WALL ${usd(row.usd)}` : `벽 ${usd(row.usd)}`}
          </span>
        ) : row.sweep ? (
          <span className="font-mono text-micro" style={{ color: "#7A4713" }} title={en ? `Cumulative ${usd(WALL_USD)} reached here` : `여기까지 누적 ${usd(WALL_USD)}`}>
            {en ? "→ $10k" : "→ $10k"}
          </span>
        ) : null}
      </span>
      <span className={`relative ${DESK_NUM} text-right text-micro`} style={{ color: "#665E50" }}>
        {sizeLabel(row.size)}
      </span>
    </div>
  );
}

function ImbalanceBar({ lang, bidShare, bidUsd, askUsd }: { lang: LabelLanguage; bidShare: number | null; bidUsd: number; askUsd: number }) {
  const en = lang === "en";
  if (bidShare == null) {
    return (
      <div className="border-y px-1 py-1 text-micro" style={{ borderColor: "#DDD4C3", color: "#665E50" }}>
        {en ? "No resting size on either side." : "사려는 쪽·팔려는 쪽 모두 잔량이 없습니다."}
      </div>
    );
  }
  const askShare = Math.round((100 - bidShare) * 10) / 10;
  const lean = bidShare >= 60 ? "bid" : askShare >= 60 ? "ask" : "even";
  return (
    <div className="border-y px-1 py-1" style={{ borderColor: "#DDD4C3" }} data-pm-imbalance={bidShare.toFixed(1)}>
      <div className="flex items-baseline justify-between font-mono text-micro" style={{ color: "#5B4F3D" }}>
        <span style={{ color: BID_INK }}>
          {en ? "Bids" : "사려는 쪽"} {bidShare.toFixed(1)}%
        </span>
        <span style={{ color: "#5B4F3D" }}>
          {en ? "liquidity split" : "잔량 쏠림"} · {lean === "even" ? (en ? "even" : "균형") : lean === "bid" ? (en ? "bids lean" : "매수 우위") : en ? "asks lean" : "매도 우위"}
        </span>
        <span style={{ color: ASK_INK }}>
          {askShare.toFixed(1)}% {en ? "Asks" : "팔려는 쪽"}
        </span>
      </div>
      <div className="mt-0.5 flex h-2 w-full overflow-hidden border" style={{ borderColor: "#DDD4C3" }} aria-hidden>
        <span style={{ width: `${bidShare}%`, background: BID_INK }} />
        <span style={{ width: `${askShare}%`, background: ASK_INK }} />
      </div>
      <div className="mt-0.5 flex justify-between font-mono text-micro" style={{ color: "#665E50" }}>
        <span>{usd(bidUsd)}</span>
        <span>{usd(askUsd)}</span>
      </div>
    </div>
  );
}

/** 실시간 소켓이 안 붙을 때 주문서 위에 붙이는 한 줄. 붙어 있거나 연결 중이면 null */
export function orderBookLiveNotice(
  status: "live" | "polling" | "connecting" | "offline" | "idle",
  en: boolean,
  pollSeconds = 15,
): string | null {
  if (status === "polling") {
    return en
      ? `No live connection, so this refreshes every ${pollSeconds} s. A network that blocks Polymarket leaves it this way.`
      : `실시간 연결이 잡히지 않아 ${pollSeconds}초마다 새로 받습니다. 접속한 네트워크가 Polymarket 연결을 막으면 이렇게 됩니다.`;
  }
  if (status === "offline") {
    return en ? "Connection lost. Only the last values are shown." : "연결이 끊겼습니다. 마지막으로 받은 값만 보입니다.";
  }
  return null;
}

function LiveNotice({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="px-2 pb-1 text-micro" style={{ color: "#8A5A12" }} data-pm-live-notice>
      {text}
    </p>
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
  const notice = orderBookLiveNotice(status, en);
  if (!book || (book.bids.length === 0 && book.asks.length === 0)) {
    return (
      <div>
        <p className="px-2 py-1.5 text-micro text-[#665E50]">
          {status === "connecting"
            ? en
              ? "Connecting to the order book…"
              : "호가창에 연결하는 중…"
            : en
              ? "No order book received."
              : "호가창을 받지 못했습니다."}
        </p>
        <LiveNotice text={notice} />
      </div>
    );
  }

  const asks = annotateDepth(book.asks.slice(0, BOOK_SHOW_LEVELS), "ask");
  const bids = annotateDepth(book.bids.slice(0, BOOK_SHOW_LEVELS), "bid");
  const metrics = bookMetrics(book);
  const maxUsd = Math.max(
    asks[asks.length - 1]?.cumulativeUsd ?? 0,
    bids[bids.length - 1]?.cumulativeUsd ?? 0,
  );
  const mid = book.mid;
  const wallSummary =
    metrics.walls.bid + metrics.walls.ask > 0
      ? en
        ? `${metrics.walls.bid} bid · ${metrics.walls.ask} ask walls ≥ ${usd(WALL_USD)}`
        : `벽 ${metrics.walls.bid}개(사려는) · ${metrics.walls.ask}개(팔려는) — 칸당 ${usd(WALL_USD)} 이상`
      : en
        ? `No single wall ≥ ${usd(WALL_USD)}`
        : `${usd(WALL_USD)} 이상 벽 없음`;

  return (
    <div className="px-1.5 pb-1" data-pm-orderbook>
      <LiveNotice text={notice} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 px-0.5 pb-0.5 font-mono text-micro" style={{ color: "#5B4F3D" }}>
        <span>
          {en ? "Spread" : "스프레드"}{" "}
          <span style={{ color: "#141310" }}>{cents(metrics.spreadCents)}</span>
          {metrics.spreadPct != null ? <span style={{ color: "#665E50" }}> · {metrics.spreadPct.toFixed(1)}%</span> : null}
        </span>
        <span>
          {en ? "mid" : "중간값"} <span style={{ color: "#141310" }}>{mid == null ? "—" : pct(mid)}</span>
          <span style={{ color: "#665E50" }}> · {book.asOf ? `${new Date(book.asOf * 1000).toISOString().slice(11, 19)}Z` : "—"}</span>
        </span>
      </div>

      <ImbalanceBar lang={lang} bidShare={metrics.bidSharePct} bidUsd={book.depth.bidUsd} askUsd={book.depth.askUsd} />

      <div className="flex items-center justify-between px-1 pt-0.5 font-mono text-micro" style={{ color: ASK_INK }}>
        <span>{en ? "Asks · cumulative depth" : "팔려는 쪽 · 누적 깊이"}</span>
        <span>{asks.length > 0 ? `${en ? "top" : "최우선"} ${pct(asks[0]!.price)}` : "—"}</span>
      </div>
      <div className="flex flex-col">
        {asks.length === 0 ? (
          <p className="px-1 py-0.5 font-mono text-micro" style={{ color: "#665E50" }}>
            {en ? "No asks resting." : "팔려는 호가가 없습니다."}
          </p>
        ) : (
          [...asks].reverse().map((row) => (
            <DepthRow key={`ask-${row.price}`} row={row} maxUsd={maxUsd} side="ask" en={en} />
          ))
        )}
      </div>

      <div className="my-0.5 flex items-center gap-1 px-1">
        <span className="h-[1px] flex-1" style={{ background: "#DDD4C3" }} aria-hidden />
        <span className="font-mono text-micro" style={{ color: "#141310" }}>
          {mid == null ? "—" : pct(mid)}
        </span>
        <span className="h-[1px] flex-1" style={{ background: "#DDD4C3" }} aria-hidden />
      </div>

      <div className="flex items-center justify-between px-1 font-mono text-micro" style={{ color: BID_INK }}>
        <span>{en ? "Bids · cumulative depth" : "사려는 쪽 · 누적 깊이"}</span>
        <span>{bids.length > 0 ? `${en ? "top" : "최우선"} ${pct(bids[0]!.price)}` : "—"}</span>
      </div>
      <div className="flex flex-col">
        {bids.length === 0 ? (
          <p className="px-1 py-0.5 font-mono text-micro" style={{ color: "#665E50" }}>
            {en ? "No bids resting." : "사려는 호가가 없습니다."}
          </p>
        ) : (
          bids.map((row) => <DepthRow key={`bid-${row.price}`} row={row} maxUsd={maxUsd} side="bid" en={en} />)
        )}
      </div>

      <p className="mt-0.5 px-0.5 font-mono text-micro leading-snug" style={{ color: "#665E50" }}>
        {en
          ? `±${Math.round(book.depth.band * 100)}¢ depth: bids ${usd(book.depth.bidUsd)} · asks ${usd(book.depth.askUsd)} · ${wallSummary}`
          : `±${Math.round(book.depth.band * 100)}¢ 깊이: 사려는 쪽 ${usd(book.depth.bidUsd)} · 팔려는 쪽 ${usd(book.depth.askUsd)} · ${wallSummary}`}
      </p>
    </div>
  );
}
