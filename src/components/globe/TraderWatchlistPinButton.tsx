"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { MAX_TRADER_WATCH_PINS, type TraderPinKind } from "@/lib/traderWatchlist";
import { useTraderWatchlist } from "@/lib/useTraderWatchlist";

/**
 * ☆/★ 핀 토글 — 시장 격자 칸, 폰 시장 줄, 자산 상세 카드, 화약고 줄, 예측시장 줄에
 * 작게 붙어 한 번에 관심 목록에 고정하고 해제한다.
 *
 * 버튼은 줄 바깥 형제로 둔다(버튼 안에 버튼을 넣지 않는다). 클릭이 부모의
 * 펼치기·접기로 번지지 않게 전파를 막는다.
 */

export function TraderWatchlistPinButton({
  kind,
  id,
  label,
  lang,
  className = "",
}: {
  kind: TraderPinKind;
  id: string;
  label?: string;
  lang: LabelLanguage;
  className?: string;
}) {
  const en = lang === "en";
  const { isPinned, togglePin, pins, loaded } = useTraderWatchlist();
  const pinned = isPinned(kind, id);
  const full = pins.length >= MAX_TRADER_WATCH_PINS && !pinned;
  const aria = pinned
    ? en
      ? "Unpin from my watchlist"
      : "관심 목록에서 핀 해제"
    : full
      ? en
        ? `Watchlist is full (${MAX_TRADER_WATCH_PINS})`
        : `관심 목록이 가득 찼습니다 (최대 ${MAX_TRADER_WATCH_PINS}개)`
      : en
        ? "Pin to my watchlist"
        : "관심 목록에 핀 고정";

  return (
    <button
      type="button"
      data-trader-pin={kind}
      data-trader-pin-id={id}
      data-trader-pin-on={pinned ? "1" : "0"}
      data-trader-pin-ready={loaded ? "1" : "0"}
      aria-pressed={pinned}
      aria-label={aria}
      title={aria}
      disabled={full}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (full) return;
        togglePin(kind, id, label);
      }}
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border font-mono text-micro leading-none transition ${
        pinned
          ? "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText"
          : "border-cv-termLine/70 bg-cv-termBg/70 text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-amberText"
      } disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      <span aria-hidden>{pinned ? "★" : "☆"}</span>
    </button>
  );
}

export default TraderWatchlistPinButton;
