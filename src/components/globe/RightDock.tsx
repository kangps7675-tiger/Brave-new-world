"use client";

import { useState, type ReactNode } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { DESK_HAIRLINE, DESK_NUM } from "@/components/globe/desk/DeskPanel";

export type RightDockEntry = {
  id: string;
  /** 이름표 — 네 칸이 한 줄에 들어가도록 짧게 쓴다 */
  label: string;
  /** 온전한 이름. 툴팁과 스크린리더가 이걸 읽는다 */
  title?: string;
  /** 이름표 옆 숫자 (0이면 안 보인다) */
  count?: number | null;
  content: ReactNode;
};

type Props = {
  lang: LabelLanguage;
  entries: RightDockEntry[];
  /** 폰: 화면 아래에서 올라오는 띠 */
  compact?: boolean;
};

/**
 * 우측 도크 — 선박 사건·전쟁위험 보험료·해역 판단·전선 속보가
 * 저마다 `fixed`로 떠서 서로 겹치던 것을 한 상자로 묶는다.
 *
 * 이름표 줄은 늘 보이고, 펼쳐진 칸은 한 번에 하나다.
 * 한 칸을 열면 다른 칸은 접혀서 지구본 위에 두 겹으로 쌓이지 않는다.
 */
export function RightDock({ lang, entries, compact = false }: Props) {
  const en = lang === "en";
  const [openId, setOpenId] = useState<string | null>(null);
  const active = entries.find((entry) => entry.id === openId) ?? null;

  return (
    <section
      className={`pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-[3px] border border-amber-600/30 bg-[#0d0a06]/94 shadow-lg backdrop-blur-md ${
        compact ? "w-full" : "w-[min(20rem,84vw)] self-end"
      }`}
      aria-label={en ? "Map dock" : "지도 옆 도크"}
      data-right-dock
    >
      <div
        role="tablist"
        aria-label={en ? "Map dock panels" : "지도 옆 도크 칸"}
        className="flex divide-x divide-amber-600/20"
      >
        {entries.map((entry) => {
          const on = active?.id === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`right-dock-tab-${entry.id}`}
              aria-selected={on}
              aria-controls={`right-dock-panel-${entry.id}`}
              title={entry.title ?? entry.label}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1 px-1.5 py-1.5 font-mono text-micro font-semibold tracking-[0.06em] transition motion-reduce:transition-none ${
                on
                  ? "bg-amber-500/20 text-amber-50"
                  : "bg-amber-500/[0.04] text-amber-200/70 hover:bg-amber-500/10 hover:text-amber-50"
              }`}
              onClick={() => setOpenId(on ? null : entry.id)}
            >
              <span className="truncate">{entry.label}</span>
              {typeof entry.count === "number" && entry.count > 0 ? (
                <span
                  className={`${DESK_NUM} shrink-0 rounded-sm bg-amber-500/25 px-1 text-micro text-amber-50`}
                >
                  {entry.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {active ? (
        <div
          id={`right-dock-panel-${active.id}`}
          role="tabpanel"
          aria-labelledby={`right-dock-tab-${active.id}`}
          className={`intel-scroll-y min-h-0 flex-1 overflow-y-auto border-t ${DESK_HAIRLINE} ${
            compact ? "max-h-[45dvh]" : ""
          }`}
          data-right-dock-panel={active.id}
        >
          {active.content}
        </div>
      ) : null}
    </section>
  );
}
