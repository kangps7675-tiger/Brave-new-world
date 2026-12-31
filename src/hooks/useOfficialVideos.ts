"use client";

import { useEffect, useState } from "react";
import { fetchClientJson } from "@/lib/clientJsonCache";
import type { VideoNewsItem } from "@/lib/news/videoTypes";
import { visibleInterval } from "@/lib/visibleInterval";

const EMPTY: readonly VideoNewsItem[] = [];

/**
 * 공식 채널 최신 업로드 메타(`/api/official-videos`, 서버 10분·엣지 10분 캐시).
 * `enabled`가 true인 동안만 읽고, 숨은 탭에서는 건너뛴다. 실패하면 빈 목록이다(정적 영상만 보인다).
 */
export function useOfficialVideos(enabled: boolean): readonly VideoNewsItem[] {
  const [items, setItems] = useState<readonly VideoNewsItem[]>(EMPTY);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void fetchClientJson<{ items?: VideoNewsItem[] }>("/api/official-videos", { ttlMs: 5 * 60_000 })
        .then((payload) => {
          if (!alive || !payload?.items) return;
          setItems((prev) => {
            const same =
              prev.length === payload.items!.length && prev.every((p, i) => p.videoId === payload.items![i]!.videoId);
            return same ? prev : payload.items!;
          });
        })
        .catch(() => undefined);
    };
    load();
    const stop = visibleInterval(load, 10 * 60_000);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);
  return items;
}
