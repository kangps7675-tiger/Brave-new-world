"use client";

import { PM_INK, PM_MUTED, PM_PAPER, PM_RULE } from "@/components/globe/polymarket/paper";
import {
  SPIKE_RULE_THRESHOLDS,
  type SpikeRule,
} from "@/lib/polymarket/spikePrefs";

const DIRECTIONS: readonly SpikeRule["direction"][] = ["both", "up", "down"];

export function spikeRuleDirectionLabel(direction: SpikeRule["direction"], en: boolean): string {
  if (direction === "up") return en ? "Up" : "상승";
  if (direction === "down") return en ? "Down" : "하락";
  return en ? "Both" : "양방향";
}

/** 알림 규칙 한 줄 — 몇 %p 움직이면, 어느 방향이면 알릴지 고른다. 값은 이 브라우저에만 저장된다. */
export function SpikeRuleControl({
  rule,
  onChange,
  en,
}: {
  rule: SpikeRule;
  onChange: (next: SpikeRule) => void;
  en: boolean;
}) {
  const selectStyle = { borderColor: PM_RULE, background: PM_PAPER, color: PM_INK };
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 font-mono text-micro"
      style={{ color: PM_MUTED }}
      data-polymarket-spike-rule
    >
      <label className="sr-only" htmlFor="cv-spike-threshold">
        {en ? "Alert when a market moves by" : "알림 기준 변동 폭"}
      </label>
      <select
        id="cv-spike-threshold"
        value={rule.thresholdPp}
        onChange={(event) => onChange({ ...rule, thresholdPp: Number(event.target.value) })}
        className="border px-1 py-0.5"
        style={selectStyle}
        title={en ? "Alert when a market moves this much within 5 minutes" : "5분 안에 이만큼 움직이면 알린다"}
      >
        {SPIKE_RULE_THRESHOLDS.map((pp) => (
          <option key={pp} value={pp}>
            {pp}%p
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor="cv-spike-direction">
        {en ? "Alert direction" : "알림 방향"}
      </label>
      <select
        id="cv-spike-direction"
        value={rule.direction}
        onChange={(event) => onChange({ ...rule, direction: event.target.value as SpikeRule["direction"] })}
        className="border px-1 py-0.5"
        style={selectStyle}
      >
        {DIRECTIONS.map((direction) => (
          <option key={direction} value={direction}>
            {spikeRuleDirectionLabel(direction, en)}
          </option>
        ))}
      </select>
    </span>
  );
}
