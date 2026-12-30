"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  getTravelAdvisoryState,
  refreshTravelAdvisories,
  selectTravelAdvisory,
  subscribeTravelAdvisories,
} from "@/lib/travelAdvisoryClient";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import { resolveActiveTravelAdvisories } from "@/lib/travelAdvisorySignal";
import {
  markAdvisorySeen,
  pickUrgentAdvisory,
  readSeenAdvisoryIds,
} from "@/lib/travelAdvisorySeen";
import { TravelAdvisoryA4Modal } from "@/components/globe/TravelAdvisoryA4Modal";
import { TravelAdvisoryNoticeStrip } from "@/components/globe/TravelAdvisoryNoticeStrip";
import { TravelAdvisoryUrgentBanner } from "@/components/globe/TravelAdvisoryUrgentBanner";
import { useFirstVisitTourActive } from "@/lib/firstVisitTourState";

/** 응답 재확인 간격 — 서버 10분 기억·CDN 5분보다 짧게 돌 이유가 없다 */
export const TRAVEL_ADVISORY_REFRESH_MS = 10 * 60_000;

/**
 * 여행경보 감시 호스트 — 화면 최상단 층(z 900·1000)에서 긴급 배너와 A4 문서 창을 띄운다.
 *
 *  - 입장하면 `/api/travel-advisories` 를 한 번 읽고 10분마다 다시 본다.
 *  - **긴급**(활성·최신 철수·대피 권고 · 아직 안 본 Level 4 여행금지) 1건만 상단 배너로 띄운다.
 *    같은 기관·국가의 최신 기록만 남기고, 해제·하향된 국가와 만료·오래된 경보는 공용 규칙
 *    (`resolveActiveTravelAdvisories`)으로 먼저 내린다 — 데스크톱·모바일 같은 규칙.
 *    같은 건은 닫거나 A4 문서를 열면 localStorage 에 기억해 다시 띄우지 않는다.
 *  - **일반**(Level 3 등)은 배너를 띄우지 않는다 — `TravelAdvisoryNoticeListLive` 목록에만 조용히 둔다.
 *  - 목록에서 고른 항목도 이 호스트가 A4 문서 창으로 연다.
 *  - 속보 배너(`[data-flash-banner]`)가 떠 있으면 긴급 배너는 그 아래로 비켜선다.
 *  - 응답을 못 받으면 아무것도 그리지 않는다(지어내지 않는다).
 */
export function TravelAdvisoryBeacon({
  lang,
  enabled = true,
}: {
  lang: LabelLanguage;
  enabled?: boolean;
}) {
  const state = useSyncExternalStore(
    subscribeTravelAdvisories,
    getTravelAdvisoryState,
    getTravelAdvisoryState,
  );
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [flashBannerPresent, setFlashBannerPresent] = useState(false);
  /** 첫 방문 투어가 열려 있는 동안 — 같은 상단 가운데 자리라 긴급 배너를 잠시 내린다(투어가 끝나면 다시 선다) */
  const firstVisitTourActive = useFirstVisitTourActive();

  useEffect(() => {
    if (!enabled) return undefined;
    void refreshTravelAdvisories();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshTravelAdvisories();
    }, TRAVEL_ADVISORY_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [enabled]);

  useEffect(() => {
    setSeenIds(readSeenAdvisoryIds());
  }, [state.payload]);

  /** 속보 배너가 떠 있는 동안 아래로 비켜서기 — DOM 의 data-flash-banner 속성만 본다 */
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const check = () => setFlashBannerPresent(Boolean(document.querySelector("[data-flash-banner]")));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-flash-banner"],
    });
    return () => observer.disconnect();
  }, []);

  const urgent = useMemo(
    () => pickUrgentAdvisory(state.payload?.items ?? [], seenIds),
    [state.payload, seenIds],
  );

  const dismissUrgent = useCallback((item: TravelAdvisoryItem) => {
    setSeenIds(markAdvisorySeen(item.id));
  }, []);

  const openUrgent = useCallback((item: TravelAdvisoryItem) => {
    setSeenIds(markAdvisorySeen(item.id));
    selectTravelAdvisory(item);
  }, []);

  const closeModal = useCallback(() => selectTravelAdvisory(null), []);

  if (!enabled) return null;

  return (
    <>
      {urgent && !firstVisitTourActive ? (
        <TravelAdvisoryUrgentBanner
          advisory={urgent}
          lang={lang}
          pushDown={flashBannerPresent}
          onOpen={() => openUrgent(urgent)}
          onDismiss={() => dismissUrgent(urgent)}
        />
      ) : null}
      {state.selected ? (
        <TravelAdvisoryA4Modal advisory={state.selected} lang={lang} onClose={closeModal} />
      ) : null}
    </>
  );
}

/**
 * 상단 유틸 줄 아래 조용한 목록 — 상점이 아니라 읽기만 한다(`TravelAdvisoryBeacon` 이 받아 둔 응답).
 * 칩을 누르면 호스트가 A4 문서 창을 연다. 활성·최신 급상향이 없으면 아무것도 그리지 않는다.
 * 받아 둔 응답이 10분 기억 사이에 낡았을 수 있으므로 여기서도 같은 활성 규칙을 다시 건다.
 */
export function TravelAdvisoryNoticeListLive({ lang }: { lang: LabelLanguage }) {
  const state = useSyncExternalStore(
    subscribeTravelAdvisories,
    getTravelAdvisoryState,
    getTravelAdvisoryState,
  );
  const payload = state.payload;
  const items = useMemo(
    () => resolveActiveTravelAdvisories(payload?.items ?? [], Date.now()),
    [payload],
  );
  if (items.length === 0) return null;
  return (
    <TravelAdvisoryNoticeStrip
      items={items}
      lang={lang}
      onSelect={(item) => selectTravelAdvisory(item)}
    />
  );
}

export default TravelAdvisoryBeacon;
