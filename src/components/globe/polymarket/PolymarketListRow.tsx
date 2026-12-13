"use client";

import { useEffect, useRef, useState } from "react";
import { PolymarketSparkline } from "@/components/globe/polymarket/PolymarketSparkline";
import { useTypedValue } from "@/components/globe/polymarket/useTypedValue";
import { PM_ALERT, PM_FAINT, PM_OK, PM_PAPER_SOFT, PM_RULE, PM_RULE_ROW } from "@/components/globe/polymarket/paper";
import { changeTone, formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { closeState } from "@/lib/polymarket/markets";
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
}: {
  market: PolymarketMarket;
  en: boolean;
  topicLabel: string;
  selected: boolean;
  spark: readonly number[];
  onOpen: () => void;
  onPrefetch: () => void;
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
      <button
        type="button"
        onClick={onOpen}
        onMouseEnter={onPrefetch}
        onFocus={onPrefetch}
        aria-pressed={selected}
        className="block w-full px-3 py-2 text-left transition-colors duration-500"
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
      </button>
    </li>
  );
}
