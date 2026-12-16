"use client";

import { PM_ALERT, PM_FAINT, PM_OK } from "@/components/globe/polymarket/paper";
import { formatFuturesBadge, futuresBadges, type FuturesQuote } from "@/lib/markets/futuresLink";

/**
 * 마켓 옆에 붙는 선물 한 칸 — `브렌트유 +3.2%`.
 *
 * 붙는 기준은 `futuresLink.relatedFutures`가 정한다. 등락 값을 모르면 아무것도 그리지 않는다.
 * 숫자 옆에 「전일 대비」를 title로 달아, 장중 변동으로 오해하지 않게 한다.
 */
export function FuturesStrip({
  text,
  quotes,
  en,
  max = 2,
  className = "",
}: {
  text: string;
  quotes: ReadonlyMap<string, FuturesQuote>;
  en: boolean;
  max?: number;
  className?: string;
}) {
  const badges = futuresBadges(text, quotes, en ? "en" : "ko", max);
  if (badges.length === 0) return null;

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`} data-futures-strip>
      {badges.map((badge) => {
        const tone = badge.changePercent > 0 ? PM_OK : badge.changePercent < 0 ? PM_ALERT : PM_FAINT;
        return (
          <span
            key={badge.symbol}
            data-futures-badge={badge.symbol}
            title={en ? "Change vs prior close, CME futures" : "전일 종가 대비, CME 선물"}
            className="border px-1 font-mono text-micro tabular-nums"
            style={{ borderColor: "transparent", color: tone }}
          >
            {formatFuturesBadge(badge)}
          </span>
        );
      })}
    </span>
  );
}
