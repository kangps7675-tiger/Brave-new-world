"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StraitTransitClientSnapshot } from "@/hooks/useStraitTransit";
import { mostSevereStrait, type StraitTransitStatus } from "@/lib/straitTransit";
import { useBasemapTone } from "@/hooks/useBasemapTone";

type Props = {
  lang: LabelLanguage;
  snapshot: StraitTransitClientSnapshot;
  /** 패널이 열려 있는지 */
  active?: boolean;
  className?: string;
};

/**
 * 해협 통과량 급감 지수 칩 — 가장 심한 해협 하나와 급감률을 보여준다.
 * 누르는 쪽(버튼)은 ModeGlobalIndexChip 이 쥐고, 여기는 표시만 한다.
 */
export function StraitTransitChip({ lang, snapshot, active = false, className = "" }: Props) {
  const ko = lang !== "en";
  const light = useBasemapTone() === "light";
  const worst = snapshot.ok ? mostSevereStrait(snapshot.straits) : null;
  const status: StraitTransitStatus = !snapshot.loaded
    ? "unknown"
    : !snapshot.ok || !worst
      ? "unknown"
      : worst.status;

  const headline = !snapshot.loaded
    ? ko
      ? "확인 중"
      : "checking"
    : status === "unknown" || !worst
      ? ko
        ? "미확인"
        : "unverified"
      : status === "normal"
        ? ko
          ? "정상"
          : "normal"
        : `${worst.shortName[ko ? "ko" : "en"]} -${Math.round(worst.dropIndex ?? 0)}%`;

  const bandLabel =
    status === "severe_drop"
      ? ko
        ? "심각 급감"
        : "severe drop"
      : status === "drop"
        ? ko
          ? "급감"
          : "drop"
        : status === "normal"
          ? ko
            ? "정상"
            : "normal"
          : ko
            ? "미확인"
            : "unverified";

  const toneClass =
    status === "severe_drop"
      ? light
        ? "text-rose-700"
        : "text-rose-200"
      : status === "drop"
        ? light
          ? "text-amber-800"
          : "text-amber-200"
        : status === "normal"
          ? light
            ? "text-emerald-700"
            : "text-emerald-300"
          : light
            ? "text-slate-600"
            : "text-slate-300";

  const badgeClass =
    status === "severe_drop"
      ? light
        ? "border-rose-600/45 text-rose-700"
        : "border-rose-400/40 text-rose-200"
      : status === "drop"
        ? light
          ? "border-amber-600/45 text-amber-800"
          : "border-amber-400/40 text-amber-200"
        : status === "normal"
          ? light
            ? "border-emerald-600/40 text-emerald-700"
            : "border-emerald-400/35 text-emerald-300/90"
          : light
            ? "border-slate-500/40 text-slate-600"
            : "border-slate-500/40 text-slate-300";

  return (
    <div
      data-strait-transit-chip
      data-strait-status={status}
      className={`strait-transit-chip tone-chip rounded-lg border bg-[#071225]/88 px-2.5 py-1.5 shadow-lg backdrop-blur-md ${
        active ? "border-amber-300/50" : "border-sky-400/25"
      } ${className}`}
      title={
        ko
          ? `IMF PortWatch 일일 통과량 · 최근 7일 일평균 vs 평소 기준선${
              snapshot.latestDate ? ` · 관측 ${snapshot.latestDate}` : ""
            }`
          : `IMF PortWatch daily transits · 7-day average vs normal baseline${
              snapshot.latestDate ? ` · observed ${snapshot.latestDate}` : ""
            }`
      }
    >
      <p
        className={`text-micro font-semibold uppercase tracking-wider ${
          light ? "text-cyan-800" : "text-sky-200/80"
        }`}
      >
        {ko ? "해협 통과량" : "Strait transits"}
      </p>
      <div className="mt-0.5 flex items-center gap-1.5">
        <span
          className={`font-mono text-caption font-semibold tabular-nums ${toneClass} ${
            light ? "" : "drop-shadow-[0_0_6px_rgba(244,63,94,0.25)]"
          }`}
        >
          {headline}
        </span>
        {status !== "normal" ? (
          <span className={`rounded border px-1 py-px text-micro font-semibold ${badgeClass}`}>
            {bandLabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}
