"use client";

import { useEffect, useRef, useState } from "react";
import { PolymarketSparkline } from "@/components/globe/polymarket/PolymarketSparkline";
import { TraderWatchlistPinButton } from "@/components/globe/TraderWatchlistPinButton";
import { useTypedValue } from "@/components/globe/polymarket/useTypedValue";
import { PM_ALERT, PM_FAINT, PM_OK, PM_PAPER_SOFT, PM_RULE, PM_RULE_ROW } from "@/components/globe/polymarket/paper";
import { FuturesStrip } from "@/components/globe/markets/FuturesStrip";
import { LeadLagBadge } from "@/components/globe/markets/LeadLagRadarStrip";
import { PredictionLiquidityBadge } from "@/components/globe/polymarket/PredictionLiquidityBadge";
import type { MarketLeadLag } from "@/lib/marketLeadLag";
import { changeTone, formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { closeState } from "@/lib/polymarket/markets";
import { formatSpreadPoints } from "@/lib/kalshi/match";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { FuturesQuote } from "@/lib/markets/futuresLink";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 목록 한 줄 — 갈래, 질문, 미니 그래프, 확률, 24시간 변동, 마감.
 *
 * 실시간 값이 들어오면 확률이 한 자리씩 찍히고 줄 배경이 잠깐 물든다(위로 오르면 초록,
 * 내리면 붉은 기). 20줄이 조용히 있으면 값이 바뀐 것인지 화면이 멈춘 것인지 알 수 없다.
 * 그래서 바뀐 줄만 짧게 손을 든다 — 계속 깜박이지 않게 0.7초 뒤에 가라앉는다.
 */

function dDayLabel(market: PolymarketMarket, en: boolean): string {
  const state = closeState(market.endDate, Date.now());
  if (state === "none") return "";
  if (state === "passed") return en ? "past close" : "마감 지남";
  if (state === "today") return en ? "today" : "오늘";
  return market.daysToClose == null ? "" : `D-${market.daysToClose}`;
}

const FLASH_UP = "rgba(31,107,98,0.10)";
const FLASH_DOWN = "rgba(142,42,32,0.08)";

export function PolymarketListRow({
  market,
  en,
  topicLabel,
  selected,
  spark,
  onOpen,
  onPrefetch,
  kalshiMatch = null,
  futures,
  leadLag = null,
}: {
  market: PolymarketMarket;
  en: boolean;
  topicLabel: string;
  selected: boolean;
  spark: readonly number[];
  onOpen: () => void;
  onPrefetch: () => void;
  /** 짝이 맞은 Kalshi 마켓이 있으면 두 시장 확률을 같이 적는다 */
  kalshiMatch?: KalshiSpreadMatch | null;
  /** 관계있는 선물 시세 (없으면 아무것도 안 그린다) */
  futures?: ReadonlyMap<string, FuturesQuote> | null;
  /** 실물 선행신호 ↔ 시장 시차 평가 — 걸린 신호가 있을 때만 배지·인사이트가 붙는다 */
  leadLag?: MarketLeadLag | null;
}) {
  const priceText = formatProbabilityPercent(market.probability);
  const typed = useTypedValue(priceText, { msPerChar: 24, maxMs: 190 });
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const previous = useRef(market.probability);

  useEffect(() => {
    const before = previous.current;
    previous.current = market.probability;
    if (Math.abs(market.probability - before) < 1e-9) return undefined;
    setFlash(market.probability > before ? "up" : "down");
    const timer = window.setTimeout(() => setFlash(null), 700);
    return () => window.clearTimeout(timer);
  }, [market.probability]);

  const tone = changeTone(market.change24h);
  const changeColor = tone === "up" ? PM_OK : tone === "down" ? PM_ALERT : PM_FAINT;
  const background = flash === "up" ? FLASH_UP : flash === "down" ? FLASH_DOWN : selected ? PM_PAPER_SOFT : "transparent";

  return (
    <li className="border-b" style={{ borderColor: PM_RULE_ROW }}>
      <div className="flex items-start gap-1">
      <button
        type="button"
        onClick={onOpen}
        onMouseEnter={onPrefetch}
        onFocus={onPrefetch}
        aria-pressed={selected}
        className="block min-w-0 flex-1 px-3 py-2 text-left transition-colors duration-500"
        style={{ background }}
      >
        <div className="flex items-start gap-1.5">
          <span className="mt-[1px] shrink-0 border px-1 font-mono text-micro" style={{ borderColor: PM_RULE, color: PM_FAINT }}>
            {topicLabel}
          </span>
          <span className="min-w-0 flex-1 text-caption leading-snug">{market.question}</span>
          <span className="mt-[2px] shrink-0">
            <PolymarketSparkline points={spark} />
          </span>
        </div>
        <div className="mt-1 flex items-baseline gap-2 font-mono text-micro">
          <span className="inline-block min-w-[2.7rem] text-meta font-semibold tabular-nums">{typed.text}</span>
          <span className="tabular-nums" style={{ color: changeColor }}>
            {formatChangePoints(market.change24h)}
          </span>
          <span className="ml-auto" style={{ color: PM_FAINT }}>
            {dDayLabel(market, en)}
          </span>
        </div>
        {/* 유동성 얇음 경고 — 얇은 마켓의 ±15%p 급등락은 허수다. 거래대금·유동성을 함께 적는다 */}
        <PredictionLiquidityBadge market={market} en={en} className="mt-1" />
        <LeadLagBadge evaluation={leadLag} lang={en ? "en" : "ko"} variant="paper" />
        {kalshiMatch || (futures && futures.size > 0) ? (
          <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono text-micro" data-pm-kalshi-row>
            {kalshiMatch ? (
              <span style={{ color: PM_FAINT }}>
                {en ? "Kalshi" : "칼시"} {" "}
                <span className="tabular-nums">{formatProbabilityPercent(kalshiMatch.kalshiProbability)}</span>{" "}
                <span
                  className="tabular-nums"
                  style={{ color: kalshiMatch.spreadPp > 0 ? PM_OK : kalshiMatch.spreadPp < 0 ? PM_ALERT : PM_FAINT }}
                >
                  {formatSpreadPoints(kalshiMatch.spreadPp)}
                </span>
              </span>
            ) : null}
            {futures ? (
              <FuturesStrip
                text={`${market.question} ${market.eventTitle} ${market.tags}`}
                quotes={futures}
                en={en}
                max={1}
                className="ml-auto"
              />
            ) : null}
          </div>
        ) : null}
      </button>
      <TraderWatchlistPinButton
        kind="polymarket"
        id={market.id}
        label={market.question}
        lang={en ? "en" : "ko"}
        className="mr-1 mt-1.5"
      />
      </div>
    </li>
  );
}
