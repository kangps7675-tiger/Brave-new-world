"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { hasSourceLocation, hasStackLocation, type StackItem } from "@/lib/incidentStack/build";
import { isDeskInboxEligible } from "@/lib/news/marketMacroNews";
import { coordLabel } from "@/lib/dossier/build";
import { flashMatchText } from "@/lib/news/matchText";
import { isMajorConfirmedStrike } from "@/lib/liveuamap/majorStrike";
import { classifyRegionalPosture } from "@/lib/liveuamap/regionalPosture";
import type { NewsStreamItem } from "@/lib/news/types";
import type { AisVessel, CountryFeature, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import { useTr } from "@/hooks/useTr";
import Link from "next/link";
import { leaderPanelHref, leadersInNewsText } from "@/lib/leadership/leaderIndex";
import type { FrontMap } from "@/lib/crossCheck/witnessFeeds";
import { NewDocsNavGroup, useNewOfficialDocs } from "@/components/globe/NewDocsDesk";
import { OfficialRecordsStrip } from "@/components/globe/OfficialRecordsStrip";
import { DodContractsPanel } from "@/components/globe/DodContractsPanel";
import { DiplomacyNavGroup, DiplomacyThreadView, threadTitle, useDiplomacyThreads } from "@/components/globe/DiplomacyThreads";
import { DocOriginalBlock, DocOriginalReader, OurReadingSection } from "@/components/globe/DocOriginalReader";
import { DeskFullscreenSheet } from "@/components/globe/DeskFullscreenSheet";
import { OfficialDocBriefPanel } from "@/components/globe/OfficialDocBriefPanel";
import { briefInputOfThread, briefKindLabel } from "@/lib/officialDocs/docBrief";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { nearbyItems } from "@/lib/flashNeon";
import { capexContextFor, type CapexContext } from "@/lib/capexContext";
import { CapexContextRow } from "@/components/CapexContextRow";
import { loadStockTickers } from "@/lib/stockTickersClient";
import type { StockTickerItem } from "@/lib/stockTickers";
import { focusBreakingMarket } from "@/lib/breakingMarketFocus";
import { findRelatedPhoto, articleImageOf, type RelatedPhoto } from "@/lib/news/relatedPhoto";
import { fetchShipPhotos } from "@/lib/shipPhoto";
import { ParchmentDossier } from "@/components/globe/ParchmentDossier";
import { DossierSideFrame, DossierSideShell } from "@/components/globe/DossierSideFrame";
import { getDossierSideSnapshot, isFreshDossierSide } from "@/lib/dossierSideMotion";
import { deskCardOriginalUrl } from "@/lib/liveDesk/cardTarget";
import { takeFreshCardIds } from "@/lib/liveDesk/cardBlink";
import { useVerdictFlips } from "@/components/globe/hooks/useVerdictFlips";
import { useVerdictUpgradeBursts } from "@/components/globe/hooks/useVerdictUpgradeBursts";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import { flashVerdictHint, flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";
import { useDialog } from "@/hooks/useDialog";
import { CrinkInboxSection } from "@/components/globe/CrinkInboxSection";
import type { CrinkInboxTag } from "@/data/crinkWatch";
import { buildCrinkInboxRows, countInboxRowsByTag } from "@/lib/crinkWatch";
import { zc } from "@/lib/uiStack";
import { BaselineChip } from "@/components/globe/BaselineChip";
import { quickCrossAxisStates, quickCrossBadges, type CrossBadge } from "@/lib/dossierCrossVerify";
import { assessEscalation, type EscalationAssessment } from "@/lib/intel/escalationAssessment";
import { IntelEscalationBadge } from "@/components/globe/IntelEscalationBadge";
import { useIodaOutages } from "@/components/globe/hooks/useIodaOutages";
import { NewsFeedSkeleton } from "@/components/globe/NewsFeedSkeleton";
import { ThinkTankBriefStrip } from "@/components/globe/ThinkTankBriefStrip";
import { AnnualReportShelf } from "@/components/globe/AnnualReportShelf";
import { AlliedNuclearWatchPanel } from "@/components/globe/AlliedNuclearWatchPanel";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { intelBriefFor, intelBriefKindLabel, intelOrgName, type IntelBriefSignal } from "@/lib/intel/thinkTankSignal";
import { KeyVoiceStrip } from "@/components/globe/KeyVoiceStrip";
import { TraderTriggersStrip } from "@/components/globe/TraderTriggersStrip";
import { FlashDeskSignalBoard, PrimaryRecordFeed } from "@/components/globe/FlashDeskSignalBoard";
import { SIGNAL_DESK_TITLE } from "@/lib/news/breakingFeed";
import { FlashCardSignalHeader } from "@/components/globe/FlashCardSignalHeader";
import {
  referenceIndicatorsForFlash,
  tickerChangeMap,
} from "@/lib/liveDesk/cardReferenceIndicators";
import { classifyTraderTrigger, type TraderTriggerClassification } from "@/lib/traderGeopoliticalTriggers";
import { keyVoicesFrom, preciseHits, spreadVoices, type KeyVoice } from "@/lib/leadership/keyVoices";
import type { InboxStackBox } from "@/lib/rightRailLayout";
import { PolymarketNewsBadge, PolymarketNewsLinkRow } from "@/components/globe/polymarket/PolymarketLinkedNews";
import { MacroCountdownStrip } from "@/components/globe/polymarket/MacroCountdownStrip";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import { pinMarketLinked } from "@/lib/liveDesk/pinMarketLinked";
import {
  DESK_INITIAL_ROWS,
  DESK_ROW_STEP_MS,
  initialDeskRows,
  nextDeskRows,
  revealRowsForIndex,
  sliceDeskRows,
} from "@/lib/liveDesk/progressiveRows";
import {
  FLASH_CATEGORY_META,
  classifyFlashItem,
  type FlashCategory,
  type FlashCategoryTab,
} from "@/lib/liveDesk/flashCategory";
import {
  PRIMARY_AXIS_FILTERS,
  classifyPrimaryAxis,
  type PrimaryAxis,
  type PrimaryAxisFilter,
} from "@/lib/liveDesk/peacetimeOsintBrief";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import {
  UKMTO_ALL_TOP_LIMIT,
  UKMTO_DESK_EMPTY,
  UKMTO_DESK_ERROR,
  UKMTO_DESK_GUIDE,
  UKMTO_DESK_TONE,
  buildUkmtoDeskRows,
  selectLatestUkmtoForDesk,
  loadUkmtoDeskIncidents,
  openUkmtoDeskRow,
  type UkmtoDeskRow,
} from "@/lib/liveDesk/ukmtoDesk";
import {
  DEFENSE_DESK_EMPTY,
  DEFENSE_DESK_GUIDE,
  buildDefenseDeskRows,
  openDefenseDeskRow,
  type DefenseA4Open,
  type DefenseDeskRow,
} from "@/lib/liveDesk/defenseDesk";
import {
  DEFENSE_DOC_FILED_EVENT,
  DEFENSE_TAB_PULSE_CLASS,
  pulseDefenseTabState,
  runDefenseDocFiledMotion,
  type DefenseDocFiledDetail,
} from "@/lib/liveDesk/defenseDocFiled";
import { urgentSignalSummary, isUrgentSignalSummary } from "@/lib/liveDesk/signalBoard";
import {
  ALLIANCE_GREYZONE_BADGE,
  ALLIANCE_GREYZONE_CHIP,
  ALLIANCE_GREYZONE_PHASE_LABEL,
  ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT,
  ALLIANCE_GREYZONE_THEATER_LABEL,
  detectAllianceGreyzoneSignal,
  type AllianceGreyzoneSignal,
} from "@/lib/allianceGreyzoneSignals";
import { classifyMilitaryMovementItem, MILITARY_MOVEMENT_KIND_LABEL } from "@/lib/militaryMovementSignal";
import {
  CONVERGENCE_AXIS_LABEL,
  type ConvergenceObservation,
} from "@/lib/exerciseConvergenceWatch";

export type DeskCategory = "flash" | "ship" | "strike" | "posture" | "front" | "exercise" | "charge" | "closure";

export function deskCategory(item: StackItem, isShip: boolean): DeskCategory {
  if (isShip) return "ship";
  if (item.source === "rss" || item.source === "newfeeds") return "flash";
  const ev = item.liveua;
  if (ev && isMajorConfirmedStrike(ev)) return "strike";
  const posture = classifyRegionalPosture(
    ev ?? { title: item.title, body: item.detail ?? "", titleKo: "", bodyKo: "", tags: [], lat: item.lat, lng: item.lng },
  );
  if (posture?.kind === "exercise" || posture?.kind === "charge" || posture?.kind === "closure") return posture.kind;
  if (posture) return "posture";
  return "front";
}

export const DESK_CATEGORY_ORDER: readonly DeskCategory[] = ["strike", "flash", "ship", "charge", "exercise", "closure", "posture", "front"];

/** 속보수신함 카테고리 — 기존 4축 + UKMTO(상선 피습·나포·의심활동 공식 경보) + 국방부(공식 발표 적재칸) + 군사동향(군사 이동·전개·훈련) */
export type DeskSignalCategory = PrimaryAxisFilter | "ukmto" | "defense" | "mil";

/** 속보 카테고리 탭 순서 — 전체 · UKMTO · 국방부 · 군사동향 · 거시·국채 · 에너지·해운 · 통상·제재 · 안보·전보
 *  UKMTO(함선 피격)는 「전체」 바로 다음 첫 카테고리, 국방부는 그다음(2026-12-22 지시).
 *  국방부 바로 뒤에 군사동향(2026-12-25 지시) — 군사 이동·전개·훈련 위주 필터. */
export const DESK_SIGNAL_CATEGORY_TABS: readonly DeskSignalCategory[] = [
  PRIMARY_AXIS_FILTERS[0] ?? "all",
  "ukmto",
  "defense",
  "mil",
  ...PRIMARY_AXIS_FILTERS.slice(1),
];

/** 속보수신함 카테고리 탭 이름 — 웹·모바일 공용, 한/영 */
export const DESK_SIGNAL_CATEGORY_LABEL: Record<DeskSignalCategory, { ko: string; en: string }> = {
  all: { ko: "전체", en: "All" },
  macro: { ko: "거시·국채", en: "Macro · Rates" },
  energy: { ko: "에너지·해운", en: "Energy · Shipping" },
  trade: { ko: "통상·제재", en: "Trade · Sanctions" },
  security: { ko: "안보·전보", en: "Security · Dispatches" },
  ukmto: { ko: "UKMTO", en: "UKMTO" },
  defense: { ko: "국방부", en: "Defense" },
  mil: { ko: "군사동향", en: "Mil. Moves" },
};

/** UKMTO 목록이 비었을 때 자리 표시용 — 렌더마다 새 배열을 만들지 않는다 */
const EMPTY_UKMTO: readonly UkmtoIncidentPoint[] = [];
/** 수렴 관측 기본값 — 렌더마다 새 배열을 만들지 않는다 */
const EMPTY_CONVERGENCE_OBSERVATIONS: readonly ConvergenceObservation[] = [];

/**
 * 맨 위 한 묶음 — 지금 올라와 있는 예측 시장과 붙은 속보.
 * 분류(`DeskCategory`)와 나란히 두되, 카드 안의 분류 표기는 그대로 둔다
 * (붙은 속보가 속보인지 타격인지는 카드가 계속 말한다).
 */
export const PINNED_MARKET_GROUP = "market-linked" as const;
export type DeskGroupId = DeskCategory | typeof PINNED_MARKET_GROUP;

/** 수신함 위쪽 탭 — 속보 목록, 핵심 인물, 예측시장과 붙은 속보, 공식 문서·싱크탱크 */
export type DeskTab = "flash" | "voices" | "market" | "reports";
/** 위로 올릴 최대 건수 — 더 많으면 나머지는 제 분류 자리에 그대로 둔다 */
export const PINNED_MARKET_LIMIT = 6;

/** 속보 탭 목록의 한 묶음 — 속보 갈래(bucket) 또는 예측시장 연동 묶음(cat) */
type DeskListGroup = {
  key: string;
  /** 예측시장 연동 묶음의 분류 이름표 — 속보 갈래 묶음에서는 null */
  cat: DeskGroupId | null;
  /** 속보 탭의 갈래 — 예측시장 연동 묶음에서는 null */
  bucket: FlashCategory | null;
  items: StackItem[];
};

/** 판정 칩 색 — Figma 「오른쪽 패널 개선안」의 신호색만 쓴다.
 * 확인 #34d399 · 유력 #f59e0b · 단독 보도 #ef4444 · 자료 없음 #64748b.
 * 칩은 꽉 찬 색판(어두운 잉크), 집계 막대·라벨은 어두운 바탕 위 신호색 글자다. */
const VERDICT_CHIP: Record<
  FlashVerdict,
  { fill: string; ink: string; bar: string; dashed?: boolean }
> = {
  confirmed: { fill: "#34d399", ink: "#02040a", bar: "#34d399" },
  likely: { fill: "#f59e0b", ink: "#02040a", bar: "#f59e0b" },
  solo: { fill: "#ef4444", ink: "#02040a", bar: "#ef4444" },
  nodata: { fill: "rgba(51,65,85,0.55)", ink: "#94a3b8", bar: "#64748b", dashed: true },
};
const VERDICT_ORDER: FlashVerdict[] = ["confirmed", "likely", "solo", "nodata"];

/** 분류 이름과 색 — 수신함에서는 이름표가 아니라 작은 색 점과 글자만 쓴다.
 * Figma 신호색 한 벌(ok·warn·danger·info·text-3)로만 가른다. */
const CAT_LABEL: Record<DeskGroupId, { ko: string; en: string; ink: string }> = {
  [PINNED_MARKET_GROUP]: { ko: "예측시장 연동", en: "Market-linked", ink: "#f59e0b" },
  flash: { ko: "속보", en: "Flash", ink: "#ef4444" },
  ship: { ko: "선박", en: "Ship", ink: "#38bdf8" },
  strike: { ko: "타격", en: "Strike", ink: "#f59e0b" },
  charge: { ko: "기소", en: "Charge", ink: "#f59e0b" },
  exercise: { ko: "훈련", en: "Exercise", ink: "#34d399" },
  closure: { ko: "폐쇄·항의", en: "Closure", ink: "#f59e0b" },
  posture: { ko: "정세", en: "Posture", ink: "#38bdf8" },
  front: { ko: "전선", en: "Front", ink: "#94a3b8" },
};

/**
 * 터미널 수신함 팔레트(2026-12-19, Figma 색 정리 시안) — 바탕 #02040a · 표면 #0f172a ·
 * 올린 표면 #1e293b · 1px 헤어라인 #334155 · 글자 #f1f5f9/#cbd5e1/#94a3b8/#64748b.
 * 종이와 잉크(cv-paper·cv-ink)는 사건 파일(ParchmentDossier)·공식 원문 창 안에만 남긴다.
 */
const TERM_PANEL = "#0f172a";
const TERM_RAISED = "#1e293b";
const TERM_LINE = "#334155";
const TERM_ROW = "rgba(51,65,85,0.7)";
const TERM_TEXT = "#f1f5f9";
const TERM_BODY = "#cbd5e1";
const TERM_MUTED = "#64748b";
const TERM_AMBER = "#f59e0b";
const TERM_AMBER_SOLID = "#f59e0b";
const TERM_ALERT = "#ef4444";

/** 회색지대·동맹 조약 신호 색 — 선행/발동/완화를 한눈에 가른다 */
function greyzoneTone(sig: AllianceGreyzoneSignal): { border: string; color: string; bg: string } {
  if (sig.kind === "alliance_treaty_trigger") {
    if (sig.phase === "deescalation") {
      return { border: "rgba(52,211,153,0.65)", color: "#34d399", bg: "rgba(52,211,153,0.12)" };
    }
    return { border: "rgba(239,68,68,0.7)", color: "#ef4444", bg: "rgba(239,68,68,0.12)" };
  }
  return { border: "rgba(34,211,238,0.65)", color: "#22d3ee", bg: "rgba(34,211,238,0.12)" };
}

/** 이 시간 안에 속보에 NEW 표시를 단다 (지나면 저절로 사라진다) */
const NEW_WINDOW_MS = 30 * 60_000;
/** 수신함에 카드가 쌓일 때 위쪽 카드부터 차례로 내려앉는 간격 */
const ARRIVE_STAGGER_MS = 70;
const ARRIVE_STAGGER_MAX = 6;
/**
 * 새 카드의 테두리가 타오르는 시간.
 * 예전엔 2.5초 동안 종이색만 살짝 물들었다 — 목록을 훑는 눈에는 걸리지 않는 표시였다.
 * 지금은 4초 동안 붉은 테두리와 호박빛 안쪽 빛이 함께 살아 있다.
 */
const LANDED_HIGHLIGHT_MS = 4_000;

/** Figma 오른쪽 패널의 시각 표기 — 「12-15 21:51」(UTC) */
function utcStamp(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function ago(at: number, now: number, en: boolean): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

function photosOf(item: StackItem): string[] {
  const ev = item.liveua;
  return ev?.imageUrls?.length ? ev.imageUrls : ev?.imageUrl ? [ev.imageUrl] : [];
}

/** 한국어 본문(bodyKo)이 없는 카드 요약을 번역에 보내는 건수 상한. 제목 번역과 같은 묶음으로 간다. */
const SUMMARY_TR_LIMIT = 40;

/** 카드에 한 줄로 보여 줄 요약 — 원문 본문에서 주소만 걷어 낸다 */
function summaryOf(item: StackItem, en: boolean): string {
  const ev = item.liveua;
  const raw = (en ? ev?.body || item.detail : ev?.bodyKo?.trim() || ev?.body || item.detail) ?? "";
  return raw.replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
}

type CardPhoto = { url: string; kind: "own" | "article" | "vessel"; outlet?: string | null };

type Props = {
  lang: LabelLanguage;
  /** 최신순으로 합친 전 사건 (선박 + 전선 + 정세) */
  items: StackItem[];
  shipIds: ReadonlySet<string>;
  /** 고른 사건 — 없으면 수신함 목록만 보여 준다 */
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** 수신함까지 닫는다 */
  onClose: () => void;
  /** 사건 파일에서 수신함으로 돌아간다(선택만 풀고 목록은 남긴다) */
  onBackToInbox: () => void;
  onGoToLocation: (item: StackItem) => void;
  /** RSS 뉴스 풀 — 속보에 사진이 없을 때 같은 사건 기사의 사진을 레퍼런스와 함께 붙인다 */
  newsPool?: readonly NewsStreamItem[];
  /** 받아 둔 선박 위치. 선박 사건의 둘째 칸이 이걸로 맞음·어긋남을 찍는다. */
  vessels?: readonly AisVessel[] | null;
  fires?: readonly FirmsFire[] | null;
  /** 지구본이 이미 받아 둔 NAVAREA in-force 경보 — 사건 파일의 주변 신호 칸 */
  navarea?: readonly NavareaFeaturePoint[] | null;
  /** 뷰포트 국가 폴리곤 — 사건 좌표가 속한 나라를 찾는 데 쓴다 */
  countries?: readonly CountryFeature[] | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  posts?: readonly TelegramAlert[] | null;
  front?: FrontMap;
  /** 위성 모드에서는 지구본이 보이도록 좁게 */
  narrow?: boolean;
  /** 폰: 위치로 가기·위성으로 보기 뒤에 창을 접어 지도를 보여 준다 */
  collapseOnAction?: boolean;
  /** 첫 속보가 오기 전 — 빈 「소식 없음」 대신 뼈대를 세운다 */
  loading?: boolean;
  /** 「매일 아침 메일로 받기」 — 신청 창을 연다 */
  onOpenBriefingSignup?: () => void;
  /**
   * 데스크톱에서 수신함만 열렸을 때 — 도크 기둥과 같은 자리에 겹쳐 서서 도크를 덮는다.
   * 자리(위·아래·폭)는 lib/rightRailLayout이 정한다. 없으면 예전처럼 화면 오른쪽을 세로로 다 쓴다.
   */
  stackAboveDock?: boolean;
  /** 기사 좌표를 누르면 — 사건 파일은 열지 않고 지구본만 그 자리로 날아간다 */
  onFlyToCoords?: (lat: number, lng: number) => void;
  /** stackAboveDock일 때 창이 앉는 자리 — inboxStackBox()가 만든 값 */
  stackBox?: InboxStackBox;
  /** 속보 id → 지금 목록에 올라온 예측 마켓. 붙은 속보는 맨 위로 올리고 딱지를 단다 */
  marketLinks?: ReadonlyMap<string, NewsMarketLink>;
  /** 딱지 아래 줄에서 그 마켓의 보고서를 연다 */
  onOpenMarket?: (marketId: string) => void;
  /** 처음 열리는 탭. 기본은 속보 목록이다 */
  initialTab?: DeskTab;
  /** 속보 탭에서 처음 열리는 갈래 — 전체·속보 뉴스·피격·전술 전보. 기본은 전체 */
  initialFlashCategory?: FlashCategoryTab;
  /** 속보 탭 카테고리 탭의 처음 값 — 전체·UKMTO·국방부·거시·국채·에너지·해운·통상·제재·안보·전보. 기본은 전체 */
  initialSignalCategory?: DeskSignalCategory;
  /** 국방부 탭에 쓸 공식 문서 목록 — 없으면 이미 받아 둔 `usePolledOfficialDocs()`를 그대로 쓴다(추가 폴링 없음) */
  defenseDocs?: readonly PolledDoc[] | null;
  /**
   * 지구본이 이미 받아 둔 UKMTO 상선 피습·나포·의심활동 목록.
   * UKMTO 탭은 이 목록을 그대로 재사용한다(중복 API 폴링 없음).
   * 레이어가 꺼져 있거나 폰이라 목록이 없을 때만 탭을 열면 가볍게 한 번 조회한다.
   */
  ukmtoIncidents?: readonly UkmtoIncidentPoint[] | null;
  /** 지구본의 UKMTO 조회 상태 — 'ok'면 빈 목록도 사실로 받아들인다 */
  ukmtoStatus?: "idle" | "loading" | "ok" | "error";
  /** UKMTO 행 클릭 — 해역으로 비행·줌인 뒤 UKMTO 공식 공문 A4 (좌표가 없으면 비행 없이 공문만) */
  onOpenUkmtoAlertA4?: (incident: UkmtoIncidentPoint) => void;
  /** UKMTO 행 클릭(예전 경로) — 지구본 이동 + 기존 해상 경보 브리프. onOpenUkmtoAlertA4 가 없을 때만 쓴다 */
  onOpenUkmtoBrief?: (incident: UkmtoIncidentPoint) => void;
  /**
   * 훈련 연장 · 다중 축 수렴 관측 (지리 클러스터 파생). 「군사동향」 탭 맨 위에만 보여 준다.
   * 없으면 「관측 없음」 빈 상태를 그대로 적는다.
   */
  convergenceObservations?: readonly ConvergenceObservation[];
};

/**
 * 실시간 속보 데스크.
 *
 * 두 상태로 나뉜다.
 *  - 수신함(사건 미선택): 지구본 오른쪽에 게임 수신함처럼 사건 카드가 위에서 아래로 쌓이는 목록.
 *    제목은 두꺼운 고딕, 요약은 명조 — 한 카드 안에서 성격이 갈린다. 사진은 왼쪽 작은 칸,
 *    없으면 칸 자체를 지운다(빈 회색 상자를 두지 않는다). 카드 사이는 얇은 가로선 하나뿐이다.
 *  - 브리핑(사건 선택): 화면을 가득 채우는 양피지 사건 파일 — 카니우 카드 형식의 표·타임라인·각주.
 *
 * 사건 파일의 「목록으로」나 닫기(Escape)를 누르면 다시 수신함+지구본으로 돌아온다.
 */
export const LiveFlashDesk = memo(function LiveFlashDesk({
  lang,
  items,
  shipIds,
  selectedId,
  onSelect,
  onClose,
  onBackToInbox,
  onGoToLocation,
  newsPool = [],
  vessels,
  fires,
  navarea,
  countries,
  aircraft,
  posts,
  front,
  narrow = false,
  collapseOnAction = false,
  loading = false,
  onOpenBriefingSignup,
  stackAboveDock = false,
  stackBox,
  onFlyToCoords,
  marketLinks,
  onOpenMarket,
  initialTab = "flash",
  initialFlashCategory = "all",
  initialSignalCategory,
  defenseDocs = null,
  ukmtoIncidents,
  ukmtoStatus,
  onOpenUkmtoAlertA4,
  onOpenUkmtoBrief,
  convergenceObservations = EMPTY_CONVERGENCE_OBSERVATIONS,
}: Props) {
  const en = lang === "en";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  /**
   * 속보 탭의 카테고리 — 전체 / 거시·국체 / 에너지·해운 / 통상·제재 / 안보·전보.
   * 기존 전술 전보 분리(#1034)는 「안보·전보」 안의 속보 뉴스 / 피격·전술 전보 묶음으로 녹아 있다.
   */
  const [signalCategory, setSignalCategory] = useState<DeskSignalCategory>(
    initialSignalCategory ?? (initialFlashCategory === "field" ? "security" : "all"),
  );
  /** 지구본이 UKMTO 목록을 안 갖고 있을 때(레이어 꺼짐·폰)만 UKMTO 탭을 열면 한 번 조회해 채운다 */
  const [fallbackUkmto, setFallbackUkmto] = useState<UkmtoIncidentPoint[] | null>(null);
  const [fallbackUkmtoStatus, setFallbackUkmtoStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  /** 국방부 탭에서 누른 행으로 연 A4 원문 창 — null이면 닫힌 상태 */
  const [defenseA4, setDefenseA4] = useState<DefenseA4Open | null>(null);
  /**
   * 이미 받아 둔 공식 문서(`/api/official-docs`) — 15분 캐시를 보고서함·국방부 탭이 함께 쓴다.
   * 국방부 탭을 위해 따로 폴링하지 않는다(중복 폴링 0건, 추가 유료 API 0원).
   */
  const officialDocs = usePolledOfficialDocs();

  /**
   * 카드마다 붙는 판정 — 같은 계산을 사건 파일도 하지만, 목록에서는 한 번에 모아 계산한다.
   * (목록이 갱신될 때만 다시 돌고, 판정 변경 배지도 이 결과에서 나온다)
   *
   * 정렬(묶음 안 확인→유력→단독→자료 없음)과 카드 표시가 같은 값을 쓰므로 여기서
   * 항목당 한 번만 계산해 `sorted/groups`가 재사용한다 — 전수 호출을 두 번 하지 않는다.
   */
  const physical = useFlashPhysical(items);
  const verdictById = useMemo(() => {
    const out = new Map<string, FlashVerdict>();
    for (const it of items) out.set(it.id, flashVerdictFor(it, newsPool, undefined, physical).info.verdict);
    return out;
  }, [items, newsPool, physical]);

  // 카테고리별로 묶고(타격 → 선박 → 정세 → 전선), 각 묶음 안은 최신순. 이전/다음·방향키도 이 순서뿐 아니라
  // 수신함 카드 순서도 이 순서를 따른다.
  const { sorted, groups } = useMemo(() => {
    // 속보수신함 가드 — 경제·시장 RSS는 급보 판정을 통과한 것만 남긴다(일상 시황·전망 제외)
    const byTime = items.filter((it) => isDeskInboxEligible(it)).sort((a, b) => b.at - a.at);
    // 예측 시장과 붙은 속보는 맨 위 한 묶음으로 올린다. 같은 카드가 두 번 보이지 않게
    // 아래 묶음에서는 빼고, 방향키 순서(`sorted`)도 이 순서를 그대로 따른다.
    const { pinned, rest } = pinMarketLinked(
      byTime,
      (id) => marketLinks?.has(id) ?? false,
      PINNED_MARKET_LIMIT,
    );
    // 묶음 안에서는 확인 → 유력 → 단독 → 자료 없음 순으로 올리고, 같은 판정끼리는 최신순을 지킨다.
    // 자료 없음을 숨기지는 않는다. 아래로 내릴 뿐이다.
    const rank = new Map<string, number>();
    for (const i of rest) rank.set(i.id, VERDICT_ORDER.indexOf(verdictById.get(i.id) ?? "nodata"));
    const gs: Array<{ cat: DeskGroupId; items: StackItem[] }> = DESK_CATEGORY_ORDER.map((cat) => ({
      cat,
      items: rest
        .filter((i) => deskCategory(i, shipIds.has(i.id)) === cat)
        .sort((a, b) => (rank.get(a.id) ?? 3) - (rank.get(b.id) ?? 3)),
    })).filter((g) => g.items.length > 0);
    return {
      sorted: [...pinned, ...gs.flatMap((g) => g.items)],
      groups: pinned.length > 0 ? [{ cat: PINNED_MARKET_GROUP as DeskGroupId, items: pinned }, ...gs] : gs,
    };
  }, [items, shipIds, marketLinks, verdictById]);

  /**
   * 카드마다 붙는 회색지대 드론·영공 침범 / 동맹 조약·NATO 4·5조 신호 — 검증 매체 보도만.
   * 추측·논평은 판별기가 먼저 버리고, 여기서는 걸린 카드에만 배지·칩·참고 심볼을 단다.
   */
  const greyzoneById = useMemo(() => {
    const out = new Map<string, AllianceGreyzoneSignal>();
    for (const it of sorted) {
      const sig = detectAllianceGreyzoneSignal({
        title: it.titleEn ?? it.title,
        titleKo: it.title,
        summary: it.detailEn ?? it.detail ?? null,
        bodyKo: it.detail ?? null,
        link: it.url ?? null,
        source: it.sourceLabel ?? null,
        publisher: it.sourceLabel ?? null,
        category: it.feedTopic ?? null,
      });
      if (sig) out.set(it.id, sig);
    }
    return out;
  }, [sorted]);

  /**
   * 카드마다 붙는 국책·전략 투자 문맥 — 금색 「국책 투자」 표시와 동일 산업군 참고 상장사·대표 거점.
   * 판별기는 `lib/strategicInvestmentFlash`(capexContextFor)다. 속보가 아니면 없다.
   */
  const capexById = useMemo(() => {
    const out = new Map<string, CapexContext>();
    for (const it of sorted) {
      const body = [it.detail, it.detailEn, it.liveua?.bodyKo, it.liveua?.body]
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .join(" ")
        .trim();
      const primary = (it.title || it.titleEn || "").trim();
      const secondary = (it.titleEn || "").trim();
      const ctx =
        capexContextFor(primary, body || null) ??
        (secondary && secondary !== primary ? capexContextFor(secondary, body || null) : null);
      if (ctx) out.set(it.id, ctx);
    }
    return out;
  }, [sorted]);

  /**
   * 카드마다 붙는 「트레이더 선행 트리거」 배지 — 선사 운항 중단·공급 불가항력·대사관 철수·금융제재 실사실만.
   * 판별기는 `lib/traderGeopoliticalTriggers`다. 출처 등급·추측 논평은 판별기가 먼저 거른다.
   */
  const traderTriggerById = useMemo(() => {
    const out = new Map<string, TraderTriggerClassification>();
    for (const it of sorted) {
      const hit = classifyTraderTrigger({
        title: it.titleEn ?? it.title,
        titleKo: it.title,
        summary: it.detailEn ?? it.detail ?? undefined,
        link: it.url ?? null,
        source: it.sourceLabel ?? null,
        publisher: it.sourceLabel ?? null,
      });
      if (hit) out.set(it.id, hit);
    }
    return out;
  }, [sorted]);

  /**
   * 카드 상단 «연관 참고 지표» — 트레이더 선행 트리거·회색지대/동맹 조항·국책투자 판별이 가진 심볼과
   * 제목 사안 낱말로 구조적으로 닿는 지표만. 등락률은 이미 받아 둔 시세 응답에서 심볼 옆에 붙인다.
   */
  const referenceById = useMemo(() => {
    const out = new Map<string, ReturnType<typeof referenceIndicatorsForFlash>>();
    for (const it of sorted) {
      const ref = referenceIndicatorsForFlash({
        traderTrigger: traderTriggerById.get(it.id) ?? null,
        greyzone: greyzoneById.get(it.id) ?? null,
        capex: capexById.get(it.id) ?? null,
        title: [it.title, it.titleEn].filter(Boolean).join(" "),
        detail: [it.detail, it.detailEn].filter(Boolean).join(" "),
      });
      if (ref.symbols.length > 0 || ref.energy) out.set(it.id, ref);
    }
    return out;
  }, [sorted, traderTriggerById, greyzoneById, capexById]);

  /** 참고 지표가 있는 카드가 있을 때만 시세를 한 번 받아 심볼 옆에 전일 대비 등락률을 붙인다 */
  const hasReferenceIndicators = referenceById.size > 0 || capexById.size > 0;
  const [capexTickers, setCapexTickers] = useState<StockTickerItem[] | null>(null);
  useEffect(() => {
    if (!hasReferenceIndicators) return undefined;
    let cancelled = false;
    loadStockTickers()
      .then((snapshot) => {
        if (!cancelled) setCapexTickers(snapshot.tickers);
      })
      .catch(() => {
        // 시세를 못 받아도 심볼·이름 칩은 그대로 보인다 — 빈 값을 지어내지 않는다
      });
    return () => {
      cancelled = true;
    };
  }, [hasReferenceIndicators]);
  const tickerChanges = useMemo(() => tickerChangeMap(capexTickers), [capexTickers]);

  /** 국책투자 대표 거점으로 지구본을 옮긴다 — 좌표 이동이 있으면 그것을, 없으면 사건 이동을 쓴다 */
  const goToCapexFocus = (it: StackItem, lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (onFlyToCoords) onFlyToCoords(lat, lng);
    else onGoToLocation({ ...it, lat, lng });
  };

  /**
   * 건수 기준은 하나다 — 시그널 데스크에 실제로 실린 목록 `sorted`(예측시장 연동 묶음 포함).
   * 머리말 「N건」·카테고리 탭(전체·하위)·판정 막대 합이 모두 `sorted`를 센다(2026-12-26).
   * 예전에는 판정 막대가 필터 전 `items`를, 「전체」 탭이 연동 묶음을 뺀 `flashCatItems`를 세다 보니
   * 세 숫자가 서로 달라 보였다.
   */
  /** 아이템 → 카테고리(거시·국채 / 에너지·해운 / 통상·제재 / 안보·전보). 전보는 안보·전보로 */
  const signalCategoryById = useMemo(() => {
    const out = new Map<string, PrimaryAxis>();
    for (const it of sorted) {
      if (classifyFlashItem(it) === "field") {
        out.set(it.id, "security");
        continue;
      }
      out.set(
        it.id,
        classifyPrimaryAxis({
          url: it.url,
          title: [it.title, it.titleEn].filter(Boolean).join(" "),
          summary: [it.detail, it.detailEn].filter(Boolean).join(" "),
        }),
      );
    }
    return out;
  }, [sorted]);
  /**
   * 군사동향 분류 — 결정론 규칙(군사 주체 + 움직임 낱말). 국내 정치·시장 잡음은 걸러진다.
   * 「군사동향」 탭의 목록·건수가 모두 이 맵 하나를 쓴다.
   */
  const milSignalById = useMemo(() => {
    const out = new Map<string, boolean>();
    for (const it of sorted) {
      out.set(it.id, classifyMilitaryMovementItem(it).isMilitaryMovement);
    }
    return out;
  }, [sorted]);
  /**
   * UKMTO 탭 — 지구본이 받아 둔 목록이 있으면 그대로 쓰고(중복 폴링 없음),
   * 없거나 빈 채 idle/error면 탭을 열었을 때만 단발 조회(45초 캐시)로 채운다.
   */
  const parentUkmto = ukmtoIncidents ?? null;
  const parentUkmtoState: "idle" | "loading" | "ok" | "error" =
    ukmtoStatus ?? (parentUkmto && parentUkmto.length > 0 ? "ok" : "idle");
  const parentUkmtoReady =
    parentUkmto != null && (parentUkmto.length > 0 || parentUkmtoState === "ok" || parentUkmtoState === "loading");
  const wantsUkmtoTop = signalCategory === "ukmto" || signalCategory === "all";
  const needFallbackUkmto = wantsUkmtoTop && !parentUkmtoReady && fallbackUkmto == null;
  useEffect(() => {
    if (!needFallbackUkmto) return undefined;
    let cancelled = false;
    setFallbackUkmtoStatus((cur) => (cur === "loading" ? cur : "loading"));
    void loadUkmtoDeskIncidents().then((list) => {
      if (cancelled) return;
      if (list) {
        setFallbackUkmto(list);
        setFallbackUkmtoStatus("ok");
      } else {
        setFallbackUkmtoStatus("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [needFallbackUkmto]);
  const ukmtoList = parentUkmtoReady ? (parentUkmto ?? EMPTY_UKMTO) : (fallbackUkmto ?? EMPTY_UKMTO);
  const ukmtoDeskLoading =
    signalCategory === "ukmto" &&
    ukmtoList.length === 0 &&
    (parentUkmtoReady ? parentUkmtoState === "loading" : fallbackUkmtoStatus !== "ok" && fallbackUkmtoStatus !== "error");
  const ukmtoDeskError =
    signalCategory === "ukmto" &&
    ukmtoList.length === 0 &&
    !ukmtoDeskLoading &&
    (parentUkmtoReady ? parentUkmtoState === "error" : fallbackUkmtoStatus === "error");
  const ukmtoRows = useMemo(
    () => buildUkmtoDeskRows(selectLatestUkmtoForDesk(ukmtoList), en ? "en" : "ko"),
    [ukmtoList, en],
  );
  /**
   * 국방부 탭 — 이미 받아 둔 공식 문서(officialDocs)에서 국방부·군 문서만 골라 최신순으로.
   * 추가 폴링 없음. 부모가 같은 목록을 넘기면 그대로 쓴다.
   */
  const defenseSourceDocs = defenseDocs ?? officialDocs;
  const defenseRows = useMemo(
    () => buildDefenseDeskRows(defenseSourceDocs, en ? "en" : "ko"),
    [defenseSourceDocs, en],
  );
  const categoryCounts = useMemo(() => {
    const out: Record<DeskSignalCategory, number> = {
      all: sorted.length,
      macro: 0,
      energy: 0,
      trade: 0,
      security: 0,
      ukmto: ukmtoRows.length,
      defense: defenseRows.length,
      mil: 0,
    };
    for (const it of sorted) {
      const cat = signalCategoryById.get(it.id) ?? "macro";
      out[cat] += 1;
      if (milSignalById.get(it.id)) out.mil += 1;
    }
    return out;
  }, [sorted, signalCategoryById, milSignalById, ukmtoRows, defenseRows]);
  const categoryItems = useMemo(
    () =>
      signalCategory === "all"
        ? sorted
        : signalCategory === "ukmto" || signalCategory === "defense"
          ? []
          : signalCategory === "mil"
            ? sorted.filter((it) => milSignalById.get(it.id) === true)
            : sorted.filter((it) => (signalCategoryById.get(it.id) ?? "macro") === signalCategory),
    [sorted, signalCategoryById, milSignalById, signalCategory],
  );
  /** UKMTO·국방부 탭은 자기 목록(공식 경보·공식 문서)을 따로 그린다 — 나머지 섹션은 숨긴다 */
  const isDocCategory = signalCategory === "ukmto" || signalCategory === "defense";
  /** 군사동향 탭 — 4축 필터가 아니라 자체 분류(군사 이동·전개·훈련)를 쓴다 */
  const isMilCategory = signalCategory === "mil";
  /** 시그널 보드·1차 원문 피드가 받는 4축 필터 — UKMTO·국방부·군사동향 탭은 자기 목록을 따로 그린다 */
  const axisCategory: PrimaryAxisFilter = isDocCategory || isMilCategory ? "all" : signalCategory;
  /** 지금 카테고리에 급보성 신호가 있는가 — 위기면 목록 아래에도 1차 원문·검증 보도를 풍성하게 붙인다 */
  const categorySorted = isMilCategory ? categoryItems : axisCategory === "all" ? sorted : categoryItems;
  const hasUrgentBoard = useMemo(() => {
    const triggers = categorySorted.filter((it) => traderTriggerById.has(it.id) || greyzoneById.has(it.id)).length;
    if (triggers > 0) return true;
    return isUrgentSignalSummary(urgentSignalSummary({ items: categorySorted, links: marketLinks, limit: 1 }));
  }, [categorySorted, traderTriggerById, greyzoneById, marketLinks]);

  /**
   * 카드마다 붙는 기관 확인 딱지 — 싱크탱크·의회 청문·정보기관 발표만.
   * 주소가 기관 도메인이거나, 구글 뉴스 중계면 발행처 이름이 등록 기관과 맞을 때만 단다.
   */
  const briefById = useMemo(() => {
    const out = new Map<string, IntelBriefSignal>();
    for (const it of sorted) {
      const signal = intelBriefFor({
        link: it.url,
        publisher: it.sourceLabel,
        title: it.titleEn ?? it.title,
        titleKo: it.title,
        summary: it.detailEn,
        bodyKo: it.detail,
      });
      if (signal?.securityRelevant) out.set(it.id, signal);
    }
    return out;
  }, [sorted]);

  const eligibleIdx = selectedId == null ? -1 : sorted.findIndex((i) => i.id === selectedId);
  /**
   * 수신함 필터(급보 전용)에 걸러 목록에서 빠진 기사라도, 하단 속보 피드·시장·거시 목록에서
   * 사용자가 직접 열었으면 사건 파일을 연다. 예전에는 선택 id가 sorted에 없어
   * 시트가 닫힌 뒤 아무 창도 열리지 않았다(「누르면 튕김」).
   */
  const pickedOutside = eligibleIdx < 0 && selectedId != null ? items.find((i) => i.id === selectedId) : undefined;
  const navList = useMemo(
    () => (pickedOutside ? [pickedOutside, ...sorted] : sorted),
    [pickedOutside, sorted],
  );
  const idx = selectedId == null ? -1 : pickedOutside ? 0 : eligibleIdx;
  const item = idx >= 0 ? navList[idx] : undefined;
  const iodaOutages = useIodaOutages();

  /**
   * 카드 제목 아래 붙는 교차검증 결론 딱지 — 열기 전에 1~2개만.
   * 목록에는 위성 열점·IODA만 있으므로 그 둘로 말할 수 있는 것만 단다(지어내지 않는다).
   */
  const crossBadgesById = useMemo(() => {
    const out = new Map<string, CrossBadge[]>();
    const outages = iodaOutages;
    for (const it of sorted) {
      const rows = quickCrossBadges({ item: it, fires, outages, countries, lang: en ? "en" : "ko" });
      if (rows.length > 0) out.set(it.id, rows.slice(0, 2));
    }
    return out;
  }, [sorted, fires, iodaOutages, countries, en]);

  /**
   * 카드마다 붙는 2축 등급 — 확전 계단(사건 성격)과 동시 점등 수.
   * 목록에서 확인되는 축은 위성 열점과 통신뿐이다. 나머지는 미확인으로 두고 분모에 넣지 않는다.
   */
  const intelById = useMemo(() => {
    const out = new Map<string, EscalationAssessment>();
    for (const it of sorted) {
      const states = quickCrossAxisStates({
        item: it,
        fires,
        outages: iodaOutages,
        countries,
        lang: en ? "en" : "ko",
      });
      out.set(
        it.id,
        assessEscalation({
          title: [it.title, it.titleEn].filter(Boolean).join(" "),
          body: it.detail ?? it.detailEn ?? it.liveua?.bodyKo ?? it.liveua?.body ?? null,
          category: deskCategory(it, shipIds.has(it.id)),
          strike: it.liveua ? Boolean(isMajorConfirmedStrike(it.liveua)) : false,
          signals: { heat: states.heat, network: states.network },
        }),
      );
    }
    return out;
  }, [sorted, fires, iodaOutages, countries, en, shipIds]);

  const verdictCounts = useMemo(() => {
    const out: Record<FlashVerdict, number> = { confirmed: 0, likely: 0, solo: 0, nodata: 0 };
    // 화면 목록(`sorted`)에 실제로 선 것만 센다 — 필터 전 `items`를 세면 머리말·탭 숫자와 어긋났다
    for (const it of sorted) out[verdictById.get(it.id) ?? "nodata"] += 1;
    return out;
  }, [sorted, verdictById]);
  /** 속보수신함 CRINK 신호 — 4국·사이버·외교·핵/사보타주 분류 행과 필터 칩 숫자 */
  const crinkRows = useMemo(
    () => buildCrinkInboxRows({ items, news: newsPool ?? [], limit: 80 }),
    [items, newsPool],
  );
  const crinkCounts = useMemo(() => countInboxRowsByTag(crinkRows), [crinkRows]);
  const flips = useVerdictFlips(
    useMemo(
      () => sorted.map((it) => ({ id: it.id, verdict: verdictById.get(it.id) ?? "nodata" })),
      [sorted, verdictById],
    ),
  );
  // 배지가 올라간 순간을 도장·링·소리로 알린다(올라간 것만, 한 번만)
  useVerdictUpgradeBursts(flips, sorted, true);

  /**
   * 카드 사진 — 원 게시물 사진이 있으면 그것, 없으면 같은 사건을 다룬 RSS 기사 사진.
   * 기사 사진은 발행처와 `기사 참고 사진` 표기를 함께 달고, 원 주소를 그대로 참조만 한다.
   * 둘 다 없으면 사진 칸을 아예 그리지 않는다.
   */
  const relatedById = useMemo(() => {
    const out = new Map<string, RelatedPhoto>();
    if (newsPool.length === 0) return out;
    for (const it of sorted) {
      if (photosOf(it).length > 0) continue;
      const found = findRelatedPhoto(
        { text: flashMatchText(it), at: it.at },
        newsPool,
      );
      if (found) out.set(it.id, found);
    }
    return out;
  }, [sorted, newsPool]);

  /** 원격 이미지가 막히면(핫링크 차단·404) 그 카드의 사진 칸만 접는다 */
  const [brokenThumbs, setBrokenThumbs] = useState<ReadonlySet<string>>(() => new Set());
  const markBroken = (src: string) =>
    setBrokenThumbs((cur) => {
      const next = new Set(cur);
      next.add(src);
      return next;
    });

  /**
   * 카드에 붙는 인물 — 속보 제목에 이름이 나온 사람만, 최대 두 명.
   * 사건 파일을 여는 카드(버튼) 안에는 링크를 넣을 수 없어 카드 아래 줄에 따로 둔다.
   */
  const leadersById = useMemo(() => {
    const out = new Map<string, ReturnType<typeof leadersInNewsText>>();
    for (const it of sorted) {
      const text = `${it.title} ${it.sourceLabel ?? ""}`;
      // 성만 같은 다른 사람이 함께 걸리면 이름이 온전한 쪽만 남긴다("빈 자이드" 같은 경우)
      const hits = preciseHits(text, leadersInNewsText(text));
      if (hits.length > 0) out.set(it.id, hits);
    }
    return out;
  }, [sorted]);

  const photoFor = (it: StackItem): CardPhoto | null => {
    const own = photosOf(it)[0];
    if (own) return { url: own, kind: "own" };
    // RSS 속보는 사건 id가 기사 id 그대로다 — 같은 기사의 대표 사진을 먼저 쓴다.
    const direct = newsPool.find((n) => n.id === it.id);
    const directImage = direct ? articleImageOf(direct) : null;
    if (direct && directImage) return { url: directImage, kind: "article", outlet: direct.publisher || direct.source };
    const rel = relatedById.get(it.id);
    if (rel) return { url: rel.imageUrl, kind: "article", outlet: rel.outlet };
    return null;
  };

  /**
   * 새 카드가 들어온 순간을 잡아 도착 모션을 건다.
   * 처음 목록에는 위쪽 카드들이 처음 한 번만 차례로 내려앉고(`flash-card-arrive`),
   * 그 뒤에 처음 보는 카드에는 `flash-card-pop`과 `flash-card-hot`이 한 번만 붙는다.
   * 이미 본 id는 줄지 않는 집합으로 기억해 폴링·정렬·탭 전환에서 다시 울리지 않는다.
   */
  const [arriveDelay, setArriveDelay] = useState<ReadonlyMap<string, number>>(() => new Map());
  /** 한 번이라도 목록에 있던 카드 id — 폴링으로 빠졌다 돌아와도 다시 새 카드로 치지 않는다 */
  const seenIdsRef = useRef<Set<string> | null>(null);
  /**
   * 새로 들어온 카드 — 4초 동안 테두리가 타오르고 NEW 배지가 뜀쭐한다.
   * 첫 화면에서는 울리지 않는다(이미 받은 목록이니 "도착"이 아니다).
   */
  const [landedIds, setLandedIds] = useState<ReadonlySet<string>>(() => new Set());
  /** 카드 id → 깜빡임이 시작된 시각(ms). 카드가 다른 묶음으로 옮겨 다시 그려져도 이어서 돈다 */
  const landedAtRef = useRef<Map<string, number>>(new Map());
  const landedTimersRef = useRef<Map<string, number>>(new Map());
  const firstArriveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    const ids = sorted.map((i) => i.id);
    if (seenIdsRef.current === null) {
      // 첫 목록은 기준선 — 위쪽 카드들이 처음 한 번만 차례로 내려앉는다
      seenIdsRef.current = new Set(ids);
      const first = new Map<string, number>();
      sorted.slice(0, ARRIVE_STAGGER_MAX).forEach((it, i) => first.set(it.id, i * ARRIVE_STAGGER_MS));
      setArriveDelay(first);
      if (firstArriveTimerRef.current != null) window.clearTimeout(firstArriveTimerRef.current);
      // 첫 차례가 끝나면 클래스를 걷는다 — 탭을 오가거나 다시 정렬돼도 처음 모션이 되풀이되지 않게
      firstArriveTimerRef.current = window.setTimeout(() => {
        firstArriveTimerRef.current = null;
        setArriveDelay(new Map());
      }, ARRIVE_STAGGER_MAX * ARRIVE_STAGGER_MS + 400);
      return;
    }
    // 처음 보는 id만 새 카드다 — 목록에서 빠졌다 돌아온 카드는 다시 깜빡이지 않는다
    const fresh = takeFreshCardIds(seenIdsRef.current, ids);
    if (fresh.length === 0) return;
    setLandedIds((cur) => {
      const next = new Set(cur);
      for (const id of fresh) next.add(id);
      return next;
    });
    const startedAt = Date.now();
    for (const id of fresh) {
      const prev = landedTimersRef.current.get(id);
      if (prev != null) window.clearTimeout(prev);
      landedAtRef.current.set(id, startedAt);
      const timer = window.setTimeout(() => {
        landedTimersRef.current.delete(id);
        landedAtRef.current.delete(id);
        setLandedIds((cur) => {
          if (!cur.has(id)) return cur;
          const next = new Set(cur);
          next.delete(id);
          return next;
        });
      }, LANDED_HIGHLIGHT_MS);
      landedTimersRef.current.set(id, timer);
    }
  }, [sorted]);

  useEffect(
    () => () => {
      for (const timer of landedTimersRef.current.values()) window.clearTimeout(timer);
      landedTimersRef.current.clear();
      landedAtRef.current.clear();
      if (firstArriveTimerRef.current != null) window.clearTimeout(firstArriveTimerRef.current);
      firstArriveTimerRef.current = null;
    },
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (item) onBackToInbox();
        else onClose();
        return;
      }
      if (item && e.key === "ArrowDown" && navList[idx + 1]) onSelect(navList[idx + 1]!.id);
      if (item && e.key === "ArrowUp" && navList[idx - 1]) onSelect(navList[idx - 1]!.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idx, item, navList, onBackToInbox, onClose, onSelect]);

  const [minimized, setMinimized] = useState(false);
  const [tab, setTab] = useState<DeskTab>(initialTab);
  /** 국방부 탭 반짝임 — A4가 닫히고 공문 배지가 착지하는 순간 2~3회 짧게 켜고 끝낸다 */
  const [defenseTabPulse, setDefenseTabPulse] = useState(false);
  const defensePulseRef = useRef<ReturnType<typeof pulseDefenseTabState> | null>(null);
  const pulseDefenseTab = useCallback(() => {
    if (!defensePulseRef.current) {
      defensePulseRef.current = pulseDefenseTabState(setDefenseTabPulse, {
        setTimeout: (fn, ms) => window.setTimeout(fn, ms),
        clearTimeout: (id) => window.clearTimeout(id),
      });
    }
    defensePulseRef.current.land();
  }, []);
  useEffect(() => () => defensePulseRef.current?.cancel(), []);
  /**
   * A4 원문 창이 닫힐 때(국방부 문서) 시그널 데스크 「국방부」 탭으로 공문 배지가 날아온다.
   * 이미 시그널 탭이면 바로, 다른 상단 탭(인물·예측시장·보고서함)이면 시그널 탭으로 돌아와
   * 국방부 탭 버튼이 그려진 다음 프레임에 날린다. 모바일·모션 줄이기는 `runDefenseDocFiledMotion`이 생략한다.
   */
  useEffect(() => {
    const onDefenseDocFiled = (event: Event) => {
      const detail = (event as CustomEvent<DefenseDocFiledDetail>).detail ?? null;
      const launch = () => runDefenseDocFiledMotion(detail, { en, onLanded: pulseDefenseTab });
      if (tab !== "flash") {
        setTab("flash");
        window.requestAnimationFrame(() => window.requestAnimationFrame(launch));
      } else {
        launch();
      }
    };
    window.addEventListener(DEFENSE_DOC_FILED_EVENT, onDefenseDocFiled);
    return () => window.removeEventListener(DEFENSE_DOC_FILED_EVENT, onDefenseDocFiled);
  }, [tab, en, pulseDefenseTab]);
  /** 콤팩트 목록 카드의 요약 펼침 — 기본은 2~3줄 콤팩트 뷰 */
  const [expandedCards, setExpandedCards] = useState<ReadonlySet<string>>(() => new Set());
  const toggleCardSummary = (id: string) =>
    setExpandedCards((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  /** 중·러·이·북 · 사이버 · 외교 · 핵/사보타주 필터 칩 — 켜면 속보 목록 대신 CRINK 신호만 보여 준다 */
  const [crinkTag, setCrinkTag] = useState<CrinkInboxTag | null>(null);
  const [shipPhotos, setShipPhotos] = useState<string[]>([]);
  const own = item ? photosOf(item) : [];
  useEffect(() => {
    setShipPhotos([]);
    if (!item || own.length > 0) return;
    const name = item.vesselName?.trim();
    if (!name) return;
    const ac = new AbortController();
    void fetchShipPhotos(name, ac.signal).then((p) => {
      if (!ac.signal.aborted) setShipPhotos(p.map((x) => x.url));
    });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  const related = useMemo(
    () =>
      item && own.length === 0
        ? findRelatedPhoto(
            { text: flashMatchText(item), at: item.at },
            newsPool,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item?.id, own.length, newsPool],
  );

  // 외교·협상 가닥: 목록에서 고르면 오른쪽에 사건 파일 대신 시간순 양측 성명을 보여 준다.
  const diplomacyThreads = useDiplomacyThreads();
  const [threadId, setThreadId] = useState<string | null>(null);
  // 신규 공식 문서: 목록에서 고르면 사건 파일 대신 문서(제목·요약·원문)를 보여 준다.
  const newDocs = useNewOfficialDocs();
  // 싱크탱크·정보 브리핑 줄이 붙일 근거 — 공식 문서 모음은 훅 안의 15분 캐시를 같이 쓴다
  const [docId, setDocId] = useState<string | null>(null);
  useEffect(() => {
    setThreadId(null);
    setDocId(null);
  }, [item?.id]);
  const openThread = diplomacyThreads.find((t) => t.id === threadId) ?? null;
  const openDoc = newDocs.find((d) => d.id === docId) ?? null;
  const threadLeadDoc = openThread?.docs[openThread.docs.length - 1] ?? null;
  const threadLeadHasText = Boolean(threadLeadDoc?.summary?.trim());
  const selectThread = (id: string) => {
    setDocId(null);
    setThreadId(id);
  };
  const selectDoc = (id: string) => {
    setThreadId(null);
    setDocId(id);
  };
  /** 전체 화면 창의 브리핑 입력. 가닥 id가 그대로 캐시 키가 된다. */
  const threadBriefInput = useMemo(
    () => (openThread ? briefInputOfThread(openThread, en) : null),
    [openThread, en],
  );

  /**
   * 첫 화면에 그릴 장수 — 부팅 로딩이 걷히는 프레임에 카드 수십 장이 한꺼번에 서면
   * 지구본이 몇 초 멈춘다(2026-12-16). 앞쪽 몇 장만 먼저 그리고 나머지는 프레임을 넘겨
   * 이어 그린다. 목록·정렬·판정 집계는 그대로 전체를 쓴다 — 화면에 먼저 서는 장수만 나눈다.
   */
  const [visibleRows, setVisibleRows] = useState(DESK_INITIAL_ROWS);
  const totalRows = sorted.length;
  /** 지금 그릴 장수 — 목록이 줄면 같이 줄고, 늘려도 목록을 넘지 않는다 */
  const rowBudget = Math.min(visibleRows, totalRows);
  /** 고른 사건이 아직 안 그린 자리면 그 자리까지 펼친다(방향키로 화면 밖 사건이 열리지 않게) */
  const revealRows = idx >= 0 ? revealRowsForIndex(rowBudget, totalRows, idx) : rowBudget;

  // 탭을 바꾸면 그 탭도 앞쪽 몇 장부터 — 새 탭에서 카드가 한 번에 쏟아지지 않게
  // (목록이 갱신될 때마다 되돌리면 목록이 매번 앞장으로 접힌다 — 탭·갈래가 바뀔 때만 되돌린다)
  const totalRowsRef = useRef(totalRows);
  totalRowsRef.current = totalRows;
  useEffect(() => {
    setVisibleRows(initialDeskRows(totalRowsRef.current));
  }, [tab, signalCategory]);

  // 남은 장수는 프레임을 넘겨 한 조각씩 이어 그린다
  useEffect(() => {
    if (revealRows >= totalRows) return;
    const id = window.setTimeout(() => {
      setVisibleRows((cur) => nextDeskRows(cur, totalRows));
    }, DESK_ROW_STEP_MS);
    return () => window.clearTimeout(id);
  }, [revealRows, totalRows]);

  const tr = useTr(
    [
      ...sorted.slice(0, revealRows).map((i) => i.title),
      // 지금 그리는 카드의 요약도 같은 묶음에 — 화면에 먼저 서는 장수·상한만큼
      ...sorted
        .slice(0, Math.min(revealRows, SUMMARY_TR_LIMIT))
        .filter((i) => !i.liveua?.bodyKo?.trim())
        .map((i) => summaryOf(i, en)),
      item?.liveua?.titleKo?.trim() || item?.liveua?.title || "",
    ],
    lang,
  );

  /**
   * 「핵심 인물」 줄 — 지금 받아 둔 속보 제목에서 현직 인물의 이름이 잡힌 사람.
   * 조직도(`/leadership`)에 들어가야 보이던 사람을 첫 화면 위로 올린다.
   * 전임자·퇴임자는 `LEADERS`에 없으므로 이름이 나와도 여기 서지 않는다.
   */
  const keyVoices = useMemo(() => {
    const rows = keyVoicesFrom(
      sorted.map((it) => ({
        id: it.id,
        title: it.title,
        titleEn: it.titleEn,
        source: it.sourceLabel ?? null,
        url: it.url ?? null,
        at: it.at,
        lat: it.lat,
        lng: it.lng,
        headlineKo: en ? null : tr(it.title),
        headlineEn: it.titleEn ?? it.title,
      })),
      { lang: en ? "en" : "ko", now },
    );
    return { all: rows, strip: spreadVoices(rows, 2) };
  }, [sorted, en, now, tr]);

  const newCount = useMemo(() => sorted.filter((i) => now - i.at <= NEW_WINDOW_MS).length, [sorted, now]);

  /**
   * 하단 속보창에서 연 「옆으로 열기」인가 — 창이 화면에 서는 순간 한 번 정하고, 창이 떠 있는 동안 바꾸지 않는다.
   * 저장소(lib/dossierSideMotion)는 구독하지 않고 읽기만 한다. 착지 신호로 이 큰 컴포넌트가 다시 그려지지 않게
   * 착지 구독은 DossierSideFrame만 한다. 접었다 다시 펴면 지도 여백은 이미 거뒀으니 예전 전체 화면으로 연다.
   */
  const briefingShown = Boolean(item) && !minimized;
  const [sideLatch, setSideLatch] = useState<{ shown: boolean; widthPx: number | null }>({
    shown: false,
    widthPx: null,
  });
  if (sideLatch.shown !== briefingShown) {
    const snap = getDossierSideSnapshot();
    setSideLatch({
      shown: briefingShown,
      widthPx: briefingShown && isFreshDossierSide(snap) ? snap.widthPx : null,
    });
  }
  const sideWidthPx = sideLatch.shown === briefingShown ? sideLatch.widthPx : null;

  /**
   * 브리핑은 화면을 덮는 모달 — 열리면 초점을 안으로 가두고, 닫히면 원래 자리로 돌려준다.
   * 옆으로 연 창은 왼쪽 지도를 계속 쓸 수 있어야 하므로 초점을 가두지 않는다(Esc 닫기는 그대로).
   */
  const briefingRef = useDialog<HTMLDivElement>({
    open: Boolean(item),
    onClose: onBackToInbox,
    trapFocus: sideWidthPx == null,
  });

  /** 사건 파일 — 고른 사건이 있을 때만 만든다 */
  const dossier = item
    ? (() => {
        const cat = deskCategory(item, shipIds.has(item.id));
        const photos = own.length > 0 ? own : related ? [related.imageUrl] : shipPhotos;
        // 원 보도의 사진이 아닌 것은 사진 위에 직접 적는다. 캡션만으로는 현장 사진으로 읽히기 쉽다.
        const photoWarning =
          own.length === 0 && photos.length > 0
            ? related
              ? en
                ? "Article image · not verified as on-site"
                : "기사 참고 사진 · 현장 직접 확인 아님"
              : en
                ? "Reference photo of the vessel · not from the incident"
                : "선박 참고 사진 · 사건 현장 아님"
            : null;
        // 사진 출처·시각은 그 사진을 실제로 실은 곳을 적는다(원 게시물이 아니므로 사건 시각을 쓰지 않는다).
        const photoCredit = own.length === 0 && related ? related.outlet : null;
        const photoAt = own.length === 0 && related ? related.articleAt : null;
        // 기사 사진은 원 주소를 그대로 참조하는 링크 미리보기로만 보여 준다(다시 올리지 않는다).
        const photoKind: "original" | "article" | "vessel" = own.length > 0 ? "original" : related ? "article" : "vessel";
        const photoArticleUrl = own.length === 0 && related ? related.articleUrl : null;
        const nearby = nearbyItems(item, sorted, now);
        return (
          <ParchmentDossier
            key={item.id}
            wide
            stacked={sideWidthPx != null}
            en={en}
            item={item}
            place={cat}
            newsPool={newsPool}
            photos={photos}
            photoWarning={photoWarning}
            photoCredit={photoCredit}
            photoAt={photoAt}
            photoKind={photos.length > 0 ? photoKind : "original"}
            photoArticleUrl={photoArticleUrl}
            vessels={vessels}
            fires={fires}
            navarea={navarea}
            countries={countries}
            aircraft={aircraft}
            posts={posts}
            front={front}
            nearby={nearby}
            pool={sorted}
            onSelect={onSelect}
            onBack={onBackToInbox}
            onClose={onBackToInbox}
            onOpenBriefingSignup={onOpenBriefingSignup}
            onMinimize={() => setMinimized(true)}
            onGoToLocation={() => {
              onGoToLocation(item);
              if (collapseOnAction) setMinimized(true);
            }}
            onGoToPoint={(lat, lng) => {
              onFlyToCoords?.(lat, lng);
              if (collapseOnAction) setMinimized(true);
            }}
            nav={{
              index: idx,
              total: navList.length,
              onPrev: () => {
                if (navList[idx - 1]) onSelect(navList[idx - 1]!.id);
              },
              onNext: () => {
                if (navList[idx + 1]) onSelect(navList[idx + 1]!.id);
              },
            }}
          />
        );
      })()
    : null;

  if (minimized && item) {
    return (
      // 접힌 단추도 데스크와 같은 패널 층(panel)이다. alert(900)에 두면 상황실·첩보전 게이트(800)나
      // 인물 조직도(immersive 700) 위로 떠서 그 창의 오른쪽 아래를 가린다(2026-12-20).
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className={`pointer-events-auto fixed inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-[2px] border border-cv-termLine bg-cv-termBg px-3 py-2 text-left text-micro font-semibold text-cv-termText shadow-[0_10px_28px_rgba(0,0,0,0.65)] sm:left-auto sm:right-3 sm:w-80 ${zc("panel")}`}
        aria-label={en ? "Open case file" : "사건 파일 열기"}
      >
        <span className="min-w-0 truncate">
          <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-cv-down" aria-hidden />
          {tr(item.title)}
        </span>
        <span aria-hidden>▴</span>
      </button>
    );
  }

  /** 예측시장 탭 목록 — 지금 열린 마켓과 붙은 속보만. 일반 속보 기사 목록은 하단 「속보 피드」로 내렸다. */
  const marketGroups: DeskListGroup[] = groups
    .filter((g) => g.cat === PINNED_MARKET_GROUP)
    .map((g) => ({ key: g.cat, cat: g.cat, bucket: null, items: g.items }));
  const listGroups: DeskListGroup[] = tab === "market" ? marketGroups : [];
  /** 그릴 자리만 덜어 낸 묶음 — 머리글 숫자는 원래 묶음 장수를 그대로 적는다 */
  const visibleList = sliceDeskRows(
    listGroups.map((g) => ({ cat: g, items: g.items })),
    revealRows,
  );
  const deskTabs: Array<{ id: DeskTab; label: string; count?: number; alert?: boolean }> = [
    { id: "flash", label: en ? "Signal" : "시그널", count: newCount, alert: true },
    { id: "voices", label: en ? "People" : "인물", count: keyVoices.all.length },
    { id: "market", label: en ? "Markets" : "예측시장", count: marketGroups[0]?.items.length ?? 0 },
    { id: "reports", label: en ? "Reports" : "보고서함" },
  ];

  const openUkmtoRow = (row: UkmtoDeskRow) => {
    openUkmtoDeskRow(row, { onOpenUkmtoAlertA4, onOpenUkmtoBrief, onFlyToCoords });
  };
  /** 공문 A4 핸들러가 있으면 좌표가 없는 행도 눌러서 원문을 볼 수 있다 */
  const ukmtoRowOpenable = Boolean(onOpenUkmtoAlertA4);

  return (
    <>
      {/* 수신함 — 지구본 오른쪽에 붙는 사건 목록. 카드는 새 소식부터 위에서 쌓인다.
          데스크톱(stackAboveDock)에서는 도크 기둥과 같은 자리에 겹쳐 서서 도크를 덮는다. 닫으면 도크가 보인다.
          층은 패널(panel 600)이다 — 도크·지도 컨트롤(mapControl 200)보다는 위, 그러나
          전체화면 연출(immersive 700)·상황실/첩보전 게이트(gate 800)보다는 아래여야 한다.
          예전엔 alert(900)여서 게이트 창의 오른쪽 220~416px과 모바일 창 전체를 덮었다(2026-12-20).
          데스크에서 여는 전체 화면 사건 파일·문서 창은 게이트 위 alert(900)에 그대로 둔다. */}
      <aside
        className={`flash-desk-enter pointer-events-auto fixed inset-x-0 bottom-0 top-12 flex flex-col overflow-hidden rounded-t-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_12px_36px_rgba(0,0,0,0.65)] sm:inset-x-auto sm:bottom-2 sm:right-3 sm:top-16 sm:rounded-[2px] ${
          stackAboveDock ? "" : narrow ? "sm:w-[20rem]" : "sm:w-[23rem]"
        } ${item ? "invisible" : ""} ${zc("panel")}`}
        style={stackAboveDock ? stackBox : undefined}
        aria-hidden={item ? true : undefined}
        aria-label={en ? SIGNAL_DESK_TITLE.en : SIGNAL_DESK_TITLE.ko}
        data-live-flash-desk
        data-desk-stacked={stackAboveDock ? "1" : undefined}
      >
        <header
          className="flex shrink-0 items-center gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2"
          style={{ boxShadow: `inset 0 2px 0 0 ${TERM_AMBER_SOLID}` }}
        >
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-cv-down" aria-hidden />
          <p className="shrink-0 font-mono text-micro font-bold uppercase leading-none tracking-[0.12em] text-cv-amberText">
            {en ? SIGNAL_DESK_TITLE.en : SIGNAL_DESK_TITLE.ko}
          </p>
          <span className="shrink-0 font-mono text-micro tabular-nums leading-none text-cv-termMuted" data-desk-total>
            {sorted.length}{en ? "" : "건"}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close the desk" : "속보 데스크 닫기"}
            className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center text-caption leading-none text-cv-termMuted transition-colors hover:text-cv-amberText"
          >
            ×
          </button>
        </header>

        {/* 판정 집계 — 지금 목록이 얼마나 받쳐진 소식인지 막대 하나와 숫자 한 줄로.
            Figma 색: 확인 #34d399 · 유력 #f59e0b · 단독 보도 #ef4444 · 자료 없음 #64748b */}
        <div className="shrink-0 border-b border-cv-termLine px-3 py-2" data-flash-verdict-summary>
          {sorted.length > 0 ? (
            <div className="mb-1.5 flex h-1.5 w-full gap-px overflow-hidden" aria-hidden data-flash-verdict-bar>
              {VERDICT_ORDER.filter((v) => verdictCounts[v] > 0).map((v) => (
                <span
                  key={v}
                  className="h-full"
                  style={{ flexGrow: verdictCounts[v], flexBasis: 0, background: VERDICT_CHIP[v].fill }}
                />
              ))}
            </div>
          ) : null}
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-meta tabular-nums">
            {VERDICT_ORDER.map((v) => (
              <span key={v} className="inline-flex items-baseline gap-1" style={{ color: VERDICT_CHIP[v].bar }}>
                <span className="font-bold uppercase tracking-[0.04em]">{flashVerdictLabel(v, en ? "en" : "ko")}</span>
                <span className="font-mono tabular-nums">{verdictCounts[v]}</span>
              </span>
            ))}
          </p>
        </div>

        {/* 탭 — 속보·인물·예측시장·보고서함. 활성 탭은 호박색 밑줄과 글자로 표시한다. */}
        <div
          className="flex shrink-0 items-stretch gap-4 border-b border-cv-termLine px-3"
          role="tablist"
          aria-label={en ? "Desk sections" : "속보 데스크 구분"}
          data-desk-tabs
        >
          {deskTabs.map((t) => {
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(t.id)}
                data-desk-tab={t.id}
                className={`-mb-px flex items-baseline gap-1 border-b-2 py-2 font-mono text-meta uppercase leading-none tracking-[0.08em] transition-colors ${
                  on
                    ? "border-cv-amber font-bold text-cv-amberText"
                    : "border-transparent font-medium text-cv-termMuted hover:text-cv-termText"
                }`}
              >
                <span>{t.label}</span>
                {t.count != null && !(t.alert && t.count === 0) ? (
                  <span
                    className="font-mono text-micro tabular-nums"
                    style={{ color: t.alert && t.count > 0 ? TERM_ALERT : on ? TERM_AMBER : TERM_MUTED, fontWeight: t.alert ? 700 : 400 }}
                  >
                    {t.alert ? (en ? `new ${t.count}` : `새 ${t.count}`) : t.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/*
          속보 카테고리 탭 — 전체 · UKMTO · 국방부 · 거시·국채 · 에너지·해운 · 통상·제재 · 안보·전보.
          기존 전술 전보 분리(#1034)는 「안보·전보」 안의 속보 뉴스 / 피격·전술 전보 묶음으로 녹아 있다.
          UKMTO 탭은 상선 피습·나포·의심활동 공식 경보(/api/ukmto), 국방부 탭은 국방부·군 공식 발표(officialDocs)를 따로 보여 준다.
          속보 탭에서만 선다. 스크롤 상자 밖에 두어 목록을 내려도 그대로 붙어 있다.
        */}
        {tab === "flash" ? (
          <div
            className="flex shrink-0 items-stretch gap-1 overflow-x-auto border-b border-cv-termLine bg-cv-termPanel px-2 py-1.5"
            role="tablist"
            aria-label={en ? "Flash categories" : "속보 카테고리"}
            data-desk-signal-tabs
          >
            {DESK_SIGNAL_CATEGORY_TABS.map((id) => {
              const on = signalCategory === id;
              const count = categoryCounts[id];
              const label = en ? DESK_SIGNAL_CATEGORY_LABEL[id].en : DESK_SIGNAL_CATEGORY_LABEL[id].ko;
              // A4가 닫힐 때 공문 배지가 착지하는 탭 — 2~3회 짧게 반짝인다
              const pulsing = id === "defense" && defenseTabPulse;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  title={
                    id === "ukmto"
                      ? en
                        ? UKMTO_DESK_GUIDE.en
                        : UKMTO_DESK_GUIDE.ko
                      : id === "defense"
                        ? en
                          ? DEFENSE_DESK_GUIDE.en
                          : DEFENSE_DESK_GUIDE.ko
                        : undefined
                  }
                  onClick={() => {
                    setSignalCategory(id);
                    // CRINK 필터를 보는 중에 카테고리를 고르면 그 카테고리의 속보 목록으로 돌아간다
                    if (crinkTag) setCrinkTag(null);
                  }}
                  data-desk-cat-tab={id}
                  data-desk-cat-count={count}
                  data-desk-cat-pulse={pulsing ? "1" : undefined}
                  className={`flex shrink-0 items-baseline gap-1 whitespace-nowrap rounded-[2px] border px-1.5 py-1 font-mono text-micro leading-none transition-colors ${
                    pulsing
                      ? `${DEFENSE_TAB_PULSE_CLASS}${on ? " font-bold" : ""}`
                      : on
                        ? "border-cv-amber bg-cv-amber/15 font-bold text-cv-amberText"
                        : "border-cv-termLine bg-cv-termBg font-medium text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className="font-mono tabular-nums"
                    style={{ color: on ? TERM_AMBER : TERM_MUTED, fontWeight: on ? 700 : 400 }}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div
          className="min-h-0 flex-1 overflow-y-auto"
          role="tabpanel"
          aria-label={en ? "Latest flashes" : "최신 속보 목록"}
          data-desk-panel={tab}
        >
          {/*
            「군사동향」 탭 맨 위 — 훈련 연장·다중 축 수렴 관측 (지리 클러스터에서 자동 감지).
            활성 관측이 없으면 빈 문구 하나만 두고 가짜 경보는 띄우지 않는다.
          */}
          {tab === "flash" && signalCategory === "mil" ? (
            <section
              aria-label={en ? "Exercise extension & convergence watch" : "훈련 연장·다중 축 수렴 관측"}
              data-desk-mil-observer
              className="border-b border-cv-termLine px-3 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
                  {en ? "Exercise extension · convergence watch" : "훈련 연장 · 다중 축 수렴 관측"}
                </span>
                <span className="font-mono text-micro tabular-nums text-cv-termMuted" data-desk-mil-observer-count>
                  {convergenceObservations.length}
                </span>
              </div>
              {convergenceObservations.length > 0 ? (
                <ul className="mt-1.5 space-y-1.5">
                  {convergenceObservations.slice(0, 4).map((obs) => (
                    <li
                      key={obs.id}
                      data-desk-mil-observer-row={obs.id}
                      className="rounded-[2px] border border-amber-500/40 bg-amber-500/10 p-2"
                    >
                      <div className="text-[12px] font-semibold text-amber-200">
                        {en ? obs.titleEn : obs.titleKo} · {en ? obs.labelEn : obs.labelKo}
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {obs.axes.map((ax) => (
                          <span
                            key={ax}
                            className="rounded-[2px] border border-amber-500/40 px-1 font-mono text-micro text-amber-100/90"
                          >
                            {en ? CONVERGENCE_AXIS_LABEL[ax].en : CONVERGENCE_AXIS_LABEL[ax].ko}
                          </span>
                        ))}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-amber-50/90">
                        {en ? obs.textEn : obs.textKo}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[11px] text-cv-termMuted" data-desk-mil-observer-empty>
                  {en
                    ? "No exercise extension or multi-axis convergence observed right now"
                    : "지금은 관측된 훈련 연장·다중 축 수렴 없음"}
                </p>
              )}
            </section>
          ) : null}
          {/* 예측시장 탭 맨 위 — 다가오는 매크로 일정과 붙는 Polymarket 확률을 그래프로 */}
          {tab === "market" ? <MacroCountdownStrip lang={lang} tone="terminal" /> : null}
          {/*
            핵심 인물 — 오늘 이름이 오간 현직자. 사건을 열기 전에 “누가 말했는지”가 먼저 보이는 자리다.
          */}
          {tab === "voices" ? (
            keyVoices.all.length > 0 ? (
              <KeyVoiceStrip
                voices={keyVoices.strip}
                total={keyVoices.all.length}
                en={en}
                now={now}
                onOpenEvent={(voice: KeyVoice) => {
                  // 사건 파일과 같은 길로 — 좌표가 있으면 지도가 먼저 날아가 착지한 뒤 창이 열린다.
                  // (여기서 onFlyToCoords를 또 부르면 비행이 두 번 걸려 착지 전에 창이 뜬다)
                  onSelect(voice.itemId);
                }}
              />
            ) : (
              <DeskEmpty text={en ? "No current leaders are named in today's flashes." : "오늘 속보에 이름이 잡힌 현직 인물이 없습니다."} />
            )
          ) : null}
          {/* 싱크탱크·의회 청문·정보기관 발표와 신규 공식 문서·외교 가닥 */}
          {tab === "reports" ? (
            <>
              {/* 연례 보고서 노트 — 저절로 뜨지 않고 여기서 사용자가 눌러 연다 */}
              <AnnualReportShelf en={en} />
              <OfficialRecordsStrip en={en} />
              <AlliedNuclearWatchPanel en={en} items={newsPool ?? []} />
              <ThinkTankBriefStrip
                items={newsPool ?? []}
                docs={officialDocs}
                signals={items}
                en={en}
                onOpenSignal={onSelect}
              />
              <div className="px-3 pb-3">
                <NewDocsNavGroup docs={newDocs} en={en} selectedId={openDoc?.id ?? null} onSelect={selectDoc} />
                <DiplomacyNavGroup threads={diplomacyThreads} en={en} selectedId={openThread?.id ?? null} onSelect={selectThread} />
              </div>
            </>
          ) : null}
          {/* UKMTO — 상선 피습·나포·의심활동 공식 경보.
              · UKMTO 탭: 지구본이 받아 둔 목록 그대로(없을 때만 단발 조회), 최신 사건 순(utcDateOfIncident desc).
              · 전체 탭: 최신 UKMTO 사건 몇 건을 다른 묶음보다 맨 먼저 세운다(함선 피격이 첫 화면에 먼저 뜨게). */}
          {tab === "flash" && (signalCategory === "ukmto" || (signalCategory === "all" && ukmtoRows.length > 0)) ? (
            <section
              aria-label={en ? UKMTO_DESK_GUIDE.en : UKMTO_DESK_GUIDE.ko}
              data-ukmto-desk
              data-ukmto-top={signalCategory === "all" ? "1" : undefined}
            >
              <p
                className="flex items-baseline gap-1.5 border-b px-3 py-1.5 font-mono text-micro font-semibold leading-snug"
                style={{ borderColor: TERM_LINE, color: TERM_AMBER }}
              >
                <span className="min-w-0 flex-1" data-ukmto-guide>
                  {en ? UKMTO_DESK_GUIDE.en : UKMTO_DESK_GUIDE.ko}
                </span>
                {signalCategory === "all" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSignalCategory("ukmto");
                      if (crinkTag) setCrinkTag(null);
                    }}
                    className="shrink-0 border px-1 font-mono text-micro leading-[1.35] transition-colors hover:border-cv-amber/60 hover:text-cv-amberText"
                    style={{ borderColor: TERM_LINE, color: TERM_MUTED }}
                    data-ukmto-show-all
                  >
                    {en ? `All ${ukmtoRows.length} ↗` : `전체 ${ukmtoRows.length}건 ↗`}
                  </button>
                ) : (
                  <span className="shrink-0 tabular-nums" style={{ color: TERM_MUTED }} data-ukmto-count>
                    {ukmtoRows.length}
                  </span>
                )}
              </p>
              {signalCategory === "ukmto" && ukmtoDeskLoading && ukmtoRows.length === 0 ? (
                <NewsFeedSkeleton en={en} rows={4} tone="terminal" />
              ) : null}
              {signalCategory === "ukmto" && ukmtoDeskError && ukmtoRows.length === 0 ? (
                <DeskEmpty text={en ? UKMTO_DESK_ERROR.en : UKMTO_DESK_ERROR.ko} />
              ) : null}
              {signalCategory === "ukmto" && !ukmtoDeskLoading && !ukmtoDeskError && ukmtoRows.length === 0 ? (
                <DeskEmpty text={en ? UKMTO_DESK_EMPTY.en : UKMTO_DESK_EMPTY.ko} />
              ) : null}
              {ukmtoRows.length > 0 ? (
                <ul data-ukmto-list>
                  {(signalCategory === "all" ? ukmtoRows.slice(0, UKMTO_ALL_TOP_LIMIT) : ukmtoRows).map((row) => (
                    <UkmtoDeskRowItem
                      key={row.id}
                      row={row}
                      en={en}
                      now={now}
                      openable={ukmtoRowOpenable}
                      onOpen={openUkmtoRow}
                    />
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}

          {/* 국방부 — 미 국방부 · DVIDS 사령부 · 주요국 국방부/군 공식 발표.
              이미 받아 둔 공식 문서(`officialDocs`)를 그대로 쓰고(추가 폴링 0건), 누르면 A4 원문 창이 열린다. */}
          {tab === "flash" && signalCategory === "defense" ? (
            <section
              aria-label={en ? DEFENSE_DESK_GUIDE.en : DEFENSE_DESK_GUIDE.ko}
              data-defense-desk
            >
              <p
                className="flex items-baseline gap-1.5 border-b px-3 py-1.5 font-mono text-micro font-semibold leading-snug"
                style={{ borderColor: TERM_LINE, color: TERM_AMBER }}
              >
                <span className="min-w-0 flex-1" data-defense-guide>
                  {en ? DEFENSE_DESK_GUIDE.en : DEFENSE_DESK_GUIDE.ko}
                </span>
                <span className="shrink-0 tabular-nums" style={{ color: TERM_MUTED }} data-defense-count>
                  {defenseRows.length}
                </span>
              </p>
              {/* 최근 DoD 조달 계약 — USAspending.gov 공식 API(키 불필요), 원문 링크·SAM.gov 비활성 상태 포함 */}
              <DodContractsPanel en={en} />
              {defenseRows.length === 0 ? (
                <DeskEmpty text={en ? DEFENSE_DESK_EMPTY.en : DEFENSE_DESK_EMPTY.ko} />
              ) : (
                <ul data-defense-list>
                  {defenseRows.map((row, i) => (
                    <DefenseDeskRowItem
                      key={row.id}
                      row={row}
                      en={en}
                      now={now}
                      onOpen={() => openDefenseDeskRow(defenseRows, i, { onOpenA4: setDefenseA4 })}
                    />
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {/*
            「군사동향」 탭 목록 — 결정론 분류기로 거른 군사 이동·전개·훈련·순찰·통과·발사·지휘부 개편.
            국내 정치·시장 잡음은 여기 오지 않는다. 누르면 사건 파일을 연다.
          */}
          {tab === "flash" && signalCategory === "mil" && categoryItems.length > 0 ? (
            <section
              aria-label={en ? "Military movement signals" : "군사동향 시그널"}
              data-desk-mil-list
              className="border-b border-cv-termLine px-3 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-termText2">
                  {en ? "Military movement signals" : "군사 이동·전개·훈련 시그널"}
                </span>
                <span className="font-mono text-micro tabular-nums text-cv-termMuted" data-desk-mil-list-count>
                  {categoryItems.length}
                </span>
              </div>
              <ul className="mt-1.5 space-y-1.5">
                {categoryItems.slice(0, 20).map((it) => {
                  const sig = classifyMilitaryMovementItem(it);
                  const kindLabel = sig.kind ? (en ? MILITARY_MOVEMENT_KIND_LABEL[sig.kind].en : MILITARY_MOVEMENT_KIND_LABEL[sig.kind].ko) : "";
                  return (
                    <li key={it.id} data-desk-mil-row={it.id} className="border-l-2 border-cv-amber/60 pl-1.5">
                      <button type="button" onClick={() => onSelect(it.id)} className="block w-full text-left hover:underline">
                        <span className="font-mono text-micro uppercase tracking-wide text-cv-amberText">
                          {kindLabel}
                          {it.place ? ` · ${it.place}` : ""}
                        </span>
                        <span className="block text-[12px] leading-snug text-cv-termText">
                          {en ? (it.titleEn ?? it.title) : it.title}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          {/*
            최상단 시그널 보드 — 위기 시엔 확실한 급보(물리 배수·예측시장 급등락·트리거)를,
            평시(급보 0건)엔 「평시 레이더」(다가오는 D-Day + 오늘의 미세 변동 TOP 3)를 먼저 보여 준다.
            「군사동향」 탭은 자체 목록·관측 띠를 쓰므로 여기서는 숨긴다.
          */}
          {tab === "flash" && !crinkTag && !isDocCategory && !isMilCategory ? (
            <FlashDeskSignalBoard
              en={en}
              lang={lang}
              now={now}
              items={categorySorted}
              links={marketLinks}
              triggerCount={
                axisCategory === "all" && !isMilCategory
                  ? traderTriggerById.size
                  : categoryItems.filter((it) => traderTriggerById.has(it.id)).length
              }
              greyzoneCount={
                axisCategory === "all" && !isMilCategory
                  ? greyzoneById.size
                  : categoryItems.filter((it) => greyzoneById.has(it.id)).length
              }
              newsPool={newsPool}
              category={axisCategory}
              onSelect={onSelect}
            />
          ) : null}

          {/* 회색지대 드론·영공 침범 / 동맹 조약·NATO 4·5조 신호 — 카드 목록 대신 시그널 데스크에 한 줄씩 */}
          {tab === "flash" && !crinkTag && !isDocCategory && greyzoneById.size > 0 ? (
            <section
              className="border-b border-cv-termLine px-3 py-1.5"
              style={{ background: TERM_RAISED }}
              data-flash-greyzone-signals
            >
              <p
                className="font-mono text-micro font-bold uppercase tracking-[0.12em]"
                style={{ color: TERM_AMBER }}
              >
                {en ? "Grey-zone · alliance treaty signals" : "회색지대 · 동맹 조항 신호"}
                <span className="ml-1.5 tabular-nums" style={{ color: TERM_MUTED }}>
                  {greyzoneById.size}
                </span>
              </p>
              <ul className="mt-1 space-y-1.5">
                {[...greyzoneById.entries()].slice(0, 4).map(([id, sig]) => {
                  const it = sorted.find((row) => row.id === id);
                  const tone = greyzoneTone(sig);
                  return (
                    <li
                      key={id}
                      className="border-l-2 pl-1.5"
                      style={{ borderColor: tone.color }}
                      data-flash-greyzone-row={sig.kind}
                      data-flash-greyzone-phase={sig.phase}
                    >
                      <div className="flex flex-wrap items-center gap-1 font-mono text-micro leading-none">
                        <span
                          className="border px-1 font-bold leading-[1.35]"
                          style={{ borderColor: tone.border, color: tone.color, background: tone.bg }}
                          title={en ? sig.summaryEn : sig.summaryKo}
                          data-flash-greyzone-badge={sig.kind}
                        >
                          {en ? ALLIANCE_GREYZONE_BADGE[sig.kind].en : ALLIANCE_GREYZONE_BADGE[sig.kind].ko}
                        </span>
                        <span
                          className="border px-1 font-bold leading-[1.35]"
                          style={{
                            borderColor: tone.border,
                            color: sig.phase === "triggered" ? "#02040a" : tone.color,
                            background: sig.phase === "triggered" ? "#ef4444" : tone.bg,
                          }}
                          data-flash-greyzone-kind-chip={sig.kind}
                        >
                          {en ? ALLIANCE_GREYZONE_CHIP[sig.kind].en : ALLIANCE_GREYZONE_CHIP[sig.kind].ko}
                        </span>
                        <span
                          className="border px-1 font-semibold leading-[1.35]"
                          style={{ borderColor: TERM_LINE, color: TERM_BODY, background: TERM_PANEL }}
                          data-flash-greyzone-chip
                        >
                          {en ? ALLIANCE_GREYZONE_PHASE_LABEL[sig.phase].en : ALLIANCE_GREYZONE_PHASE_LABEL[sig.phase].ko}
                        </span>
                        <span className="leading-none" style={{ color: TERM_MUTED }}>
                          {en ? ALLIANCE_GREYZONE_THEATER_LABEL[sig.theater].en : ALLIANCE_GREYZONE_THEATER_LABEL[sig.theater].ko}
                        </span>
                      </div>
                      {it ? (
                        <button
                          type="button"
                          onClick={() => onSelect(it.id)}
                          className="mt-0.5 block w-full truncate text-left font-sans text-micro font-semibold leading-snug text-cv-termText hover:underline"
                        >
                          {tr(it.title)}
                        </button>
                      ) : null}
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-micro leading-none">
                        {sig.relatedSymbols.map((symbol) => (
                          <span
                            key={symbol}
                            className="border px-1 font-semibold leading-[1.35]"
                            style={{
                              borderColor: "rgba(245,158,11,0.5)",
                              color: "#f59e0b",
                              background: "rgba(245,158,11,0.10)",
                            }}
                            data-flash-greyzone-symbol={symbol}
                          >
                            {symbol}
                          </span>
                        ))}
                        <span className="text-micro leading-snug" style={{ color: TERM_MUTED }}>
                          {en ? ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.en : ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.ko}
                        </span>
                        {sig.sourceUrl ? (
                          <a
                            href={sig.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="border px-1 leading-[1.35] transition-colors hover:border-cv-amber/60 hover:text-cv-amberText"
                            style={{ borderColor: TERM_LINE, color: TERM_MUTED }}
                            data-flash-greyzone-source
                          >
                            {en ? "Original ↗" : "원문 ↗"}
                          </a>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          {/* 처음 온 사람이 카드를 누르면 무엇이 열리는지 한 줄로 알려 준다 */}
          {tab === "flash" && !isDocCategory ? (
            <p className="flex items-start gap-1.5 border-b px-3 py-1 text-micro leading-snug" style={{ borderColor: TERM_LINE, color: TERM_MUTED }}>
              <span aria-hidden className="mt-[5px] h-1 w-1 shrink-0 rounded-full" style={{ background: TERM_AMBER }} />
              <span className="min-w-0 flex-1">
                {en ? "Core signals only. The full article feed moved to the bottom Breaking Feed." : "핵심 시그널만 모았습니다. 일반 기사 목록은 하단 「속보 피드」로 옮겼습니다."}
              </span>
            </p>
          ) : null}
          {/* 트레이더 선행 트리거 — 선사 우회·공급 불가항력·대사관 철수·금융제재 실사실만. 없으면 없다고 적는다 */}
          {tab === "flash" && !isDocCategory ? (
            <TraderTriggersStrip
              items={newsPool ?? []}
              lang={lang}
              tone="terminal"
              now={now}
              onOpenSignal={(signal) => onSelect(signal.id)}
            />
          ) : null}
          {/* 중·러·이·북 · 사이버 · 외교 · 핵/사보타주 필터 칩 — 누르면 그 신호만 모아 본다 */}
          {tab === "flash" && !isDocCategory ? (
            <CrinkInboxSection
              rows={crinkRows}
              counts={crinkCounts}
              tag={crinkTag}
              onTagChange={setCrinkTag}
              en={en}
              onSelectItem={onSelect}
            />
          ) : null}
          {tab === "market" && marketGroups.length === 0 ? (
            <DeskEmpty text={en ? "No flash shares a subject with an open market right now." : "지금 열린 마켓과 같은 사안의 속보가 없습니다."} />
          ) : null}
          {tab === "flash" && !crinkTag && !isDocCategory && loading && groups.length === 0 ? (
            <NewsFeedSkeleton en={en} rows={4} tone="terminal" />
          ) : null}
          {/* 고른 카테고리에 지금은 한 건도 없을 때 — 빈 화면 대신 어느 카테고리가 비었는지 적는다 */}
          {tab === "flash" &&
          !crinkTag &&
          !loading &&
          categoryItems.length === 0 &&
          signalCategory !== "all" &&
          !isDocCategory ? (
            <DeskEmpty
              text={
                en
                  ? `No ${DESK_SIGNAL_CATEGORY_LABEL[signalCategory].en} flash right now.`
                  : `지금은 ${DESK_SIGNAL_CATEGORY_LABEL[signalCategory].ko} 급보가 없습니다.`
              }
            />
          ) : null}
          {/* 일반 속보·뉴스 기사 목록은 하단 「속보 피드」로 모았다. 시그널 데스크에는
              시그널 보드·트리거·CRINK·1차 원문처럼 핵심 시그널만 남긴다. */}
          {tab === "market" && !crinkTag && visibleList.rows.map((row) => {
            const g = row.cat;
            const items = row.items;
            if (items.length === 0) return null;
            // 속보 탭은 갈래(bucket)가, 예측시장 탭은 분류(cat)가 머리글이다.
            // 속보 갈래 머리글은 올린 표면(#1e293b)으로 띄워 전보·뉴스의 경계를 분명히 한다.
            const headInk = g.bucket
              ? FLASH_CATEGORY_META[g.bucket].ink
              : g.cat
                ? CAT_LABEL[g.cat].ink
                : TERM_MUTED;
            const headLabel = g.bucket
              ? en
                ? FLASH_CATEGORY_META[g.bucket].en
                : FLASH_CATEGORY_META[g.bucket].ko
              : g.cat
                ? en
                  ? CAT_LABEL[g.cat].en
                  : CAT_LABEL[g.cat].ko
                : "";
            return (
            <div key={g.key}>
              <p
                className="sticky top-0 z-10 flex items-baseline gap-1.5 border-b px-3 py-1 font-mono text-micro uppercase tracking-[0.14em]"
                style={{
                  borderColor: TERM_LINE,
                  color: TERM_MUTED,
                  background: g.bucket ? TERM_RAISED : TERM_PANEL,
                }}
                title={
                  g.bucket
                    ? en
                      ? FLASH_CATEGORY_META[g.bucket].hintEn
                      : FLASH_CATEGORY_META[g.bucket].hintKo
                    : undefined
                }
                data-flash-bucket={g.bucket ?? undefined}
              >
                <span aria-hidden className="h-[6px] w-[6px] shrink-0" style={{ background: headInk }} />
                <span style={{ color: TERM_AMBER }}>{headLabel}</span>
                <span className="tabular-nums">{row.count}</span>
                {g.cat === PINNED_MARKET_GROUP ? (
                  <span className="min-w-0 truncate normal-case tracking-normal" style={{ color: TERM_MUTED }}>
                    {en ? "· same subject and issue as a live market" : "· 지금 열린 마켓과 같은 주체·사안"}
                  </span>
                ) : null}
              </p>
              <div>
                {items.map((it) => {
                  const c = deskCategory(it, shipIds.has(it.id));
                  const marketLink = marketLinks?.get(it.id) ?? null;
                  const fresh = now - it.at <= NEW_WINDOW_MS;
                  const delay = arriveDelay.get(it.id);
                  const on = it.id === item?.id;
                  // 새 카드 깜빡임은 시작 시각을 빼고 이어서 돈다 — 다른 묶음으로 옮겨져 다시 그려져도 처음부터 되풀이되지 않는다
                  const landed = landedIds.has(it.id);
                  const landedAt = landed ? (landedAtRef.current.get(it.id) ?? null) : null;
                  const landedElapsed = landedAt != null ? Math.max(0, Date.now() - landedAt) : null;
                  const card = photoFor(it);
                  const thumbOk = card && !brokenThumbs.has(card.url);
                  const summary = en ? summaryOf(it, en) : tr(summaryOf(it, en));
                  const crossBadges = crossBadgesById.get(it.id) ?? [];
                  const intel = intelById.get(it.id) ?? null;
                  const brief = briefById.get(it.id) ?? null;
                  const flip = flips.get(it.id) ?? null;
                  // 카드 본문 → 앱 안 사건 파일, 오른쪽 작은 ↗ → 원문(기자·연구자용).
                  // 둘을 한 버튼에 넣을 수 없어(버튼 안 링크 금지) 카드만 감싸는 상자를 둔다.
                  const original = deskCardOriginalUrl(it);
                  const leaderHits = leadersById.get(it.id) ?? [];
                  const greySignal = greyzoneById.get(it.id) ?? null;
                  const greyTone = greySignal ? greyzoneTone(greySignal) : null;
                  return (
                    <div
                      key={it.id}
                      className={`border-b ${landed ? "flash-card-hot" : ""}`}
                      // 화면 밖 카드는 배치·그림을 건너뛴다 — 카드가 많아도 스크롤이 가볍다
                      style={{
                        borderColor: TERM_ROW,
                        contentVisibility: "auto",
                        containIntrinsicSize: "132px",
                        animationDelay: landedElapsed != null ? `-${landedElapsed}ms` : undefined,
                      }}
                    >
                      <div className="group flex items-stretch">
                      <button
                        type="button"
                        onClick={() => onSelect(it.id)}
                        aria-current={on}
                        data-flash-card
                        className={`flex min-w-0 flex-1 gap-2.5 py-2 pl-3.5 pr-1.5 text-left transition-colors ${
                          landed ? "flash-card-pop" : delay != null ? "flash-card-arrive" : ""
                        } ${on ? "bg-[#1e293b]" : "hover:bg-[#1e293b]"}`}
                        style={{
                          boxShadow: on ? `inset 2px 0 0 ${TERM_AMBER_SOLID}` : fresh ? `inset 2px 0 0 ${TERM_ALERT}` : undefined,
                          animationDelay:
                            landedElapsed != null
                              ? `-${Math.min(landedElapsed, 420)}ms`
                              : delay != null
                                ? `${delay}ms`
                                : undefined,
                        }}
                      >
                      {thumbOk ? (
                        <span className="relative shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={card.url}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() => markBroken(card.url)}
                            title={
                              card.kind === "article"
                                ? en
                                  ? `Article image · ${card.outlet ?? "publisher"} · not verified as on-site`
                                  : `기사 참고 사진 · ${card.outlet ?? "발행처"} · 현장 직접 확인 아님`
                                : undefined
                            }
                            className="h-16 w-[5.5rem] object-cover"
                            style={{ background: "#0f172a" }}
                          />
                          {card.kind === "article" ? (
                            <span
                              className="absolute bottom-0 left-0 px-1 font-mono text-micro leading-[1.4]"
                              style={{ background: "rgba(2,4,10,0.9)", color: TERM_MUTED }}
                            >
                              {en ? "article" : "기사"}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <FlashCardSignalHeader
                          en={en}
                          lang={lang}
                          traderTrigger={traderTriggerById.get(it.id) ?? null}
                          greyzone={greySignal}
                          capex={Boolean(capexById.get(it.id))}
                          energy={referenceById.get(it.id)?.energy ?? false}
                          symbols={referenceById.get(it.id)?.symbols ?? []}
                          changes={tickerChanges}
                          className="mb-1"
                        />
                        <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro leading-none">
                          <span className="shrink-0 tabular-nums text-cv-termMuted">{utcStamp(it.at)}</span>
                          {(() => {
                            const v = verdictById.get(it.id) ?? "nodata";
                            const chip = VERDICT_CHIP[v];
                            return (
                              <span
                                className="shrink-0 border px-1.5 py-[2px] font-sans text-meta font-bold leading-none"
                                style={{
                                  borderColor: chip.fill,
                                  borderStyle: chip.dashed ? "dashed" : "solid",
                                  color: chip.ink,
                                  background: chip.fill,
                                }}
                                title={flashVerdictHint(v, en ? "en" : "ko")}
                                data-flash-verdict={v}
                              >
                                {flashVerdictLabel(v, en ? "en" : "ko")}
                              </span>
                            );
                          })()}
                          <span className="shrink-0" style={{ color: CAT_LABEL[c].ink }}>
                            {en ? CAT_LABEL[c].en : CAT_LABEL[c].ko}
                          </span>
                          {brief ? (
                            <span
                              className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.35]"
                              style={{ borderColor: "rgba(56,189,248,0.55)", color: "#38bdf8", background: "rgba(56,189,248,0.10)" }}
                              title={
                                en
                                  ? `${intelOrgName(brief.org, "en")} — verified as this organization's own publication`
                                  : `${intelOrgName(brief.org, "ko")} — 이 기관이 직접 낸 자료로 확인`
                              }
                              data-intel-brief-badge
                            >
                              {intelBriefKindLabel(brief.org.kind, en ? "en" : "ko")}
                            </span>
                          ) : null}
                          {fresh ? (
                            landedIds.has(it.id) ? (
                              <span
                                className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.35]"
                                style={{ borderColor: "rgba(239,68,68,0.6)", color: "#ef4444", background: "rgba(239,68,68,0.10)" }}
                                data-flash-new-badge
                              >
                                NEW
                              </span>
                            ) : (
                              <span className="shrink-0 font-mono text-micro font-bold" style={{ color: TERM_ALERT }}>
                                NEW
                              </span>
                            )
                          ) : null}
                          {flip ? (
                            <span
                              className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.35]"
                              style={{ borderColor: "rgba(245,158,11,0.5)", color: "#f59e0b", background: "rgba(245,158,11,0.14)" }}
                              title={
                                en
                                  ? `Verdict flipped: ${flashVerdictLabel(flip.from, "en")} → ${flashVerdictLabel(flip.to, "en")}. New documents or cross-coverage changed it.`
                                  : `판정 변경: ${flashVerdictLabel(flip.from, "ko")} → ${flashVerdictLabel(flip.to, "ko")}. 새 공식 문서·교차 보도로 달라졌습니다.`
                              }
                              data-verdict-flip
                            >
                              <span aria-hidden>↕ </span>
                              {en ? "Flipped" : "판정 변경"}
                            </span>
                          ) : null}
                          <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: TERM_AMBER_SOLID }}>
                            {ago(it.at, now, en)}
                          </span>
                        </span>
                        {/* 제목 — 터미널의 은백색 본문. 목록을 훑을 때 가장 먼저 읽히는 한 줄 */}
                        <span className="mt-1 block font-sans text-body font-bold leading-[1.35] tracking-[-0.01em] text-cv-termText">
                          <span className="line-clamp-2">{tr(it.title)}</span>
                        </span>
                        {/* 요약 — 슬레이트에 가까운 은회색. 기본은 접고 「요약 보기」로 펼친다(2~3줄 콤팩트 뷰) */}
                        {summary && expandedCards.has(it.id) ? (
                          <span className="mt-1 block font-sans text-caption font-medium leading-[1.5]" style={{ color: TERM_BODY }}>
                            <span className="line-clamp-3">{summary}</span>
                          </span>
                        ) : null}
                        {/* 출처 — Figma 「새 소식」 행의 셋째 줄, muted */}
                        <span className="mt-1 block truncate font-mono text-micro leading-none text-cv-termMuted">
                          {it.sourceLabel ?? (en ? "Source unknown" : "출처 미확인")}
                        </span>
                        {it.baseline ? (
                          <span className="mt-1 block">
                            <BaselineChip baseline={it.baseline} lang={lang} />
                          </span>
                        ) : null}
                        {/* 교차검증 결론 딱지 — 열기 전에 1~2개만, 근거는 사건 파일 안에 있다 */}
                        {intel || crossBadges.length > 0 || marketLink ? (
                          <span className="mt-1 flex flex-wrap items-baseline gap-1" data-flash-intel-row>
                            {marketLink ? <PolymarketNewsBadge lang={lang} link={marketLink} /> : null}
                            {intel ? <IntelEscalationBadge assessment={intel} en={en} tone="terminal" /> : null}
                            {crossBadges.length > 0 ? (
                              <span className="flex flex-wrap items-baseline gap-1" data-flash-cross-badges>
                                {crossBadges.map((badge) => (
                                  <span
                                    key={badge.id}
                                    className="border px-1 font-mono text-micro font-semibold leading-[1.45]"
                                    style={{
                                      borderColor: badge.tone === "alert" ? "rgba(239,68,68,0.6)" : "rgba(52,211,153,0.55)",
                                      color: badge.tone === "alert" ? "#ef4444" : "#34d399",
                                      background: badge.tone === "alert" ? "rgba(239,68,68,0.10)" : "rgba(52,211,153,0.10)",
                                    }}
                                    title={badge.title[en ? "en" : "ko"]}
                                    data-flash-cross-badge={badge.id}
                                  >
                                    {badge.label[en ? "en" : "ko"]}
                                  </span>
                                ))}
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                        {/* 좌표 — 카드 안의 한 줄이다. 따로 누르는 단추가 아니라 카드를 누르면 지구본이 먼저 이 자리로 날아가고
                            잠시 뒤 사건 파일이 열린다. 출처가 직접 준 위치가 아니라 제목 지명에서 붙인 RSS 좌표는 「추정」을 붙인다.
                            표기는 사건 파일 머리말과 같다(소수 둘째 자리, N/S·E/W). */}
                        {hasStackLocation(it) ? (
                          <span
                            className="mt-1 block font-mono text-micro tabular-nums leading-none"
                            style={{ color: TERM_MUTED }}
                            title={
                              hasSourceLocation(it)
                                ? en ? "Fly here, then open the report" : "이 위치로 날아간 뒤 사건 파일 열기"
                                : en ? "Fly to the place named in the title (estimated), then open the report" : "제목 지명에서 붙인 추정 위치로 날아간 뒤 사건 파일 열기"
                            }
                            data-flash-coords
                          >
                            <span aria-hidden>⌖ </span>
                            {coordLabel(it.lat, it.lng)}
                            {hasSourceLocation(it) ? "" : en ? " · est." : " · 추정"}
                          </span>
                        ) : null}
                      </span>
                      </button>
                      {original ? (
                        <div className="flex items-start pr-1.5 pt-2.5">
                          <a
                            href={original}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={en ? "Open the original in a new tab" : "원문을 새 탭으로 열기"}
                            title={en ? "Original source" : "원문"}
                            className="flex h-5 items-center justify-center whitespace-nowrap border px-1.5 font-mono text-micro font-semibold uppercase leading-none tracking-[0.06em] transition-colors hover:border-cv-amber/60 hover:text-cv-amberText"
                            style={{ borderColor: TERM_LINE, color: TERM_MUTED }}
                          >
                            <span>{en ? "SOURCE" : "원문"}&nbsp;↗</span>
                          </a>
                        </div>
                      ) : null}
                      </div>
                      {greySignal && greyTone ? (
                        <div
                          className="flex flex-wrap items-center gap-1 pb-2 pl-3.5 pr-1.5"
                          data-flash-greyzone-row={greySignal.kind}
                          data-flash-greyzone-phase={greySignal.phase}
                          data-flash-greyzone-rule={greySignal.matchedRule}
                        >
                          <span
                            className="border px-1 font-mono text-micro font-bold leading-[1.35]"
                            style={{
                              borderColor: greyTone.border,
                              color: greySignal.phase === "triggered" ? "#02040a" : greyTone.color,
                              background: greySignal.phase === "triggered" ? "#ef4444" : greyTone.bg,
                            }}
                            data-flash-greyzone-chip={greySignal.kind}
                          >
                            {en ? ALLIANCE_GREYZONE_CHIP[greySignal.kind].en : ALLIANCE_GREYZONE_CHIP[greySignal.kind].ko}
                          </span>
                          <span
                            className="border px-1 font-mono text-micro font-semibold leading-[1.35]"
                            style={{ borderColor: TERM_LINE, color: TERM_BODY, background: TERM_PANEL }}
                            data-flash-greyzone-phase-chip={greySignal.phase}
                          >
                            {en ? ALLIANCE_GREYZONE_PHASE_LABEL[greySignal.phase].en : ALLIANCE_GREYZONE_PHASE_LABEL[greySignal.phase].ko}
                          </span>
                          <span className="font-mono text-micro leading-none" style={{ color: TERM_MUTED }}>
                            {en ? ALLIANCE_GREYZONE_THEATER_LABEL[greySignal.theater].en : ALLIANCE_GREYZONE_THEATER_LABEL[greySignal.theater].ko}
                          </span>
                          {greySignal.relatedSymbols.map((symbol) => (
                            <span
                              key={symbol}
                              className="border px-1 font-mono text-micro font-semibold leading-[1.35]"
                              style={{
                                borderColor: "rgba(245,158,11,0.5)",
                                color: "#f59e0b",
                                background: "rgba(245,158,11,0.10)",
                              }}
                              data-flash-greyzone-symbol={symbol}
                            >
                              {symbol}
                            </span>
                          ))}
                          <span className="text-micro leading-snug" style={{ color: TERM_MUTED }}>
                            {en ? ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.en : ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.ko}
                          </span>
                          {greySignal.sourceUrl ? (
                            <a
                              href={greySignal.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="border px-1 font-mono text-micro leading-[1.35] transition-colors hover:border-cv-amber/60 hover:text-cv-amberText"
                              style={{ borderColor: TERM_LINE, color: TERM_MUTED }}
                              data-flash-greyzone-source
                            >
                              {en ? "Original ↗" : "원문 ↗"}
                            </a>
                          ) : null}
                          {marketLink ? (
                            <a
                              href={marketLink.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="max-w-full truncate border px-1 font-mono text-micro leading-[1.35]"
                              style={{
                                borderColor: "rgba(245,158,11,0.5)",
                                color: "#f59e0b",
                                background: "rgba(245,158,11,0.08)",
                              }}
                              title={marketLink.question}
                              data-flash-greyzone-market="polymarket"
                            >
                              Polymarket · {marketLink.question} ↗
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                      {marketLink && onOpenMarket ? (
                        <div className="flex flex-wrap items-center gap-1 pb-2 pl-3 pr-1.5" data-flash-market-link>
                          <PolymarketNewsLinkRow lang={lang} link={marketLink} onOpen={onOpenMarket} />
                        </div>
                      ) : null}
                      {capexById.get(it.id) ? (
                        <div className="pb-2 pl-3.5 pr-1.5" data-flash-capex-row>
                          <CapexContextRow
                            lang={lang}
                            context={capexById.get(it.id)!}
                            tickers={capexTickers}
                            tone="terminal"
                            maxTickers={6}
                            onTicker={(symbol) =>
                              focusBreakingMarket({ symbol, at: it.at, title: it.title })
                            }
                            onFocus={(focus) => goToCapexFocus(it, focus.lat, focus.lng)}
                          />
                        </div>
                      ) : null}
                      {summary ? (
                        <div className="px-3.5 pb-1.5">
                          <button
                            type="button"
                            onClick={() => toggleCardSummary(it.id)}
                            aria-expanded={expandedCards.has(it.id)}
                            className="font-mono text-micro font-semibold leading-none text-cv-termMuted transition-colors hover:text-cv-amberText"
                            data-flash-card-expand
                          >
                            {expandedCards.has(it.id)
                              ? en ? "Collapse ▴" : "접기 ▴"
                              : en ? "Summary ▾" : "요약 보기 ▾"}
                          </button>
                        </div>
                      ) : null}
                      {leaderHits.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1 pb-2 pl-3 pr-1.5" data-flash-leaders>
                          <span className="font-mono text-micro leading-none" style={{ color: TERM_MUTED }}>
                            {en ? "KEY FIGURE" : "핵심 인물"}
                          </span>
                          {leaderHits.map((hit) => (
                            <Link
                              key={hit.leader.id}
                              href={leaderPanelHref(hit.leader.id)}
                              // 같은 탭으로 가면 지구본이 닫히고 새로고침처럼 보인다 — 새 탭에서 연다
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`${en ? hit.leader.titleEn : hit.leader.titleKo} · ${en ? "opens in a new tab" : "새 탭에서 열기"}`}
                              className="border px-1 font-sans text-micro font-bold leading-[1.4] transition-colors hover:border-cv-amber/55 hover:text-cv-amberText"
                              style={{ borderColor: TERM_LINE, color: TERM_TEXT, background: TERM_PANEL }}
                            >
                              {en ? hit.leader.nameEn : hit.leader.nameKo}
                            </Link>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
            );
          })}
          {/*
            카테고리별 1차 원문(PRIMARY RECORD) + 교차검증된 속보·보도 + 연관 심볼.
            위기 모드에서는 목록 아래에, 평시에는 최상단 평시 레이더 안에 이미 붙어 있다.
          */}
          {tab === "flash" && !crinkTag && !isDocCategory && hasUrgentBoard ? (
            <div className="border-t border-cv-termLine" data-flash-inbox-primary-feed>
              <p className="px-3 pt-2 font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-amberText">
                {en ? "Primary records · verified reports · reference symbols" : "1차 원문 · 검증 보도 · 연관 심볼"}
              </p>
              <PrimaryRecordFeed
                en={en}
                lang={lang}
                items={sorted}
                newsPool={newsPool}
                category={axisCategory}
                limit={5}
                embedded
              />
            </div>
          ) : null}
          {/* 남은 카드는 프레임을 넘겨 이어 그린다 — 지금 몇 장 남았는지만 알린다 */}
          {tab === "market" && !crinkTag && visibleList.shown < visibleList.total ? (
            <p className="px-3 py-2 text-center font-mono text-micro leading-snug" style={{ color: TERM_MUTED }} data-desk-more>
              {en
                ? `${visibleList.total - visibleList.shown} more coming in`
                : `${visibleList.total - visibleList.shown}건 더 불러오는 중`}
            </p>
          ) : null}
        </div>

        {/*
          메일 신청 — 구경만 하고 나가도 매일 아침 한 통 받아 볼 수 있게 맨 아래에 얇게 건다.
          목록 위에 두면 첫 화면의 절반을 차지해서 아래로 내렸다.
        */}
        {onOpenBriefingSignup ? (
          <button
            type="button"
            onClick={onOpenBriefingSignup}
            className="flex w-full shrink-0 items-center justify-between gap-2 border-t border-cv-termLine bg-cv-termPanel px-3 py-2 text-left transition-colors hover:bg-cv-termLine/40"
            title={
              en
                ? "One briefing at 7 a.m. KST. In-depth reports can be added to the same request."
                : "아침 7시(한국시간)에 한 통. 심층 보고서도 같은 신청에서 고를 수 있습니다."
            }
            aria-haspopup="dialog"
            data-desk-briefing-signup
          >
            <span className="font-mono text-caption font-bold uppercase leading-tight tracking-[0.06em] text-cv-termText">
              {en ? "Get the 07:00 briefing" : "매일 07:00 브리핑 받기"}
            </span>
            <span className="shrink-0 font-mono text-micro leading-none text-cv-amberText">
              <span aria-hidden>→</span>
            </span>
          </button>
        ) : null}
      </aside>

      {/*
        신규 공식 문서 — 목록 카드를 누르면 좁은 사이드 창이 아니라 화면을 덮는 양피지 창에서 읽는다.
        맨 위 세 칸(문서 내용·핵심 요약·향후 파장)이 먼저 열리고, 그 아래에 원문과 묶인 자료가 이어진다.
      */}
      {openDoc ? (
        <DeskFullscreenSheet
          open
          onClose={() => setDocId(null)}
          eyebrow={en ? "New official document" : "신규 공식 문서"}
          title={openDoc.title}
          meta={[
            en ? issuerNameEn(openDoc.issuerId) : issuerNameKo(openDoc.issuerId),
            briefKindLabel(openDoc.kind, en),
            openDoc.publishedAt ? openDoc.publishedAt.slice(0, 10) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          en={en}
          testId="doc"
        >
          <div className="space-y-4">
            <div className="mx-auto w-full max-w-[60rem]">
              <DocOriginalReader key={openDoc.id} doc={openDoc} en={en} newsPool={newsPool} />
            </div>
          </div>
        </DeskFullscreenSheet>
      ) : null}

      {/*
        외교·협상 가닥 — 어느 성명이 어떤 자리에서 나온 것인지 큰 화면에서 시간순으로 본다.
        맨 위 세 칸은 가장 최근 성명을 본문으로 하고, 가닥에 묶인 다른 성명을 맥락으로 붙인다.
      */}
      {openThread ? (
        <DeskFullscreenSheet
          open
          onClose={() => setThreadId(null)}
          eyebrow={en ? "Diplomacy thread" : "외교·협상"}
          title={threadTitle(openThread, en)}
          meta={`${openThread.firstAt} ~ ${openThread.lastAt} · ${
            en ? `${openThread.docs.length} statements` : `성명·발표 ${openThread.docs.length}건`
          }`}
          en={en}
          testId="thread"
        >
          <div className="mx-auto w-full max-w-[60rem] space-y-4">
            {threadLeadDoc ? <DocOriginalBlock doc={threadLeadDoc} en={en} /> : null}
            <OurReadingSection en={en}>
              {threadBriefInput && threadLeadHasText ? (
                <OfficialDocBriefPanel input={threadBriefInput} en={en} />
              ) : (
                <p className="text-micro leading-snug" style={{ color: "#5B4F3D" }}>
                  {en
                    ? "No statement text was collected for this thread, so no reading was written."
                    : "이 가닥에서 수집된 성명 본문이 없어 우리 정리를 만들지 않았습니다."}
                </p>
              )}
            </OurReadingSection>
            <DiplomacyThreadView thread={openThread} en={en} onBack={() => setThreadId(null)} embedded />
          </div>
        </DeskFullscreenSheet>
      ) : null}

      {/* 국방부 탭 행에서 연 A4 원문 창 — 국방부 탭 전체 레코드를 넘겨 이전/다음으로 넘겨 본다.
          닫으면(국방부 문서) 공문 배지가 국방부 탭으로 날아가 반짝이는 모션이 이어진다. */}
      {defenseA4 ? (
        <OfficialRecordA4Modal
          en={en}
          records={defenseA4.records}
          initialIndex={defenseA4.initialIndex}
          onClose={() => setDefenseA4(null)}
        />
      ) : null}

      {/* 브리핑 — 사건을 누르면 화면을 가득 채우는 양피지 사건 파일.
          데스크 창(panel 600)과 달리 화면을 막는 모달이므로 게이트(800) 위 alert(900)에 둔다 —
          속보 데스크가 게이트 아래로 내려가도 사건 파일과 문서 창은 그대로 화면을 덮는다. */}
      {item && sideWidthPx != null ? (
        <DossierSideFrame
          rootRef={briefingRef}
          widthPx={sideWidthPx}
          en={en}
          shell={
            <DossierSideShell
              en={en}
              title={en ? (item.titleEn ?? item.title) : tr(item.title)}
              meta={[item.sourceLabel ?? null, `${utcStamp(item.at)} UTC`].filter(Boolean).join(" · ") || null}
              onClose={onBackToInbox}
            />
          }
        >
          {dossier}
        </DossierSideFrame>
      ) : item ? (
        <div
          ref={briefingRef}
          tabIndex={-1}
          className={`parchment-land pointer-events-auto fixed inset-0 flex items-stretch bg-[#0b0a08]/60 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] outline-none sm:p-3 ${zc("alert")}`}
          role="dialog"
          aria-modal="true"
          aria-label={en ? "Event briefing" : "사건 브리핑"}
          data-desk-briefing
        >
          <div className="mx-auto flex h-full min-h-0 w-full max-w-[96rem] flex-col overflow-hidden border border-cv-paperLine bg-cv-paper shadow-2xl">
            {dossier}
          </div>
        </div>
      ) : null}
    </>
  );
});

/** 탭에 보여 줄 것이 없을 때 한 줄 */
function DeskEmpty({ text }: { text: string }) {
  return (
    <p className="px-3 py-6 text-center text-micro leading-snug" style={{ color: TERM_MUTED }} data-desk-empty>
      {text}
    </p>
  );
}

/** 국방부 한 행 — UTC/상대 시각·발행기관 배지·공식 사진/영상 표시·제목(한/영). 누르면 A4 원문 창 */
function DefenseDeskRowItem({
  row,
  en,
  now,
  onOpen,
}: {
  row: DefenseDeskRow;
  en: boolean;
  now: number;
  onOpen: (row: DefenseDeskRow) => void;
}) {
  const at = row.at;
  return (
    <li className="border-b" style={{ borderColor: TERM_ROW }} data-defense-row={row.id}>
      <button
        type="button"
        onClick={() => onOpen(row)}
        title={en ? "Open the official document (A4)" : "공식 원문 창(A4) 열기"}
        className="flex w-full flex-col px-3.5 py-2 text-left transition-colors hover:bg-[#1e293b]"
      >
        <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro leading-none">
          <span className="shrink-0 tabular-nums text-cv-termMuted" data-defense-time>
            {at != null ? `${utcStamp(at)} UTC` : en ? "Time n/a" : "시각 미상"}
          </span>
          <span
            className="shrink-0 border px-1.5 py-[2px] font-sans text-meta font-bold leading-none"
            style={{ borderColor: "rgba(245,158,11,0.55)", color: "#f59e0b", background: "rgba(245,158,11,0.10)" }}
            data-defense-agency
          >
            {row.agencyLabel}
          </span>
          {row.hardFlash ? (
            <span
              className="shrink-0 border px-1 py-[2px] font-mono text-micro font-bold uppercase leading-none"
              style={{ borderColor: "rgba(239,68,68,0.65)", color: "#fca5a5", background: "rgba(239,68,68,0.14)" }}
              data-defense-hardflash
            >
              {en ? "HARD FLASH" : "하드급보"}
            </span>
          ) : null}
          {row.media ? (
            <span
              className="shrink-0 border px-1 py-[2px] font-mono text-micro font-bold leading-none"
              style={{ borderColor: TERM_LINE, color: TERM_BODY, background: TERM_PANEL }}
              data-defense-media={row.media}
            >
              {row.media === "video" ? (en ? "▶ VIDEO" : "▶ 영상") : en ? "▣ PHOTO" : "▣ 사진"}
            </span>
          ) : null}
          {at != null ? (
            <span className="ml-auto shrink-0 tabular-nums" style={{ color: TERM_AMBER_SOLID }} data-defense-ago>
              {ago(at, now, en)}
            </span>
          ) : null}
        </span>
        <span
          className="mt-1 block font-sans text-body font-bold leading-[1.35] tracking-[-0.01em] text-cv-termText"
          data-defense-title
        >
          <span className="line-clamp-2">{row.title}</span>
        </span>
      </button>
    </li>
  );
}

/** UKMTO 한 행 — 유형 배지·UKMTO 번호·UTC/상대 시각·제목(한/영)·선박·한국어 핵심 요약·접힌 영문 원문·좌표 */
function UkmtoDeskRowItem({
  row,
  en,
  now,
  openable,
  onOpen,
}: {
  row: UkmtoDeskRow;
  en: boolean;
  now: number;
  /** 공문 A4 핸들러가 있으면 좌표가 없어도 눌러서 공문을 연다 */
  openable: boolean;
  onOpen: (row: UkmtoDeskRow) => void;
}) {
  const tone = UKMTO_DESK_TONE[row.tone];
  const at = row.at;
  const clickable = row.coords != null || openable;
  return (
    <li className="border-b" style={{ borderColor: TERM_ROW }} data-ukmto-row={row.id} data-ukmto-tone={row.tone}>
      <div className="flex w-full flex-col px-3.5 py-2">
        <button
          type="button"
          onClick={() => onOpen(row)}
          disabled={!clickable}
          title={
            !clickable
              ? undefined
              : row.coords
                ? en
                  ? "Fly to this alert on the globe and open the UKMTO official alert"
                  : "지구본을 이 위치로 옮기고 UKMTO 공식 공문 열기"
                : en
                  ? "Open the UKMTO official alert"
                  : "UKMTO 공식 공문 열기"
          }
          className="flex w-full flex-col text-left transition-colors hover:text-cv-amberText disabled:cursor-default disabled:hover:text-inherit"
        >
          <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro leading-none">
            <span className="shrink-0 tabular-nums text-cv-termMuted" data-ukmto-time>
              {at != null ? `${utcStamp(at)} UTC` : en ? "Time n/a" : "시각 미상"}
            </span>
            <span
              className="shrink-0 border px-1.5 py-[2px] font-sans text-meta font-bold leading-none"
              style={{ borderColor: tone.border, color: tone.color, background: tone.bg }}
              data-ukmto-type-badge
            >
              {row.typeLabel}
            </span>
            {row.incidentNo ? (
              <span className="shrink-0 tabular-nums" style={{ color: TERM_MUTED }} data-ukmto-incident-no>
                UKMTO № {row.incidentNo}
              </span>
            ) : null}
            {at != null ? (
              <span className="ml-auto shrink-0 tabular-nums" style={{ color: TERM_AMBER_SOLID }} data-ukmto-ago>
                {ago(at, now, en)}
              </span>
            ) : null}
          </span>
          <span
            className="mt-1 block font-sans text-body font-bold leading-[1.35] tracking-[-0.01em] text-cv-termText"
            data-ukmto-title
          >
            <span className="line-clamp-2">{row.title}</span>
          </span>
          {row.vesselLabel ? (
            <span className="mt-0.5 block font-mono text-micro leading-snug text-cv-termMuted" data-ukmto-vessel>
              {row.vesselLabel}
            </span>
          ) : null}
        </button>
        {/*
          한국어 화면: UKMTO 원문(detail)의 상용 문구에서 확인되는 사실만 모은 1줄 요약을 먼저 보여 주고,
          영어 원문은 「영문 원문 보기」를 눌러 펼친다(번역 API 호출 없음). 영문 화면은 원문을 그대로 보인다.
        */}
        {row.detail ? (
          en ? (
            <span className="mt-1 block font-sans text-caption font-medium leading-[1.5]" style={{ color: TERM_BODY }} data-ukmto-detail>
              <span className="line-clamp-3">{row.detail}</span>
            </span>
          ) : (
            <div className="mt-1" data-ukmto-ko>
              {row.summaryKo ? (
                <p className="block font-sans text-caption font-semibold leading-[1.45] text-cv-termText" data-ukmto-summary>
                  {row.summaryKo}
                </p>
              ) : null}
              <details className="mt-1" data-ukmto-original>
                <summary className="cursor-pointer font-mono text-micro leading-none" style={{ color: TERM_MUTED }}>
                  {row.summaryKo ? "영문 원문 보기" : "영문 원문"}
                </summary>
                <p lang="en" className="mt-1 block font-sans text-caption font-medium leading-[1.5]" style={{ color: TERM_BODY }} data-ukmto-detail>
                  {row.detail}
                </p>
              </details>
            </div>
          )
        ) : null}
        <span className="mt-1 block font-mono text-micro leading-none" style={{ color: TERM_MUTED }}>
          {row.coords ? (
            <span className="tabular-nums" data-ukmto-coords>
              <span aria-hidden>⌖ </span>
              {coordLabel(row.coords.lat, row.coords.lng)}
              {row.coordRepaired ? (en ? " · coords repaired" : " · 좌표 보정") : ""}
            </span>
          ) : (
            <span data-ukmto-no-pin>{en ? "Location not plotted" : "지도 위치 없음"}</span>
          )}
        </span>
      </div>
    </li>
  );
}
