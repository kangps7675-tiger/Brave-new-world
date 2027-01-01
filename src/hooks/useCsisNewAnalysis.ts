"use client";

import { useEffect, useState } from "react";
import { fetchClientJson } from "@/lib/clientJsonCache";
import type { CsisNewAnalysisItem } from "@/lib/csisNewAnalysis";
import { visibleInterval } from "@/lib/visibleInterval";

const EMPTY: readonly CsisNewAnalysisItem[] = [];

/**
 * CSIS 새 분석 글 목록(`/api/csis-new-analysis`, 서버·엣지 15분). `enabled`인 동안만 읽고 숨은 탭은 건너뛴다.
 * 실패하면 빈 목록이라 칸이 그려지지 않는다.
 */
export function useCsisNewAnalysis(enabled: boolean): readonly CsisNewAnalysisItem[] {
  const [items, setItems] = useState<readonly CsisNewAnalysisItem[]>(EMPTY);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void fetchClientJson<{ items?: CsisNewAnalysisItem[] }>("/api/csis-new-analysis", { ttlMs: 5 * 60_000 })
        .then((payload) => {
          if (!alive || !payload?.items) return;
          const next = payload.items;
          setItems((prev) =>
            prev.length === next.length && prev.every((p, i) => p.link === next[i]!.link) ? prev : next,
          );
        })
        .catch(() => undefined);
    };
    load();
    const stop = visibleInterval(load, 15 * 60_000);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);
  return items;
}
