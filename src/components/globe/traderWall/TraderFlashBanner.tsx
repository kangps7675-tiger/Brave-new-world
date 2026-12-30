"use client";

import { memo, useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { HeroBreakingItem } from "@/lib/news/types";
import type { StockTickerItem } from "@/lib/stockTickers";
import { tickerDisplayName } from "@/lib/stockTickers";
import { bannerSeverity } from "@/lib/bannerSeverity";
import { pickBreakingMarketChips } from "@/lib/breakingMarketLink";
import {
  flashHeroHeadline,
  flashHeroMatchText,
  formatWallChangePct,
} from "@/lib/traderWall";
import { relativeTime } from "@/lib/polymarket/spikeTrigger";

/**
 * 「3 트레이더창」 맨 위 1줄 `[속보 FLASH]` 배너.
 *
 * 노출 여부는 부모가 기존 판정(`selectTraderWallFlashHero` = shouldOpenBreakingFlash +
 * isMajorBreakingFlashHero)으로 정한다 — 여기서 새 중요도 기준을 만들지 않는다.
 * 3 시장 화면은 여기에 `financeOnly`(금융·거시·시장만, `lib/traderFinanceFlash`)를 더해 거른다.
 *  - 색: bannerSeverity 4(전투·타격 등)는 빨강, 3(핵·봉쇄·거시 큰 속보)은 주황.
 *  - 영향 자산 칩은 `/api/stock-tickers`에 실제 시세·스파크라인이 있는 심볼만(기존
 *    `pickBreakingMarketChips`). 없으면 칩 줄을 그리지 않는다.
 *  - 버튼: [원문](하단 원문 패널) · [지도 ▸](2키 전술창) · ×(세션 내 다시 안 띄움).
 *  - 소리 없음. 자동 화면 전환 없음.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export const TraderFlashBanner = memo(function TraderFlashBanner({
  hero,
  tickers,
  lang,
  onOpenOriginal,
  onGoTactical,
  onDismiss,
}: {
  hero: HeroBreakingItem;
  tickers: ReadonlyMap<string, StockTickerItem>;
  lang: LabelLanguage;
  onOpenOriginal: (hero: HeroBreakingItem) => void;
  onGoTactical: (hero: HeroBreakingItem) => void;
  onDismiss: (id: string) => void;
}) {
  const en = lang === "en";
  const headline = flashHeroHeadline(hero, lang);
  const source = (hero.publisher || hero.source || "").trim();
  const ago = relativeTime(hero.pubDate, Date.now(), en);
  const severity = useMemo(
    () =>
      bannerSeverity({
        title: hero.title,
        text: [hero.titleKo, hero.summary, hero.bodyKo].filter(Boolean).join(" "),
        category: hero.category ?? null,
      }),
    [hero],
  );
  const critical = severity >= 4;
  const chips = useMemo(
    () => pickBreakingMarketChips(flashHeroMatchText(hero), Array.from(tickers.values()), 2),
    [hero, tickers],
  );

  return (
    <div
      data-trader-flash-banner
      data-trader-flash-id={hero.id}
      data-trader-flash-severity={severity}
      role="status"
      aria-live="polite"
      className={`flex shrink-0 items-center gap-2 border-b px-2 py-1.5 ${
        critical ? "border-cv-down bg-[#2a0a0d]" : "border-cv-amber bg-[#2a1a05]"
      }`}
    >
      <span
        data-trader-flash-badge
        className={`shrink-0 rounded-[2px] px-1.5 py-0.5 font-mono text-micro font-bold leading-none ${
          critical ? "bg-cv-down text-white" : "bg-cv-amber text-[#140c02]"
        }`}
      >
        {en ? "FLASH" : "속보 FLASH"}
      </span>

      <span
        data-trader-flash-headline
        title={headline}
        className="min-w-0 flex-1 truncate font-sans text-caption font-bold leading-tight text-cv-termText"
      >
        {headline}
      </span>

      {chips.length > 0 ? (
        <span
          data-trader-flash-chips
          className="hidden shrink-0 items-center gap-1 md:inline-flex"
          aria-label={en ? "Related reference assets, not investment advice" : "참고 자산 · 투자 권유 아님"}
        >
          {chips.map((chip) => (
            <span
              key={chip.symbol}
              data-trader-flash-chip={chip.symbol}
              className="inline-flex items-baseline gap-1 rounded-[2px] border border-white/20 bg-black/40 px-1.5 py-0.5 font-mono text-micro leading-none"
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
            </span>
          ))}
        </span>
      ) : null}

      {source || ago ? (
        <span className="hidden shrink-0 font-mono text-micro leading-none text-cv-termMuted sm:inline">
          {[source, ago].filter(Boolean).join(" · ")}
        </span>
      ) : null}

      <span className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          data-trader-flash-action="original"
          onClick={() => onOpenOriginal(hero)}
          className={`rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro font-semibold leading-none text-cv-termText hover:border-cv-amber/70 hover:text-cv-amberText ${FOCUS_RING}`}
        >
          {en ? "Original" : "원문"}
        </button>
        <button
          type="button"
          data-trader-flash-action="tactical"
          onClick={() => onGoTactical(hero)}
          title={en ? "Switch to the Conflict view (key 2)" : "분쟁 화면(2)으로 전환"}
          className={`rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro font-semibold leading-none text-cv-termText hover:border-cv-amber/70 hover:text-cv-amberText ${FOCUS_RING}`}
        >
          {en ? "Map ▸" : "지도 ▸"}
        </button>
        <button
          type="button"
          data-trader-flash-action="dismiss"
          aria-label={en ? "Dismiss this flash" : "이 속보 배너 닫기"}
          title={en ? "Dismiss (won't show again this session)" : "닫기 (세션 동안 다시 안 띄움)"}
          onClick={() => onDismiss(hero.id)}
          className={`rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termMuted hover:border-cv-down hover:text-cv-termText ${FOCUS_RING}`}
        >
          ✕
        </button>
      </span>
    </div>
  );
});
