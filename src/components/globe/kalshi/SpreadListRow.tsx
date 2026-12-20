"use client";

import { PM_ALERT, PM_BODY, PM_FAINT, PM_MUTED, PM_OK, PM_RULE, PM_RULE_ROW } from "@/components/globe/polymarket/paper";
import { FuturesStrip } from "@/components/globe/markets/FuturesStrip";
import { formatSpreadPoints } from "@/lib/kalshi/match";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import { formatUtcShort } from "@/lib/feedFreshness";
import type { FuturesQuote } from "@/lib/markets/futuresLink";

/**
 * 두 시장을 나란히 놓은 한 줄 — 「폴리마켓 42% · 칼시 38% · +4%p」.
 *
 * 같은 질문을 두 곳이 다르게 값 매길 때, 어느 쪽이 높은지만 적고 어느 쪽이 맞다곤 말하지 않는다.
 * 마감이 같다는 것도 함께 보여 준다(짝 판정의 근거이므로 숨기지 않는다).
 */
export function SpreadListRow({
  match,
  en,
  quotes,
  onOpenKalshi,
}: {
  match: KalshiSpreadMatch;
  en: boolean;
  quotes: ReadonlyMap<string, FuturesQuote>;
  onOpenKalshi?: () => void;
}) {
  const spreadColor = match.spreadPp > 0 ? PM_OK : match.spreadPp < 0 ? PM_ALERT : PM_FAINT;
  const deadline = match.kalshiCloseTime
    ? new Date(match.kalshiCloseTime).toLocaleDateString(en ? "en-US" : "ko-KR", { month: "2-digit", day: "2-digit" })
    : "";

  return (
    <li className="border-b px-3 py-2" style={{ borderColor: PM_RULE_ROW }} data-spread-row={match.kalshiTicker}>
      <p className="text-caption leading-snug" style={{ color: PM_BODY }}>
        {match.polymarketQuestion}
      </p>
      <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono text-micro">
        <span style={{ color: PM_MUTED }}>
          {en ? "Polymarket" : "폴리마켓"} <span className="font-semibold tabular-nums">{formatProbabilityPercent(match.polymarketProbability)}</span>
        </span>
        <span aria-hidden style={{ color: PM_RULE }}>
          ·
        </span>
        <a
          href={match.url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-dotted underline-offset-2"
          style={{ color: PM_MUTED }}
          title={en ? "Open on Kalshi" : "Kalshi에서 열기"}
        >
          {en ? "Kalshi" : "칼시"} <span className="font-semibold tabular-nums">{formatProbabilityPercent(match.kalshiProbability)}</span>
        </a>
        <span style={{ color: PM_RULE }} aria-hidden>
          ·
        </span>
        <span className="font-semibold tabular-nums" style={{ color: spreadColor }} data-spread-points>
          {formatSpreadPoints(match.spreadPp)}
        </span>
        {deadline ? (
          <span className="ml-auto" style={{ color: PM_FAINT }}>
            {en ? `Kalshi closes ${deadline}` : `칼시 마감 ${deadline}`}
          </span>
        ) : null}
      </div>
      {match.polymarketAsOf || match.kalshiAsOf ? (
        <p className="mt-0.5 font-mono text-micro" style={{ color: PM_FAINT }} data-spread-snapshot-asof>
          {en ? "snapshot" : "스냅샷"} · {en ? "Polymarket" : "폴리"}{" "}
          {formatUtcShort(match.polymarketAsOf) ?? "?"} · {en ? "Kalshi" : "칼시"}{" "}
          {formatUtcShort(match.kalshiAsOf) ?? "?"}
          {en ? " — the spread compares these two snapshots" : " — 괴리는 이 두 스냅샷 기준"}
        </p>
      ) : null}
      <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono text-micro">
        <FuturesStrip
          text={`${match.polymarketQuestion} ${match.kalshiQuestion} ${match.kalshiEventTicker}`}
          quotes={quotes}
          en={en}
          max={2}
        />
        {onOpenKalshi ? (
          <button
            type="button"
            onClick={onOpenKalshi}
            className="ml-auto border px-1.5 py-0.5 text-micro"
            style={{ borderColor: PM_RULE, color: PM_MUTED }}
          >
            {en ? "Details" : "자세히"}
          </button>
        ) : null}
      </div>
    </li>
  );
}
