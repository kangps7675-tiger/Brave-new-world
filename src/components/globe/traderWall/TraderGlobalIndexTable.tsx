"use client";

import { memo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusOf } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import {
  TRADER_WALL_GLOBAL_PANELS,
  formatWallChangePct,
  formatWallPrice,
  wallQuoteTone,
} from "@/lib/traderWall";

/**
 * 글로벌 지수 전체 표 — 미국·아시아·중국·유럽·미국 선물 14개 지표.
 *
 * 3키 트레이딩 월의 하단 상세(「심층 · 지수」 탭)와 첫 화면 아래 스크롤 영역이 같은 표를 쓴다.
 * 값은 `useTraderWallQuotes`가 받은 `/api/stock-tickers` 시세만 쓰고, 없으면 「미확인」·「—」로 둔다.
 * 지연·휴장은 기존 `QuoteStatusBadge`, 등락 색은 `wallQuoteTone`(상승 초록·하락 빨강).
 * 시세 폴링으로 부모가 다시 그려도 `tickers` 맵에서 실제로 바뀐 행만 새 객체라 memo가 산다.
 */

export type TraderGlobalIndexVariant = "bottom" | "scroll";

const GLOBAL_INDEX_ROWS = TRADER_WALL_GLOBAL_PANELS.flatMap((panel) =>
  panel.rows.map((row) => ({
    panelId: panel.id,
    panelTitleKo: panel.titleKo,
    panelTitleEn: panel.titleEn,
    row,
  })),
);

export const TraderGlobalIndexTable = memo(function TraderGlobalIndexTable({
  lang,
  tickers,
  variant = "bottom",
}: {
  lang: LabelLanguage;
  tickers: ReadonlyMap<string, StockTickerItem>;
  variant?: TraderGlobalIndexVariant;
}) {
  const en = lang === "en";
  const bottom = variant === "bottom";

  return (
    <div
      data-bottom-index-table={bottom ? "" : undefined}
      data-trader-index-table={bottom ? undefined : "1"}
      className={`grid grid-cols-1 gap-x-3 gap-y-0.5 sm:grid-cols-2 ${
        bottom ? "lg:grid-cols-3" : "lg:grid-cols-4"
      }`}
    >
      {GLOBAL_INDEX_ROWS.map(({ row, panelId, panelTitleKo, panelTitleEn }) => {
        const t = row.symbol ? tickers.get(row.symbol) : undefined;
        const pct = t && !t.stale ? t.changePercent : null;
        const tone = wallQuoteTone(pct);
        const toneClass =
          tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted";
        const status = t ? quoteStatusOf(t) : null;
        return (
          <div
            key={`${panelId}-${row.id}`}
            data-bottom-index-row={bottom ? row.id : undefined}
            data-trader-index-row={bottom ? undefined : row.id}
            className="flex min-w-0 items-center gap-1.5 border-b border-cv-termLine/50 py-0.5 font-mono text-micro leading-none"
          >
            <span className="min-w-0 flex-1 truncate text-cv-termText" title={en ? panelTitleEn : panelTitleKo}>
              {en ? row.labelEn : row.labelKo}
            </span>
            <span className="shrink-0 tabular-nums text-cv-text2">
              {t ? formatWallPrice(t.price, row.unit) : en ? "Unverified" : "미확인"}
            </span>
            <span className={`w-[3.8rem] shrink-0 text-right font-bold tabular-nums ${toneClass}`}>
              {t ? formatWallChangePct(pct) : "—"}
            </span>
            {status ? <QuoteStatusBadge status={status} lang={lang} /> : null}
          </div>
        );
      })}
    </div>
  );
});
