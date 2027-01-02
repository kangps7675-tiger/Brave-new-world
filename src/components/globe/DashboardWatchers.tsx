"use client";

import type { AisVessel } from "@/data/geoTypes";
import type { ConflictEventHtmlMarker } from "@/lib/conflictEvents/buildLayer";
import type { CrinkRangeRequest } from "@/components/globe/CrinkWatchWindow";
import type { GlobeModeId } from "@/lib/globeModes";
import type { HeroBreakingItem } from "@/lib/news/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { LayerPrefs } from "@/lib/layerPrefs";
import type { MacroDeskSection } from "@/components/globe/macro/MacroDeskTerminal";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import type { MarketWindowCategory } from "@/components/globe/PolymarketNavChip";
import type { MobileAppTab } from "@/lib/mobileApp/tabs";
import type { MobileMapSignalFocus } from "@/components/mobile/MobileMapTab";
import type { MoverNews } from "@/lib/marketMovers";
import type { NewsStreamItem } from "@/lib/news/types";
import type { NewsStreamNeonMarker } from "@/components/globe/types";
import type { NewsStreamPayload } from "@/lib/news/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { isModeSurfaceVisible } from "@/lib/modeVisibility";
import { MacroBannerWatcher } from "@/components/globe/polymarket/MacroBannerWatcher";
import { MacroReportHost } from "@/components/globe/polymarket/MacroReportHost";
import { ThinkTankReaderModal } from "@/components/globe/ThinkTankReaderModal";
import { AnnualReportNoteModal } from "@/components/globe/AnnualReportNoteModal";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { CrinkOsintReportModal } from "@/components/globe/CrinkOsintReportModal";
import { CarrierOsintModal } from "@/components/globe/CarrierOsintModal";
import { FilingA4Host } from "@/components/globe/FilingA4Host";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { UkmtoOfficialA4Modal } from "@/components/globe/UkmtoOfficialA4Modal";
import { OfficialRecordA4DeepLink } from "@/components/globe/OfficialRecordA4DeepLink";
import { TraderTerminalDeepLink } from "@/components/globe/TraderTerminalDeepLink";
import { BreakingMarketPinWindow } from "@/components/globe/BreakingMarketPinWindow";
import { AssetFlashWatcher } from "@/components/globe/AssetFlashWatcher";
import { MarketSessionFlashWatcher } from "@/components/globe/MarketSessionFlashWatcher";
import { VerdictUpgradeStamp } from "@/components/globe/VerdictUpgradeStamp";
import { ViinaReplayHud } from "@/components/globe/ViinaReplayHud";
import { GlobeFxHud } from "@/components/globe/GlobeFxHud";
import { PreEventTimeScrubber } from "@/components/globe/PreEventTimeScrubber";
import { ObserveLegend } from "@/components/globe/ObserveLegend";
import { TacticalLegend } from "@/components/globe/TacticalLegend";
import { NewsSpotSidebar } from "@/components/globe/NewsSpotSidebar";
import { openExternalUrl } from "@/lib/externalLinkGuard";
import { ConvergenceSpotlightOverlay } from "@/components/globe/ConvergenceSpotlightOverlay";
import { GlobePinOverlay } from "@/components/globe/GlobePinOverlay";
import { PhysicalAnomalyFlashWatcher } from "@/components/globe/PhysicalAnomalyFlashWatcher";
import { TheaterConvergenceFlashWatcher } from "@/components/globe/TheaterConvergenceFlashWatcher";
import { TravelAdvisoryBeacon } from "@/components/globe/TravelAdvisoryBeacon";
import { GridBgpFlashWatcher } from "@/components/globe/GridBgpFlashWatcher";
import { ConditionalAlertsWatcher } from "@/components/globe/ConditionalAlertsWatcher";
import { CommodityPolymarketChart } from "@/components/globe/CommodityPolymarketChart";
import { MarketMoversCard } from "@/components/globe/MarketMoversCard";
import { zc } from "@/lib/uiStack";
import { CountryImpactPanel } from "@/components/globe/CountryImpactPanel";
import { GpsJamDeltaCard } from "@/components/globe/GpsJamDeltaCard";
import { Suspense } from "react";
import { TraderLiveTvHost } from "@/components/globe/traderWall/TraderLiveTvHost";
import { MarketBellToast } from "@/components/globe/traderWall/MarketBellSwitch";
import dynamic from "next/dynamic";

/** 모드 3 「트레이더 상황판」 — 열릴 때만 내려받는 청크(안 열면 첫 번들에 안 실린다) */
const TraderSituationBoard = dynamic(
  () => import("@/components/globe/TraderSituationBoard").then((m) => m.TraderSituationBoard),
  { ssr: false },
);

/** 꺼진 레이어에 넘기는 빈 목록. 매번 `[]`를 새로 만들면 지도 속성이 매 렌더 바뀐다. */
const EMPTY_LIST: never[] = [];

/** 「2 예측」 모드 — 매트 지도 + 다크 글라스 예측시장 패널. 열릴 때만 내려받는다 */
const PredictionDesk = dynamic(
  () => import("@/components/globe/PredictionDesk").then((m) => m.PredictionDesk),
  { ssr: false },
);

/**
 * 중·러·이·북 감시 창 — 왼쪽 독 한 칸·메뉴·폰 더보기에서 연다(누를 때만 청크를 받는다).
 * 기본부터 꽉 찬 전체 창으로 열고 Esc로 닫는다(2026-12-20).
 */
const CrinkWatchWindow = dynamic(
  () => import("@/components/globe/CrinkWatchWindow").then((m) => m.CrinkWatchWindow),
  { ssr: false },
);

/**
 * 조직도·인물동향 — 페이지로 나가지 않고 지구본 위에 창으로 연다(누를 때만 청크를 받는다).
 * 지구본을 내리지 않으므로 돌아올 때 로딩이 다시 걸리지 않는다(2026-12-19).
 */
const LeadershipOverlay = dynamic(
  () => import("@/components/leadership/LeadershipOverlay").then((m) => m.LeadershipOverlay),
  { ssr: false },
);

type Props = {
  onOpenPredictionMarket: () => void;
  desktopHeavyReady: boolean;
  mobileFlashBlocked: boolean;
  globeMode: GlobeModeId;
  labelLanguage: LabelLanguage;
  landingCovered: boolean;
  deskNewsPool: NewsStreamItem[];
  unifiedFlyTo: (lat: number, lng: number, altitude?: number, durationMs?: number, camera?: import("@/lib/globeCamera").FlyCameraOpts) => void;
  officialA4PopupRecord: import("@/lib/officialRecords").OfficialRecord | null;
  isPhoneUi: boolean;
  officialA4AutoPopup: import("@/components/globe/hooks/useOfficialA4AutoPopup").UseOfficialA4AutoPopupResult;
  ukmtoA4Incident: UkmtoIncidentPoint | null;
  closeUkmtoA4: () => void;
  openUkmtoDossier: (incident: UkmtoIncidentPoint) => void;
  openDeskMarket: (marketId: string) => void;
  bannerArrivals: { id: string; title: string; at: number; lat: number | null; lng: number | null; source: string | null; category: import("@/lib/liveDesk/deskMeta").DeskCategory; text: string; coordsFromSource: boolean; url: string | null; publishedAt: string; verdict: import("@/lib/news/flashVerdict").FlashVerdict | null; tier1Confirmed: boolean | null; independentCount: number | null; trustTier: import("@/lib/news/types").MediaTrustTier | null; outletVetted: boolean | null; }[];
  deferredHeavyReady: boolean;
  ukmtoIncidents: UkmtoIncidentPoint[];
  flyTo: (lat: number, lng: number, altitude?: number, durationMs?: number, camera?: { pitch?: number; bearing?: number; padding?: import("@/lib/mapGlobeRef").CameraPadding; }) => void;
  isObserveIntelView: boolean;
  isCompactUi: boolean;
  draftPrefs: LayerPrefs;
  osintCounts: Partial<Record<string, number>>;
  togglePref: <K extends keyof LayerPrefs>(key: K, value: LayerPrefs[K]) => void;
  globeRef: RefObject<MapGlobeMethods>;
  deskInboxShown: boolean;
  tacticalLegendOpen: boolean;
  setTacticalLegendOpen: Dispatch<SetStateAction<boolean>>;
  newsSpotItems: import("@/lib/newsSpotCluster").NewsSpotItem[];
  warClusterSpot: ConflictEventHtmlMarker | null;
  newsSpot: { anchorId: string; placeLabel: string; } | null;
  deskOpenId: string | null;
  openDossierById: (id: string) => void;
  setNewsSpot: Dispatch<SetStateAction<{ anchorId: string; placeLabel: string; } | null>>;
  warClusterSpotItems: import("@/lib/newsSpotCluster").NewsSpotItem[];
  setWarClusterSpot: Dispatch<SetStateAction<ConflictEventHtmlMarker | null>>;
  streamPerspSpot: NewsStreamNeonMarker | null;
  streamPerspSpotItems: import("@/lib/newsSpotCluster").NewsSpotItem[];
  setStreamPerspSpot: Dispatch<SetStateAction<NewsStreamNeonMarker | null>>;
  bannerMarkets: PolymarketMarket[];
  landingCurtainActive: boolean;
  anyCaseWindowOpen: boolean;
  marketBoardOpen: boolean;
  moverNews: MoverNews[];
  setMarketBoardOpen: Dispatch<SetStateAction<boolean>>;
  setPolymarketPanelOpen: Dispatch<SetStateAction<boolean>>;
  setMarketWindowRequest: Dispatch<SetStateAction<{ category: MarketWindowCategory; macroSection?: MacroDeskSection; nonce: number; } | null>>;
  polymarketPanelOpen: boolean;
  isEconomyViewer: boolean;
  showGpsInterference: boolean;
  gpsJamStatus: "idle" | "loading" | "ok" | "error";
  gpsJamMode: import("@/lib/gpsJamRealtime").GpsJamMode | null;
  gpsJamDate: string | null;
  gpsJamSpaceWeather: import("@/lib/spaceWeather").GpsJamContext | null;
  gpsJamSurgeZones: import("@/lib/gpsJamRealtime").SurgeZone[];
  gpsJamRealtime: import("@/lib/gpsJamRealtime").GpsJamRealtimeInfo | null;
  onGpsJamSurgeFly: (lat: number, lng: number) => void;
  traderBoardOpen: boolean;
  onTraderBoardCloseStable: () => void;
  applyGlobeModePreset: (modeId: GlobeModeId) => void;
  onTraderBoardViewOnGlobeStable: (target: { lat: number; lng: number; mode: "observe" | "tactical"; layers?: ReadonlyArray<keyof LayerPrefs>; altitude?: number; }) => void;
  portWatchByChokeId: Record<string, import("@/lib/chokepointStressForUi").ChokepointAisObservation>;
  energyAnomalies: { state: import("@/components/globe/hooks/useEnergyAnomalies").EnergyAnomaliesState; refresh: () => void; };
  aisVessels: AisVessel[];
  filingLive: { sec: import("@/components/globe/hooks/useSecDscaLive").SecFeedState; dsca: import("@/components/globe/hooks/useSecDscaLive").DscaFeedState; };
  newsStreamPayload: NewsStreamPayload | null;
  marketMacroFeed: import("@/lib/news/marketMacroStore").MarketMacroFeedSnapshot;
  traderBreakingHeroes: HeroBreakingItem[];
  onTraderBoardOpenMarketStable: (marketId: string) => void;
  onTraderBoardOpenSignalStable: (item: NewsStreamItem) => void;
  onTraderBoardOpenMarketWindowStable: (category: MarketWindowCategory, macroSection?: MacroDeskSection | undefined) => void;
  traderLiveTv: import("@/components/globe/traderWall/useTraderLiveTv").TraderLiveTvController;
  marketBell: import("@/components/globe/traderWall/useMarketBell").MarketBellController;
  predictionBoardOpen: boolean;
  onPredictionDeskCloseStable: () => void;
  crinkWatchOpen: boolean;
  closeCrinkWatch: () => void;
  crinkQuakes: { quakes: import("@/lib/dossierCrossVerify").UsgsQuakeRow[] | null; loading: boolean; };
  deskMarketLinks: import("@/components/globe/polymarket/usePolymarketNewsLinks").PolymarketNewsLinks;
  crinkKalshi: import("@/components/globe/kalshi/useKalshiFeed").KalshiFeed;
  setCrinkWatchOpen: Dispatch<SetStateAction<boolean>>;
  setMobileSignalFocus: Dispatch<SetStateAction<MobileMapSignalFocus | null>>;
  setMobileAppTab: Dispatch<SetStateAction<MobileAppTab>>;
  handleCrinkShowRange: (req: CrinkRangeRequest) => void;
  openLeadershipPerson: (id: string) => void;
  leadershipOpen: boolean;
  closeLeadership: () => void;
  leadershipFocusId: string | null;
};

/** 지구본 아래쪽에 늘 붙는 감시자·팝업 창·보조 패널 — GlobeDashboard에서 옮겼다(동작 동일). */
export function DashboardWatchers({
  onOpenPredictionMarket,
  desktopHeavyReady,
  mobileFlashBlocked,
  globeMode,
  labelLanguage,
  landingCovered,
  deskNewsPool,
  unifiedFlyTo,
  officialA4PopupRecord,
  isPhoneUi,
  officialA4AutoPopup,
  ukmtoA4Incident,
  closeUkmtoA4,
  openUkmtoDossier,
  openDeskMarket,
  bannerArrivals,
  deferredHeavyReady,
  ukmtoIncidents,
  flyTo,
  isObserveIntelView,
  isCompactUi,
  draftPrefs,
  osintCounts,
  togglePref,
  globeRef,
  deskInboxShown,
  tacticalLegendOpen,
  setTacticalLegendOpen,
  newsSpotItems,
  warClusterSpot,
  newsSpot,
  deskOpenId,
  openDossierById,
  setNewsSpot,
  warClusterSpotItems,
  setWarClusterSpot,
  streamPerspSpot,
  streamPerspSpotItems,
  setStreamPerspSpot,
  bannerMarkets,
  landingCurtainActive,
  anyCaseWindowOpen,
  marketBoardOpen,
  moverNews,
  setMarketBoardOpen,
  setPolymarketPanelOpen,
  setMarketWindowRequest,
  polymarketPanelOpen,
  isEconomyViewer,
  showGpsInterference,
  gpsJamStatus,
  gpsJamMode,
  gpsJamDate,
  gpsJamSpaceWeather,
  gpsJamSurgeZones,
  gpsJamRealtime,
  onGpsJamSurgeFly,
  traderBoardOpen,
  onTraderBoardCloseStable,
  applyGlobeModePreset,
  onTraderBoardViewOnGlobeStable,
  portWatchByChokeId,
  energyAnomalies,
  aisVessels,
  filingLive,
  newsStreamPayload,
  marketMacroFeed,
  traderBreakingHeroes,
  onTraderBoardOpenMarketStable,
  onTraderBoardOpenSignalStable,
  onTraderBoardOpenMarketWindowStable,
  traderLiveTv,
  marketBell,
  predictionBoardOpen,
  onPredictionDeskCloseStable,
  crinkWatchOpen,
  closeCrinkWatch,
  crinkQuakes,
  deskMarketLinks,
  crinkKalshi,
  setCrinkWatchOpen,
  setMobileSignalFocus,
  setMobileAppTab,
  handleCrinkShowRange,
  openLeadershipPerson,
  leadershipOpen,
  closeLeadership,
  leadershipFocusId,
}: Props) {
  return (
    <>
      {/* 매크로 일정 위쪽 배너 감시자와 양피지 리포트 창 — 수신함 탭·마켓 패널 밖에서도 같은 창을 연다.
          첫 화면이 그려진 뒤에 켠다 — 마운트 즉시 요청을 쏘는 감시자들이 첫 페인트에 몰리지 않게. */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("macro-banner", globeMode) ? (
        <MacroBannerWatcher lang={labelLanguage} enabled={!landingCovered} />
      ) : null}
      <MacroReportHost lang={labelLanguage} newsPool={deskNewsPool} />
      {/* 싱크탱크 분석 양피지 리더 — 속보 데스크·사건 파일·우측 도크가 모두 이 창을 연다 */}
      <ThinkTankReaderModal lang={labelLanguage} />
      {/* 연례 보고서 노트 — 저절로 뜨지 않는다. 시그널 데스크 「보고서함」의 선반에서 사용자가 눌러 연다 */}
      <AnnualReportNoteModal
        lang={labelLanguage}
        onFlyTo={(lat, lng) => unifiedFlyTo(lat, lng, 1.1, prefersReducedMotion() ? 0 : 900)}
      />
      {/* CRINK 기지·해협 「7일 OSINT 카니우 보고서」 — 3D 블록·해협 마커가 같은 창을 연다 */}
      <CrinkOsintReportModal lang={labelLanguage} />
      {/* 함선 심층 OSINT 카니우 보고서 — 마커·호버 카드·AnalysisPanel의 CTA가 여는 양피지 시트 */}
      <CarrierOsintModal lang={labelLanguage} />
      {/* 긴급공시·무기수출(8-K·DSCA) 양피지 A4 원문 창 — 패널 줄·시안 배너가 같이 연다 */}
      <FilingA4Host lang={labelLanguage} />
      {/* 공식 1차 원문·군사 하드 급보 A4 자동 팝업 — 데스크톱 지구본 화면 전용, 모바일에서는 절대 그리지 않는다 */}
      {officialA4PopupRecord && !mobileFlashBlocked && !isPhoneUi ? (
        <OfficialRecordA4Modal
          en={labelLanguage === "en"}
          records={[officialA4PopupRecord]}
          onClose={officialA4AutoPopup.dismiss}
        />
      ) : null}
      {/* UKMTO 피격 알림 「예」 — 비행·줌인 뒤 열리는 UKMTO 공식 공문 A4.
          「사건 파일(교차검증) 보기」는 A4 를 닫고 그 사건의 양피지 ParchmentDossier 를 연다 */}
      {ukmtoA4Incident ? (
        <UkmtoOfficialA4Modal
          incident={ukmtoA4Incident}
          lang={labelLanguage}
          onClose={closeUkmtoA4}
          onOpenDossier={() => openUkmtoDossier(ukmtoA4Incident)}
        />
      ) : null}
      {/* 메일의 「A4로 열기」 링크(/?enter=1&record=<id>) — 그 문서의 A4 전보 창을 바로 연다 */}
      <OfficialRecordA4DeepLink lang={labelLanguage} />
      {/* 메일의 「1줄 근거 대조·심층 보고서」 링크(/?enter=1&market=·&deep=1) — 그 마켓/심층 보고 화면을 바로 연다 */}
      <TraderTerminalDeepLink onOpenMarket={openDeskMarket} />
      {/* 속보 배너 자산 칩이 여는 시세 창 — 속보 시점에 세로선 핀을 꽂는다 */}
      <BreakingMarketPinWindow lang={labelLanguage} />
      {/* 개별 자산 급등락 감시자 — 무료 시세(/api/stock-tickers)만 본다(추가 유료 API 0원). 시장 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("asset-flash", globeMode) ? (
        <AssetFlashWatcher enabled={!landingCovered} news={bannerArrivals} />
      ) : null}
      {/* 글로벌 주요 증시 장 시작·장 마감 — 데스크톱은 황금 Flash, 모바일은 푸시·앱 안 기록. 시장 모드에서만 */}
      {deferredHeavyReady && isModeSurfaceVisible("market-session-flash", globeMode) ? <MarketSessionFlashWatcher enabled={!landingCovered} /> : null}
      {/* 속보 배지가 올라간 순간의 도장 연출 — 지구본 링은 지도 안(VerdictUpgradeRings)에서 같이 터진다 */}
      {desktopHeavyReady && !mobileFlashBlocked ? (
        <VerdictUpgradeStamp en={labelLanguage === "en"} enabled={!landingCovered} />
      ) : null}
      {/* VIINA 72시간 재생 표시줄 — 재생 중일 때만 그린다 */}
      {!landingCovered ? <ViinaReplayHud en={labelLanguage === "en"} /> : null}
      {/* 속보가 들어올 때마다 숫자가 튀는 카운터 — 스토어 스냅샷이 바뀔 때만 다시 그린다. 지도 모드에서만 */}
      {!landingCovered && isModeSurfaceVisible("pre-event-scrubber", globeMode) ? <GlobeFxHud en={labelLanguage === "en"} /> : null}
      {/* 「사건의 전야」 72시간 타임스크러버 — 실제 관측 타임스탬프가 있는 사건만 시간순으로 되감는다. 지도 모드(분쟁·인프라)에서만 */}
      {!landingCovered && isModeSurfaceVisible("pre-event-scrubber", globeMode) ? (
        <PreEventTimeScrubber
          en={labelLanguage === "en"}
          arrivals={bannerArrivals}
          ukmtoIncidents={ukmtoIncidents}
          onFlyTo={(lat, lng) => flyTo(lat, lng, 0.62, 900)}
        />
      ) : null}
      {/*
        우측 패널 — 2026-12-27 역할 분리(「121 전체 범례는 관측창 우측 토글 영역에만」 · 「전술창에 뜨지 않게」).
        · 관측창(인텔): 11개 요약 토글 + 121개 전체 범례 + 확대/축소 — 한 flex 기둥(ObserveLegend)으로 쌓는다.
        · 전술창·지형: 뉴스 속보창(LiveFlashDesk) · 겹친 속보 다건 사이드바(NewsSpotSidebar) 전담. 121 범례 없음.
      */}
      {!landingCovered && !isPhoneUi && isObserveIntelView ? (
        <ObserveLegend
          key="observe-legend"
          en={labelLanguage === "en"}
          compact={isCompactUi}
          prefs={draftPrefs}
          counts={osintCounts}
          defaultOpen={false}
          onToggle={togglePref}
          globeRef={globeRef}
        />
      ) : null}
      {/* 전술창(2키) 우측 토글 범례 — 「전쟁의 양상」(타격·교전 / 전선·구역 / 위성 열감지). 관측창·트레이더에는 서지 않는다.
          속보 수신함이 열려(deskInboxShown) 우측 기둥을 덮을 때만 고정 호스트로 수신함 왼쪽에 비켜 선다.
          수신함이 닫혀 있으면 [data-right-rail] 기둥 안에 인라인으로 쌓인다(겹침 0 · 2026-12-27 핫픽스). */}
      {!landingCovered && !isPhoneUi && globeMode === "tactical" && deskInboxShown ? (
        <TacticalLegend
          key="tactical-legend"
          en={labelLanguage === "en"}
          compact={isCompactUi}
          prefs={draftPrefs}
          counts={osintCounts}
          onToggle={togglePref}
          deskOpen
          open={tacticalLegendOpen}
          onToggleOpen={() => setTacticalLegendOpen((v) => !v)}
        />
      ) : null}
      {/* 지구본 위 속보 점 클릭 — 같은 자리 속보가 여러 개면 사이드바 목록(카메라는 그대로, ESC·✕ 닫기).
          뉴스 점은 지형/전술창 몫 — 관측창에서는 뜨지 않는다. */}
      {!landingCovered && !isPhoneUi && isModeSurfaceVisible("news-spot-sidebar", globeMode) && newsSpotItems.length > 0 && warClusterSpot == null ? (
        <NewsSpotSidebar
          en={labelLanguage === "en"}
          items={newsSpotItems}
          placeLabel={newsSpot?.placeLabel}
          selectedId={deskOpenId}
          onSelect={openDossierById}
          onClose={() => setNewsSpot(null)}
        />
      ) : null}
      {/* 전장 사건 마커의 원형 숫자 배지 → 그 N개 보도·신호 목록 (flyTo 없음 · ESC/✕ 닫기) */}
      {!landingCovered && !isPhoneUi && isModeSurfaceVisible("news-spot-sidebar", globeMode) && warClusterSpot != null && warClusterSpotItems.length > 0 ? (
        <NewsSpotSidebar
          en={labelLanguage === "en"}
          items={warClusterSpotItems}
          title={labelLanguage === "en" ? "SOURCE LIST" : "보도·신호 목록"}
          placeLabel={warClusterSpotItems[0]?.heading ?? undefined}
          onSelect={(id) => {
            const item = warClusterSpotItems.find((x) => x.id === id);
            if (item?.url) openExternalUrl(item.url);
          }}
          onClose={() => setWarClusterSpot(null)}
        />
      ) : null}
      {/* 속보 점 숫자 배지 → 관점 N개 목록 (flyTo 없음 · ESC/✕ 닫기) */}
      {!landingCovered && !isPhoneUi && isModeSurfaceVisible("news-spot-sidebar", globeMode) && warClusterSpot == null && streamPerspSpot != null && streamPerspSpotItems.length > 0 ? (
        <NewsSpotSidebar
          en={labelLanguage === "en"}
          items={streamPerspSpotItems}
          title={labelLanguage === "en" ? "REPORTS" : "보도 목록"}
          onSelect={(id) => {
            const item = streamPerspSpotItems.find((x) => x.id === id);
            if (item?.url) openExternalUrl(item.url);
          }}
          onClose={() => setStreamPerspSpot(null)}
        />
      ) : null}
      {/* 3축 이상 수렴 경보 순간의 「집중 조명」 — 분쟁 모드에서만. 지구본 40% 디밍 + 대상 좌표 전술 링. 모바일·터치 무음 강제 */}
      {!landingCovered && isModeSurfaceVisible("convergence-spotlight", globeMode) ? (
        <ConvergenceSpotlightOverlay
          en={labelLanguage === "en"}
          globeRef={globeRef}
          onFocus={(lat, lng) => flyTo(lat, lng, 0.62, 900)}
        />
      ) : null}
      {/* 고정 핀(Pin) — 인프라·신호 점을 누르면 카메라 고정, 그 자리에 링+작은 카드. ESC·✕로 해제 */}
      {!landingCovered ? <GlobePinOverlay en={labelLanguage === "en"} globeRef={globeRef} newsPool={deskNewsPool} onOpenPredictionMarket={globeMode === "observe" ? onOpenPredictionMarket : undefined} /> : null}
      {/* 물리 신호 속보 감시자 — GPS 재밍 급증·위성 열점·천층 지진·항공기 비상 스쿽. 인프라 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("physical-anomaly-flash", globeMode) ? (
        <PhysicalAnomalyFlashWatcher enabled={!landingCovered} news={bannerArrivals} />
      ) : null}
      {/* 전선 수렴 Flash — 화약고 3개 이상 독립 축 동시 활성 (3축 elevated · 4축+ critical · 6시간 쿨다운). 분쟁 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("theater-convergence-flash", globeMode) ? (
        <TheaterConvergenceFlashWatcher enabled={!landingCovered} news={bannerArrivals} />
      ) : null}
      {/* 여행경보 긴급 배너(철수·대피·Level 4, 1건·localStorage 기억)와 A4 문서 창 호스트 */}
      {!landingCovered && isModeSurfaceVisible("travel-advisory-beacon", globeMode) ? <TravelAdvisoryBeacon lang={labelLanguage} enabled /> : null}
      {/* 유럽 전력 도매가 급등·BGP 프리픽스 급락 번쩍 감시자 — 첫 스냅샷은 기준선으로만 쓴다. 인프라 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("grid-bgp-flash", globeMode) ? (
        <GridBgpFlashWatcher enabled={!landingCovered} news={bannerArrivals} />
      ) : null}
      {/* 교차 조건 경보 — 트레이더가 세운 규칙을 폴링마다 판정한다. 마켓 목록은 지구본이 받은 것을 넘긴다. 시장 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("conditional-alerts", globeMode) ? (
        <ConditionalAlertsWatcher enabled={!landingCovered} markets={bannerMarkets} />
      ) : null}
      {/* 원자재 × 폴리마켓 겹침 차트 창 — 데스크톱·모바일 모두 호스트를 둔다.
          포커스(openCommodityOverlay)가 서기 전에는 null이고 API도 부르지 않는다.
          모바일 증시 탭의 「원자재 × 폴리마켓 상관 차트」 칩이 이 창을 연다. */}
      {deferredHeavyReady ? <CommodityPolymarketChart lang={labelLanguage} /> : null}
      {/*
        왼쪽 독 「예측시장」 칸이 여닫는 시장 보드 — 독 바로 오른쪽(4.5rem: 왼쪽 아이콘 도크 6px + 58px을 가리지 않는 자리)에서
        화면 높이 가운데에 선다. 「오늘 시장이 움직인 사안」·호가창·「선물 · 옵션 · 환율 · 방산주식」·M2·유동성·매크로 데스크를
        한 판에 모았다. 닫혀 있으면 왼쪽 화면에 아무것도 띄우지 않는다(2026-12-19).
      */}
      {landingCurtainActive || isPhoneUi || anyCaseWindowOpen || !marketBoardOpen ? null : (
        <MarketMoversCard
          markets={bannerMarkets}
          news={moverNews}
          lang={labelLanguage}
          onOpenMarket={openDeskMarket}
          onClose={() => setMarketBoardOpen(false)}
          onOpenPolymarket={() => setPolymarketPanelOpen(true)}
          onOpenMacroDesk={(section) => {
            setMarketWindowRequest({ category: "macro", macroSection: section, nonce: Date.now() });
            setPolymarketPanelOpen(true);
          }}
          elevated={polymarketPanelOpen}
        />
      )}
      {/* 왼쪽 사이드 중앙 아래 — 「내 나라 영향」 국가 칩과 GPS 재밍 급증 권역 카드를 왼쪽 아이콘 도크 오른쪽(4.5rem) 기둥에 쌓는다.
          예전에는 left-3(12px)이라 시장 카드가 도크 아이콘 위에 덮였다(2026-12-19 HUD 겹침).
          시장 보드도 같은 4.5rem 자리에 화면 높이 가운데로 서서, 둘이 같이 뜨면 보드 아래쪽이 이 카드들에 덮였다.
          보드를 열어 둔 동안에는 이 기둥을 그리지 않고, 보드를 닫으면 그대로 돌아온다(2026-12-19, 필성 지시). */}
      {landingCurtainActive || isPhoneUi || anyCaseWindowOpen || marketBoardOpen || !isModeSurfaceVisible("country-impact-panel", globeMode) ? null : (
        <div
          data-left-markets-dock
          className={`cv-desktop-only pointer-events-none fixed bottom-[calc(var(--bottom-intel-stack-clearance,3.25rem)+3.5rem)] left-[4.5rem] ${zc("mapControl")} flex max-h-[calc(100dvh-var(--bottom-intel-stack-clearance,3.25rem)-3.5rem-5.5rem)] flex-col items-start gap-2`}
        >
          <CountryImpactPanel
            lang={labelLanguage}
            stacked
            onFocus={(lat, lng, altitude) => unifiedFlyTo(lat, lng, altitude)}
          />
          {/* GPS 재밍 레이어가 켜졌을 때만: 어제 대비 급증한 권역 카드 — 인프라 모드에서만 */}
          {!isEconomyViewer && showGpsInterference && isModeSurfaceVisible("gps-jam-card", globeMode) ? (
            <GpsJamDeltaCard
              lang={labelLanguage}
              status={gpsJamStatus}
              mode={gpsJamMode}
              date={gpsJamDate}
              spaceWeather={gpsJamSpaceWeather}
              surgeZones={gpsJamSurgeZones}
              realtime={gpsJamRealtime}
              onFlyTo={onGpsJamSurgeFly}
              stacked
            />
          ) : null}
        </div>
      )}
      {/*
        모드 3 「트레이더 월」 — 지구본을 불투명한 3단 블랙 트레이딩 월로 덮는다(mode 3, ?mode=trader).
        2026-12-27부터 첫 화면은 4분할 차트월·글로벌 지수·S&P 500 히트맵·속보·FLASH·방송 스위치다.
        옛 11카드 심층 보드는 월 머리의 「심층 보드」를 누를 때만 마운트한다.
        보드가 열려 있는 동안 시장 큰 창이 그 위에 열리면 보드를 잠시 숨긴다(covered).
        지구본이 이미 들고 있는 자료만 넘긴다 — 새 유료 API·AI·번역 호출 0건.
      */}
      {traderBoardOpen ? (
        <Suspense fallback={null}>
          <TraderSituationBoard
            lang={labelLanguage}
            hidden={polymarketPanelOpen}
            active={!polymarketPanelOpen}
            onClose={onTraderBoardCloseStable}
            onSelectMode={applyGlobeModePreset}
            onViewOnGlobe={onTraderBoardViewOnGlobeStable}
            ukmtoIncidents={ukmtoIncidents}
            portWatchByChokeId={portWatchByChokeId}
            energyState={energyAnomalies.state}
            aisVessels={aisVessels}
            secFeed={filingLive.sec}
            dscaFeed={filingLive.dsca}
            newsPool={deskNewsPool}
            stateMediaFeed={newsStreamPayload?.stateMedia ?? EMPTY_LIST}
            marketMacroItems={marketMacroFeed.items}
            markets={bannerMarkets}
            breakingHeroes={traderBreakingHeroes}
            macroFlashItems={marketMacroFeed.flashCandidates}
            moverNews={moverNews}
            onOpenMarket={onTraderBoardOpenMarketStable}
            onOpenSignal={onTraderBoardOpenSignalStable}
            onOpenMarketWindow={onTraderBoardOpenMarketWindowStable}
            compact={isCompactUi}
            liveTv={traderLiveTv.state}
            onLiveTvToggle={traderLiveTv.toggle}
            onLiveTvSelect={traderLiveTv.select}
            liveOfficialChannels={traderLiveTv.liveOfficialChannels}
            liveTvExpanded={traderLiveTv.expanded}
            marketBellEnabled={marketBell.enabled}
            onMarketBellToggle={marketBell.toggle}
          />
        </Suspense>
      ) : null}
      {/* 「2 예측」 모드 — 매트 흑백 지도 + 관련 국가 강조 + 우측 다크 글라스 예측시장 패널.
          지구본이 이미 받아 둔 폴리마켓 공개 목록(`bannerMarkets`)만 넘긴다 — 새 유료 API·AI 호출 0건. */}
      {predictionBoardOpen ? (
        <Suspense fallback={null}>
          <PredictionDesk
            lang={labelLanguage}
            markets={bannerMarkets}
            onClose={onPredictionDeskCloseStable}
            onSelectMode={applyGlobeModePreset}
            compact={isCompactUi}
          />
        </Suspense>
      ) : null}
      {/*
        3키 LIVE 방송 미니 플레이어 — 모드 1·2·3 어디서도 같은 DOM 그대로 재생(끊김·리로드 0).
        모바일은 아예 안 그리고, 확대는 공식 생중계 일정·중앙은행 공식 LIVE에서만 자동으로 켜진다.
        하단 우측 고정 — 모드 3에서 확대돼도 월이 아래를 비워 히어로·S&P 히트맵을 덮지 않는다.
      */}
      <TraderLiveTvHost
        lang={labelLanguage}
        mode={globeMode}
        compact={isCompactUi}
        blocked={traderLiveTv.blocked}
        hidden={predictionBoardOpen}
        state={traderLiveTv.state}
        expanded={traderLiveTv.expanded}
        onToggleExpanded={traderLiveTv.toggleExpanded}
        onToggle={traderLiveTv.toggle}
        onOff={traderLiveTv.off}
      />
      {/* 장 시작·마감 벨 토스트 — 정각에 잠깐 뜨는 짧은 배지(방송 재생 중에는 소리 없이 배지만) */}
      <MarketBellToast lang={labelLanguage} events={marketBell.toastEvents} onDismiss={marketBell.dismissToast} />
      {/* 중·러·이·북 감시 — 왼쪽 독 한 칸·메뉴·폰 더보기에서 여는 꽉 찬 상황판. Esc로 닫는다 */}
      {crinkWatchOpen ? (
        <Suspense fallback={null}>
          <CrinkWatchWindow
            open
            onClose={closeCrinkWatch}
            lang={labelLanguage}
            news={deskNewsPool}
            quakes={crinkQuakes.quakes}
            polymarketMarkets={deskMarketLinks.markets}
            kalshiMarkets={crinkKalshi.markets}
            onFlyTo={(lat, lng, altitude) => {
              setCrinkWatchOpen(false);
              if (isPhoneUi) {
                // 2026-12-21 P0 수정: 폰에서는 지구본 대신 지도 탭의 그 좌표로 실제 전환한다
                setMobileSignalFocus({
                  lat,
                  lng,
                  title: labelLanguage === "en" ? "Situation room location" : "상황실에서 본 위치",
                  subtitle: labelLanguage === "en" ? "From Situation Room" : "상황실",
                });
                setMobileAppTab("map");
                return;
              }
              unifiedFlyTo(lat, lng, altitude ?? 0.6);
            }}
            onShowRange={handleCrinkShowRange}
            onOpenLeadershipPerson={(id) => {
              setCrinkWatchOpen(false);
              openLeadershipPerson(id);
            }}
            onOpenMarkets={() => {
              setCrinkWatchOpen(false);
              if (isPhoneUi) {
                // 2026-12-21 P0 수정: 폰에서는 증시 탭으로 실제 전환한다
                setMobileAppTab("markets");
                return;
              }
              setMarketWindowRequest({ category: "prediction", nonce: Date.now() });
              setPolymarketPanelOpen(true);
            }}
          />
        </Suspense>
      ) : null}
      {/* 조직도·인물동향 — 지구본을 내리지 않고 그 위에 포털로 띄운다. 닫으면 즉시 지구본 */}
      {leadershipOpen ? (
        <Suspense fallback={null}>
          <LeadershipOverlay onClose={closeLeadership} initialLeaderId={leadershipFocusId} />
        </Suspense>
      ) : null}
    
    </>
  );
}
