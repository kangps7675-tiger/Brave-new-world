"use client";

import { useMemo, useState } from "react";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_PAPER_SOFT, PM_RULE, PM_RULE_ROW } from "@/components/globe/polymarket/paper";
import { formatSpreadPoints } from "@/lib/kalshi/match";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import { formatUtcShort } from "@/lib/feedFreshness";

/**
 * 폴리마켓 ↔ 칼시 나란히 보기(2026-12-27 필성 「폴리마켓 창 … 칼시랑 비교할 수 있도록」).
 *
 * 짝은 `/api/kalshi`가 질문 낱말 유사도와 마감 차이로 맞춘 것(`lib/kalshi/match`)을 그대로 쓴다. 새 호출 없음.
 * 한 줄 = 질문 · 폴리마켓 % · 칼시 % · 괴리(%p) · 칼시 마감. 두 확률은 같은 눈금의 가는 막대로도 그린다.
 * 어느 쪽이 맞는지는 적지 않는다. 정렬은 괴리 크기(기본) · 마감 · 폴리마켓 확률.
 * 색은 창이 건 `PM_TERMINAL_VARS`(IBM Carbon 먹색)를 따른다.
 */

type SortKey = "spread" | "close" | "poly";

const SORT_LABEL: Record<SortKey, { ko: string; en: string }> = {
  spread: { ko: "괴리 큰 순", en: "Largest gap" },
  close: { ko: "마감 가까운 순", en: "Closing soon" },
  poly: { ko: "폴리 확률 순", en: "Polymarket %" },
};

function closeMs(match: KalshiSpreadMatch): number {
  const ms = match.kalshiCloseTime ? Date.parse(match.kalshiCloseTime) : NaN;
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

export function sortCompareMatches(matches: readonly KalshiSpreadMatch[], key: SortKey): KalshiSpreadMatch[] {
  const rows = matches.slice();
  rows.sort((a, b) => {
    if (key === "close") return closeMs(a) - closeMs(b) || a.kalshiTicker.localeCompare(b.kalshiTicker);
    if (key === "poly") return b.polymarketProbability - a.polymarketProbability || a.kalshiTicker.localeCompare(b.kalshiTicker);
    return Math.abs(b.spreadPp) - Math.abs(a.spreadPp) || a.kalshiTicker.localeCompare(b.kalshiTicker);
  });
  return rows;
}

/** 짝 묶음 요약 — 짝 수 · 평균 괴리(절댓값) · 5%p 넘는 짝 수 */
export function summarizeCompare(matches: readonly KalshiSpreadMatch[]): { count: number; meanAbsPp: number | null; wide: number } {
  if (matches.length === 0) return { count: 0, meanAbsPp: null, wide: 0 };
  const total = matches.reduce((sum, row) => sum + Math.abs(row.spreadPp), 0);
  return {
    count: matches.length,
    meanAbsPp: Math.round((total / matches.length) * 10) / 10,
    wide: matches.filter((row) => Math.abs(row.spreadPp) >= 5).length,
  };
}

function ProbBar({ value, color }: { value: number; color: string }) {
  const pct = Math.max(0, Math.min(100, value * 100));
  return (
    <span aria-hidden className="block h-1 w-full rounded-[1px]" style={{ background: PM_RULE_ROW }}>
      <span className="block h-1 rounded-[1px]" style={{ width: `${pct.toFixed(1)}%`, background: color }} />
    </span>
  );
}

export function PredictionCompareTable({
  matches,
  en,
  loading,
  onOpenPolymarket,
}: {
  matches: readonly KalshiSpreadMatch[];
  en: boolean;
  loading: boolean;
  /** 줄의 폴리마켓 확률을 누르면 그 마켓 보고서를 연다 */
  onOpenPolymarket: (polymarketId: string) => void;
}) {
  const [sort, setSort] = useState<SortKey>("spread");
  const rows = useMemo(() => sortCompareMatches(matches, sort), [matches, sort]);
  const summary = useMemo(() => summarizeCompare(matches), [matches]);

  if (matches.length === 0) {
    return (
      <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }} data-pm-compare-empty>
        {loading
          ? en
            ? "Matching both markets…"
            : "두 시장을 맞춰 보는 중…"
          : en
            ? "No question is asked by both markets right now."
            : "지금 두 시장이 같은 질문을 묻는 마켓이 없습니다."}
      </p>
    );
  }

  return (
    <section data-pm-compare aria-label={en ? "Polymarket vs Kalshi" : "폴리마켓 ↔ 칼시 비교"}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-1.5 font-mono text-micro" style={{ borderColor: PM_RULE, color: PM_MUTED }}>
        <span data-pm-compare-summary>
          {en ? "Pairs" : "짝"} <span className="font-semibold tabular-nums" style={{ color: PM_INK }}>{summary.count}</span>
          {" · "}
          {en ? "mean gap" : "평균 괴리"}{" "}
          <span className="font-semibold tabular-nums" style={{ color: PM_INK }}>
            {summary.meanAbsPp != null ? `${summary.meanAbsPp}%p` : "—"}
          </span>
          {" · "}
          {en ? "5%p+" : "5%p 넘는 짝"} <span className="font-semibold tabular-nums" style={{ color: PM_INK }}>{summary.wide}</span>
        </span>
        <span className="ml-auto flex items-center gap-1" role="group" aria-label={en ? "Sort" : "정렬"}>
          {(Object.keys(SORT_LABEL) as SortKey[]).map((key) => {
            const on = key === sort;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                data-pm-compare-sort={key}
                onClick={() => setSort(key)}
                className="min-h-9 rounded-[2px] border px-2 py-1 sm:min-h-0 sm:px-1.5 sm:py-0.5"
                style={on ? { borderColor: PM_INK, color: PM_INK } : { borderColor: PM_RULE, color: PM_MUTED }}
              >
                {en ? SORT_LABEL[key].en : SORT_LABEL[key].ko}
              </button>
            );
          })}
        </span>
      </div>
      {/* 5열 머리 — 좁은 폰(<sm)에서는 각 칸이 자기 이름을 달고 2층으로 접힌다 */}
      <div
        className="hidden gap-x-2 border-b px-3 py-1 font-mono text-micro uppercase tracking-[0.06em] sm:grid sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_4.5rem_4.5rem]"
        style={{ borderColor: PM_RULE, color: PM_FAINT, background: PM_PAPER_SOFT }}
        aria-hidden
      >
        <span>{en ? "Question" : "질문"}</span>
        <span className="text-right">{en ? "Polymarket" : "폴리마켓"}</span>
        <span className="text-right">{en ? "Kalshi" : "칼시"}</span>
        <span className="text-right">{en ? "Gap" : "괴리"}</span>
        <span className="text-right">{en ? "Closes" : "마감"}</span>
      </div>
      <ul className="max-h-[52vh] overflow-y-auto" data-pm-spread-list>
        {rows.map((match) => {
          const spreadColor = match.spreadPp > 0 ? PM_OK : match.spreadPp < 0 ? PM_ALERT : PM_FAINT;
          const deadline = match.kalshiCloseTime
            ? new Date(match.kalshiCloseTime).toLocaleDateString(en ? "en-US" : "ko-KR", { month: "2-digit", day: "2-digit" })
            : "—";
          return (
            <li
              key={match.kalshiTicker}
              data-spread-row={match.kalshiTicker}
              className="grid grid-cols-2 gap-x-2 gap-y-1.5 border-b px-3 py-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_4.5rem_4.5rem] sm:items-center sm:gap-y-0 sm:py-1.5"
              style={{ borderColor: PM_RULE_ROW }}
            >
              <span className="col-span-2 min-w-0 sm:col-span-1">
                <span className="line-clamp-2 text-caption leading-snug" style={{ color: PM_BODY }} title={`${match.polymarketQuestion}\n${match.kalshiQuestion}`}>
                  {match.polymarketQuestion}
                </span>
                {match.polymarketAsOf || match.kalshiAsOf ? (
                  <span className="block font-mono text-micro" style={{ color: PM_FAINT }} data-spread-snapshot-asof>
                    {en ? "snapshot" : "스냅샷"} {formatUtcShort(match.polymarketAsOf) ?? "?"} / {formatUtcShort(match.kalshiAsOf) ?? "?"}
                  </span>
                ) : null}
              </span>
              {/* 폰: 질문 아래 네 칸(폴리·칼시·괴리·마감)이 나란히. PC: sm:contents 로 지금 5열 그대로 */}
              <div className="col-span-2 grid grid-cols-4 items-end gap-x-2 sm:contents">
                <button
                  type="button"
                  onClick={() => onOpenPolymarket(match.polymarketId)}
                  className="flex min-h-9 min-w-0 flex-col items-start gap-0.5 text-left font-mono font-semibold tabular-nums sm:min-h-0 sm:items-end sm:text-right"
                  style={{ color: PM_INK }}
                  title={en ? "Open the Polymarket report" : "폴리마켓 보고서 열기"}
                >
                  <span className="text-micro font-normal sm:hidden" style={{ color: PM_FAINT }}>
                    {en ? "Polymarket" : "폴리마켓"}
                  </span>
                  <span className="text-meta">{formatProbabilityPercent(match.polymarketProbability)}</span>
                  <ProbBar value={match.polymarketProbability} color={PM_INK} />
                </button>
                <a
                  href={match.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-9 min-w-0 flex-col items-start gap-0.5 text-left font-mono font-semibold tabular-nums sm:min-h-0 sm:items-end sm:text-right"
                  style={{ color: PM_MUTED }}
                  title={en ? "Open on Kalshi" : "Kalshi에서 열기"}
                >
                  <span className="text-micro font-normal sm:hidden" style={{ color: PM_FAINT }}>
                    {en ? "Kalshi" : "칼시"}
                  </span>
                  <span className="text-meta">{formatProbabilityPercent(match.kalshiProbability)}</span>
                  <ProbBar value={match.kalshiProbability} color={PM_MUTED} />
                </a>
                <span
                  className="flex min-w-0 flex-col items-start gap-0.5 sm:items-end sm:text-right"
                  style={{ color: spreadColor }}
                  data-spread-points
                >
                  <span className="text-micro font-normal sm:hidden" style={{ color: PM_FAINT }}>
                    {en ? "Gap" : "괴리"}
                  </span>
                  <span className="font-mono text-meta font-semibold tabular-nums">{formatSpreadPoints(match.spreadPp)}</span>
                </span>
                <span className="flex min-w-0 flex-col items-start gap-0.5 sm:items-end sm:text-right">
                  <span className="text-micro font-normal sm:hidden" style={{ color: PM_FAINT }}>
                    {en ? "Closes" : "마감"}
                  </span>
                  <span className="font-mono text-micro tabular-nums" style={{ color: PM_FAINT }}>
                    {deadline}
                  </span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="border-t px-3 py-1.5 text-micro leading-snug" style={{ borderColor: PM_RULE, color: PM_FAINT }}>
        {en
          ? "Gap = Polymarket − Kalshi. Pairs are matched by question wording and close date; neither price is called right."
          : "괴리 = 폴리마켓 − 칼시. 짝은 질문 낱말과 마감일로 맞췄고, 어느 쪽 값이 맞는지는 말하지 않습니다."}
      </p>
    </section>
  );
}
