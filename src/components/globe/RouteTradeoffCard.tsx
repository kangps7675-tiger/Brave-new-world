"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { daysAtSpeed, warRiskRegionsForRoute, type RouteOption, type RouteOptionId } from "@/lib/routeCheck";
import {
  formatWarRiskRate,
  quotesForRegions,
  warRiskRegionLabel,
  type WarRiskQuote,
} from "@/lib/warRiskQuotes";

type Props = {
  lang: LabelLanguage;
  options: readonly RouteOption[];
  selectedId: RouteOptionId;
  speedKn: number;
  onSpeedChange: (kn: number) => void;
  warRisk: WarRiskQuote[] | null;
};

export const SPEED_MIN_KN = 6;
export const SPEED_MAX_KN = 30;
export const SPEED_DEFAULT_KN = 15;

export function clampSpeed(n: number): number {
  if (!Number.isFinite(n)) return SPEED_DEFAULT_KN;
  return Math.min(SPEED_MAX_KN, Math.max(SPEED_MIN_KN, Math.round(n)));
}

/**
 * 우회 비용 비교 · 같은 항차를 최단 항로로 갈 때와 우회할 때의 일수 차이,
 * 그리고 그 해역에서 보도된 전쟁위험 보험료를 한 줄씩 나란히 둔다.
 * 보험료는 기사에 실린 요율이고 실제 견적은 선박·선주·브로커마다 다르다.
 */
export function RouteTradeoffCard({ lang, options, selectedId, speedKn, onSpeedChange, warRisk }: Props) {
  const en = lang === "en";
  const base = options[0];
  if (!base || options.length === 0) return null;
  const spd = clampSpeed(speedKn);
  const baseDays = daysAtSpeed(base.lengthNm, spd);

  return (
    <section className="space-y-1 rounded-sm bg-sky-950/45 px-2 py-1.5" data-route-tradeoff>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-micro font-semibold text-sky-200/85">
          {en ? "Days vs war-risk premium" : "우회 일수 vs 전쟁위험 보험료"}
        </p>
        <label className="flex items-center gap-1 text-micro text-sky-100/80">
          <span>{en ? "Speed" : "선박 속력"}</span>
          <input
            type="number"
            inputMode="numeric"
            min={SPEED_MIN_KN}
            max={SPEED_MAX_KN}
            step={1}
            value={speedKn}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            onBlur={(e) => onSpeedChange(clampSpeed(Number(e.target.value)))}
            className="w-12 rounded-sm border border-sky-300/25 bg-sky-950/70 px-1 py-0.5 text-right text-micro text-sky-50"
            aria-label={en ? "Ship speed in knots" : "선박 속력(노트)"}
          />
          <span className="text-sky-100/60">{en ? "kn" : "노트"}</span>
        </label>
      </div>

      <table className="w-full border-collapse text-micro">
        <thead>
          <tr className="text-sky-100/55">
            <th className="py-0.5 pr-1 text-left font-normal">{en ? "Route" : "항로"}</th>
            <th className="px-1 py-0.5 text-right font-normal">{en ? "Distance" : "거리"}</th>
            <th className="px-1 py-0.5 text-right font-normal">{en ? "Days" : "일수"}</th>
            <th className="px-1 py-0.5 text-right font-normal">{en ? "Extra" : "추가"}</th>
            <th className="py-0.5 pl-1 text-left font-normal">{en ? "War-risk (reported)" : "전쟁위험 보험료(보도)"}</th>
          </tr>
        </thead>
        <tbody>
          {options.map((o) => {
            const days = daysAtSpeed(o.lengthNm, spd);
            const extra = Math.max(0, Math.round((days - baseDays) * 10) / 10);
            const premiums = warRisk ? quotesForRegions(warRisk, warRiskRegionsForRoute(o)) : [];
            const on = o.id === selectedId;
            return (
              <tr
                key={o.id}
                className={on ? "bg-sky-500/15 text-sky-50" : "text-sky-100/80"}
                data-route-tradeoff-row={o.id}
              >
                <td className="py-0.5 pr-1">
                  <span className={on ? "font-semibold" : ""}>{en ? o.en : o.ko}</span>
                </td>
                <td className="px-1 py-0.5 text-right tabular-nums">{o.lengthNm.toLocaleString()}</td>
                <td className="px-1 py-0.5 text-right tabular-nums">{days.toFixed(1)}</td>
                <td className="px-1 py-0.5 text-right tabular-nums">
                  {extra > 0 ? <span className="text-amber-200/90">+{extra.toFixed(1)}</span> : "–"}
                </td>
                <td className="py-0.5 pl-1">
                  {warRisk === null ? (
                    <span className="text-sky-100/45">{en ? "loading" : "불러오는 중"}</span>
                  ) : premiums.length > 0 ? (
                    <span className="flex flex-wrap gap-x-1.5">
                      {premiums.map((q) => (
                        <a
                          key={q.id}
                          href={q.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-amber-100 underline decoration-amber-300/40 underline-offset-2 hover:text-amber-50"
                          title={`${q.outlet ?? "news"} · ${q.headline}`}
                        >
                          {warRiskRegionLabel(q.region, en)} {formatWarRiskRate(q)}
                        </a>
                      ))}
                    </span>
                  ) : (
                    <span className="text-sky-100/45">{en ? "no report" : "보도 없음"}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="text-micro leading-snug text-sky-100/45">
        {en
          ? "Days = distance ÷ speed. Premium is quoted from news reports; one voyage costs hull value × rate."
          : "일수는 거리를 속력으로 나눈 값입니다. 보험료는 기사에 실린 요율이고, 한 항차 부담은 선박가액 × 요율입니다."}
      </p>
    </section>
  );
}
