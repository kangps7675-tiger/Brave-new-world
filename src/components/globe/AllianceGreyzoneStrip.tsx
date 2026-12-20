"use client";

import { useMemo } from "react";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";
import {
  ALLIANCE_GREYZONE_CAVEAT,
  ALLIANCE_GREYZONE_EMPTY,
  ALLIANCE_GREYZONE_PANEL_TITLE,
  ALLIANCE_GREYZONE_PHASE_HINT,
  ALLIANCE_GREYZONE_PHASE_LABEL,
  ALLIANCE_GREYZONE_SYMBOL_NOTE,
  ALLIANCE_GREYZONE_THEATER_LABEL,
  matchGreyzoneMarketLinks,
  pickAllianceGreyzoneSignals,
  type AllianceGreyzonePhase,
} from "@/lib/allianceGreyzoneSignals";

/**
 * 상황실 요약 탭의 「회색지대 드론·영공 침범 & NATO 4·5조 신호」 스트립.
 *
 * 이미 받아 둔 뉴스 목록(`news`)과, 화면이 들고 있는 Polymarket·Kalshi 목록만 읽는다.
 * 추가 유료 API 0원. 신호가 없으면 0건이라고 정직하게 적는다.
 *
 * 트레이더 관점:
 *  - phase 칩으로 「선행 협의·폐쇄 / 공식 발동 / 공식 완화」를 먼저 보여 주고
 *  - 사건 권역에 맞는 참고 심볼(가격 반응 대조용 · 투자 권유 아님)과
 *  - 보유한 목록에서 사안이 맞는 예측 마켓 링크를 함께 단다.
 */

const PHASE_STYLE: Record<
  AllianceGreyzonePhase,
  { border: string; color: string; bg: string; solid?: boolean }
> = {
  leading: { border: "rgba(34,211,238,0.65)", color: "#22d3ee", bg: "rgba(34,211,238,0.10)" },
  triggered: { border: "#ef4444", color: "#02040a", bg: "#ef4444", solid: true },
  deescalation: { border: "rgba(52,211,153,0.65)", color: "#34d399", bg: "rgba(52,211,153,0.10)" },
};

const KIND_STYLE = {
  greyzone_drone_incursion: {
    border: "rgba(34,211,238,0.45)",
    color: "#67e8f9",
    bg: "rgba(2,4,10,0.55)",
  },
  alliance_treaty_trigger: {
    border: "rgba(248,113,113,0.55)",
    color: "#fca5a5",
    bg: "rgba(2,4,10,0.55)",
  },
} as const;

function stamp(at: number | null): string {
  if (at == null) return "";
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return "";
  return `${d.toISOString().slice(5, 10)} ${d.toISOString().slice(11, 16)} UTC`;
}

export function AllianceGreyzoneStrip({
  en,
  news,
  polymarketMarkets = null,
  kalshiMarkets = null,
  limit = 6,
}: {
  en: boolean;
  news?: readonly NewsStreamItem[] | null;
  polymarketMarkets?: readonly PolymarketMarket[] | null;
  kalshiMarkets?: readonly KalshiMarket[] | null;
  limit?: number;
}) {
  const picked = useMemo(() => pickAllianceGreyzoneSignals(news, limit), [news, limit]);
  const rows = useMemo(
    () =>
      picked.map((row) => ({
        ...row,
        markets: matchGreyzoneMarketLinks(
          row.matchText,
          { polymarket: polymarketMarkets, kalshi: kalshiMarkets },
          2,
        ),
      })),
    [picked, polymarketMarkets, kalshiMarkets],
  );

  return (
    <section
      data-alliance-greyzone-strip
      aria-label={en ? ALLIANCE_GREYZONE_PANEL_TITLE.en : ALLIANCE_GREYZONE_PANEL_TITLE.ko}
      className="rounded-[2px] border border-cv-termLine bg-cv-termPanel"
    >
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-cv-termLine px-3 py-2">
        <h3
          className="font-mono text-caption font-semibold uppercase tracking-[0.06em]"
          style={{ color: "#f59e0b" }}
        >
          {en ? ALLIANCE_GREYZONE_PANEL_TITLE.en : ALLIANCE_GREYZONE_PANEL_TITLE.ko}
        </h3>
        <span
          className="font-mono text-micro font-semibold tabular-nums"
          style={{ color: "#22d3ee" }}
          data-alliance-greyzone-count={rows.length}
        >
          {en ? `${rows.length} observed` : `${rows.length}건 관측`}
        </span>
      </header>

      <p className="px-3 pt-2 text-micro leading-snug text-cv-termMuted" data-alliance-greyzone-caveat>
        {en ? ALLIANCE_GREYZONE_CAVEAT.en : ALLIANCE_GREYZONE_CAVEAT.ko}
      </p>

      {rows.length === 0 ? (
        <p
          className="px-3 py-2 text-meta leading-relaxed text-cv-termText2"
          data-alliance-greyzone-empty
        >
          {en ? ALLIANCE_GREYZONE_EMPTY.en : ALLIANCE_GREYZONE_EMPTY.ko}
        </p>
      ) : (
        <ul className="px-3 pb-3 pt-1.5">
          {rows.map((row) => {
            const sig = row.signal;
            const phase = PHASE_STYLE[sig.phase];
            const kindTone = KIND_STYLE[sig.kind];
            const phaseLabel = en
              ? ALLIANCE_GREYZONE_PHASE_LABEL[sig.phase].en
              : ALLIANCE_GREYZONE_PHASE_LABEL[sig.phase].ko;
            const phaseHint = en
              ? ALLIANCE_GREYZONE_PHASE_HINT[sig.phase].en
              : ALLIANCE_GREYZONE_PHASE_HINT[sig.phase].ko;
            const badge = en ? sig.badgeEn : sig.badgeKo;
            const theater = en
              ? ALLIANCE_GREYZONE_THEATER_LABEL[sig.theater].en
              : ALLIANCE_GREYZONE_THEATER_LABEL[sig.theater].ko;
            return (
              <li
                key={row.id}
                data-alliance-greyzone-item={row.id}
                data-alliance-greyzone-kind={sig.kind}
                data-alliance-greyzone-phase={sig.phase}
                data-alliance-greyzone-rule={sig.matchedRule}
                className="border-t border-cv-termLine py-2.5 first:border-t-0 first:pt-1"
              >
                <div className="flex flex-wrap items-center gap-1">
                  <span
                    className="border px-1.5 py-[2px] font-mono text-micro font-bold leading-none"
                    style={{
                      borderColor: phase.border,
                      color: phase.color,
                      background: phase.bg,
                    }}
                    title={phaseHint}
                    data-alliance-greyzone-phase-chip={sig.phase}
                  >
                    {phaseLabel}
                  </span>
                  <span
                    className="border px-1 font-mono text-micro font-bold leading-[1.35]"
                    style={{
                      borderColor: kindTone.border,
                      color: kindTone.color,
                      background: kindTone.bg,
                    }}
                    data-alliance-greyzone-badge={sig.kind}
                  >
                    {badge}
                  </span>
                  <span className="font-mono text-micro text-cv-termMuted" data-alliance-greyzone-theater>
                    {theater} · {sig.severity}
                  </span>
                  {row.sourceLabel ? (
                    <span
                      className="truncate font-mono text-micro text-cv-termMuted"
                      data-alliance-greyzone-source-label
                    >
                      {row.sourceLabel}
                    </span>
                  ) : null}
                  {stamp(row.at) ? (
                    <span className="ml-auto font-mono text-micro tabular-nums text-cv-termMuted">
                      {stamp(row.at)}
                    </span>
                  ) : null}
                </div>

                <p className="mt-1 text-meta font-semibold leading-snug text-cv-termText">
                  {en ? row.titleEn : row.titleKo}
                </p>
                <p className="mt-0.5 text-micro leading-relaxed text-cv-termText2">
                  {en ? sig.summaryEn : sig.summaryKo}
                </p>

                <div className="mt-1.5 flex flex-wrap items-center gap-1" data-alliance-greyzone-symbols>
                  <span className="font-mono text-micro font-semibold" style={{ color: "#f59e0b" }}>
                    {en ? "REF SYMBOLS" : "참고 심볼"}
                  </span>
                  {sig.relatedSymbols.map((symbol) => (
                    <span
                      key={symbol}
                      className="border px-1 font-mono text-micro font-semibold leading-[1.4]"
                      style={{
                        borderColor: "rgba(245,158,11,0.5)",
                        color: "#fbbf24",
                        background: "rgba(245,158,11,0.10)",
                      }}
                      data-alliance-greyzone-symbol={symbol}
                    >
                      {symbol}
                    </span>
                  ))}
                  <span className="text-micro text-cv-termMuted" data-alliance-greyzone-symbol-note>
                    {en ? ALLIANCE_GREYZONE_SYMBOL_NOTE.en : ALLIANCE_GREYZONE_SYMBOL_NOTE.ko}
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {sig.sourceUrl ? (
                    <a
                      href={sig.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termText transition hover:border-cv-amber/60 hover:text-cv-amberText"
                      data-alliance-greyzone-source
                    >
                      {en ? "Open original ↗" : "원문 열기 ↗"}
                    </a>
                  ) : null}
                  {row.markets.map((market) => (
                    <a
                      key={`${market.venue}:${market.url}`}
                      href={market.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1 rounded-[2px] border px-2 py-1 font-mono text-micro transition hover:brightness-125"
                      style={{
                        borderColor: "rgba(245,158,11,0.5)",
                        color: "#f59e0b",
                        background: "rgba(245,158,11,0.08)",
                      }}
                      data-alliance-greyzone-market={market.venue}
                    >
                      <span className="shrink-0 font-semibold">
                        {market.venue === "polymarket" ? "Polymarket" : "Kalshi"}
                      </span>
                      <span className="min-w-0 truncate text-cv-termText">{market.question}</span>
                      <span aria-hidden>↗</span>
                    </a>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
