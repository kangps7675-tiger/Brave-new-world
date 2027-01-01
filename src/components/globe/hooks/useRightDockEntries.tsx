import type { AisVessel } from "@/data/geoTypes";
import type { FeedTabId } from "@/lib/feedDrawer/tabs";
import type { FrontViewId } from "@/lib/rightDockLayout";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { LandContinentId } from "@/lib/land/landMilitaryActivity";
import type { LandCountryGroupId } from "@/lib/land/landMilitaryActivity";
import type { MapCardDetail } from "@/lib/mapCardDetail";
import type { MaritimeViewId } from "@/lib/rightDockLayout";
import type { NavalActivityHtmlMarker } from "@/lib/maritime/navalActivityMarkers";
import type { NavalOceanId } from "@/lib/maritime/navalActivity";
import type { StackItem } from "@/lib/incidentStack/build";
import type { Dispatch, ReactElement, SetStateAction } from "react";
import { useMemo } from "react";
import { type RightDockEntry } from "@/components/globe/RightDock";
import { SegmentedDockPanel } from "@/components/globe/SegmentedDockPanel";
import { isFrontViewId } from "@/lib/rightDockLayout";
import { dockLayerFlags } from "@/lib/rightDockLayout";
import { FeedDrawer } from "@/components/globe/FeedDrawer";
import { LandActivityPanel } from "@/components/globe/LandActivityPanel";
import { EnergyAnomalyPanel } from "@/components/globe/EnergyAnomalyPanel";
import { buildEnergyAnomalyDetail } from "@/lib/mapCardDetail";
import { buildMajorQuakeDetail } from "@/lib/mapCardDetail";
import { isMaritimeViewId } from "@/lib/rightDockLayout";
import { IncidentStack } from "@/components/globe/IncidentStack";
import { WarRiskStrip } from "@/components/globe/WarRiskStrip";
import { SeaRegionPanel } from "@/components/globe/SeaRegionPanel";
import { NavalActivityPanel } from "@/components/globe/NavalActivityPanel";
import { buildNavalActivityDetail } from "@/lib/mapCardDetail";
import { ConflictTrendPanel } from "@/components/globe/ConflictTrendPanel";
import { CorridorTextPanel } from "@/components/globe/CorridorTextPanel";
import { InternetOutagePanel } from "@/components/globe/InternetOutagePanel";
import { buildInternetOutageDetail } from "@/lib/mapCardDetail";
import { buildBgpRoutingDetail } from "@/lib/mapCardDetail";
import { ThinkTankFeedPanel } from "@/components/globe/ThinkTankFeedPanel";
import { SecDscaLivePanel } from "@/components/globe/SecDscaLivePanel";

type RightDockEntriesArgs = {
  labelLanguage: LabelLanguage;
  feedCounts: Partial<Record<"front", number>>;
  frontView: FrontViewId;
  setFrontView: Dispatch<SetStateAction<FrontViewId>>;
  maritimeView: MaritimeViewId;
  setNavalPanelOpen: Dispatch<SetStateAction<boolean>>;
  setLandPanelOpen: Dispatch<SetStateAction<boolean>>;
  feedSignatures: Partial<Record<"front", string | null>>;
  renderFeedTab: (id: FeedTabId) => ReactElement | null;
  isPhoneUi: boolean;
  landActivity: { items: import("@/lib/land/landMilitaryActivity").LandActivityItem[]; allItems: import("@/lib/land/landMilitaryActivity").LandActivityItem[]; totals: import("@/lib/land/landMilitaryActivity").LandActivityTotals | null; sources: Record<import("@/lib/land/landMilitaryActivity").LandActivitySource, import("@/lib/land/landMilitaryActivity").LandActivitySourceStatus> | null; honesty: { ko: string; en: string; } | null; fetchedAt: string | null; markers: import("@/lib/land/landActivityMarkers").LandActivityHtmlMarker[]; markerSummary: import("@/lib/land/landActivityMarkers").LandMarkerSummary; status: "idle" | "loading" | "ok" | "error"; failedAt: string | null; refresh: () => Promise<void>; };
  landContinent: "all" | LandContinentId;
  landGroup: "all" | LandCountryGroupId;
  setLandContinent: Dispatch<SetStateAction<"all" | LandContinentId>>;
  setLandGroup: Dispatch<SetStateAction<"all" | LandCountryGroupId>>;
  landLayerOn: boolean;
  setLandLayerOn: Dispatch<SetStateAction<boolean>>;
  landSelectedId: string | null;
  setLandSelectedId: Dispatch<SetStateAction<string | null>>;
  unifiedFlyTo: (lat: number, lng: number, altitude?: number, durationMs?: number, camera?: import("@/lib/globeCamera").FlyCameraOpts) => void;
  energyAnomalies: { state: import("@/components/globe/hooks/useEnergyAnomalies").EnergyAnomaliesState; refresh: () => void; };
  openMapCardDetail: (detail: MapCardDetail) => void;
  setMaritimeView: Dispatch<SetStateAction<MaritimeViewId>>;
  stackUnread: number;
  incidentStackItems: StackItem[];
  liveuaReadIds: ReadonlySet<string>;
  stackSelectedId: string | null;
  setStackSelectedId: Dispatch<SetStateAction<string | null>>;
  markLiveuaRead: (id: string) => void;
  flyThenOpen: (req: import("@/hooks/useFlyThenOpen").FlyThenOpenRequest) => void;
  setStackParchmentId: Dispatch<SetStateAction<string | null>>;
  handleAisSymbolSelect: (vessel: AisVessel) => void;
  markAllLiveuaRead: () => void;
  selectDeskItem: (id: string) => void;
  aisVessels: AisVessel[];
  navalActivity: { items: import("@/lib/maritime/navalActivity").NavalActivityItem[]; markers: NavalActivityHtmlMarker[]; counts: import("@/lib/maritime/navalActivity").NavalActivityCounts | null; warningScan: import("@/lib/maritime/navalActivity").NavalWarningScan | null; sources: { warnings: boolean; carriers: boolean; reports: boolean; news: boolean; exercises: boolean; officialDocs: boolean; gdelt: boolean; } | null; dataAsOf: string | null; fetchedAt: string | null; note: string | null; status: "idle" | "loading" | "ok" | "error"; failedAt: string | null; refresh: () => Promise<void>; };
  navalOcean: "all" | NavalOceanId;
  navalCountry: "all" | "US" | "CN" | "RU" | "KR" | "KP" | "JP" | "TW" | "NATO" | "GB" | "FR" | "DE" | "IT" | "ES" | "PT" | "NL" | "BE" | "NO" | "SE" | "DK" | "FI" | "PL" | "LT" | "LV" | "EE" | "RO" | "BG" | "GR" | "TR" | "UA" | "IL" | "IR" | "SA" | "AE" | "QA" | "OM" | "KW" | "YE" | "EG" | "IN" | "PK" | "BD" | "MY" | "SG" | "TH" | "ID" | "VN" | "PH" | "AU" | "NZ" | "CA" | "MX" | "BR" | "AR" | "CL" | "PE" | "VE" | "ZA" | "NG" | "OTHER" | "UNKNOWN";
  setNavalOcean: Dispatch<SetStateAction<"all" | NavalOceanId>>;
  setNavalCountry: Dispatch<SetStateAction<"all" | "US" | "CN" | "RU" | "KR" | "KP" | "JP" | "TW" | "NATO" | "GB" | "FR" | "DE" | "IT" | "ES" | "PT" | "NL" | "BE" | "NO" | "SE" | "DK" | "FI" | "PL" | "LT" | "LV" | "EE" | "RO" | "BG" | "GR" | "TR" | "UA" | "IL" | "IR" | "SA" | "AE" | "QA" | "OM" | "KW" | "YE" | "EG" | "IN" | "PK" | "BD" | "MY" | "SG" | "TH" | "ID" | "VN" | "PH" | "AU" | "NZ" | "CA" | "MX" | "BR" | "AR" | "CL" | "PE" | "VE" | "ZA" | "NG" | "OTHER" | "UNKNOWN">>;
  navalLayerOn: boolean;
  setNavalLayerOn: Dispatch<SetStateAction<boolean>>;
  filingLive: { sec: import("@/components/globe/hooks/useSecDscaLive").SecFeedState; dsca: import("@/components/globe/hooks/useSecDscaLive").DscaFeedState; };
};

/**
   * 우측에서 하단 서랍 «트레이딩·시그널·자료·보고서» 안의 알약으로 옮긴 8개 도크의 칸.
   * (2026-12-26 지시: "우측에 있는걸 하단부에 옮기고, 속보창만 우측에 남겨라")
   * 지구본이 이미 들고 있는 자료·열기 콜백을 그대로 넘긴다 — 새 요청 없음.
   */
export function useRightDockEntries({
  labelLanguage,
  feedCounts,
  frontView,
  setFrontView,
  maritimeView,
  setNavalPanelOpen,
  setLandPanelOpen,
  feedSignatures,
  renderFeedTab,
  isPhoneUi,
  landActivity,
  landContinent,
  landGroup,
  setLandContinent,
  setLandGroup,
  landLayerOn,
  setLandLayerOn,
  landSelectedId,
  setLandSelectedId,
  unifiedFlyTo,
  energyAnomalies,
  openMapCardDetail,
  setMaritimeView,
  stackUnread,
  incidentStackItems,
  liveuaReadIds,
  stackSelectedId,
  setStackSelectedId,
  markLiveuaRead,
  flyThenOpen,
  setStackParchmentId,
  handleAisSymbolSelect,
  markAllLiveuaRead,
  selectDeskItem,
  aisVessels,
  navalActivity,
  navalOcean,
  navalCountry,
  setNavalOcean,
  setNavalCountry,
  navalLayerOn,
  setNavalLayerOn,
  filingLive,
}: RightDockEntriesArgs) {
  return useMemo<RightDockEntry[]>(() => [
              {
                id: "front",
                label: labelLanguage === "en" ? "Front" : "전선·육상",
                title:
                  labelLanguage === "en"
                    ? `Front-line feed · ground military activity · ${feedCounts.front ?? 0}`
                    : `전선 속보 · 육상 군사활동 · ${feedCounts.front ?? 0}건`,
                count: feedCounts.front ?? 0,
                content: (
                  <SegmentedDockPanel
                    lang={labelLanguage}
                    active={frontView}
                    onActiveChange={(id) => {
                      if (!isFrontViewId(id)) return;
                      setFrontView(id);
                      const flags = dockLayerFlags("front", id, maritimeView);
                      setNavalPanelOpen(flags.navalPanelOpen);
                      setLandPanelOpen(flags.landPanelOpen);
                    }}
                    views={[
                      {
                        id: "front",
                        label: labelLanguage === "en" ? "Front line" : "전선",
                        count: feedCounts.front ?? 0,
                        content: (
                                <FeedDrawer
                                  embedded
                                  lang={labelLanguage}
                                  signatures={feedSignatures}
                                  counts={feedCounts}
                                  renderTab={renderFeedTab}
                                />
                        ),
                      },
                      {
                        id: "ground",
                        label: labelLanguage === "en" ? "Ground" : "육상",
                        content: (
                          <LandActivityPanel
                            lang={labelLanguage}
                            compact={isPhoneUi}
                            flush
                            items={landActivity.items}
                            allItems={landActivity.allItems}
                            total={landActivity.totals?.items ?? landActivity.allItems.length}
                            totals={landActivity.totals}
                            sources={landActivity.sources}
                            honesty={landActivity.honesty}
                            status={landActivity.status}
                            failedAt={landActivity.failedAt}
                            continent={landContinent}
                            group={landGroup}
                            onContinentChange={setLandContinent}
                            onGroupChange={setLandGroup}
                            layerOn={landLayerOn}
                            onToggleLayer={setLandLayerOn}
                            selectedId={landSelectedId}
                            onSelect={setLandSelectedId}
                            markerSummary={landActivity.markerSummary}
                            onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 0.6)}
                            onRetry={() => void landActivity.refresh()}
                          />
                        ),
                      },
                    ]}
                  />
                ),
              },
              {
                id: "quake",
                label: labelLanguage === "en" ? "Energy·Quakes" : "에너지·지진",
                title:
                  labelLanguage === "en"
                    ? "Energy facility earthquakes & thermal hotspots · US Geological Survey (USGS) · NASA Satellite Thermal"
                    : "에너지 시설 지진·열점 이상 · 미 지질조사국(USGS) · 미 항공우주국(NASA) 위성 열점",
                count:
                  energyAnomalies.state.kind === "ok"
                    ? energyAnomalies.state.anomalies.length
                    : 0,
                content: (
                  <EnergyAnomalyPanel
                    lang={labelLanguage}
                    compact={isPhoneUi}
                    state={energyAnomalies.state}
                    onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 0.9)}
                    onOpenAnomaly={(anomaly) =>
                      openMapCardDetail(buildEnergyAnomalyDetail(anomaly, labelLanguage))
                    }
                    onOpenMajorQuake={(quake) =>
                      openMapCardDetail(buildMajorQuakeDetail(quake, labelLanguage))
                    }
                  />
                ),
              },
              {
                id: "maritime",
                label: labelLanguage === "en" ? "Maritime" : "해양",
                title:
                  labelLanguage === "en"
                    ? "Vessel incidents · war-risk premium · sea state · five oceans"
                    : "선박 사건 · 전쟁위험 보험료 · 해역 · 5대양",
                content: (
                  <SegmentedDockPanel
                    lang={labelLanguage}
                    active={maritimeView}
                    onActiveChange={(id) => {
                      if (!isMaritimeViewId(id)) return;
                      setMaritimeView(id);
                      const flags = dockLayerFlags("maritime", frontView, id);
                      setNavalPanelOpen(flags.navalPanelOpen);
                      setLandPanelOpen(flags.landPanelOpen);
                    }}
                    views={[
                      {
                        id: "ships",
                        label: labelLanguage === "en" ? "Ships" : "선박",
                        count: stackUnread > 0 ? stackUnread : incidentStackItems.length,
                        content: (
                          <IncidentStack
                            embedded
                            lang={labelLanguage}
                            items={incidentStackItems}
                            readIds={liveuaReadIds}
                            unreadCount={stackUnread}
                            selectedId={stackSelectedId}
                            onSelect={(id) => {
                              const picked =
                                id != null
                                  ? incidentStackItems.find((x) => x.id === id)
                                  : undefined;
                              if (!picked) {
                                setStackSelectedId(id);
                                return;
                              }
                              if (picked.source === "liveua") markLiveuaRead(picked.id);
                              // 한 건을 누르면 큰 양피지로 — 좌표가 있으면 지도가 먼저 날아가 착지한 뒤
                              // 펼침과 양피지가 함께 열린다(UKMTO·NGA·내 케이스 포함)
                              flyThenOpen({
                                coords: { lat: picked.lat, lng: picked.lng },
                                altitude: 0.5,
                                open: () => {
                                  setStackSelectedId(picked.id);
                                  setStackParchmentId(picked.id);
                                },
                              });
                            }}
                            onFocusVessel={(vessel) => handleAisSymbolSelect(vessel)}
                            onMarkAllRead={markAllLiveuaRead}
                            onOpenDossier={(id) => selectDeskItem(id)}
                            onGoToLocation={(it) => {
                              unifiedFlyTo(it.lat, it.lng, 0.5);
                            }}
                          />
                        ),
                      },
                      {
                        id: "insurance",
                        label: labelLanguage === "en" ? "Insurance" : "보험료",
                        content: (
        <WarRiskStrip lang={labelLanguage} compact={isPhoneUi} flush />
                        ),
                      },
                      ...(isPhoneUi
                        ? []
                        : [
                            {
                              id: "sea",
                              label: labelLanguage === "en" ? "Sea state" : "해역",
                              content: (
                                  <SeaRegionPanel
                                    embedded
                                    lang={labelLanguage}
                                    vessels={aisVessels}
                                    onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 1.2)}
                                  />
                              ),
                            },
                          ]),
                      {
                        id: "oceans",
                        label: labelLanguage === "en" ? "Oceans" : "5대양",
                        count: navalActivity.counts?.total ?? 0,
                        content: (
                          <NavalActivityPanel
                            lang={labelLanguage}
                            compact={isPhoneUi}
                            items={navalActivity.items}
                            counts={navalActivity.counts}
                            warningScan={navalActivity.warningScan}
                            sources={navalActivity.sources}
                            dataAsOf={navalActivity.dataAsOf}
                            status={navalActivity.status}
                            ocean={navalOcean}
                            country={navalCountry}
                            onOceanChange={setNavalOcean}
                            onCountryChange={setNavalCountry}
                            layerOn={navalLayerOn}
                            onToggleLayer={setNavalLayerOn}
                            onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 1.1)}
                            onOpenItem={(item) =>
                              openMapCardDetail(buildNavalActivityDetail(item, labelLanguage))
                            }
                            onRetry={() => void navalActivity.refresh()}
                          />
                        ),
                      },
                    ]}
                  />
                ),
              },
              {
                id: "trend",
                label: labelLanguage === "en" ? "Trends" : "동향",
                title:
                  labelLanguage === "en"
                    ? "Conflict trends · coverage, monthly casualties, drones"
                    : "충돌 추세 · 보도 빈도, 월간 사상자, 드론",
                content: (
        <ConflictTrendPanel lang={labelLanguage} compact={isPhoneUi} flush />
                ),
              },
              {
                id: "corridors",
                label: labelLanguage === "en" ? "Corridors" : "회랑",
                title:
                  labelLanguage === "en"
                    ? "Strategic corridors · CRINK axis links · BRI · DFC (text list)"
                    : "전략 회랑 · CRINK 축 관계망 · BRI · DFC (텍스트 목록)",
                content: (
                  <CorridorTextPanel lang={labelLanguage} compact={isPhoneUi} flush />
                ),
              },
              {
                id: "outage",
                label: labelLanguage === "en" ? "Blackout" : "차단",
                title:
                  labelLanguage === "en"
                    ? "Country-wide internet blackout alerts · Georgia Tech IODA"
                    : "국가 단위 인터넷 차단 경보 · 조지아텍 인터넷 차단 감시(IODA)",
                content: (
                  <InternetOutagePanel
                    lang={labelLanguage}
                    compact={isPhoneUi}
                    onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 0.9)}
                    onOpenOutage={(outage) =>
                      openMapCardDetail(buildInternetOutageDetail(outage, labelLanguage))
                    }
                    onOpenCountry={(country) =>
                      openMapCardDetail(buildBgpRoutingDetail(country, labelLanguage))
                    }
                  />
                ),
              },
              {
                id: "thinktank",
                label: labelLanguage === "en" ? "Think" : "싱크탱크",
                title:
                  labelLanguage === "en"
                    ? "Think tank analysis · CSIS, ISW, RUSI, Beyond Parallel and more"
                    : "싱크탱크 분석 · CSIS·ISW·RUSI·비욘드 패러렐 등 연구기관 보고서",
                content: <ThinkTankFeedPanel lang={labelLanguage} compact={isPhoneUi} />,
              },
              {
                id: "filings",
                label: labelLanguage === "en" ? "Filings·Arms" : "긴급공시·무기수출",
                title:
                  labelLanguage === "en"
                    ? "US corporate filings (SEC EDGAR) · US arms sales notices (DSCA)"
                    : "미 상장사 긴급공시(SEC EDGAR) · 미 해외 무기수출 공고(DSCA)",
                content: (
                  <SecDscaLivePanel
                    lang={labelLanguage}
                    sec={filingLive.sec}
                    dsca={filingLive.dsca}
                  />
                ),
              },
  ], [
    labelLanguage,
    feedCounts,
    feedSignatures,
    frontView,
    maritimeView,
    isPhoneUi,
    landActivity,
    landContinent,
    landGroup,
    landLayerOn,
    landSelectedId,
    navalActivity,
    navalOcean,
    navalCountry,
    navalLayerOn,
    energyAnomalies,
    aisVessels,
    handleAisSymbolSelect,
    incidentStackItems,
    liveuaReadIds,
    stackSelectedId,
    stackUnread,
    selectDeskItem,
    unifiedFlyTo,
    flyThenOpen,
    openMapCardDetail,
    markLiveuaRead,
    markAllLiveuaRead,
    renderFeedTab,
    filingLive.sec,
    filingLive.dsca,
    setFrontView,
    setMaritimeView,
    setNavalPanelOpen,
    setLandPanelOpen,
    setStackParchmentId,
    setStackSelectedId,
    setLandContinent,
    setLandGroup,
    setLandLayerOn,
    setLandSelectedId,
    setNavalOcean,
    setNavalCountry,
    setNavalLayerOn,
  ]);
}
