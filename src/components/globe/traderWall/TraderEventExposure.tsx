"use client";

import { memo, useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { HeroBreakingItem } from "@/lib/news/types";
import type { StockTickerItem } from "@/lib/stockTickers";
import { tickerDisplayName } from "@/lib/stockTickers";
import { EXPOSURE_GROUP_LABEL, pickExposureGroups } from "@/lib/flashExposure";
import { flashHeroHeadline, flashHeroMatchText, formatWallChangePct } from "@/lib/traderWall";
import { relativeTime } from "@/lib/polymarket/spikeTrigger";

/**
 * 트레이더 월 「사건 → 닿을 수 있는 종목」 1줄.
 *
 * 속보 배너(금융·거시만)에 안 뜨는 지정학 큰 속보가 어느 원자재·에너지·해운·방산 종목에
 * 걸릴 수 있는지 첫 화면에서 한눈에 보이게 한다. 낱말 표로 고른 참고 노출이고 원인 판정이
 * 아니다. 종목 칩은 시세·스파크라인이 실제로 있는 것만 서고, 칩이 없으면 줄 자체를 그리지 않는다.
 * 칩을 누르면 하단 「종목 상세」가 그 종목을 연다. 소리·자동 전환 없음.
 */
export const TraderEventExposure = memo(function TraderEventExposure({
  hero,
  tickers,
  lang,
  onSelectSymbol,
  onOpenOriginal,
}: {
  hero: HeroBreakingItem;
  tickers: ReadonlyMap<string, StockTickerItem>;
  lang: LabelLanguage;
  onSelectSymbol: (symbol: string) => void;
  onOpenOriginal: (hero: HeroBreakingItem) => void;
}) {
  const en = lang === "en";
  const groups = useMemo(
    () => pickExposureGroups(flashHeroMatchText(hero), Array.from(tickers.values())),
    [hero, tickers],
  );
  if (groups.length === 0) return null;
  const headline = flashHeroHeadline(hero, lang);
  const ago = relativeTime(hero.pubDate, Date.now(), en);

  return (
    <div
      data-trader-event-exposure
      data-trader-event-id={hero.id}
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-cv-termLine bg-cv-termBg px-2 py-1"
    >
      <span className="shrink-0 rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-cv-amberText">
        {en ? "EVENT → ASSETS" : "사건 → 닿는 자산"}
      </span>
      <button
        type="button"
        data-trader-event-headline
        title={headline}
        onClick={() => onOpenOriginal(hero)}
        className="min-w-0 max-w-[38%] truncate text-left font-sans text-caption font-semibold leading-tight text-cv-termText hover:text-cv-amberText"
      >
        {headline}
      </button>
      {ago ? <span className="shrink-0 font-mono text-micro text-cv-termMuted">{ago}</span> : null}
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        {groups.map((group) => (
          <span key={group.id} data-trader-exposure-group={group.id} className="inline-flex items-center gap-1">
            <span className="font-mono text-micro text-cv-termMuted">
              {EXPOSURE_GROUP_LABEL[group.id][en ? "en" : "ko"]}
            </span>
            {group.chips.map((chip) => (
              <button
                key={chip.symbol}
                type="button"
                data-trader-exposure-chip={chip.symbol}
                onClick={() => onSelectSymbol(chip.symbol)}
                className="inline-flex items-baseline gap-1 rounded-[2px] border border-white/20 bg-black/40 px-1.5 py-0.5 font-mono text-micro leading-none hover:border-cv-amber/70"
              >
                <span className="text-cv-termText">{tickerDisplayName(chip.symbol, lang)}</span>
                <span
                  className={
                    chip.tone === "up"
                      ? "font-bold tabular-nums text-cv-up"
                      : chip.tone === "down"
                        ? "font-bold tabular-nums text-cv-down"
                        : "tabular-nums text-cv-termMuted"
                  }
                >
                  {formatWallChangePct(chip.changePercent)}
                </span>
              </button>
            ))}
          </span>
        ))}
      </span>
      <span className="ml-auto shrink-0 font-mono text-micro text-cv-termMuted">
        {en ? "Same-window cue · cause unconfirmed · not advice" : "같은 시간대 단서 · 원인 미확인 · 투자 권유 아님"}
      </span>
    </div>
  );
});
