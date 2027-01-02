"use client";

import { LiveAgo } from "@/components/globe/LiveAgo";
import { detectAirspaceClosureReport } from "@/lib/airspaceClosure";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { itemMatchesCountry, toggleBadgeCountry, useSelectedBadgeCountry } from "@/lib/globeFx/countryBadges";
import { countryDisplayName } from "@/lib/countryCentroids";
import { countUnread, getFlashReadSet, markFlashRead, useFlashReadSet } from "@/lib/flashRead";
import { pushFlashShelf } from "@/lib/flashReadShelf";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { flashDeskKeyAction, nextCardIndex } from "@/lib/flashDeskKeys";
import { shouldIgnoreHudHideKey } from "@/lib/hudHide";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { hasSourceLocation, hasStackLocation, type StackItem } from "@/lib/incidentStack/build";
import { isDeskInboxEligible } from "@/lib/news/marketMacroNews";
import { coordLabel } from "@/lib/dossier/build";
import { flashMatchText } from "@/lib/news/matchText";
import { isMajorConfirmedStrike } from "@/lib/liveuamap/majorStrike";
import type { NewsStreamItem } from "@/lib/news/types";
import type { AisVessel, CountryFeature, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import { useTr } from "@/hooks/useTr";
import Link from "next/link";
import { leaderPanelHref, leadersInNewsText } from "@/lib/leadership/leaderIndex";
import type { FrontMap } from "@/lib/crossCheck/witnessFeeds";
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
import {
  DESK_ARRIVAL_TONE,
  createDeskArrivalQueue,
  createDeskArrivalTracker,
  deskArrivalTone,
  type DeskArrivalScheduler,
} from "@/lib/liveDesk/deskArrival";
import { useVerdictFlips } from "@/components/globe/hooks/useVerdictFlips";
import { useVerdictUpgradeBursts } from "@/components/globe/hooks/useVerdictUpgradeBursts";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import { flashVerdictHint, flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import { BaselineChip } from "@/components/globe/BaselineChip";
import { quickCrossAxisStates, quickCrossBadges, type CrossBadge } from "@/lib/dossierCrossVerify";
import { assessEscalation, type EscalationAssessment } from "@/lib/intel/escalationAssessment";
import { IntelEscalationBadge } from "@/components/globe/IntelEscalationBadge";
import { useIodaOutages } from "@/components/globe/hooks/useIodaOutages";
import { NewsFeedSkeleton } from "@/components/globe/NewsFeedSkeleton";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { intelBriefFor, intelBriefKindLabel, intelOrgName, type IntelBriefSignal } from "@/lib/intel/thinkTankSignal";
import { FlashCardSignalHeader } from "@/components/globe/FlashCardSignalHeader";
import { flashCardDetailClass } from "@/lib/liveDesk/cardDetail";
import { FlashStarButton } from "@/components/globe/FlashStarButton";
import {
  referenceIndicatorsForFlash,
  tickerChangeMap,
} from "@/lib/liveDesk/cardReferenceIndicators";
import { classifyTraderTrigger, type TraderTriggerClassification } from "@/lib/traderGeopoliticalTriggers";
import { preciseHits } from "@/lib/leadership/keyVoices";
import type { InboxStackBox } from "@/lib/rightRailLayout";
import { PolymarketNewsBadge, PolymarketNewsLinkRow } from "@/components/globe/polymarket/PolymarketLinkedNews";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import { pinMarketLinked } from "@/lib/liveDesk/pinMarketLinked";
import {
  DESK_INITIAL_ROWS,
  DESK_MAX_ROWS,
  DESK_ROW_STEP_MS,
  capDeskRows,
  initialDeskRows,
  nextDeskRows,
  revealRowsForIndex,
  sliceDeskRows,
} from "@/lib/liveDesk/progressiveRows";
import { classifyFlashItem, type FlashCategoryTab } from "@/lib/liveDesk/flashCategory";
import { classifyPrimaryAxis, type PrimaryAxis } from "@/lib/liveDesk/peacetimeOsintBrief";
import { SIGNAL_DESK_TITLE } from "@/lib/news/breakingFeed";
import {
  DESK_FEED_KINDS,
  DESK_FEED_KIND_LABEL,
  deskFeedKind,
  deskRegionLabel,
  type DeskFeedKind,
} from "@/lib/liveDesk/deskKind";
import {
  CAT_LABEL,
  DESK_CATEGORY_ORDER,
  DESK_SIGNAL_CATEGORY_LABEL,
  FLASH_LIST_CATEGORY_TABS,
  PINNED_MARKET_GROUP,
  PINNED_MARKET_LIMIT,
  deskCategory,
  type DeskGroupId,
  type DeskSignalCategory,
} from "@/lib/liveDesk/deskMeta";
import {
  ALLIANCE_GREYZONE_CHIP,
  ALLIANCE_GREYZONE_PHASE_LABEL,
  ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT,
  ALLIANCE_GREYZONE_THEATER_LABEL,
  detectAllianceGreyzoneSignal,
  type AllianceGreyzoneSignal,
} from "@/lib/allianceGreyzoneSignals";
import { FlashNoteReportModal } from "@/components/globe/FlashNoteReportModal";
import { FlashVideoChips } from "@/components/globe/FlashVideoChips";
import { OfficialVideoBadge, OfficialVideoCutIn } from "@/components/globe/OfficialVideoCutIn";
import { pickOfficialVideo } from "@/lib/officialVideo/matchOfficialVideo";
import type { OfficialVideo } from "@/lib/officialVideo/officialVideo";
import { useFlashVideoPool } from "@/hooks/useFlashVideoPool";
import { mapVideosToFlashes } from "@/lib/news/flashVideoMatch";

// 옛 import 경로 호환 — 분류·이름표는 lib/liveDesk/deskMeta로 옮겼다
export {
  CAT_LABEL,
  DESK_CATEGORY_ORDER,
  DESK_SIGNAL_CATEGORY_LABEL,
  DESK_SIGNAL_CATEGORY_TABS,
  FLASH_LIST_CATEGORY_TABS,
  PINNED_MARKET_GROUP,
  PINNED_MARKET_LIMIT,
  deskCategory,
  type DeskCategory,
  type DeskGroupId,
  type DeskSignalCategory,
} from "@/lib/liveDesk/deskMeta";

/** 목록의 한 묶음 — 시그널 갈래는 분류 묶음, 속보 갈래는 머리글 없는 한 줄기(`cat: null`)다 */
type DeskListGroup = {
  key: string;
  cat: DeskGroupId | null;
  items: StackItem[];
};

/** 판정 칩 색 — Figma 「오른쪽 패널 개선안」의 신호색만 쓴다.
 * 확인 #34d399 · 유력 #f59e0b · 단독 보도 #ef4444 · 자료 없음 #64748b. */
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

/**
 * 터미널 수신함 팔레트(2026-12-19, Figma 색 정리 시안) — 바탕 #02040a · 표면 #0f172a ·
 * 올린 표면 #1e293b · 1px 헤어라인 #334155 · 글자 #f1f5f9/#cbd5e1/#94a3b8/#64748b.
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
/** 읽은 카드가 아래로 떨어지는 시간(ms) — globals.css의 desk-card-fall 길이와 같게 둔다 */
const DESK_FALL_MS = 320;
const ARRIVE_STAGGER_MS = 70;
const ARRIVE_STAGGER_MAX = 6;

/** 새 카드 2단계 모션 타이머 — 브라우저 창 타이머를 그대로 쓴다 */
const ARRIVAL_SCHEDULER: DeskArrivalScheduler = {
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id),
};

/** Figma 오른쪽 패널의 시각 표기 — 「12-15 21:51」(UTC) */
function utcStamp(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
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
  /** 고른 사건 — 없으면 속보 목록만 보여 준다 */
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** 속보 창까지 닫는다 */
  onClose: () => void;
  /** 노트 보고서·사건 파일에서 목록으로 돌아간다(선택만 풀고 목록은 남긴다) */
  onBackToInbox: () => void;
  onGoToLocation: (item: StackItem) => void;
  /** RSS 뉴스 풀 — 속보에 사진이 없을 때 같은 사건 기사의 사진을 레퍼런스와 함께 붙인다 */
  newsPool?: readonly NewsStreamItem[];
  vessels?: readonly AisVessel[] | null;
  fires?: readonly FirmsFire[] | null;
  navarea?: readonly NavareaFeaturePoint[] | null;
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
  stackAboveDock?: boolean;
  onFlyToCoords?: (lat: number, lng: number) => void;
  stackBox?: InboxStackBox;
  /** 속보 id → 지금 목록에 올라온 예측 마켓. 붙은 속보는 맨 위로 올리고 딱지를 단다 */
  marketLinks?: ReadonlyMap<string, NewsMarketLink>;
  /** 딱지 아래 줄에서 그 마켓의 보고서를 연다 */
  onOpenMarket?: (marketId: string) => void;
  /** 속보 탭에서 처음 열리는 갈래 — 전체·속보 뉴스·피격·전술 전보. 기본은 전체 */
  initialFlashCategory?: FlashCategoryTab;
  /** 속보 카테고리 칩의 처음 값 — 전체·거시·국채·에너지·해운·통상·제재·안보·전보. 기본은 전체 */
  initialSignalCategory?: DeskSignalCategory;
  /** 처음 열리는 갈래 — 속보(기본) / 시그널 */
  initialFeedKind?: DeskFeedKind;
  /** 「하단에서 원문 보기」 — 하단 서랍 「원문」 탭을 연다. 없으면 버튼이 동작하지 않는다 */
  onOpenOriginal?: (item: StackItem) => void;
};

/**
 * 우측 「속보」 창 (2026-12-26 대개편).
 *
 * 우측에는 속보 카드 목록 하나만 남는다 — 예측시장 연동 묶음을 맨 위에, 다음에 분류별 묶음.
 * 카테고리 칩은 속보 갈래(전체·거시·국채·에너지·해운·통상·제재·안보·전보)만 두고,
 * 시그널 보드·UKMTO·국방부·군사동향·인물·보고서함·1차 원문은 하단 서랍 「시그널」·「자료·보고서」로
 * 내렸다(2026-12-26 지시: "우측에 있는걸 하단부에 옮기고, 속보창만 우측에 남겨라").
 *
 * 카드를 누르면 양피지 「노트 보고서」(`FlashNoteReportModal`)가 먼저 열린다 —
 * 받아 둔 자료만 규칙으로 정리한 노트 + 관련 근거. 새 번역·AI 호출 없음.
 * 그 안의 「교차검증 사건 파일 전체 보기」로 기존 양피지 사건 파일(`ParchmentDossier`)로 전환한다.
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
  initialFlashCategory = "all",
  initialSignalCategory,
  initialFeedKind = "flash",
  onOpenOriginal,
}: Props) {
  const en = lang === "en";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  /** 속보 카테고리 — 전체 / 거시·국채 / 에너지·해운 / 통상·제재 / 안보·전보 (UKMTO·국방부·군사동향은 하단 시그널 서랍) */
  const [signalCategory, setSignalCategory] = useState<DeskSignalCategory>(() => {
    const seed = initialSignalCategory ?? (initialFlashCategory === "field" ? "security" : "all");
    return FLASH_LIST_CATEGORY_TABS.includes(seed) ? seed : "all";
  });
  /** 우측 창 갈래 — 속보(뉴스 피드) / 시그널(현장 신호). 갈래마다 최신 100건씩 따로 센다 */
  const [feedKind, setFeedKind] = useState<DeskFeedKind>(initialFeedKind);
  /** 지구본 나라 배지에서 고른 나라 — 속보 갈래만 이 나라 이름이 든 카드로 거른다 */
  const badgeCountry = useSelectedBadgeCountry();
  useEffect(() => {
    if (badgeCountry) setFeedKind("flash");
  }, [badgeCountry]);
  /** 이미 받아 둔 공식 문서(`/api/official-docs`) — 노트 보고서의 1차 발표 근거로만 쓴다(추가 폴링 없음) */
  const officialDocs = usePolledOfficialDocs();

  const physical = useFlashPhysical(items);
  const verdictById = useMemo(() => {
    const out = new Map<string, FlashVerdict>();
    for (const it of items) out.set(it.id, flashVerdictFor(it, newsPool, undefined, physical).info.verdict);
    return out;
  }, [items, newsPool, physical]);

  // 카테고리별로 묶고, 각 묶음 안은 확인→유력→단독→자료 없음 순
  const { sorted, groups } = useMemo(() => {
    const byTime = items.filter((it) => isDeskInboxEligible(it)).sort((a, b) => b.at - a.at);
    const { pinned, rest } = pinMarketLinked(
      byTime,
      (id) => marketLinks?.has(id) ?? false,
      PINNED_MARKET_LIMIT,
    );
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

  const goToCapexFocus = (it: StackItem, lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (onFlyToCoords) onFlyToCoords(lat, lng);
    else onGoToLocation({ ...it, lat, lng });
  };

  /** 아이템 → 속보 카테고리(거시·국채 / 에너지·해운 / 통상·제재 / 안보·전보) */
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

  const kindById = useMemo(() => {
    const out = new Map<string, DeskFeedKind>();
    for (const it of sorted) out.set(it.id, deskFeedKind(it, shipIds.has(it.id)));
    return out;
  }, [sorted, shipIds]);

  const kindCounts = useMemo(() => {
    const out: Record<DeskFeedKind, number> = { flash: 0, signal: 0 };
    for (const k of kindById.values()) out[k] += 1;
    return out;
  }, [kindById]);

  /** 안 보는 탭에 새로 올라온 소식이 있으면 탭에 점을 단다(30분 안에 온 것) — 칩은 보는 탭의 새 속보만 날아온다 */
  const freshByKind = useMemo(() => {
    const out: Record<DeskFeedKind, number> = { flash: 0, signal: 0 };
    for (const it of sorted) {
      if (now - it.at > NEW_WINDOW_MS) continue;
      const k = kindById.get(it.id);
      if (k) out[k] += 1;
    }
    return out;
  }, [sorted, kindById, now]);

  /** 카테고리 칩 숫자는 속보 갈래만 센다 — 시그널은 이 칩(거시·에너지·통상·안보)으로 나누지 않는다 */
  const categoryCounts = useMemo(() => {
    const out: Record<string, number> = { all: 0, macro: 0, energy: 0, trade: 0, security: 0 };
    for (const it of sorted) {
      if (kindById.get(it.id) !== "flash") continue;
      const cat = signalCategoryById.get(it.id) ?? "macro";
      out.all += 1;
      out[cat] = (out[cat] ?? 0) + 1;
    }
    return out;
  }, [sorted, signalCategoryById, kindById]);

  const readIds = useFlashReadSet();
  /** 방금 읽어 아래로 떨어지는 중인 카드 — 모션이 끝나면 목록에서 빠지고 하단 서랍 「속보」 탭에 쌓인다 */
  const [falling, setFalling] = useState<ReadonlySet<string>>(() => new Set());
  const fallTimersRef = useRef<Map<string, number>>(new Map());
  /** 우측 목록에서 치울 카드 — 읽은 카드에서 지금 떨어지는 중인 것만 뺀다 */
  const shelvedIds = useMemo<ReadonlySet<string>>(() => {
    if (falling.size === 0) return readIds;
    const out = new Set<string>();
    for (const id of readIds) if (!falling.has(id)) out.add(id);
    return out;
  }, [readIds, falling]);

  /** 갈래(속보/시그널)와 카테고리 칩에 맞춘 묶음 — 예측시장 연동 묶음 맨 위 + 분류 갈래 */
  const listGroups: DeskListGroup[] = useMemo(() => {
    const match = (it: StackItem) => {
      if (kindById.get(it.id) !== feedKind) return false;
      if (shelvedIds.has(it.id)) return false;
      if (feedKind === "signal") return true;
      if (badgeCountry && !itemMatchesCountry({ title: it.title, titleEn: it.titleEn }, badgeCountry)) return false;
      return signalCategory === "all" || (signalCategoryById.get(it.id) ?? "macro") === signalCategory;
    };
    // 속보 갈래는 분류·판정으로 갈라 세우지 않고 들어온 순서 그대로 한 줄기로 쌓는다(2027-01-02, 필성 지시)
    if (feedKind === "flash") {
      // 예측시장 연동 묶음은 맨 위에 그대로 두고(적은 수), 나머지를 한 줄기로 쌓는다
      const pinnedGroup = groups
        .filter((g) => g.cat === PINNED_MARKET_GROUP)
        .map((g) => ({ key: String(g.cat), cat: g.cat, items: g.items.filter(match) }))
        .filter((g) => g.items.length > 0);
      const stream = groups
        .filter((g) => g.cat !== PINNED_MARKET_GROUP)
        .flatMap((g) => g.items)
        .filter(match)
        .sort((a, b) => b.at - a.at);
      return [...pinnedGroup, ...(stream.length > 0 ? [{ key: "stream", cat: null, items: stream }] : [])];
    }
    return groups
      .map((g) => ({ key: String(g.cat), cat: g.cat, items: g.items.filter(match) }))
      .filter((g) => g.items.length > 0);
  }, [groups, feedKind, signalCategory, signalCategoryById, kindById, shelvedIds, badgeCountry]);
  /** 지금 갈래에서 그릴 카드를 화면 순서대로 편 목록 — 번역 범위와 장수 계산이 이 순서를 따른다 */
  const listItems = useMemo(() => listGroups.flatMap((g) => g.items), [listGroups]);
  const listCount = useMemo(() => listGroups.reduce((n, g) => n + g.items.length, 0), [listGroups]);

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
   * 필터에 걸러 목록에서 빠진 기사라도, 하단 시그널 서랍·시장·거시 목록에서 사용자가 직접 열었으면
   * 노트 보고서와 사건 파일을 연다.
   */
  const pickedOutside = eligibleIdx < 0 && selectedId != null ? items.find((i) => i.id === selectedId) : undefined;
  const navList = useMemo(
    () => (pickedOutside ? [pickedOutside, ...sorted] : sorted),
    [pickedOutside, sorted],
  );
  const idx = selectedId == null ? -1 : pickedOutside ? 0 : eligibleIdx;
  const item = idx >= 0 ? navList[idx] : undefined;
  const iodaOutages = useIodaOutages();

  const crossBadgesById = useMemo(() => {
    const out = new Map<string, CrossBadge[]>();
    const outages = iodaOutages;
    for (const it of sorted) {
      const rows = quickCrossBadges({ item: it, fires, outages, countries, lang: en ? "en" : "ko" });
      if (rows.length > 0) out.set(it.id, rows.slice(0, 2));
    }
    return out;
  }, [sorted, fires, iodaOutages, countries, en]);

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
    for (const it of sorted) out[verdictById.get(it.id) ?? "nodata"] += 1;
    return out;
  }, [sorted, verdictById]);

  const flips = useVerdictFlips(
    useMemo(
      () => sorted.map((it) => ({ id: it.id, verdict: verdictById.get(it.id) ?? "nodata" })),
      [sorted, verdictById],
    ),
  );
  useVerdictUpgradeBursts(flips, sorted, true);

  const relatedById = useMemo(() => {
    const out = new Map<string, RelatedPhoto>();
    if (newsPool.length === 0) return out;
    for (const it of sorted) {
      if (photosOf(it).length > 0) continue;
      const found = findRelatedPhoto({ text: flashMatchText(it), at: it.at }, newsPool);
      if (found) out.set(it.id, found);
    }
    return out;
  }, [sorted, newsPool]);

  const [brokenThumbs, setBrokenThumbs] = useState<ReadonlySet<string>>(() => new Set());
  const markBroken = (src: string) =>
    setBrokenThumbs((cur) => {
      const next = new Set(cur);
      next.add(src);
      return next;
    });

  const leadersById = useMemo(() => {
    const out = new Map<string, ReturnType<typeof leadersInNewsText>>();
    for (const it of sorted) {
      const text = `${it.title} ${it.sourceLabel ?? ""}`;
      const hits = preciseHits(text, leadersInNewsText(text));
      if (hits.length > 0) out.set(it.id, hits);
    }
    return out;
  }, [sorted]);

  const photoFor = (it: StackItem): CardPhoto | null => {
    const own = photosOf(it)[0];
    if (own) return { url: own, kind: "own" };
    const direct = newsPool.find((n) => n.id === it.id);
    const directImage = direct ? articleImageOf(direct) : null;
    if (direct && directImage) return { url: directImage, kind: "article", outlet: direct.publisher || direct.source };
    const rel = relatedById.get(it.id);
    if (rel) return { url: rel.imageUrl, kind: "article", outlet: rel.outlet };
    return null;
  };

  /** 첫 목록이 그려질 때만 — 앞의 몇 장이 70ms씩 차례로 가볍게 내려앉는다(깜빡임 아님) */
  const [arriveDelay, setArriveDelay] = useState<ReadonlyMap<string, number>>(() => new Map());
  /** 새 카드 2단계 모션(짧은 깜빡임 → 적재) — id → 차례 지연(ms). 값이 있는 동안만 클래스가 붙는다 */
  const [arrivedDelay, setArrivedDelay] = useState<ReadonlyMap<string, number>>(() => new Map());
  const firstArriveTimerRef = useRef<number | null>(null);
  /** 갈래(속보/시그널)마다 따로 기억하는 기준선 — 첫 로드·탭 전환에는 모션을 붙이지 않는다 */
  const arrivalTrackerRef = useRef<ReturnType<typeof createDeskArrivalTracker> | null>(null);
  /** 모션 중인 카드 id와 타이머 — 모션 길이가 지나면 스스로 뗀다 */
  const arrivalQueueRef = useRef<ReturnType<typeof createDeskArrivalQueue> | null>(null);
  if (arrivalTrackerRef.current === null) arrivalTrackerRef.current = createDeskArrivalTracker();
  if (arrivalQueueRef.current === null) arrivalQueueRef.current = createDeskArrivalQueue(setArrivedDelay, ARRIVAL_SCHEDULER);

  /** 갈래별 전체 id — 최신순. 카테고리 칩으로 가려진 카드도 기준선에는 들어간다 */
  const kindIds = useMemo(() => {
    const out: Record<DeskFeedKind, string[]> = { flash: [], signal: [] };
    for (const it of [...sorted].sort((a, b) => b.at - a.at)) {
      const kind = kindById.get(it.id);
      if (kind) out[kind].push(it.id);
    }
    return out;
  }, [sorted, kindById]);
  /** 지금 화면에 그려지는 카드 id — 새 ID 가운데 이 카드에만 모션을 붙인다 */
  const listItemIds = useMemo(() => new Set(listItems.map((it) => it.id)), [listItems]);

  useEffect(() => {
    const tracker = arrivalTrackerRef.current;
    const queue = arrivalQueueRef.current;
    if (!tracker || !queue) return;
    const obs = tracker.observe(feedKind, kindIds[feedKind], { loading, visible: listItemIds });
    if (obs.switched) {
      // 탭 전환 — 보던 갈래의 모션은 거두고, 새 갈래의 목록은 기준선으로만 받는다
      queue.clear();
      return;
    }
    if (obs.seeded) {
      // 초기 로드 — 깜빡이지 않고 앞의 몇 장만 차례로 가볍게 내려앉는다
      const first = new Map<string, number>();
      listItems.slice(0, ARRIVE_STAGGER_MAX).forEach((it, i) => first.set(it.id, i * ARRIVE_STAGGER_MS));
      if (first.size > 0) {
        setArriveDelay(first);
        if (firstArriveTimerRef.current != null) window.clearTimeout(firstArriveTimerRef.current);
        firstArriveTimerRef.current = window.setTimeout(() => {
          firstArriveTimerRef.current = null;
          setArriveDelay(new Map());
        }, ARRIVE_STAGGER_MAX * ARRIVE_STAGGER_MS + 400);
      }
      return;
    }
    if (obs.fresh.length > 0) queue.start(obs.fresh, obs.delays);
  }, [feedKind, kindIds, loading, listItems, listItemIds]);

  useEffect(
    () => () => {
      arrivalQueueRef.current?.dispose();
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
  /** 카드 클릭 뒤 열리는 창 — 기본은 노트 보고서, 「전체 사건 파일 보기」를 누르면 양피지 사건 파일 */
  const [reportMode, setReportMode] = useState<"note" | "dossier">("note");
  useEffect(() => {
    setReportMode("note");
  }, [item?.id]);
  const [expandedCards, setExpandedCards] = useState<ReadonlySet<string>>(() => new Set());
  const toggleCardSummary = (id: string) =>
    setExpandedCards((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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
        ? findRelatedPhoto({ text: flashMatchText(item), at: item.at }, newsPool)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item?.id, own.length, newsPool],
  );

  /** 첫 화면에 그릴 장수 — 앞쪽 몇 장만 먼저 그리고 나머지는 프레임을 넘겨 이어 그린다 */
  const [visibleRows, setVisibleRows] = useState(DESK_INITIAL_ROWS);
  /** 화면에 펼치는 장수 상한 — 최신 100장까지(2026-12-26 지시). 번역 범위도 이 상한을 넘지 않는다 */
  const totalRows = capDeskRows(listCount);
  const unreadCount = useMemo(() => countUnread(sorted.map((it) => it.id), readIds), [sorted, readIds]);
  const selectAndMarkRead = useCallback(
    (it: StackItem) => {
      const firstRead = !getFlashReadSet().has(it.id);
      if (firstRead && !prefersReducedMotion()) {
        setFalling((prev) => new Set(prev).add(it.id));
        const timers = fallTimersRef.current;
        const old = timers.get(it.id);
        if (old != null) window.clearTimeout(old);
        timers.set(
          it.id,
          window.setTimeout(() => {
            timers.delete(it.id);
            setFalling((prev) => {
              if (!prev.has(it.id)) return prev;
              const next = new Set(prev);
              next.delete(it.id);
              return next;
            });
          }, DESK_FALL_MS),
        );
      }
      markFlashRead(it.id);
      pushFlashShelf(it);
      onSelect(it.id);
    },
    [onSelect],
  );
  useEffect(
    () => () => {
      for (const t of fallTimersRef.current.values()) window.clearTimeout(t);
      fallTimersRef.current.clear();
    },
    [],
  );
  const deskRef = useRef<HTMLElement | null>(null);
  // j/k 카드 이동 · s 별표. 입력 중이거나 이 창이 가려져 있으면 듣지 않는다
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = flashDeskKeyAction(event);
      if (!action || shouldIgnoreHudHideKey(event.target)) return;
      const desk = deskRef.current;
      if (!desk || desk.getAttribute("aria-hidden") === "true") return;
      const cards = Array.from(desk.querySelectorAll<HTMLElement>("[data-flash-card]"));
      if (cards.length === 0) return;
      const active = document.activeElement as HTMLElement | null;
      const current = active ? cards.indexOf(active) : -1;
      if (action === "star") {
        const row = (current >= 0 ? cards[current] : null)?.closest("div.group");
        const star = row?.querySelector<HTMLElement>("[data-flash-star]");
        if (!star) return;
        event.preventDefault();
        star.click();
        return;
      }
      const next = nextCardIndex(action, current, cards.length);
      if (next < 0) return;
      event.preventDefault();
      cards[next]?.focus({ preventScroll: true });
      cards[next]?.scrollIntoView({ block: "nearest" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const rowBudget = Math.min(visibleRows, totalRows);
  const revealRows = idx >= 0 ? revealRowsForIndex(rowBudget, totalRows, idx) : rowBudget;

  const totalRowsRef = useRef(totalRows);
  totalRowsRef.current = totalRows;
  useEffect(() => {
    setVisibleRows(initialDeskRows(totalRowsRef.current));
  }, [signalCategory, feedKind]);

  useEffect(() => {
    if (revealRows >= totalRows) return;
    const id = window.setTimeout(() => {
      setVisibleRows((cur) => nextDeskRows(cur, totalRows));
    }, DESK_ROW_STEP_MS);
    return () => window.clearTimeout(id);
  }, [revealRows, totalRows]);

  const flashVideoPool = useFlashVideoPool(feedKind === "flash");
  const flashVideosById = useMemo(
    () =>
      mapVideosToFlashes(
        listItems.slice(0, revealRows).map((i) => ({ id: i.id, queryTitle: i.titleEn?.trim() || i.title, at: i.at })),
        flashVideoPool,
      ),
    [listItems, revealRows, flashVideoPool],
  );
  /**
   * 확인된 공식 공개(DVIDS) 영상 — 이란·에픽 퓨리 주제 글에만 결정론적으로 붙는다.
   * 네트워크·LLM 없음. 없으면 배지도 플레이어도 그리지 않는다.
   */
  const officialVideoById = useMemo(() => {
    const map = new Map<string, OfficialVideo>();
    for (const it of listItems.slice(0, revealRows)) {
      const v = pickOfficialVideo([it.title, it.titleEn, it.detail, it.detailEn]);
      if (v) map.set(it.id, v);
    }
    return map;
  }, [listItems, revealRows]);
  const itemOfficialVideo = useMemo(
    () => (item ? pickOfficialVideo([item.title, item.titleEn, item.detail, item.detailEn]) : null),
    [item],
  );

  const tr = useTr(
    [
      ...listItems.slice(0, revealRows).map((i) => i.title),
      ...listItems
        .slice(0, Math.min(revealRows, SUMMARY_TR_LIMIT))
        .filter((i) => !i.liveua?.bodyKo?.trim())
        .map((i) => summaryOf(i, en)),
      item?.liveua?.titleKo?.trim() || item?.liveua?.title || "",
    ],
    lang,
  );

  const briefingShown = Boolean(item) && !minimized && reportMode === "dossier";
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

  const briefingRef = useDialog<HTMLDivElement>({
    open: Boolean(item) && reportMode === "dossier",
    onClose: onBackToInbox,
    trapFocus: sideWidthPx == null,
  });

  /** 노트 보고서용 판정 번들 — 고른 사건이 있을 때만 계산한다 */
  const noteVerdict = useMemo(
    () => (item ? flashVerdictFor(item, newsPool, undefined, physical) : null),
    [item, newsPool, physical],
  );

  /** 사건 파일 — 「교차검증 사건 파일 전체 보기」로 전환했을 때만 만든다 */
  const dossier =
    item && reportMode === "dossier"
      ? (() => {
          const cat = deskCategory(item, shipIds.has(item.id));
          const photos = own.length > 0 ? own : related ? [related.imageUrl] : shipPhotos;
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
          const photoCredit = own.length === 0 && related ? related.outlet : null;
          const photoAt = own.length === 0 && related ? related.articleAt : null;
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
              officialVideos={itemOfficialVideo ? [itemOfficialVideo] : []}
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
      <button
        type="button"
        onClick={() => setMinimized(false)}
        data-floating-obstacle="live-flash-desk"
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

  /** 그릴 자리만 덜어 낸 묶음 — 머리글 숫자는 원래 묶음 장수를 그대로 적는다 */
  const visibleList = sliceDeskRows(
    listGroups.map((g) => ({ cat: g, items: g.items })),
    revealRows,
  );

  return (
    <>
      {/*
        우측 「속보」 창 — 지구본 오른쪽. 속보 카드 목록 하나만 둔다.
        층은 패널(panel 600) — 게이트(800)·전체화면 연출(700)보다 아래.
      */}
      <aside
        className={`flash-desk-enter pointer-events-auto fixed inset-x-0 bottom-0 top-12 flex flex-col overflow-hidden rounded-t-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_12px_36px_rgba(0,0,0,0.65)] sm:inset-x-auto sm:bottom-2 sm:right-3 sm:top-16 sm:rounded-[2px] ${
          stackAboveDock ? "" : narrow ? "sm:w-[20rem]" : "sm:w-[23rem]"
        } ${item ? "invisible" : ""} ${zc("panel")}`}
        style={stackAboveDock ? stackBox : undefined}
        aria-hidden={item ? true : undefined}
        aria-label={en ? SIGNAL_DESK_TITLE.en : SIGNAL_DESK_TITLE.ko}
        data-live-flash-desk
        data-floating-obstacle="live-flash-desk"
        ref={deskRef}
        data-desk-stacked={stackAboveDock ? "1" : undefined}
      >
        <header
          className="flex shrink-0 items-center gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2"
          style={{ boxShadow: `inset 0 2px 0 0 ${TERM_AMBER_SOLID}` }}
          data-flash-desk-header
        >
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-cv-down" aria-hidden />
          <p className="shrink-0 font-mono text-micro font-bold uppercase leading-none tracking-[0.12em] text-cv-amberText">
            {en ? SIGNAL_DESK_TITLE.en : SIGNAL_DESK_TITLE.ko}
          </p>
          <span className="shrink-0 font-mono text-micro tabular-nums leading-none text-cv-termMuted" data-desk-total>
            {sorted.length}
            {en ? "" : "건"}
          </span>
          {unreadCount > 0 ? (
            <span className="shrink-0 font-mono text-micro tabular-nums leading-none text-cv-amberText" data-desk-unread>
              {en ? `${unreadCount} unread` : `안 읽음 ${unreadCount}`}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close the flash panel" : "속보 창 닫기"}
            className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center text-caption leading-none text-cv-termMuted transition-colors hover:text-cv-amberText"
          >
            ×
          </button>
        </header>

        {/* 판정 집계 — 지금 목록이 얼마나 받쳐진 소식인지 막대 하나와 숫자 한 줄로 */}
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
              <span
                key={v}
                className="inline-flex cursor-help items-baseline gap-1"
                style={{ color: VERDICT_CHIP[v].bar }}
                title={flashVerdictHint(v, en ? "en" : "ko")}
                data-flash-verdict-legend={v}
              >
                <span className="font-bold uppercase tracking-[0.04em]">{flashVerdictLabel(v, en ? "en" : "ko")}</span>
                <span key={verdictCounts[v]} className="cv-legend-roll font-mono tabular-nums" data-flash-verdict-count={v}>
                  {verdictCounts[v]}
                </span>
              </span>
            ))}
          </p>
        </div>

        {/* 갈래 — 속보(뉴스 피드) / 시그널(현장 신호). 갈래마다 최신 100건까지 따로 센다 */}
        <div
          className="flex shrink-0 items-stretch gap-1 border-b border-cv-termLine bg-cv-termPanel px-2 py-1.5"
          role="tablist"
          aria-label={en ? "Feed type" : "목록 종류"}
          data-desk-kind-tabs
        >
          {DESK_FEED_KINDS.map((kind) => {
            const on = feedKind === kind;
            const count = kindCounts[kind];
            return (
              <button
                key={kind}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setFeedKind(kind)}
                data-desk-kind-tab={kind}
                data-desk-kind-count={count}
                className={`flex min-w-0 flex-1 items-baseline justify-center gap-1.5 rounded-[2px] border px-2 py-1.5 font-mono text-meta leading-none transition-colors ${
                  on
                    ? "border-cv-amber bg-cv-amber/15 font-bold text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg font-medium text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                }`}
              >
                <span>{en ? DESK_FEED_KIND_LABEL[kind].en : DESK_FEED_KIND_LABEL[kind].ko}</span>
                <span className="font-mono tabular-nums" style={{ color: on ? TERM_AMBER : TERM_MUTED }}>
                  {Math.min(count, DESK_MAX_ROWS)}
                  {count > DESK_MAX_ROWS ? "+" : ""}
                </span>
                {!on && freshByKind[kind] > 0 ? (
                  <span
                    className="h-1.5 w-1.5 shrink-0 self-center rounded-full"
                    style={{ background: TERM_ALERT }}
                    title={en ? `${freshByKind[kind]} new in the last 30 min` : `최근 30분 새 소식 ${freshByKind[kind]}건`}
                    data-desk-kind-fresh={freshByKind[kind]}
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* 나라 배지 필터 — 지구본 배지를 누르면 그 나라 이름이 든 속보만 보인다. 눌러서 푼다 */}
        {badgeCountry && feedKind === "flash" ? (
          <button
            type="button"
            onClick={() => toggleBadgeCountry(null)}
            data-desk-country-filter={badgeCountry}
            className="flex shrink-0 items-center justify-between gap-2 border-b border-cv-termLine bg-cv-amber/15 px-3 py-1.5 text-left font-mono text-meta text-cv-amberText hover:bg-cv-amber/25"
            title={en ? "Clear the country filter" : "나라 필터 풀기"}
          >
            <span className="min-w-0 truncate">
              {en ? "Country" : "나라"} · {countryDisplayName(badgeCountry, en ? "en" : "ko")}
              <span className="ml-2 text-cv-termMuted">{en ? "country-level, not an exact location" : "국가 단위 · 정확한 위치 아님"}</span>
            </span>
            <span aria-hidden="true">✕</span>
          </button>
        ) : null}

        {/* 속보 카테고리 칩 — 전체 · 거시·국채 · 에너지·해운 · 통상·제재 · 안보·전보.
            UKMTO·국방부·군사동향은 하단 서랍 「시그널」로 내렸다. */}
        <div
          className="flex shrink-0 items-stretch gap-1 overflow-x-auto border-b border-cv-termLine bg-cv-termPanel px-2 py-1.5"
          role="tablist"
          aria-label={en ? "Flash categories" : "속보 카테고리"}
          data-desk-signal-tabs
          hidden={feedKind !== "flash"}
        >
          {FLASH_LIST_CATEGORY_TABS.map((id) => {
            const on = signalCategory === id;
            const count = categoryCounts[id] ?? 0;
            const label = en ? DESK_SIGNAL_CATEGORY_LABEL[id].en : DESK_SIGNAL_CATEGORY_LABEL[id].ko;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setSignalCategory(id)}
                data-desk-cat-tab={id}
                data-desk-cat-count={count}
                className={`flex shrink-0 items-baseline gap-1 whitespace-nowrap rounded-[2px] border px-1.5 py-1 font-mono text-micro leading-none transition-colors ${
                  on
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

        <div
          className="min-h-0 flex-1 overflow-y-auto"
          role="tabpanel"
          aria-label={feedKind === "signal" ? (en ? "Latest signals" : "최신 시그널 목록") : en ? "Latest flashes" : "최신 속보 목록"}
          data-desk-panel={feedKind}
        >
          {loading && listCount === 0 ? <NewsFeedSkeleton en={en} rows={4} tone="terminal" /> : null}
          {!loading && listCount === 0 && feedKind === "signal" ? (
            <DeskEmpty text={en ? "No field signal right now." : "지금은 들어온 시그널이 없습니다."} />
          ) : null}
          {!loading && listCount === 0 && feedKind === "flash" && signalCategory !== "all" ? (
            <DeskEmpty
              text={
                en
                  ? `No ${DESK_SIGNAL_CATEGORY_LABEL[signalCategory].en} flash right now.`
                  : `지금은 ${DESK_SIGNAL_CATEGORY_LABEL[signalCategory].ko} 급보가 없습니다.`
              }
            />
          ) : null}
          {!loading && listCount === 0 && feedKind === "flash" && signalCategory === "all" && kindIds.flash.length > 0 ? (
            <DeskEmpty
              text={
                en
                  ? "You have read every flash here. Read ones are in the bottom drawer, Flash tab."
                  : "여기 있던 속보를 모두 읽었습니다. 읽은 속보는 하단 서랍의 「속보」 탭에 있습니다."
              }
            />
          ) : null}
          {!loading && listCount === 0 && feedKind === "flash" && signalCategory === "all" && sorted.length === 0 ? (
            <DeskEmpty text={en ? "No flash yet. New ones arrive at the top as they come in." : "아직 속보가 없습니다. 새 소식이 오면 위에 쌓입니다."} />
          ) : null}
          {visibleList.rows.map((row) => {
            const g = row.cat;
            const items = row.items;
            if (items.length === 0) return null;
            const headInk = g.cat ? CAT_LABEL[g.cat].ink : TERM_MUTED;
            const headLabel = g.cat ? (en ? CAT_LABEL[g.cat].en : CAT_LABEL[g.cat].ko) : "";
            return (
              <div key={g.key} data-flash-bucket={g.cat}>
                {g.cat ? (
                <p
                  className="sticky top-0 z-10 flex items-baseline gap-1.5 border-b px-3 py-1 font-mono text-micro uppercase tracking-[0.14em]"
                  style={{ borderColor: TERM_LINE, color: TERM_MUTED, background: TERM_RAISED }}
                  data-flash-bucket={g.cat}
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
                ) : null}
                <div>
                  {items.map((it) => {
                    const c = deskCategory(it, shipIds.has(it.id));
                    const marketLink = marketLinks?.get(it.id) ?? null;
                    const fresh = now - it.at <= NEW_WINDOW_MS;
                    const delay = arriveDelay.get(it.id);
                    const on = it.id === item?.id;
                    /** 새 카드 2단계 모션 — 깜빡임(BLINK) 뒤 적재(SETTLE)하는 클래스가 붙어 있는 동안만 값이 있다 */
                    const arrivalDelay = arrivedDelay.get(it.id);
                    const landed = arrivalDelay !== undefined;
                    const card = photoFor(it);
                    const thumbOk = card && !brokenThumbs.has(card.url);
                    const summary = en ? summaryOf(it, en) : tr(summaryOf(it, en));
                    const crossBadges = crossBadgesById.get(it.id) ?? [];
                    const intel = intelById.get(it.id) ?? null;
                    const brief = briefById.get(it.id) ?? null;
                    const flip = flips.get(it.id) ?? null;
                    const original = deskCardOriginalUrl(it);
                    const leaderHits = leadersById.get(it.id) ?? [];
                    const greySignal = greyzoneById.get(it.id) ?? null;
                    const greyTone = greySignal ? greyzoneTone(greySignal) : null;
                    /** 접힘/펼침 — 기본은 제목·판정·시각·매체만, 부가 메타는 「요약 보기 ▾」로 펼친다 */
                    const expanded = expandedCards.has(it.id);
                    const detailClass = flashCardDetailClass(expanded);
                    const traderTrigger = traderTriggerById.get(it.id) ?? null;
                    const capex = Boolean(capexById.get(it.id));
                    const refInfo = referenceById.get(it.id);
                    const energy = refInfo?.energy ?? false;
                    const symbols = refInfo?.symbols ?? [];
                    const hasSignalHeader = Boolean(
                      traderTrigger || greySignal || capex || energy || symbols.length > 0,
                    );
                    const hasDetail = Boolean(
                      summary ||
                        hasSignalHeader ||
                        intel ||
                        crossBadges.length > 0 ||
                        marketLink ||
                        flashVideosById.has(it.id) ||
                        flip ||
                        brief ||
                        hasStackLocation(it) ||
                        it.baseline ||
                        (greySignal && greyTone) ||
                        capexById.get(it.id) ||
                        leaderHits.length > 0,
                    );
                    /** 모션 색 — 속보의 확인 타격·동맹 조항 발동은 크림슨, 일반 속보는 오렌지, 시그널은 시안 */
                    const arrivalTone = landed
                      ? deskArrivalTone(feedKind, c === "strike" || greySignal?.phase === "triggered")
                      : null;
                    return (
                      <div
                        key={it.id}
                        className={`border-b ${landed ? "desk-card-arrival" : ""} ${falling.has(it.id) ? "desk-card-fall" : ""}`}
                        data-desk-arrival={arrivalTone ?? undefined}
                        style={
                          {
                            borderColor: TERM_ROW,
                            contentVisibility: "auto",
                            containIntrinsicSize: "132px",
                            animationDelay: landed ? `${arrivalDelay}ms` : undefined,
                            ...(arrivalTone
                              ? {
                                  "--desk-arrival-ink": DESK_ARRIVAL_TONE[arrivalTone].ink,
                                  "--desk-arrival-glow": DESK_ARRIVAL_TONE[arrivalTone].glow,
                                  "--desk-arrival-tint": DESK_ARRIVAL_TONE[arrivalTone].tint,
                                }
                              : null),
                          } as CSSProperties
                        }
                      >
                        <div className="group flex items-stretch">
                          <button
                            type="button"
                            onClick={() => selectAndMarkRead(it)}
                            aria-current={on}
                            data-flash-card
                            data-flash-read={readIds.has(it.id) ? "1" : undefined}
                            className={`flex min-w-0 flex-1 gap-2.5 py-2 pl-3.5 pr-1.5 text-left transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus ${
                              readIds.has(it.id) && !on ? "opacity-60" : ""
                            } ${
                              delay != null && !landed ? "flash-card-arrive" : ""
                            } ${on ? "bg-[#1e293b]" : "hover:bg-[#1e293b]"}`}
                            style={{
                              boxShadow: on ? `inset 2px 0 0 ${TERM_AMBER_SOLID}` : fresh ? `inset 2px 0 0 ${TERM_ALERT}` : undefined,
                              animationDelay: delay != null && !landed ? `${delay}ms` : undefined,
                            }}
                          >
                            {thumbOk ? (
                              <span className="relative shrink-0 self-start">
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
                              {/* ① 제목 — 카드에서 가장 먼저 눈에 닿는 줄.
                                  한국어는 어절 안에서 줄이 끊겨 `밝혔 / 다` 같은 외톨이 줄이 생기지 않게 keep-all */}
                              <span className="block font-sans text-[15px] font-bold leading-[1.4] tracking-[-0.01em] text-cv-termText">
                                <span className="line-clamp-2 break-keep">{tr(it.title)}</span>
                              </span>
                              {officialVideoById.has(it.id) ? (
                                <span className="mt-1 block">
                                  <OfficialVideoBadge en={en} video={officialVideoById.get(it.id)} />
                                </span>
                              ) : null}
                              {/* ② 판정 배지 + 시각 + NEW — 신뢰의 근거를 한 줄로 */}
                              <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-micro leading-none">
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
                                <span className="shrink-0 tabular-nums text-cv-termMuted">{utcStamp(it.at)}</span>
                                <span className="shrink-0 font-semibold tabular-nums" style={{ color: TERM_AMBER_SOLID }}>
                                  <LiveAgo at={it.at} en={en} />
                                </span>
                                {fresh ? (
                                  landed ? (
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
                              </span>
                              {/* ③ 매체명 · 분류 · 권역 — 접힘에서도 조용히 한 줄로 */}
                              <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro leading-none">
                                <span className="min-w-0 max-w-full truncate text-cv-termText2">
                                  {it.sourceLabel ?? (en ? "Source unknown" : "출처 미확인")}
                                </span>
                                <span className="shrink-0" style={{ color: CAT_LABEL[c].ink }}>
                                  {en ? CAT_LABEL[c].en : CAT_LABEL[c].ko}
                                </span>
                                {(() => {
                                  const region = deskRegionLabel(it, en ? "en" : "ko");
                                  return region ? (
                                    <span
                                      className="min-w-0 max-w-[9rem] shrink truncate text-cv-termMuted"
                                      title={region}
                                      data-flash-region
                                    >
                                      {region}
                                    </span>
                                  ) : null;
                                })()}
                                {(() => {
                                  const closure = detectAirspaceClosureReport(it.title);
                                  if (!closure) return null;
                                  const label =
                                    closure.kind === "closed"
                                      ? en ? "Airspace closed (report)" : "공역 폐쇄 보도"
                                      : closure.kind === "restricted"
                                        ? en ? "Airspace restricted (report)" : "공역 제한 보도"
                                        : en ? "Airspace reopened (report)" : "공역 재개방 보도";
                                  return (
                                    <span
                                      className="shrink-0 rounded-[1px] border border-cv-amber/60 px-1 text-cv-amberText"
                                      title={
                                        en
                                          ? "A news report says so. Not confirmed by NOTAM; we do not collect NOTAMs."
                                          : "뉴스가 그렇게 전한다는 뜻입니다. NOTAM으로 확인한 것이 아니고 우리는 NOTAM을 모으지 않습니다."
                                      }
                                      data-flash-airspace-closure={closure.kind}
                                    >
                                      {label}
                                    </span>
                                  );
                                })()}
                              </span>
                              {/* ④ 부가 메타 — 접힘에서는 감추고 「요약 보기 ▾」로 펼친다 (칩·축·좌표·티커·시장 링크) */}
                              <span className={`mt-1 ${detailClass}`} data-flash-card-detail>
                                {summary && expanded ? (
                                  <span className="mt-1 block font-sans text-caption font-medium leading-[1.5]" style={{ color: TERM_BODY }}>
                                    <span className="line-clamp-3 break-keep">{summary}</span>
                                  </span>
                                ) : null}
                                <FlashCardSignalHeader
                                  en={en}
                                  lang={lang}
                                  traderTrigger={traderTrigger}
                                  greyzone={greySignal}
                                  capex={capex}
                                  energy={energy}
                                  symbols={symbols}
                                  changes={tickerChanges}
                                  className="mb-1"
                                />
                                {brief ? (
                                  <span
                                    className="mr-1 inline-block border px-1 font-mono text-micro font-bold leading-[1.35]"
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
                                {flip ? (
                                  <span
                                    className="inline-block border px-1 font-mono text-micro font-bold leading-[1.35]"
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
                                {it.baseline ? (
                                  <span className="mt-1 block">
                                    <BaselineChip baseline={it.baseline} lang={lang} />
                                  </span>
                                ) : null}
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
                                {hasStackLocation(it) ? (
                                  <span
                                    className="mt-1 block font-mono text-micro tabular-nums leading-none"
                                    style={{ color: TERM_MUTED }}
                                    title={
                                      hasSourceLocation(it)
                                        ? en ? "Fly here, then open the report" : "이 위치로 날아간 뒤 노트 보고서 열기"
                                        : en ? "Fly to the place named in the title (estimated), then open the report" : "제목 지명에서 붙인 추정 위치로 날아간 뒤 노트 보고서 열기"
                                    }
                                    data-flash-coords
                                  >
                                    <span aria-hidden>⌖ </span>
                                    {coordLabel(it.lat, it.lng)}
                                    {hasSourceLocation(it) ? "" : en ? " · est." : " · 추정"}
                                  </span>
                                ) : null}
                              </span>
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
                          <FlashStarButton id={it.id} title={it.title} url={original} en={en} />
                        </div>
                        <div className={detailClass} data-flash-card-detail-extra>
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
                          {officialVideoById.get(it.id) ? (
                            <div className="pb-2 pl-3.5 pr-1.5" data-flash-official-video>
                              <OfficialVideoCutIn
                                en={en}
                                video={officialVideoById.get(it.id)}
                                tone="terminal"
                                size="compact"
                              />
                            </div>
                          ) : null}
                          {flashVideosById.get(it.id) ? (
                            <FlashVideoChips videos={flashVideosById.get(it.id)!} en={en} />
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
                                onTicker={(symbol) => focusBreakingMarket({ symbol, at: it.at, title: it.title })}
                                onFocus={(focus) => goToCapexFocus(it, focus.lat, focus.lng)}
                              />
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
                        {hasDetail ? (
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
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {/* 남은 카드는 프레임을 넘겨 이어 그린다 — 최신 DESK_MAX_ROWS(100)장에서 멈춘다 */}
          {visibleList.shown < Math.min(visibleList.total, DESK_MAX_ROWS) ? (
            <button
              type="button"
              onClick={() => setVisibleRows((cur) => nextDeskRows(cur, totalRows))}
              className="w-full px-3 py-2 text-center font-mono text-micro leading-snug transition-colors hover:text-cv-amberText"
              style={{ color: TERM_MUTED }}
              data-desk-more
            >
              {en
                ? `${Math.min(visibleList.total, DESK_MAX_ROWS) - visibleList.shown} more coming in — tap for more`
                : `${Math.min(visibleList.total, DESK_MAX_ROWS) - visibleList.shown}건 더 불러오는 중 — 눌러서 더 보기`}
            </button>
          ) : visibleList.total > DESK_MAX_ROWS ? (
            <p className="px-3 py-2 text-center font-mono text-micro leading-snug" style={{ color: TERM_MUTED }} data-desk-capped>
              {en
                ? `Showing the latest ${DESK_MAX_ROWS} of ${visibleList.total}`
                : `최신 ${DESK_MAX_ROWS}건까지 표시 · 전체 ${visibleList.total}건`}
            </p>
          ) : null}
        </div>

        {/* 메일 신청 — 맨 아래에 얇게 */}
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
        속보 카드 클릭 → 노트 보고서 (기본). 「교차검증 사건 파일 전체 보기」로 양피지 사건 파일 전환.
      */}
      {item && reportMode === "note" && noteVerdict ? (
        <FlashNoteReportModal
          key={item.id}
          item={item}
          lang={lang}
          verdict={noteVerdict}
          polledDocs={officialDocs}
          officialVideos={itemOfficialVideo ? [itemOfficialVideo] : []}
          newsPool={newsPool}
          onClose={onBackToInbox}
          onOpenOriginal={(it) => onOpenOriginal?.(it)}
          onOpenDossier={() => setReportMode("dossier")}
        />
      ) : null}

      {/* 교차검증 사건 파일 — 화면을 가득 채우는 양피지 (alert 900) */}
      {item && reportMode === "dossier" && sideWidthPx != null ? (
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
      ) : item && reportMode === "dossier" ? (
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

export default LiveFlashDesk;
