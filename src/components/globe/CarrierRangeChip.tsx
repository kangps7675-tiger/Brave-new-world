"use client";

import { useSyncExternalStore } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";
import { safeCarrierSourceUrl } from "@/lib/carrierOsint";
import {
  clearCarrierRangeOverlay,
  getCarrierRangeOverlay,
  subscribeCarrierRangeOverlay,
} from "@/lib/carrierRangeStore";

/**
 * 지도 위 작전반경 오버레이 범례 칩.
 *
 * 반경 원이 지도에 떠 있는 동안 항상 함께 보여야 하는 문구
 * 「공개 제원 기반 추정 반경 · 실시간 위협 여부 아님」과 어떤 제원인지·출처를 붙인다.
 * 보고서 창을 닫아도 여기서 반경을 끌 수 있다.
 */
export function CarrierRangeChip({ lang }: { lang: LabelLanguage }) {
  const active = useSyncExternalStore(subscribeCarrierRangeOverlay, getCarrierRangeOverlay, () => null);
  if (!active) return null;
  const en = lang === "en";
  const name = en ? active.nameEn : active.nameKo;
  const basis = en ? active.basisEn : active.basisKo;
  const href = safeCarrierSourceUrl(active.sourceUrl);
  return (
    <div
      data-carrier-range-chip={active.carrierId}
      className={`pointer-events-auto absolute bottom-16 left-3 max-w-[min(92vw,23rem)] rounded-[3px] border bg-[#0b1220]/92 px-3 py-2 text-cv-text shadow-lg sm:bottom-6 sm:left-4 ${zc("mapControl")}`}
      style={{ borderColor: `${active.color}99` }}
      role="status"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-micro font-semibold leading-snug">
          <span
            aria-hidden
            className="mr-1.5 inline-block h-2 w-2 translate-y-px rounded-full"
            style={{ background: active.color }}
          />
          {en ? "Operating radius" : "작전반경"} · {name}{" "}
          <span className="font-mono tabular-nums" style={{ color: active.color }}>
            {active.display}
          </span>
        </p>
        <button
          type="button"
          onClick={() => clearCarrierRangeOverlay()}
          aria-label={en ? "Turn off operating radius overlay" : "작전반경 오버레이 끄기"}
          data-carrier-range-off
          className="shrink-0 rounded-[2px] border border-cv-line/70 px-1.5 py-0.5 font-mono text-micro leading-none text-cv-text2 hover:border-cv-focus hover:text-cv-text"
        >
          ✕
        </button>
      </div>
      <p className="mt-1 text-micro font-semibold leading-snug text-amber-200/90">
        {en
          ? "Estimate from public specifications — not a real-time threat assessment"
          : "공개 제원 기반 추정 반경 · 실시간 위협 여부 아님"}
      </p>
      <p className="mt-0.5 text-micro leading-snug text-cv-text3">{basis}</p>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-0.5 block break-all text-micro leading-snug text-cv-text2 underline decoration-1 underline-offset-2"
        >
          {active.sourceLabel} ↗
        </a>
      ) : (
        <p className="mt-0.5 text-micro leading-snug text-cv-text3">{en ? "No public source link" : "공개 출처 링크 없음"}</p>
      )}
    </div>
  );
}
