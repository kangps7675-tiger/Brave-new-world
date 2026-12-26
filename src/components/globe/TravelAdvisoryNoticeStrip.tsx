"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import { advisorySourceShort, advisoryTone, buildTravelAdvisoryA4Model } from "@/lib/travelAdvisoryA4";

/** 목록에 한 번에 보이는 최대 건수 — 나머지는 「+N」으로 접는다 */
export const TRAVEL_ADVISORY_LIST_MAX = 4;

export type TravelAdvisoryNoticeStripProps = {
  items: readonly TravelAdvisoryItem[];
  lang: LabelLanguage;
  onSelect: (item: TravelAdvisoryItem) => void;
};

const TONE_DOT: Record<"critical" | "watch" | "calm", string> = {
  critical: "bg-cv-danger",
  watch: "bg-cv-amber",
  calm: "bg-cv-termMuted",
};

/**
 * 여행경보 조용한 목록 — 자동 팝업 없이 상단 유틸 줄 아래에 얇게 붙는 칩 목록.
 * 칩을 누르면 A4 문서 창이 열린다(문은 호스트 `TravelAdvisoryBeacon` 이 띄운다).
 * 급상향이 없으면 아무것도 그리지 않는다. 긴급 배너를 닫은 건도 여기 목록에는 남는다.
 */
export function TravelAdvisoryNoticeStrip({ items, lang, onSelect }: TravelAdvisoryNoticeStripProps) {
  if (!items || items.length === 0) return null;
  const en = lang === "en";
  const shown = items.slice(0, TRAVEL_ADVISORY_LIST_MAX);
  const overflow = items.length - shown.length;

  return (
    <div
      data-travel-advisory-list
      className="flex max-w-full flex-wrap items-center gap-1"
      aria-label={en ? "Travel advisories" : "여행경보"}
    >
      <span className="font-mono text-micro font-bold uppercase leading-none tracking-[0.12em] text-cv-termMuted">
        {en ? "ADVISORY" : "여행경보"}
      </span>
      {shown.map((item) => {
        const model = buildTravelAdvisoryA4Model(item, en ? "en" : "ko");
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            data-travel-advisory-item
            data-advisory-id={item.id}
            data-advisory-severity={item.severity}
            data-advisory-source={item.source}
            title={en ? `${model.levelBadge} · ${item.title}` : `${model.levelBadge} · ${item.title}`}
            className="inline-flex max-w-[16rem] shrink-0 items-center gap-1.5 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termText transition hover:border-cv-amberText hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
          >
            <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOT[advisoryTone(item.severity)]}`} />
            <span className="shrink-0 text-cv-termMuted">{advisorySourceShort(item, en ? "en" : "ko")}</span>
            <span className="truncate">{item.country}</span>
            <span className="shrink-0 text-cv-termText2">· {model.levelBadge}</span>
          </button>
        );
      })}
      {overflow > 0 ? (
        <span
          className="shrink-0 font-mono text-micro leading-none text-cv-termMuted"
          data-travel-advisory-overflow
        >
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}

export default TravelAdvisoryNoticeStrip;
