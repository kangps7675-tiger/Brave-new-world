"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { SharedSceneCard } from "@/components/SharedSceneCard";
import { usePhoneSceneLanding } from "@/hooks/usePhoneSceneLanding";
import { useLocale } from "@/contexts/LocaleContext";
import { useWorldTensionSnapshot } from "@/hooks/useWorldTensionSnapshot";
import { brandName } from "@/lib/brand";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";
import { useNewOfficialDocs } from "@/components/globe/NewDocsDesk";
import { DocBundle } from "@/components/globe/DocBundle";
import { MobileAppTabBar } from "@/components/mobile/MobileAppTabBar";
import { MobileDeepReportView } from "@/components/mobile/MobileDeepReportView";
import { MobileMapTab } from "@/components/mobile/MobileMapTab";
import { MobileNewSince } from "@/components/mobile/MobileNewSince";
import { MobileCountryTab } from "@/components/mobile/MobileCountryTab";
import { MobileMarketDesk } from "@/components/mobile/MobileMarketDesk";
import { MobileMoreTab, type MobileMoreSub } from "@/components/mobile/MobileMoreTab";
import { MobileSubScreen } from "@/components/mobile/MobileSubScreen";
import { MobileTodayCards } from "@/components/mobile/MobileTodayCards";
import { MobileFrontStrip } from "@/components/mobile/MobileFrontStrip";
import { MobileRealtimeSignalScan } from "@/components/mobile/MobileRealtimeSignalScan";
import { MobileFeedSkeleton } from "@/components/mobile/MobileFeedSkeleton";
import { IntelBriefingPanel } from "@/components/intel/IntelBriefingPanel";
import { SituationSummaryBar } from "@/components/intel/SituationSummaryBar";
import { useIntelWatch } from "@/components/intel/useIntelWatch";
import { mobileFeedRowFrom, type MobileFeedRow } from "@/lib/mobileFeed/feedModel";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import { pickTodayCards } from "@/lib/mobileApp/todayCards";
import { mobileCardPhotos } from "@/lib/mobileFeed/cardPhoto";
import { assessEscalation, type EscalationAssessment } from "@/lib/intel/escalationAssessment";
import type { FrontChipId } from "@/lib/mobileApp/frontChips";
import { watchChanges } from "@/lib/mobileApp/watchlist";
import { useWatchlist } from "@/lib/mobileApp/useWatchlist";
import {
  mobileAppEmptyText,
  mobileAppTabTitle,
  type MobileAppTab,
} from "@/lib/mobileApp/tabs";

/**
 * 「핵심 신호」 줄(공식 원문 A4·에너지·BGP·공시·싱크탱크·국책 투자) — 첫 화면이 뜬 뒤에만 따로 받는다.
 * 사건 탭 첫 번들에 터미널 컴포넌트들을 얹지 않으려고 코드 분할한다.
 */
const MobileSignalStrip = dynamic(
  () => import("@/components/mobile/MobileSignalStrip").then((m) => m.MobileSignalStrip),
  { ssr: false },
);

/**
 * 「내 포지션 워치리스트」 — 핀 고정한 화약고·티커·예측시장 숫자를 첫 화면 맨 위에 한 줄로.
 * 무거운 자료(레이더·시세)는 핀이 있을 때만 받으므로 사건 탭 첫 번들에서 나눠 싣는다.
 */
const TraderWatchlistStrip = dynamic(
  () => import("@/components/globe/TraderWatchlistStrip").then((m) => m.TraderWatchlistStrip),
  { ssr: false },
);

const PAPER = "#F5EFE4";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

export type MobileHomeViewProps = {
  labelLanguage: LabelLanguage;
  onLabelLanguageChange: (lang: LabelLanguage) => void;
  /** 사건 칸 — 사건 카드 피드 */
  eventFeed?: ReactNode;
  /** 사건 칸 맨 위 — 첫 3초 핵심 선행 신호 히어로(지구본의 히어로와 같은 것) */
  firstSignalHero?: ReactNode;
  /** 지도 칸 가운데에 놓을 선행 신호 — 히어로의 「지도에서 보기」가 정한다 */
  signalFocus?: { lat: number; lng: number; title: string; subtitle?: string | null } | null;
  /** 지도 칸에 올릴 사건 */
  mapItems: readonly StackItem[];
  /** 지도 가운데에 놓을 사건 */
  focusCaseId?: string | null;
  /** 카드·점을 눌렀을 때 — 그 사건의 양피지 사건 파일을 연다 */
  onOpenCase: (id: string) => void;
  /** 공식 문서 화면이 함께 쓰는 기사 풀 */
  newsPool: readonly NewsStreamItem[];
  /** 전선 상황판 — 더보기에서 연다 */
  warFlows?: ReactNode;
  /** 중·러·이·북 감시 — 더보기에서 큰 창으로 연다 */
  onOpenCrinkWatch?: () => void;
  /** 지금 탭. 사건 파일의 「지도에서 보기」처럼 밖에서 탭을 바꾼다 */
  tab: MobileAppTab;
  onTabChange: (tab: MobileAppTab) => void;
  /**
   * 첫 속보를 아직 못 받았다(`newsStreamPayload === null`).
   * 이때는 비어 있는 문구 대신 속보를 불러오는 중이라는 안내를 세운다.
   */
  loading?: boolean;
};

/**
 * 폰 첫 화면 — 하단 네 칸 탭(사건 · 지도 · 내 나라 · 더보기)이 붙은 앱 화면.
 *
 * 폰에서는 3D 지구본을 열지 않는다. 대신 오늘 사건 카드를 종이 위에 놓고,
 * 카드를 누르면 데스크톱과 같은 양피지 사건 파일이 전체 화면으로 열린다.
 * 지도 칸은 MapLibre 2D 한 장이고, 내 나라 칸은 /korea 브리핑과 같은 데이터를 쓴다.
 */
export function MobileHomeView({
  labelLanguage,
  onLabelLanguageChange,
  eventFeed,
  firstSignalHero,
  signalFocus = null,
  mapItems,
  focusCaseId = null,
  onOpenCase,
  newsPool,
  warFlows,
  onOpenCrinkWatch,
  tab,
  onTabChange,
  loading = false,
}: MobileHomeViewProps) {
  const { lang: locale } = useLocale();
  const en = labelLanguage === "en";

  /** 공유 장면 링크(?scene=)를 폰에서 잡는다 — 훅은 조기 반환보다 위 (P2-3-A) */
  const sceneLanding = usePhoneSceneLanding(true);
  const sharedTension = useWorldTensionSnapshot();

  /** 더보기에서 한 단계 들어간 화면 — 심층 보고서는 사건 탭에서도 연다 */
  const [sub, setSub] = useState<MobileMoreSub | "deep-report" | null>(null);
  /** 탭을 옮기면 들어간 화면은 닫는다 */
  useEffect(() => {
    setSub(null);
  }, [tab]);

  const newDocs = useNewOfficialDocs();
  /** 징후 평가·주시 신호·이번 주 일정·상황 요약 — 웹 상단 요약 바와 같은 값 */
  const intel = useIntelWatch(mapItems, newsPool);
  /** 사건 자료를 마지막으로 받은 시각 — 목록이 새로 들어올 때마다 적는다 */
  const [dataAt, setDataAt] = useState<number | null>(null);
  /** 사건 탭의 정보 브리핑 판. 속보 목록이 밀리지 않게 접어 두고 요약 바를 눌러 연다 */
  const [briefingOpen, setBriefingOpen] = useState(false);
  /** 사건 탭의 전선 칩을 눌러 지도 칸에 들어올 때 먼저 볼 해역(2026-12-20) */
  const [mapFront, setMapFront] = useState<FrontChipId | null>(null);
  useEffect(() => {
    if (mapItems.length > 0) setDataAt(Date.now());
  }, [mapItems]);
  const watchApi = useWatchlist();

  /** 물리 근거(위성 열점·공습 위협·UKMTO) — 배지가 수신함·사건 파일과 같아지도록 같은 표를 쓴다 */
  const physical = useFlashPhysical(mapItems);
  /** 오늘 핵심 3장 — 사건 피드와 같은 규칙으로 확인 상태를 센다 */
  const feedRows = useMemo<MobileFeedRow[]>(() => {
    const newest = mapItems
      .filter((item) => Number.isFinite(item.at))
      .slice()
      .sort((a, b) => b.at - a.at)
      .slice(0, 20);
    return newest.map((item) => {
      const verdict = flashVerdictFor(item, newsPool, undefined, physical);
      return mobileFeedRowFrom(
        item,
        verdict.info.verdict,
        verdict.info.independentCount,
        verdict.docCount,
        en,
      );
    });
  }, [mapItems, newsPool, en, physical]);

  const todayRows = useMemo(() => pickTodayCards(feedRows, 3), [feedRows]);

  /**
   * 오늘 3장의 사진과 등급 — 카드 세 장뿐이라 기사 풀 탐색도 세 번이면 끝난다.
   * 사진이 없는 카드는 사진 칸 없이 종이 카드로 남는다.
   */
  const itemById = useMemo(() => {
    const map = new Map<string, StackItem>();
    for (const item of mapItems) map.set(item.id, item);
    return map;
  }, [mapItems]);

  const todayPhotos = useMemo(() => {
    const picked = todayRows.map((row) => itemById.get(row.id)).filter((item): item is StackItem => Boolean(item));
    return mobileCardPhotos(picked, newsPool, picked.length);
  }, [todayRows, itemById, newsPool]);

  const todayIntel = useMemo(() => {
    const map = new Map<string, EscalationAssessment>();
    for (const row of todayRows) {
      const item = itemById.get(row.id);
      if (!item) continue;
      map.set(
        row.id,
        assessEscalation({
          title: [item.title, item.titleEn].filter(Boolean).join(" "),
          body: item.detail ?? item.detailEn ?? item.liveua?.bodyKo ?? item.liveua?.body ?? null,
        }),
      );
    }
    return map;
  }, [todayRows, itemById]);

  /** 별표 단 사건 중 판정이 바뀌거나 공식 문서가 붙은 것 — 3장에 든 사건만 보지 않는다 */
  const watchAlerts = useMemo(
    () =>
      watchChanges(
        watchApi.watch,
        feedRows.map((row) => ({
          id: row.id,
          title: row.title,
          verdict: row.verdict,
          docCount: row.docCount,
        })),
      ),
    [watchApi.watch, feedRows],
  );

  const openDoc = useMemo(() => {
    if (!sub || !sub.startsWith("doc:")) return null;
    const id = sub.slice(4);
    return newDocs.find((d) => d.id === id) ?? null;
  }, [sub, newDocs]);

  /**
   * 공유 장면 링크가 폰에서 열렸으면 **카드가 먼저다** (P2-3-A).
   * 닫으면 평소 사건 칸으로 돌아간다.
   */
  if (sceneLanding.scene) {
    return (
      <div
        className="fixed inset-0 z-[700] overflow-y-auto bg-[#04070f] text-slate-100"
        style={{
          paddingTop: "env(safe-area-inset-top, 0px)",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <SharedSceneCard
          scene={sceneLanding.scene}
          lang={labelLanguage}
          gtiSnapshot={sharedTension.snapshot}
          shareUrl={sceneLanding.shareUrl ?? undefined}
          onDismiss={sceneLanding.dismiss}
        />
      </div>
    );
  }

  const emptyEvents = mobileAppEmptyText("events", en);

  return (
    <div
      className="fixed inset-0 z-[700] flex flex-col"
      style={{
        background: PAPER,
        color: INK,
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
      data-mobile-app-shell
      data-tab={tab}
    >
      <header
        className="flex shrink-0 items-baseline gap-2 border-b px-3 py-1.5"
        style={{ borderColor: RULE, background: PAPER }}
      >
        <span
          className="shrink-0 font-mono text-micro uppercase tracking-[0.18em]"
          style={{ color: MUTED }}
        >
          {brandName(locale === "en" ? "en" : "ko").toUpperCase()}
        </span>
        <h1 className="min-w-0 truncate text-caption font-bold" style={{ color: INK }}>
          {mobileAppTabTitle(tab, en)}
        </h1>
        {/* 랜딩으로 나가는 문은 두지 않는다(2026-12-10) — 폰의 첫 화면이 곧 앱이고,
            나가기를 누르면 돌아올 길도 다시 보게 될 소개도 없다. 앱 안의 다른 화면은
            더보기 > 다른 화면으로 간다. */}
        <button
          type="button"
          onClick={() => onLabelLanguageChange(en ? "ko" : "en")}
          aria-label={en ? "한국어로 전환" : "Switch to English"}
          className="tap-target ml-auto shrink-0 rounded-sm border px-2 text-micro font-semibold"
          style={{ borderColor: RULE, color: INK }}
        >
          {en ? "한국어" : "EN"}
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        {/*
         * 사건 칸은 이 상자가 통째로 스크롤된다(2026-12-10).
         * 예전에는 위쪽 「새 사건 · 오늘 3장 · 예측 카드」를 고정하고 남는 높이만
         * 피드에 주었는데, 일반 폰 세로 화면에서는 그 남는 높이가 거의 0px로 눌려
         * 속보 목록이 화면에 드러나지 않았다. 이제 카드와 목록을 한 흐름으로 이어 붙여
         * 위에서 아래로 자연스럽게 내려간다.
         */}
        {tab === "events" ? (
          <div className="h-full min-h-0 overflow-y-auto overscroll-contain" data-mobile-events-tab>
            {/* 첫 뷰포트 헤더 바로 아래 — 실시간 시그널 스캔과 핵심 신호 스트립이 기사·카드보다 먼저 */}
            <MobileRealtimeSignalScan
              en={en}
              items={mapItems}
              newsPool={newsPool ?? []}
              onOpenCase={onOpenCase}
            />
            {/* 핵심 신호 — 한 줄씩만 보이고 상세 표·원문은 탭했을 때 창으로 연다 */}
            <MobileSignalStrip
              en={en}
              lang={labelLanguage}
              items={mapItems}
              onOpenCase={onOpenCase}
            />
            <div className="px-3 pt-1.5" data-mobile-watchlist-host>
              <TraderWatchlistStrip lang={labelLanguage} variant="mobile" news={mapItems} />
            </div>
            {firstSignalHero}
            <MobileFrontStrip
              items={mapItems}
              en={en}
              loading={loading}
              onOpen={onOpenCase}
              onOpenMap={(front) => {
                setMapFront(front ?? null);
                onTabChange("map");
              }}
            />
            {/*
              상황 한 덩어리(2026-12-12): 요약 바, 지난 확인 이후 변화, 누르면 열리는 정보 브리핑 판.
              예전엔 이 셋이 따로 쌓여 속보 목록이 한참 아래로 밀렸다. 브리핑 판은 접어 둔다.
            */}
            <div className="border-b px-3 py-1.5" style={{ borderColor: RULE }} data-mobile-situation-block>
              <SituationSummaryBar
                watch={intel}
                en={en}
                updatedAt={dataAt}
                expanded={briefingOpen}
                onToggle={() => setBriefingOpen((v) => !v)}
                controlsId="mobile-intel-briefing"
                stacked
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
                  <IntelBriefingPanel watch={intel} en={en} onOpenCase={onOpenCase} className="mt-2" />
                </div>
              ) : null}
            </div>
            <MobileTodayCards
              rows={todayRows}
              en={en}
              onOpen={onOpenCase}
              watch={watchApi.watch}
              onToggleWatch={watchApi.toggle}
              changes={watchAlerts}
              onAcknowledge={watchApi.acknowledge}
              onOpenMail={() => onTabChange("more")}
              photos={todayPhotos}
              intelById={todayIntel}
            />
            {/* 심층 보고서 — 속보를 원문 근거 위에서 읽는 화면 (2026-12-10) */}
            <button
              type="button"
              onClick={() => setSub("deep-report")}
              className="mx-3 mb-2 flex shrink-0 items-baseline gap-2 border px-2.5 py-1.5 text-left"
              style={{ borderColor: RULE, background: "#FBF6EA" }}
              data-mobile-deep-report-entry
            >
              <span className="shrink-0 font-mono text-micro uppercase tracking-[0.16em]" style={{ color: MUTED }}>
                DEEP
              </span>
              <span className="min-w-0">
                <span className="block text-caption font-bold" style={{ color: INK }}>
                  {en ? "Deep report · gazettes and research" : "심층 보고서 · 관보·싱크탱크 근거"}
                </span>
                <span className="block text-micro leading-snug" style={{ color: MUTED }}>
                  {en
                    ? "Read one matter slowly: conclusions, gaps, the original PDFs."
                    : "한 사안을 결론·미확인·원문 PDF 순서로 천천히 읽습니다."}
                </span>
              </span>
              <span className="ml-auto shrink-0 text-caption" style={{ color: INK }} aria-hidden>
                →
              </span>
            </button>
            {eventFeed ??
              (loading ? (
                <div className="px-3 pt-2.5">
                  <MobileFeedSkeleton en={en} />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
                  <p className="text-caption font-semibold">{emptyEvents.title}</p>
                  <p className="text-micro leading-relaxed" style={{ color: MUTED }}>
                    {emptyEvents.note}
                  </p>
                </div>
              ))}
          </div>
        ) : null}

        {tab === "map" ? (
          <MobileMapTab
            items={mapItems}
            focusId={focusCaseId}
            signalFocus={signalFocus}
            initialChip={mapFront}
            onOpen={onOpenCase}
            en={en}
          />
        ) : null}

        {tab === "country" ? <MobileCountryTab en={en} /> : null}

        {tab === "more" ? (
          <MobileMoreTab
            en={en}
            docs={newDocs}
            onOpenSub={setSub}
            onLanguageToggle={() => onLabelLanguageChange(en ? "ko" : "en")}
            hasWarFlows={Boolean(warFlows)}
            onOpenCrinkWatch={onOpenCrinkWatch}
          />
        ) : null}
      </div>

      <MobileAppTabBar
        tab={tab}
        onTabChange={(next) => {
          // 하단 탭으로 지도 칸에 들어오면 전선 선택은 초기화한다
          if (next === "map") setMapFront(null);
          onTabChange(next);
        }}
        en={en}
        moreBadge={newDocs.length}
        eventsBadge={watchAlerts.length}
      />

      {sub === "deep-report" ? (
        <MobileDeepReportView
          en={en}
          items={mapItems}
          newsPool={newsPool}
          onBack={() => setSub(null)}
        />
      ) : null}

      {sub === "markets" ? (
        <MobileSubScreen
          title={en ? "Markets and logistics" : "증시·물류"}
          backLabel={en ? "More" : "더보기"}
          onBack={() => setSub(null)}
          tone="terminal"
        >
          <MobileMarketDesk lang={labelLanguage} items={mapItems} />
        </MobileSubScreen>
      ) : null}

      {sub === "war" && warFlows ? (
        <MobileSubScreen
          title={en ? "Front board" : "전선 상황판"}
          backLabel={en ? "More" : "더보기"}
          onBack={() => setSub(null)}
        >
          <div className="mobile-war-paper h-full overflow-y-auto px-3 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] pt-2">
            <div className="space-y-3">{warFlows}</div>
          </div>
        </MobileSubScreen>
      ) : null}

      {openDoc ? (
        <MobileSubScreen
          title={en ? "Official document" : "공식 문서"}
          backLabel={en ? "More" : "더보기"}
          onBack={() => setSub(null)}
        >
          <div className="h-full overflow-y-auto px-3 py-3">
            <DocBundle
              key={openDoc.id}
              doc={openDoc}
              en={en}
              newsPool={newsPool}
              onBack={() => setSub(null)}
              backLabel={en ? "← Back to More" : "← 더보기로 돌아가기"}
              hideRootBack
            />
          </div>
        </MobileSubScreen>
      ) : null}
    </div>
  );
}
