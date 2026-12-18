import type { ReactNode } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { DESK_HAIRLINE } from "@/components/globe/desk/DeskPanel";

/**
 * 도크 한 칸 안에서 여러 화면을 알약(세그먼트)으로 전환한다.
 *
 * 도크 탭이 일곱 개까지 늘어나 이름표가 잘리고, 같은 성격의 화면(선박·보험료·해역·5대양)이
 * 서로 다른 탭으로 흩어져 있었다. 탭을 네 개로 줄이고, 그 안에서 성격이 같은 화면만
 * 작은 알약으로 오간다. 알약 줄은 스크롤해도 위에 붙어 있다.
 */

export type SegmentedView = {
  id: string;
  label: string;
  /** 이름표 옆 숫자 (0이면 안 보인다) */
  count?: number | null;
  content: ReactNode;
};

export function SegmentedDockPanel({
  lang,
  views,
  active,
  onActiveChange,
}: {
  lang: LabelLanguage;
  views: SegmentedView[];
  active: string;
  onActiveChange: (id: string) => void;
}) {
  const en = lang === "en";
  const current = views.find((view) => view.id === active) ?? views[0];
  if (!current) return null;

  return (
    <div data-segmented-dock>
      <div
        role="tablist"
        aria-label={en ? "Panel views" : "칸 안 화면"}
        className={`sticky top-0 z-10 flex flex-wrap gap-1 border-b ${DESK_HAIRLINE} bg-cv-termPanel px-1.5 py-1`}
      >
        {views.map((view) => {
          const on = view.id === current.id;
          return (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onActiveChange(view.id)}
              data-dock-view={view.id}
              className={`flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.06em] transition motion-reduce:transition-none ${
                on
                  ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                  : "border-cv-termLine bg-cv-termBg text-cv-termMuted hover:border-cv-termLine hover:bg-cv-termLine/40 hover:text-cv-termText"
              }`}
            >
              <span className="truncate">{view.label}</span>
              {typeof view.count === "number" && view.count > 0 ? (
                <span
                  className={`rounded-[1px] px-1 font-mono text-micro tabular-nums ${
                    on ? "bg-cv-amber/20 text-cv-amberText" : "bg-cv-termLine/60 text-cv-termMuted"
                  }`}
                >
                  {view.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div data-dock-view-panel={current.id}>{current.content}</div>
    </div>
  );
}
