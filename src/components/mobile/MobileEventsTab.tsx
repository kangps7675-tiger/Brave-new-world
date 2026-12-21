"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode, type RefObject } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";
import type { MobileCardPhoto as CardPhoto } from "@/lib/mobileFeed/cardPhoto";
import type { EscalationAssessment } from "@/lib/intel/escalationAssessment";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import type { WatchChange, WatchMap } from "@/lib/mobileApp/watchlist";
import type { FrontChipId } from "@/lib/mobileApp/frontChips";
import { mobileAppEmptyText } from "@/lib/mobileApp/tabs";
import { MobileRealtimeSignalScan } from "@/components/mobile/MobileRealtimeSignalScan";
import { MobileFrontStrip } from "@/components/mobile/MobileFrontStrip";
import { MobileTodayCards } from "@/components/mobile/MobileTodayCards";
import { MobileNewSince } from "@/components/mobile/MobileNewSince";
import { MobileFeedSkeleton } from "@/components/mobile/MobileFeedSkeleton";
import { MOBILE_EVENTS_SECTION_ID } from "@/components/mobile/MobileEventsJumpBar";
import { MT } from "@/components/mobile/mobileTerminal";
import { IntelBriefingPanel } from "@/components/intel/IntelBriefingPanel";
import { SituationSummaryBar } from "@/components/intel/SituationSummaryBar";
import { useIntelWatch } from "@/components/intel/useIntelWatch";

const MobileSignalStrip = dynamic(
  () => import("@/components/mobile/MobileSignalStrip").then((m) => m.MobileSignalStrip),
  { ssr: false },
);
const MobileMarketStrip = dynamic(
  () => import("@/components/mobile/MobileMarketStrip").then((m) => m.MobileMarketStrip),
  { ssr: false },
);
const TraderWatchlistStrip = dynamic(
  () => import("@/components/globe/TraderWatchlistStrip").then((m) => m.TraderWatchlistStrip),
  { ssr: false },
);

const SECTION_IDS = MOBILE_EVENTS_SECTION_ID;

export type MobileEventsTabProps = {
  en: boolean;
  labelLanguage: LabelLanguage;
  mapItems: readonly StackItem[];
  newsPool: readonly NewsStreamItem[];
  eventFeed?: ReactNode;
  firstSignalHero?: ReactNode;
  loading: boolean;
  onOpenCase: (id: string) => void;
  /** 전선 칩 → 지도 탭 */
  onOpenMapTab: (front?: FrontChipId) => void;
  /** 증시 탭으로 */
  onOpenMarkets: () => void;
  onOpenMail: () => void;
  updatedAt: number | null;
  todayRows: readonly MobileFeedRow[];
  todayPhotos: ReadonlyMap<string, CardPhoto>;
  todayIntel: ReadonlyMap<string, EscalationAssessment>;
  watchAlerts: readonly WatchChange[];
  watch: WatchMap;
  onToggleWatch: (id: string, snapshot: { verdict: FlashVerdict; docCount: number }) => void;
  onAcknowledgeWatch: (id: string, snapshot: { verdict: FlashVerdict; docCount: number }) => void;
  scrollRef: RefObject<HTMLDivElement>;
  onScroll: () => void;
};

/**
 * 사건 탭 — 2026-12-21부터 「알림」·「증시」 다음의 보조 탭이다.
 *
 * 「알림」·「증시」가 첫 화면일 때 이 안의 무거운 훅(`useIntelWatch` —
 * `/api/naval-activity`·`/api/military-exercises`를 부른다)까지 함께 마운트되지 않도록
 * 탭 본문을 이 컴포넌트로 나눴다. 알림·증시 탭에 있을 때는 이 파일의 요청이 하나도 나가지 않는다.
 *
 * 차례: 시그널(실시간 스캔 → 핵심 신호) → 시장·워치 → 전선(히어로 → 지금 전선) →
 * 오늘(상황 요약 → 오늘 3장) → 사건 피드.
 */
export function MobileEventsTab({
  en,
  labelLanguage,
  mapItems,
  newsPool,
  eventFeed,
  firstSignalHero,
  loading,
  onOpenCase,
  onOpenMapTab,
  onOpenMarkets,
  onOpenMail,
  updatedAt,
  todayRows,
  todayPhotos,
  todayIntel,
  watchAlerts,
  watch,
  onToggleWatch,
  onAcknowledgeWatch,
  scrollRef,
  onScroll,
}: MobileEventsTabProps) {
  /** 징후 평가·주시 신호·이번 주 일정·상황 요약 — 사건 탭에서만 받는다 */
  const intel = useIntelWatch(mapItems, newsPool);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const emptyEvents = mobileAppEmptyText("events", en);

  return (
    <div
      className="h-full min-h-0 overflow-y-auto overscroll-contain"
      data-mobile-events-tab
      ref={scrollRef}
      onScroll={onScroll}
    >
      {/* ① 시그널 — 실시간 시그널 스캔과 핵심 신호가 기사·카드보다 먼저 */}
      <div id={SECTION_IDS.signals} data-mobile-section="signals">
        <MobileRealtimeSignalScan
          en={en}
          items={mapItems}
          newsPool={newsPool ?? []}
          onOpenCase={onOpenCase}
        />
        {/* 물리 이상치(×N.N)는 위 실시간 시그널 스캔과 같은 자료라 핵심 신호 줄에서는 뺐다 */}
        <MobileSignalStrip en={en} lang={labelLanguage} items={mapItems} onOpenCase={onOpenCase} />
      </div>

      {/* ② 시장·워치 */}
      <div id={SECTION_IDS.markets} data-mobile-section="markets">
        <MobileMarketStrip lang={labelLanguage} onOpenMarkets={onOpenMarkets} />
        <div className="px-3 pb-1.5 pt-1.5" data-mobile-watchlist-host>
          <TraderWatchlistStrip lang={labelLanguage} variant="mobile" news={mapItems} />
        </div>
      </div>

      {/* ③ 전선 */}
      <div id={SECTION_IDS.fronts} data-mobile-section="fronts">
        {firstSignalHero}
        <MobileFrontStrip
          items={mapItems}
          en={en}
          loading={loading}
          onOpen={onOpenCase}
          onOpenMap={(front) => onOpenMapTab(front)}
        />
      </div>

      {/* ④ 오늘 */}
      <div id={SECTION_IDS.today} data-mobile-section="today">
        <div
          className="border-b px-3 py-1.5"
          style={{ borderColor: MT.line, background: MT.bg }}
          data-mobile-situation-block
        >
          <SituationSummaryBar
            watch={intel}
            en={en}
            updatedAt={updatedAt}
            expanded={briefingOpen}
            onToggle={() => setBriefingOpen((v) => !v)}
            controlsId="mobile-intel-briefing"
            stacked
            tone="terminal"
          />
          <MobileNewSince
            items={mapItems}
            en={en}
            baseline={intel.baseline}
            verdictChanges={intel.verdictChanges}
            theaterChanges={intel.theaterChanges}
            onOpen={onOpenCase}
            embedded
          />
          {briefingOpen ? (
            <div id="mobile-intel-briefing">
              <IntelBriefingPanel
                watch={intel}
                en={en}
                onOpenCase={onOpenCase}
                className="mt-2"
                tone="terminal"
              />
            </div>
          ) : null}
        </div>
        <MobileTodayCards
          rows={todayRows}
          en={en}
          onOpen={onOpenCase}
          watch={watch}
          onToggleWatch={onToggleWatch}
          changes={watchAlerts}
          onAcknowledge={onAcknowledgeWatch}
          onOpenMail={onOpenMail}
          photos={todayPhotos}
          intelById={todayIntel}
        />
      </div>

      {/* ⑤ 사건 피드 */}
      <div id={SECTION_IDS.feed} data-mobile-section="feed">
        {eventFeed ??
          (loading ? (
            <div className="px-3 pt-2.5">
              <MobileFeedSkeleton en={en} />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
              <p className="text-caption font-semibold" style={{ color: MT.text }}>
                {emptyEvents.title}
              </p>
              <p className="text-micro leading-relaxed" style={{ color: MT.muted }}>
                {emptyEvents.note}
              </p>
            </div>
          ))}
      </div>
    </div>
  );
}

export default MobileEventsTab;
