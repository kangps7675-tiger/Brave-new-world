"use client";

import { useEffect, useState } from "react";
import { fetchClientJson } from "@/lib/clientJsonCache";
import type { VideoNewsItem, VideoNewsPayload } from "@/lib/news/videoTypes";
import { visibleInterval } from "@/lib/visibleInterval";

const EMPTY: readonly VideoNewsItem[] = [];

/**
 * 속보 카드에 붙일 방송 영상 메타 풀. `/api/video-news`(D1·엣지 캐시)를 영어 제목 그대로 받는다.
 * 같은 주소는 `fetchClientJson`이 합치고 2분 기억하므로 하단 서랍 동영상 탭과 겹쳐 두 번 나가지 않는다.
 * `enabled`가 false이거나 숨은 탭이면 부르지 않는다. 실패하면 빈 목록이다(칩이 안 뜰 뿐이다).
 */
export function useFlashVideoPool(enabled: boolean): readonly VideoNewsItem[] {
  const [items, setItems] = useState<readonly VideoNewsItem[]>(EMPTY);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void fetchClientJson<VideoNewsPayload>("/api/video-news?lang=en&max=48", { ttlMs: 120_000 })
        .then((payload) => {
          if (!alive || !payload?.items) return;
          setItems((prev) => {
            const same =
              prev.length === payload.items.length && prev.every((p, i) => p.id === payload.items[i]!.id);
            return same ? prev : payload.items;
          });
        })
        .catch(() => undefined);
    };
    load();
    const stop = visibleInterval(load, 5 * 60_000);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);

  return items;
}
