"use client";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { useEffect, useMemo, useState } from "react";
import { buildPreConflictConvergence, emptyPreConflictSnapshot, type PreConflictRadar, type PreConflictSnapshot } from "@/lib/preConflictConvergence";
import { buildMilitaryPrepositioning, emptyPrepositioningSnapshot, type MilitaryPrepositioningBoard, type PrepositioningSnapshot } from "@/lib/militaryPrepositioning";
import type { NewsStreamItem } from "@/lib/news/types";
import { createConvergenceFeedLoaders, EMPTY_FEEDS, EMPTY_EXTRA, type Feeds, type ExtraFeeds } from "@/lib/convergenceFeedLoaders";
export type { Feeds, ExtraFeeds } from "@/lib/convergenceFeedLoaders";

export const { loadPreConflictRadarFeeds, loadPreConflictExtraFeeds, loadTheaterConvergenceFeeds } =
  createConvergenceFeedLoaders(<T,>(url: string, ttlMs: number) => fetchClientJson<T>(url, { ttlMs }));

/**
 * 화약고 동시 징후 레이더와 군사행동·침공 사전 준비 조건 대조의 자료 묶음.
 *
 * 상황실 창을 열 때만, 지구본·도크가 이미 쓰는 무료 라우트를 한 번씩 다시 읽는다.
 * 새 유료 API는 없다. 응답을 못 받으면 null로 남기고, 판정 함수가 0이 아니라
 * 「확인 불가(unknown)」·「미관측」으로 적는다.
 *
 * 앞의 10개(레이더)는 먼저 끝나는 대로 화면에 반영하고, 사전 준비용 5종
 * (DSCA FMS·시세·UKMTO·미 연방관보/공식문서·AIS 군함)은 따로 받아 합류시킨다.
 *
 * 같은 세션에서 창을 닫았다 열어도 서버를 다시 부르지 않게 키마다 TTL을 둔다.
 */

export function usePreConflictConvergence(args: {
  enabled: boolean;
  news?: readonly NewsStreamItem[] | null;
  now?: number;
  /**
   * true면 레이더(동시 징후 6축)에 필요한 기본 피드만 읽는다.
   * 화약고 핀 스트립처럼 사전 준비 5대 조건(AIS 군함 포함)까지는 필요 없을 때 쓴다 —
   * 무료 라우트라도 첫 화면에서 20여 요청을 던지지 않게 한다.
   */
  radarOnly?: boolean;
}): { radar: PreConflictRadar; prepositioning: MilitaryPrepositioningBoard; loading: boolean } {
  const { enabled, news, now, radarOnly = false } = args;
  const [feeds, setFeeds] = useState<Feeds>(EMPTY_FEEDS);
  const [extra, setExtra] = useState<ExtraFeeds>(EMPTY_EXTRA);
  // 창을 연 첫 순간에 「활성 없음」으로 읽히지 않게, 켜져 있으면 받는 중으로 시작한다
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    setLoading(true);
    let pending = radarOnly ? 1 : 2;
    const settle = () => {
      pending -= 1;
      if (alive && pending === 0) setLoading(false);
    };

    void loadPreConflictRadarFeeds().then((next) => {
      if (!alive) return;
      setFeeds(next);
      settle();
    });

    if (!radarOnly) {
      void loadPreConflictExtraFeeds().then((next) => {
        if (!alive) return;
        setExtra(next);
        settle();
      });
    }

    return () => {
      alive = false;
    };
  }, [enabled, radarOnly]);

  const radar = useMemo(() => {
    const nowMs = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
    const snapshot: PreConflictSnapshot = {
      ...emptyPreConflictSnapshot(nowMs),
      ...feeds,
      now: nowMs,
      news: news ?? null,
    };
    return buildPreConflictConvergence(snapshot);
  }, [feeds, news, now]);

  const prepositioning = useMemo(() => {
    const nowMs = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
    const snapshot: PrepositioningSnapshot = {
      ...emptyPrepositioningSnapshot(nowMs),
      ...feeds,
      ...extra,
      now: nowMs,
      news: news ?? null,
    };
    return buildMilitaryPrepositioning(snapshot);
  }, [feeds, extra, news, now]);

  return { radar, prepositioning, loading };
}
