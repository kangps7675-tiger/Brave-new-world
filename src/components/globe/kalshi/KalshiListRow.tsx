"use client";

import { PM_ALERT, PM_BODY, PM_FAINT, PM_MUTED, PM_OK, PM_PAPER_SOFT, PM_RULE, PM_RULE_ROW } from "@/components/globe/polymarket/paper";
import { TraderWatchlistPinButton } from "@/components/globe/TraderWatchlistPinButton";
import { FuturesStrip } from "@/components/globe/markets/FuturesStrip";
import { PredictionLiquidityBadge } from "@/components/globe/polymarket/PredictionLiquidityBadge";
import { KalshiSparkline } from "@/components/globe/kalshi/KalshiSparkline";
import { useKalshiHistory } from "@/components/globe/kalshi/useKalshiHistory";
import { kalshiEvidenceLabel } from "@/lib/kalshi/evidence";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import { formatSpreadPoints } from "@/lib/kalshi/match";
import type { KalshiMarket, KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { FuturesQuote } from "@/lib/markets/futuresLink";
import { kalshiSpreadCents } from "@/lib/predictionMarketLiquidity";

/**
 * Kalshi 목록 한 줄.
 *
 * Polymarket 줄과 같은 종이 위에 놓이므로 생김새는 맞추되, 읽는 숫자가 다르다.
 * 24시간 변동은 Kalshi v2가 주지 않아 변동 칸을 두지 않고 마감과 24시간 거래대금을 적는다.
 *
 * 근거는 마켓 하나하나 붙는다 — Polymarket과 짝이 맞지 않은 마켓도 자기 속보·공식문서를
 * 따로 센다. 줄을 누르면 그 자리에서 기사 제목과 링크가 펼쳐지고, 0건이면 0건이라고 쓴다.
 */

function shortUsd(usd: number | null): string {
  if (usd == null || !Number.isFinite(usd)) return "";
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (usd >= 1000) return `$${(usd / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `$${Math.round(usd)}`;
}

function closeLabel(market: KalshiMarket, en: boolean): string {
  if (!market.closeTime || market.daysToClose == null) return "";
  const date = new Date(market.closeTime);
  if (!Number.isFinite(date.getTime())) return "";
  if (market.daysToClose <= 0) return en ? "past close" : "마감 지남";
  const stamp = date.toLocaleDateString(en ? "en-US" : "ko-KR", { month: "2-digit", day: "2-digit" });
  return `${stamp} · D-${market.daysToClose}`;
}

function stamp(iso: string, en: boolean): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleString(en ? "en-US" : "ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** 근거 한 줄 — 「속보 12 · 문서 3」. 못 읽었으면 그렇게 적는다 */
export function evidenceLine(market: KalshiMarket, en: boolean): string {
  return kalshiEvidenceLabel(market, en);
}

export function KalshiListRow({
  market,
  en,
  selected,
  match,
  quotes,
  onToggle,
}: {
  market: KalshiMarket;
  en: boolean;
  selected: boolean;
  match: KalshiSpreadMatch | null;
  quotes: ReadonlyMap<string, FuturesQuote>;
  onToggle: () => void;
}) {
  const close = closeLabel(market, en);
  const volume = shortUsd(market.volume24h);
  // 30일 일 캔들 실제 체결 종가 — 2점 미만이면 KalshiSparkline이 아무것도 그리지 않는다
  const history = useKalshiHistory(market.ticker, "1m", market.seriesTicker);
  const sparkPoints = history.points.map((point) => point.p);
  const evidence = market.evidence;
  const hasEvidence = evidence != null;
  const zero = hasEvidence && evidence.total === 0;

  return (
    <li className="border-b" style={{ borderColor: PM_RULE_ROW }} data-kalshi-row={market.ticker}>
      <div className="px-3 py-2 transition-colors duration-500" style={{ background: selected ? PM_PAPER_SOFT : "transparent" }}>
        <div className="flex items-start gap-1">
        <button type="button" onClick={onToggle} aria-pressed={selected} className="block min-w-0 flex-1 text-left">
          <div className="flex items-start gap-1.5">
            <span
              className="mt-[1px] shrink-0 border px-1 font-mono text-micro uppercase tracking-[0.08em]"
              style={{ borderColor: PM_RULE, color: PM_MUTED }}
            >
              {en ? "Kalshi" : "KALSHI"}
            </span>
            <span className="min-w-0 flex-1 text-caption leading-snug">{market.question}</span>
            <span
              className="mt-[2px] shrink-0"
              data-kalshi-history-state={history.status}
              data-kalshi-history-points={history.points.length}
              title={en ? "Kalshi 30-day traded-price sparkline" : "Kalshi 30일 실제 체결가 스파크라인"}
            >
              <KalshiSparkline points={sparkPoints} />
            </span>
            <span className="shrink-0 font-mono text-meta font-semibold tabular-nums">
              {formatProbabilityPercent(market.probability)}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono text-micro" style={{ color: PM_FAINT }}>
            {market.subtitle ? <span className="truncate">{market.subtitle}</span> : null}
            {close ? <span className="shrink-0">{close}</span> : null}
            {volume ? <span className="ml-auto shrink-0">{volume}</span> : null}
          </div>
          {/* 유동성 얇음 경고 — 유동성 값은 Kalshi v2에 없어 24시간 거래대금과 예스 호가 스프레드로 가른다 */}
          <PredictionLiquidityBadge
            market={market}
            en={en}
            spreadCents={kalshiSpreadCents(market)}
            className="mt-1"
          />
          <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono text-micro">
            <span
              data-kalshi-evidence={hasEvidence ? (zero ? "zero" : "linked") : "unavailable"}
              style={{ color: !hasEvidence ? PM_FAINT : zero ? PM_FAINT : PM_BODY }}
            >
              {evidenceLine(market, en)}
            </span>
            {match ? (
              <span data-kalshi-spread style={{ color: PM_FAINT }}>
                {en ? "Polymarket" : "폴리마켓"} {formatProbabilityPercent(match.polymarketProbability)}
                {" · "}
                <span style={{ color: match.spreadPp > 0 ? PM_OK : match.spreadPp < 0 ? PM_ALERT : PM_FAINT }}>
                  {formatSpreadPoints(match.spreadPp)}
                </span>
              </span>
            ) : null}
            <FuturesStrip
              text={`${market.question} ${market.eventTitle} ${market.category ?? ""}`}
              quotes={quotes}
              en={en}
              max={2}
              className="ml-auto"
            />
          </div>
        </button>
        <TraderWatchlistPinButton
          kind="kalshi"
          id={market.ticker}
          label={market.question}
          lang={en ? "en" : "ko"}
          className="mt-0.5"
        />
        </div>

        {selected ? (
          <div className="mt-1.5 border-t pt-1.5" style={{ borderColor: PM_RULE_ROW }} data-kalshi-evidence-panel>
            {evidence && evidence.press.length > 0 ? (
              <ul className="space-y-0.5">
                {evidence.press.map((item) => (
                  <li key={`${item.url}-${item.at}`} className="text-micro leading-snug">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-dotted underline-offset-2"
                      style={{ color: PM_BODY }}
                    >
                      {en ? item.title : (item.titleKo ?? item.title)}
                    </a>
                    <span className="ml-1 font-mono" style={{ color: PM_FAINT }}>
                      {item.source} · {stamp(item.at, en)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {evidence && evidence.docs.length > 0 ? (
              <ul className="mt-1 space-y-0.5">
                {evidence.docs.map((doc) => (
                  <li key={doc.url} className="text-micro leading-snug">
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-dotted underline-offset-2"
                      style={{ color: PM_MUTED }}
                    >
                      {en ? doc.title : (doc.titleKo ?? doc.title)}
                    </a>
                    <span className="ml-1 font-mono" style={{ color: PM_FAINT }}>
                      {doc.publishedAt}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {zero ? (
              <p className="text-micro" style={{ color: PM_FAINT }} data-kalshi-evidence-empty>
                {en ? "No news or official document matched this market." : "이 마켓에 붙는 속보·공식문서가 없습니다."}
              </p>
            ) : null}
            {!hasEvidence ? (
              <p className="text-micro" style={{ color: PM_FAINT }}>
                {en ? "News and document tables could not be read." : "뉴스·공식문서 표를 읽지 못했습니다."}
              </p>
            ) : null}
            <a
              href={market.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block border px-1.5 py-0.5 font-mono text-micro"
              style={{ borderColor: PM_RULE, color: PM_MUTED }}
            >
              {en ? "Open on Kalshi ↗" : "Kalshi에서 열기 ↗"}
            </a>
          </div>
        ) : null}
      </div>
    </li>
  );
}
