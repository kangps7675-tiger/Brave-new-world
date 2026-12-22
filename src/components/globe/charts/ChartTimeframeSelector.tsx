"use client";

import {
  chartTimeframeLabel,
  chartTimeframeOptions,
  type ChartCadence,
  type ChartTimeframeKey,
} from "@/lib/chartRanges";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 차트 기간 선택기 — 예측시장(Polymarket·Kalshi)을 뺀 모든 그래프가 쓰는 공용 10단 단추.
 *
 *  6시간 · 1일 · 1주 · 1개월 · 3개월 · 6개월 · 1년 · 3년 · 5년 · 10년
 *
 * 발표 주기(cadence)보다 잘게 쪼갠 구간과 보유 시계열보다 긴 구간은 비활성으로 두고,
 * 왜 못 누르는지(`일 1회 발표 지표` 등)를 단추 툴팁과 아래 한 줄에 적는다.
 * 비활성 단추는 눌러도 아무 일도 하지 않는다 — 없는 점을 지어내지 않는다.
 */
export function ChartTimeframeSelector({
  cadence,
  value,
  onChange,
  lang,
  dataSpanMs,
  className = "",
}: {
  cadence: ChartCadence;
  value: ChartTimeframeKey;
  onChange: (key: ChartTimeframeKey) => void;
  lang: LabelLanguage;
  /** 보유한 시계열이 덮는 길이(ms). 주면 그보다 긴 구간은 「자료 범위 밖」으로 잠근다 */
  dataSpanMs?: number | null;
  className?: string;
}) {
  const en = lang === "en";
  const options = chartTimeframeOptions(cadence, en ? "en" : "ko", { dataSpanMs });

  const disabledByReason = new Map<string, ChartTimeframeKey[]>();
  for (const option of options) {
    if (option.enabled || !option.reason) continue;
    const list = disabledByReason.get(option.reason);
    if (list) list.push(option.key);
    else disabledByReason.set(option.reason, [option.key]);
  }
  const note = [...disabledByReason.entries()]
    .map(([reason, keys]) => {
      const labels = keys.map((key) => chartTimeframeLabel(key, en ? "en" : "ko")).join("·");
      return en ? `${reason}: ${labels} off` : `${reason}: ${labels} 비활성`;
    })
    .join(" / ");

  return (
    <div data-chart-timeframe-selector={cadence} className={`min-w-0 ${className}`}>
      <div
        role="group"
        aria-label={en ? "Chart timeframe" : "차트 기간"}
        className="flex flex-wrap items-center gap-[2px]"
      >
        {options.map((option) => {
          const active = option.key === value;
          const title = option.reason
            ? `${option.label} · ${option.reason}`
            : option.label;
          return (
            <button
              key={option.key}
              type="button"
              data-chart-timeframe={option.key}
              data-enabled={option.enabled ? "1" : "0"}
              aria-pressed={active}
              disabled={!option.enabled}
              title={title}
              onClick={() => {
                if (option.enabled && option.key !== value) onChange(option.key);
              }}
              className={`rounded-[2px] border px-1.5 py-[2px] font-mono text-micro leading-none transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus ${
                active
                  ? "border-cv-amber/60 bg-cv-amber/10 font-semibold text-cv-amberText"
                  : option.enabled
                    ? "border-cv-termLine bg-cv-termBg text-cv-text2 hover:border-cv-amber/40 hover:text-cv-termText"
                    : "cursor-not-allowed border-cv-termLine/40 bg-cv-termBg/40 text-cv-termMuted opacity-50"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {note ? (
        <p data-chart-timeframe-note className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted">
          {note}
        </p>
      ) : null}
    </div>
  );
}

export default ChartTimeframeSelector;
