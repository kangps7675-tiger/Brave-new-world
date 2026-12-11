"use client";

import { useEffect, useId, useState } from "react";
import { IntelBriefingPanel } from "@/components/intel/IntelBriefingPanel";
import { SituationSummaryBar } from "@/components/intel/SituationSummaryBar";
import { useIntelWatch } from "@/components/intel/useIntelWatch";
import type { StackItem } from "@/lib/incidentStack/build";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import { zc } from "@/lib/uiStack";

/**
 * 웹 상단 상황 요약 바 — 접혀 있을 때는 한 줄, 누르면 정보 브리핑 판이 아래로 열린다.
 * 판은 바 아래에 떠서 위쪽 크롬 높이를 바꾸지 않는다(지구본이 밀려 내려가지 않는다).
 */
export function IntelSummaryDesk({
  lang,
  items,
  newsPool,
  updatedAt,
  onOpenCase,
}: {
  lang: LabelLanguage;
  items: readonly StackItem[];
  newsPool: readonly NewsStreamItem[];
  updatedAt: string | null;
  onOpenCase: (id: string) => void;
}) {
  const en = lang === "en";
  const watch = useIntelWatch(items, newsPool);
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <section
      className="pointer-events-auto relative min-w-0 max-w-[min(52rem,calc(100vw-2rem))]"
      aria-label={en ? "Situation summary" : "상황 요약"}
      data-intel-summary-desk
    >
      <SituationSummaryBar
        watch={watch}
        en={en}
        updatedAt={updatedAt}
        expanded={open}
        onToggle={() => setOpen((v) => !v)}
        controlsId={panelId}
        className="rounded-[3px] border border-[#6b4a22]/45 bg-[#f3e6c8]/95 px-3 py-1 shadow-md"
      />
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={en ? "Intelligence briefing" : "정보 브리핑"}
          className={`absolute left-0 top-full ${zc("panel")} mt-1 max-h-[min(70vh,40rem)] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto rounded-md border border-[#6b4a22]/35 bg-[#F5EFE4] p-2 shadow-xl`}
        >
          <IntelBriefingPanel
            watch={watch}
            en={en}
            onOpenCase={(id) => {
              setOpen(false);
              onOpenCase(id);
            }}
          />
        </div>
      ) : null}
    </section>
  );
}
