"use client";

import { useMemo } from "react";
import { RatePathCurve, rateWindowSummaryText } from "@/components/globe/macro/RatePathCurve";
import { useMacroSignals } from "@/components/globe/macro/useMacroSignals";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_RULE } from "@/components/globe/polymarket/paper";
import { PolymarketSparkline } from "@/components/globe/polymarket/PolymarketSparkline";
import { buildCommodityFeed, themesInText } from "@/lib/macro/commodityReaction";
import { spreadStatusText } from "@/lib/macro/fredCsv";
import { cumulativeExpectedBps, rateOutcomeLabel, rateWindowLabel } from "@/lib/macro/ratePath";
import type { MacroSignalsPayload } from "@/lib/macro/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 매크로 신호 줄 — 예측 시장 화면 위에 세 줄로 선다.
 *
 * 1) 미국 장단기 금리차(FRED T10Y2Y) — 최신 관측, 직전 관측 대비 bp, 역전 여부, 최근 흐름.
 * 2) 연준 금리 경로 — 다가오는 회의마다 시장이 매긴 확률을 기대 변화(bp)로 이은 계단선.
 * 3) 사안별 원자재 — 지금 목록에 걸린 사안(중동·우크라이나·중국·유럽)의 시세 칩.
 *
 * 셋 다 받은 값만 쓴다. 금리차를 못 받으면 그 줄은 "자료 없음"이고, 회의 시장이 없으면
 * 그림 대신 그 사실을 적는다. 원자재 칩은 시세가 없으면 아예 세우지 않는다.
 */

function signed(value: number, digits = 1): string {
  const fixed = value.toFixed(digits);
  return value > 0 ? `+${fixed}` : fixed;
}

function spreadHeadline(valueBps: number): string {
  const percent = valueBps / 100;
  return `${percent > 0 ? "+" : ""}${percent.toFixed(2)}%p`;
}

/** 받은 값만 그리는 몸통 — 테스트가 고정 자료로 직접 그려 본다 */
export function MacroSignalBody({
  lang,
  markets,
  payload,
}: {
  lang: LabelLanguage;
  markets: readonly PolymarketMarket[];
  payload: MacroSignalsPayload;
}) {
  const en = lang === "en";
  const themes = useMemo(
    () =>
      themesInText(
        markets
          .map((market) => `${market.question} ${market.eventTitle} ${market.tags}`)
          .join(" ")
          .slice(0, 12_000),
      ),
    [markets],
  );

  const { ratePath, spread, commodities } = payload;
  const commodityFeed = buildCommodityFeed(themes, commodities.quotes);
  const windows = ratePath.windows;
  const cumulative = cumulativeExpectedBps(windows);
  const first = windows[0] ?? null;
  const firstMedianShare = first
    ? first.outcomes.find((outcome) => outcome.bps === first.medianBps)?.probability ?? null
    : null;
  const lastWindow = windows[windows.length - 1] ?? null;
  const lastCumulative = cumulative.length > 0 ? cumulative[cumulative.length - 1]! : null;
  const anchor = ratePath.anchor;
  const projectedRate =
    anchor && lastCumulative != null ? Math.round((anchor.rate + lastCumulative / 100) * 100) / 100 : null;

  return (
    <section
      aria-label={en ? "Macro signals" : "매크로 신호"}
      className="border-b px-3 py-2"
      style={{ borderColor: PM_RULE, color: PM_INK }}
      data-macro-signals
    >
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: PM_MUTED }}>
          {en ? "Macro signals" : "매크로 신호"}
        </span>
        <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
          Polymarket · {en ? "US Federal Reserve (St. Louis Fed)" : "미 연준(세인트루이스 연은)"}
        </span>
      </div>

      {/* 1. 장단기 금리차 */}
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5" data-macro-spread>
        <span className="text-micro" style={{ color: PM_MUTED }}>
          {en ? "US 10Y–2Y" : "미 10Y–2Y"}
        </span>
        {spread.ok ? (
          <>
            <span className="font-mono text-meta font-semibold tabular-nums">
              {spreadHeadline(spread.valueBps)}
            </span>
            <span
              className="border px-1 font-mono text-micro"
              style={
                spread.status === "inverted"
                  ? { borderColor: PM_ALERT, color: PM_ALERT }
                  : { borderColor: PM_RULE, color: PM_BODY }
              }
            >
              {spreadStatusText(spread, lang)}
            </span>
            <span className="font-mono text-micro tabular-nums" style={{ color: PM_FAINT }}>
              {spread.date}
              {spread.changeBps != null
                ? ` · ${en ? "vs prior" : "직전 대비"} ${signed(spread.changeBps, 0)}bp`
                : ""}
              {spread.stale ? (en ? " · last read" : " · 마지막 값") : ""}
            </span>
            <span className="ml-auto" aria-hidden>
              <PolymarketSparkline
                points={spread.history.map((point) => point.value)}
                width={54}
                height={14}
              />
            </span>
          </>
        ) : (
          <span className="text-micro" style={{ color: PM_MUTED }}>
            {en ? "Yield spread unavailable" : "금리차 자료 없음"}
          </span>
        )}
      </div>
      {spread.ok && spread.lastInversionDate ? (
        <p className="mt-0.5 text-micro" style={{ color: PM_FAINT }} data-macro-spread-inversion>
          {en ? `Last inversion ${spread.lastInversionDate}` : `마지막 역전 ${spread.lastInversionDate}`}
        </p>
      ) : null}

      {/* 2. 연준 금리 경로 */}
      <div className="mt-1.5" data-macro-rate-path>
        <div className="flex items-baseline gap-2">
          <span className="text-micro" style={{ color: PM_MUTED }}>
            {en ? "Fed rate path" : "연준 금리 경로"}
          </span>
          <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
            {windows.length > 0
              ? en
                ? `${windows.length} meetings`
                : `${windows.length}회 회의`
              : en
                ? "no markets"
                : "시장 없음"}
          </span>
        </div>
        {windows.length > 0 && lastWindow ? (
          <>
            <RatePathCurve windows={windows} lang={lang} />
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-micro" style={{ color: PM_BODY }}>
              {first ? (
                <span data-macro-rate-first title={rateWindowSummaryText(first, lang)}>
                  {rateWindowLabel(first.decisionDate, lang, "short")}{" "}
                  {rateOutcomeLabel(first.medianBps, lang)}
                  {firstMedianShare != null ? ` ${Math.round(firstMedianShare * 100)}%` : ""}
                </span>
              ) : null}
              {lastCumulative != null ? (
                <span
                  className="tabular-nums"
                  style={{
                    color: lastCumulative > 0 ? PM_ALERT : lastCumulative < 0 ? PM_OK : PM_MUTED,
                  }}
                >
                  {en ? "cumulative" : "누적"} {signed(lastCumulative, 1)}bp{" "}
                  {en
                    ? `through ${rateWindowLabel(lastWindow.decisionDate, lang, "short")}`
                    : `${rateWindowLabel(lastWindow.decisionDate, lang, "short")}까지`}
                </span>
              ) : null}
              {anchor && projectedRate != null ? (
                <span className="ml-auto font-mono tabular-nums" style={{ color: PM_FAINT }}>
                  {anchor.rate.toFixed(2)}% → {projectedRate.toFixed(2)}%
                </span>
              ) : null}
            </p>
          </>
        ) : (
          <p className="mt-0.5 text-micro" style={{ color: PM_MUTED }}>
            {ratePath.notes[0] ??
              (en ? "No Fed meeting market right now." : "지금 받을 수 있는 연준 회의 시장이 없습니다.")}
          </p>
        )}
      </div>

      {/* 3. 사안별 원자재 */}
      {commodityFeed.groups.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1" data-macro-commodities>
          <span className="text-micro" style={{ color: PM_MUTED }}>
            {en ? "Commodities" : "원자재"}
          </span>
          {commodityFeed.groups.map((group) => (
            <span
              key={group.theme}
              className="inline-flex items-baseline gap-1"
              data-macro-theme={group.theme}
            >
              <span className="text-micro" style={{ color: PM_FAINT }}>
                {group.label[lang]}
              </span>
              {group.chips.map((chip) => (
                <span
                  key={chip.symbol}
                  className="border px-1 font-mono text-micro tabular-nums"
                  style={{ borderColor: PM_RULE, color: PM_BODY }}
                  title={`${chip.label[lang]} ${chip.price ?? ""} ${chip.asOf ?? ""}`.trim()}
                  data-macro-commodity={chip.symbol}
                >
                  {chip.label[lang]}{" "}
                  <span style={{ color: chip.changePercent >= 0 ? PM_ALERT : PM_OK }}>
                    {signed(chip.changePercent)}%
                  </span>
                </span>
              ))}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function MacroSignalStrip({
  lang,
  markets,
}: {
  lang: LabelLanguage;
  /** 지금 목록에 보이는 마켓 — 어떤 사안의 원자재를 붙일지 정한다 */
  markets: readonly PolymarketMarket[];
}) {
  const { payload, loading } = useMacroSignals();
  if (!payload) {
    if (!loading) return null;
    return (
      <div
        className="border-b px-3 py-1.5"
        style={{ borderColor: PM_RULE }}
        data-macro-signals-loading
      >
        <span className="font-mono text-micro" style={{ color: PM_FAINT }}>
          {lang === "en" ? "Loading macro signals…" : "매크로 신호를 불러오는 중…"}
        </span>
      </div>
    );
  }
  return <MacroSignalBody lang={lang} markets={markets} payload={payload} />;
}
