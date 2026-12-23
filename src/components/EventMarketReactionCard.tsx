"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/contexts/LocaleContext";
import {
  formatTickerChangePercent,
  tickerChangeTone,
  tickerDisplayName,
  verdictLabel,
  type MarketReactionItem,
  type MarketReactionVerdict,
} from "@/lib/stockTickers";
import type { TheaterMarketFilter } from "@/lib/theaterAssets";
import type { ViewerMode } from "@/lib/viewPackages";

type EventMarketReactionCardProps = {
  theater: TheaterMarketFilter;
  ageMinutes: number;
  /** 히어로 스트립용 — 더 크게 */
  prominent?: boolean;
  /** 지경학이면 라벨·배지 카피 조정 */
  viewerMode?: ViewerMode;
};

type ReactionPayload = {
  items?: MarketReactionItem[];
  verdict?: MarketReactionVerdict;
  peakSigma?: number | null;
  marketOpen?: boolean;
};

const TONE_CLASS = {
  up: "text-cv-up",
  down: "text-cv-down",
  flat: "text-cv-text3",
} as const;

const VERDICT_CLASS: Record<MarketReactionVerdict, string> = {
  impact: "border-cv-danger/55 bg-cv-danger/10 text-cv-danger",
  mild: "border-cv-warn/55 bg-cv-warn/10 text-cv-warn",
  none: "border-cv-line text-cv-text2",
  pending: "border-cv-line text-cv-text3",
};

/**
 * "이 사건이 시장에 영향을 줬나" 판정 카드.
 * prominent=true면 큰 타이포로 알림 상단에 꽂는다. 펼침은 판정이 「영향」·「약한 반응」일 때만이다.
 * 2026-12-19부터 실험실 플래그 없이 일반 화면에 뜬다(트레이더 타깃). 반사실 투자 카드는 그대로 꺼 둔다.
 */
export function EventMarketReactionCard({
  theater,
  ageMinutes,
  prominent = false,
  viewerMode = "conflict",
}: EventMarketReactionCardProps) {
  const { lang } = useLocale();
  const ko = lang !== "en";
  const marketMode = viewerMode === "economy" ? "economy" : "conflict";
  const [payload, setPayload] = useState<ReactionPayload | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      theater,
      ageMinutes: String(Math.round(ageMinutes)),
      viewerMode: marketMode,
    });
    fetch(`/api/stock-tickers/reaction?${params.toString()}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data: ReactionPayload) => {
        if (!cancelled) {
          setPayload(data);
          // 시장이 실제로 움직였을 때만 종목 표를 펼친다. 반응이 없으면 한 줄로 접어 두어 아래 띠가 커지지 않게 한다
          setExpanded(data.verdict === "impact" || data.verdict === "mild");
        }
      })
      .catch(() => {
        if (!cancelled) setPayload({ items: [], verdict: "pending" });
      });
    return () => {
      cancelled = true;
    };
  }, [theater, ageMinutes, marketMode]);

  if (payload === null) {
    return (
      <div
        className={`border-t border-cv-line bg-cv-bg ${prominent ? "px-3.5 py-2.5" : "px-3 py-1.5"}`}
      >
        <span className="text-micro text-cv-text3">…</span>
      </div>
    );
  }

  const items = (payload.items ?? []).filter((item) => item.changePercentSinceEvent !== null);
  const verdict: MarketReactionVerdict = payload.verdict ?? "pending";
  if (items.length === 0) return null;

  const peak = payload.peakSigma;
  const sigmaText =
    peak != null && Number.isFinite(peak) ? `${Math.abs(peak).toFixed(1)}σ` : null;
  const marketOpen = payload.marketOpen;
  const pairLabel = ko ? "사건 ↔ 시장" : "Event ↔ Markets";
  const headline =
    verdict === "impact"
      ? ko
        ? "이 사건 → 시장이 흔들림"
        : "This event moved markets"
      : verdict === "mild"
        ? ko
          ? "이 사건 → 약한 시장 반응"
          : "Mild market reaction"
        : verdict === "none"
          ? ko
            ? "이 사건 → 뚜렷한 시장 영향 없음"
            : "No clear market impact"
          : ko
            ? "시장 영향 판정 중"
            : "Assessing market impact";

  return (
    <div
      className={`border-t border-cv-line bg-cv-bg ${
        prominent ? "px-3.5 py-2.5" : "px-3 py-2"
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2 text-left"
      >
        <span
          className="shrink-0 font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2"
        >
          {pairLabel}
        </span>
        {typeof marketOpen === "boolean" ? (
          <span
            className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold ${
              marketOpen ? "border-cv-ok/55 text-cv-ok" : "border-cv-line text-cv-text3"
            }`}
          >
            {marketOpen
              ? ko
                ? "장중"
                : "Open"
              : ko
                ? "장마감"
                : "Closed"}
          </span>
        ) : null}
        <span
          className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-semibold ${VERDICT_CLASS[verdict]} ${
            prominent ? "text-meta" : "text-micro"
          }`}
        >
          {verdictLabel(verdict, ko)}
        </span>
        {sigmaText && verdict !== "pending" ? (
          <span className="font-mono text-micro text-cv-text2">{sigmaText}</span>
        ) : null}
        <span
          className={`min-w-0 flex-1 truncate ${prominent ? "text-caption text-cv-text" : "text-micro text-cv-text2"}`}
        >
          {headline}
        </span>
        <span className="ml-auto shrink-0 text-micro text-cv-text3">
          {expanded ? "▲" : "▼"}
        </span>
      </button>

      {expanded ? (
        <div className="mt-2 space-y-1.5 border-t border-cv-line pt-2">
          {items.map((item) => {
            const tone = tickerChangeTone(item.changePercentSinceEvent);
            const excess = item.excessChangePercent;
            return (
              <div
                key={item.symbol}
                className={`flex items-baseline justify-between gap-2 ${
                  prominent ? "text-caption" : "text-micro"
                }`}
              >
                <span className="min-w-0 truncate text-cv-text2" title={item.symbol}>
                  {tickerDisplayName(item.symbol, lang)}
                </span>
                <span className="flex shrink-0 items-baseline gap-2">
                  <span className={`font-mono font-semibold ${TONE_CLASS[tone]}`}>
                    {formatTickerChangePercent(item.changePercentSinceEvent)}
                  </span>
                  {excess != null ? (
                    <span className="font-mono text-cv-text3">
                      {ko ? "지수대비 " : "vs idx "}
                      {formatTickerChangePercent(excess)}
                    </span>
                  ) : null}
                  {item.sigma != null && Number.isFinite(item.sigma) ? (
                    <span className="font-mono text-cv-text3">
                      {Math.abs(item.sigma).toFixed(1)}σ
                    </span>
                  ) : null}
                </span>
              </div>
            );
          })}
          <p className="pt-0.5 text-micro leading-snug text-cv-text3">
            {ko
              ? "S&P500 동일구간 변동을 뺀 뒤, 종목별 평소 일간 변동폭(σ)으로 환산한 값입니다."
              : "Benchmark-adjusted move, scaled by each symbol’s typical daily volatility (σ)."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
