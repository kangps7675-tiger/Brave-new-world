"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { TraderTriggerClassification } from "@/lib/traderGeopoliticalTriggers";
import { TraderTriggerBadge } from "@/components/globe/TraderTriggersStrip";
import {
  ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT,
  type AllianceGreyzoneSignal,
} from "@/lib/allianceGreyzoneSignals";
import {
  REFERENCE_INDICATOR_CAVEAT,
  referenceChangeTone,
  formatReferenceChange,
} from "@/lib/liveDesk/cardReferenceIndicators";

const TONE = {
  up: "#34d399",
  down: "#ef4444",
  flat: "#94a3b8",
} as const;

function greyzoneTone(sig: AllianceGreyzoneSignal): { border: string; color: string; bg: string } {
  if (sig.kind === "alliance_treaty_trigger") {
    if (sig.phase === "deescalation") {
      return { border: "rgba(52,211,153,0.65)", color: "#34d399", bg: "rgba(52,211,153,0.12)" };
    }
    return { border: "rgba(239,68,68,0.7)", color: "#ef4444", bg: "rgba(239,68,68,0.12)" };
  }
  return { border: "rgba(34,211,238,0.65)", color: "#22d3ee", bg: "rgba(34,211,238,0.12)" };
}

export type FlashCardSignalHeaderProps = {
  en: boolean;
  lang?: LabelLanguage;
  traderTrigger?: TraderTriggerClassification | null;
  greyzone?: AllianceGreyzoneSignal | null;
  capex?: boolean;
  energy?: boolean;
  symbols: readonly string[];
  /** 심볼 → 전일 대비 등락률(%). 없으면 심볼만 보여 준다 */
  changes?: ReadonlyMap<string, number | null> | null;
  className?: string;
};

/**
 * 속보 카드 맨 위 한 줄 — 배지(트리거·국책·NATO/회색지대·에너지)와 연관 참고 지표.
 *
 * 트레이더가 1초 만에 «어느 시장과 연결된 급보인지» 스캔하도록 카드의 가장 위에 둔다.
 * 등락률은 화면이 이미 받아 둔 시세 응답 값만 쓰고, 없으면 심볼만 적는다.
 * 매수·매도·추천 표현은 쓰지 않는다 — 「연관 참고 지표 · 투자 권유 아님」.
 */
export function FlashCardSignalHeader({
  en,
  traderTrigger = null,
  greyzone = null,
  capex = false,
  energy = false,
  symbols,
  changes = null,
  className = "",
}: FlashCardSignalHeaderProps) {
  const hasBadges = Boolean(traderTrigger || greyzone || capex || energy);
  if (!hasBadges && symbols.length === 0) return null;
  const greyTone = greyzone ? greyzoneTone(greyzone) : null;
  const caveat = en ? REFERENCE_INDICATOR_CAVEAT.en : REFERENCE_INDICATOR_CAVEAT.ko;
  return (
    <div
      className={`flex flex-wrap items-center gap-1 font-mono text-micro leading-none ${className}`}
      data-flash-signal-header
    >
      {traderTrigger ? <TraderTriggerBadge hit={traderTrigger} en={en} /> : null}
      {greyzone && greyTone ? (
        <span
          className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.35]"
          style={{ borderColor: greyTone.border, color: greyTone.color, background: greyTone.bg }}
          title={en ? greyzone.summaryEn : greyzone.summaryKo}
          data-flash-greyzone-badge={greyzone.kind}
          data-flash-greyzone-phase={greyzone.phase}
        >
          {en ? greyzone.badgeEn : greyzone.badgeKo}
        </span>
      ) : null}
      {capex ? (
        <span
          className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.35]"
          style={{ borderColor: "rgba(234,179,8,0.65)", color: "#facc15", background: "rgba(234,179,8,0.12)" }}
          data-flash-capex-badge
        >
          {en ? "CAPEX" : "국책 투자"}
        </span>
      ) : null}
      {energy ? (
        <span
          className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.35]"
          style={{ borderColor: "rgba(245,158,11,0.6)", color: "#fbbf24", background: "rgba(245,158,11,0.12)" }}
          data-flash-energy-badge
        >
          {en ? "ENERGY" : "에너지"}
        </span>
      ) : null}
      {symbols.length > 0 ? (
        <span
          className="flex min-w-0 flex-wrap items-center gap-1"
          data-flash-ref-indicators
          title={caveat}
          aria-label={caveat}
        >
          {symbols.map((symbol) => {
            const change = changes?.get(symbol) ?? null;
            const label = formatReferenceChange(change);
            const tone = referenceChangeTone(change);
            return (
              <span
                key={symbol}
                className="inline-flex shrink-0 items-center gap-1 border px-1 font-mono text-micro font-semibold leading-[1.35] tabular-nums"
                style={{
                  borderColor: label ? TONE[tone] : "rgba(148,163,184,0.45)",
                  color: label ? TONE[tone] : "#cbd5e1",
                  background: label ? "rgba(15,23,42,0.65)" : "rgba(148,163,184,0.08)",
                }}
                data-flash-ref-symbol={symbol}
                data-flash-ref-change={label ?? undefined}
              >
                <span>{symbol}</span>
                {label ? (
                  <span style={{ color: TONE[tone] }} data-flash-ref-change-text>
                    {label}
                  </span>
                ) : null}
              </span>
            );
          })}
          <span className="text-micro leading-none" style={{ color: "#64748b" }} data-flash-ref-caveat>
            {en ? ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.en : "참고 지표 · 투자 권유 아님"}
          </span>
        </span>
      ) : null}
    </div>
  );
}
