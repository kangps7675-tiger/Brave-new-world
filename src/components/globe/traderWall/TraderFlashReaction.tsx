"use client";

import { memo, useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { HeroBreakingItem } from "@/lib/news/types";
import { tickerDisplayName } from "@/lib/stockTickers";
import { computeFlashReaction, formatReactionValue } from "@/lib/flashReaction";
import type { WallHistoryPayload } from "@/lib/traderWall";

/**
 * 금융 속보 배너 아래 「발표 이후 변동」 1줄.
 *
 * 월이 이미 받은 15분 봉으로 핵심 5개 자산(나스닥 선물·달러·미 10년·금·WTI)이 속보 발행 뒤
 * 얼마나 움직였는지만 보인다. 발행 15분 전에는 「집계 중」, 봉이 없으면(휴장 등) 그 자산은 빼고
 * 하나도 없으면 줄을 그리지 않는다. 원인은 따지지 않는다. 새 호출·번역 0건.
 */
export const TraderFlashReaction = memo(function TraderFlashReaction({
  hero,
  history,
  lang,
}: {
  hero: HeroBreakingItem;
  history: ReadonlyMap<string, { payload: WallHistoryPayload | null } | undefined>;
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  // 이 줄만 1분마다 다시 계산한다(월 전체를 다시 그리지 않는다)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);
  const reaction = useMemo(() => {
    const bySymbol = new Map<string, WallHistoryPayload["points"] | null>();
    for (const [symbol, entry] of history) bySymbol.set(symbol, entry?.payload?.points ?? null);
    return computeFlashReaction(Date.parse(hero.pubDate), bySymbol, now);
  }, [hero.pubDate, history, now]);
  if (reaction.state === "none") return null;

  return (
    <div
      data-trader-flash-reaction={reaction.state}
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro"
    >
      <span className="shrink-0 font-bold text-cv-amberText">{en ? "SINCE RELEASE" : "발표 이후 변동"}</span>
      {reaction.state === "pending" ? (
        <span className="text-cv-termMuted">
          {en ? "Counting · values appear 15 min after the release" : "집계 중 · 발표 15분 뒤부터 값이 나옵니다"}
        </span>
      ) : (
        <>
          <span className="text-cv-termMuted">{en ? `~${reaction.minutes} min` : `약 ${reaction.minutes}분`}</span>
          {reaction.rows.map((row) => (
            <span key={row.symbol} data-trader-reaction-row={row.symbol} className="inline-flex items-baseline gap-1">
              <span className="text-cv-termText">{tickerDisplayName(row.symbol, lang)}</span>
              <span
                className={`font-bold tabular-nums ${
                  row.value > 0 ? "text-cv-up" : row.value < 0 ? "text-cv-down" : "text-cv-termMuted"
                }`}
              >
                {formatReactionValue(row)}
              </span>
            </span>
          ))}
        </>
      )}
      <span className="ml-auto shrink-0 text-cv-termMuted">
        {en ? "Move since release · cause not checked" : "발표 이후 변동 · 원인은 확인하지 않음"}
      </span>
    </div>
  );
});
