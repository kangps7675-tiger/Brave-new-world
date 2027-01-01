"use client";

import { useEffect, useState } from "react";
import { fetchClientJson } from "@/lib/clientJsonCache";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

const EMPTY: readonly VideoNewsItem[] = [];

/**
 * 싱크탱크 공식 채널 최신 업로드 메타. 글·보고서 창이 열려 있는 동안만 한 번 받는다(폴링 없음).
 * 같은 주소는 `fetchClientJson`이 합치고 10분 기억한다. 실패하면 빈 목록이다(영상 칸이 안 뜰 뿐이다).
 */
export function useThinkTankVideos(enabled: boolean): readonly VideoNewsItem[] {
  const [items, setItems] = useState<readonly VideoNewsItem[]>(EMPTY);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetchClientJson<{ items?: VideoNewsItem[] }>("/api/thinktank-videos", { ttlMs: 10 * 60_000 })
      .then((payload) => {
        if (alive && payload?.items) setItems(payload.items);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled]);
  return items;
}
