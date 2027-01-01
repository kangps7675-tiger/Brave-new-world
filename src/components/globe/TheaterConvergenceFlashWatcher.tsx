"use client";

import { useEffect, useRef } from "react";
import { useMobileFlashBlocked } from "@/hooks/useMobileFlashBlocked";
import type { ArrivalItem } from "@/lib/arrivalWatch";
import { emptyPrepositioningSnapshot } from "@/lib/militaryPrepositioning";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  emitTheaterConvergenceFlashes,
  type TheaterConvergenceSnapshot,
} from "@/lib/theaterConvergenceFlash";
import { reportTheaterConvergenceFlashes } from "@/lib/theaterConvergenceReport";
import { loadTheaterConvergenceFeeds } from "./hooks/usePreConflictConvergence";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 전선 수렴 Flash 감시자 — 화약고 21곳 가운데 3개 이상 독립 축이 같은 시점에 활성이면
 * 지정학 Flash를 세운다(3축 elevated · 4축 이상 critical · 화약고별 6시간 쿨다운).
 *
 *  - 이미 지구본·상황실이 쓰는 무료 라우트만 읽는다(새 유료 API 0원).
 *    레이더 6축 피드 10종 + UKMTO · 시세(CL=F·BZ=F) · IODA 인터넷 장애.
 *  - 데스크톱 넓은 화면에서만 돈다. 모바일(폰·Compact·터치·UA·네이티브)에서는 아예 멈춘다 —
 *    모바일에는 Flash 팝업이 0건이다.
 *  - 새 블러·그림자·애니메이션을 만들지 않는다. 배너 모양은 기존 FlashAlertOverlay를 그대로 쓴다.
 *  - 응답을 못 받은 축은 활성으로 세지 않는다 — 없는 신호를 만들지 않는다.
 */

/** 폴링 간격 — 레이더 6축·UKMTO·시세·IODA는 대부분 5분 캐시라 그보다 짧게 돌 이유가 없다 */
export const THEATER_CONVERGENCE_REFRESH_MS = 5 * 60_000;

/**
 * GlobeDashboard의 최근 속보(ArrivalItem)를 수렴 엔진이 읽는 NewsStreamItem 모양으로 옮긴다.
 * 신뢰 등급이 없는 속보는 Tier 3로 둬서 공식 경보·전선 타격 축에 쓰지 않는다.
 */
export function toConvergenceNewsItems(
  items: readonly ArrivalItem[] | null | undefined,
): NewsStreamItem[] {
  if (!items || items.length === 0) return [];
  const out: NewsStreamItem[] = [];
  for (const item of items) {
    if (!item || typeof item.id !== "string" || typeof item.title !== "string") continue;
    const pubDate = typeof item.publishedAt === "string" ? item.publishedAt : "";
    const trustTier = item.trustTier === 1 ? 1 : item.trustTier === 2 ? 2 : 3;
    out.push({
      id: item.id,
      title: item.title,
      titleKo: item.title,
      link: item.url ?? "",
      source: item.source ?? "속보",
      publisher: item.source ?? undefined,
      pubDate,
      theater: "global",
      trustTier,
      summary: item.text ?? undefined,
    });
  }
  return out;
}

export function TheaterConvergenceFlashWatcher({
  enabled = true,
  news,
}: {
  enabled?: boolean;
  /** GlobeDashboard가 들고 있는 최근 속보 — Tier 1 공식 경보·전선 타격 축의 근거 */
  news?: readonly ArrivalItem[] | null;
}) {
  const mobileBlocked = useMobileFlashBlocked();
  const newsRef = useRef<readonly ArrivalItem[] | null>(news ?? null);
  newsRef.current = news ?? null;

  useEffect(() => {
    if (!enabled || mobileBlocked) return undefined;
    let alive = true;

    const pull = async () => {
      try {
        const { feeds, ukmto, stocks, internetOutages } = await loadTheaterConvergenceFeeds();
        if (!alive) return;
        const now = Date.now();
        const snapshot: TheaterConvergenceSnapshot = {
          ...emptyPrepositioningSnapshot(now),
          ...feeds,
          ukmto,
          stocks,
          internetOutages,
          news: toConvergenceNewsItems(newsRef.current),
          now,
        };
        const fired = emitTheaterConvergenceFlashes(snapshot, now);
        // 실제로 울린 경보만 72시간 적중 채점표에 남긴다(서버 라우트 하나 · best-effort)
        if (fired.length > 0) void reportTheaterConvergenceFlashes(fired, now);
      } catch {
        // 피드를 못 받으면 이번 차례는 건너뛴다 — 없는 신호를 만들지 않는다
      }
    };

    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), THEATER_CONVERGENCE_REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, mobileBlocked]);

  return null;
}

export default TheaterConvergenceFlashWatcher;
