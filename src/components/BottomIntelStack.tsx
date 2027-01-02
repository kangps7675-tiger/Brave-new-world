"use client";

import Link from "next/link";
import { openExternalUrl } from "@/lib/externalLinkGuard";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { flashVerdictLabel, flashVerdictTitle } from "@/lib/news/flashVerdict";
import {
  createContext,
  forwardRef,
  memo,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  SHEET_ACTION,
  SHEET_ACTION_PRIMARY,
  SHEET_BACK,
  SHEET_BAR,
  SHEET_TAB_COUNT,
  sheetChipClass,
  sheetTabClass,
  sheetTagClass,
} from "@/components/bottomNewsSheetUi";
import {
  ORIGINAL_REFERENCES,
  ORIGINAL_REFERENCE_KIND_LABEL,
  filterOriginalReferences,
  groupOriginalReferences,
  originalReferenceKindsPresent,
  type OriginalReference,
  type OriginalReferenceKind,
} from "@/data/originalReferences";
import { InterestRecommendChips } from "@/components/InterestRecommendChips";
import { useInterestProfile } from "@/hooks/useInterestProfile";
import {
  interestTheaterScores,
  sortNewsByInterest,
} from "@/lib/interest/applyFromInterest";
import { emitBreakingDispatchSound } from "@/components/SoundEffectsBridge";
import {
  resolveConflictFlashBed,
  resolveEconomyFlashBed,
  shouldOpenBreakingFlash,
  wasBreakingFlashClaimed,
} from "@/lib/news/breakingFlash";
import { HoverHint } from "@/components/HoverHint";
import { PanelSkeletonLines, IntelChipSkeletonRow } from "@/components/PanelSkeletons";
import { EventMarketReactionCard } from "@/components/EventMarketReactionCard";
import { CounterfactualInvestCard } from "@/components/CounterfactualInvestCard";
import { IntelRelatedMarketsPanel } from "@/components/IntelRelatedMarketsPanel";
import { ThemeCompanyBoard } from "@/components/ThemeCompanyBoard";
import { IntelSheetSearchBar, type IntelSearchResult } from "@/components/IntelSheetSearchBar";
import { TelegramIntelFeed } from "@/components/TelegramIntelFeed";
import { ViinaFrontEventsPanel } from "@/components/ViinaFrontEventsPanel";
import { VideoNewsPanel } from "@/components/VideoNewsPanel";
import { GdeltAlertPanel } from "@/components/GdeltAlertPanel";
import { NewsFeedSkeleton } from "@/components/globe/NewsFeedSkeleton";
import { useCompactUi } from "@/hooks/useCompactUi";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import {
  estimateWeakDeviceHint,
  hasStoredPerfPrefs,
  loadPerfPrefs,
} from "@/lib/ultraLiteMode";
import { useBasemapTone } from "@/hooks/useBasemapTone";
import {
  useBottomNewsBackdropBright,
  type BottomBackdropProbe,
} from "@/hooks/useBottomNewsBackdropBright";
import type { MenuCoreAlert } from "@/lib/regionFilter";
import type { ViinaFrontEvent } from "@/lib/viinaFrontEvents";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload, NewsTheater } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";
import {
  EMPTY_BREAKING_FEED_UNREAD,
  advanceBreakingFeedUnread,
  breakingFeedCategoryLabel,
  breakingFeedEntriesFromPayload,
  breakingFeedPulseMs,
  breakingFeedTranslationEntries,
  formatFeedClock,
  formatUnreadBadge,
  localizeBreakingFeedEntries,
  markBreakingFeedRead,
  mergeBreakingFeedEntries,
  type BreakingFeedEntry,
  type BreakingFeedKind,
  type BreakingFeedUnreadState,
} from "@/lib/news/breakingFeed";
import {
  BREAKING_FEED_ROW_HIGHLIGHT_MS,
  EMPTY_BREAKING_FEED_SEEN,
  advanceBreakingFeedSeen,
  breakingFeedRowMotionEnabled,
  type BreakingFeedSeenState,
} from "@/lib/news/breakingFeedMotion";
import { isMostlyKorean } from "@/lib/koreanTranslate";
import {
  headlineIndexForId,
  headlineStripCoords,
  headlineStripItems,
  stepHeadlineIndex,
} from "@/lib/news/headlineStrip";
import { sameNewsStreamPayload } from "@/lib/pollingDedupe";
import { displayNewsItemBody, displayNewsItemTitle, newsTitleBase, withTranslationHeldMark, withUnverifiedTitleMark } from "@/lib/newfeedsI18n";
import {
  localizedDisplayText,
  useLocalizedTextMap,
} from "@/hooks/useLocalizedTextMap";
import { chokepointFocusTag } from "@/lib/news/chokepointNews";
import {
  ECONOMY_GENRE_ORDER,
  economyGenreHint,
  economyGenreLabel,
  matchesEconomyGenreItem,
  type EconomyGenreFilter,
} from "@/lib/news/economyGenres";
import { isEconomyNewsMode } from "@/lib/news/feedCatalog";
import {
  MARKET_MACRO_FILTERS,
  filterMarketMacroEntries,
  marketMacroCategoryLabel,
  marketMacroFilterLabel,
  type MarketMacroFilter,
} from "@/lib/news/marketMacroNews";
import { useMarketMacroFeed, type MarketMacroFeedSnapshot } from "@/lib/news/marketMacroStore";
import { shouldFetchNewsLive } from "@/lib/news/newsPendingRetry";
import { isGeopoliticsOnlyTheater } from "@/lib/news/regionalConflictNews";
import type { ViewPackageId, ViewerMode } from "@/lib/viewPackages";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { useLocale } from "@/contexts/LocaleContext";
import { theaterLabel } from "@/lib/uiStrings";
import { claimNonUrgentNotice } from "@/lib/nonUrgentNotices";
import { bindableImperativeRef } from "@/lib/imperativeRef";
import { describeMedia } from "@/lib/news/mediaTiers";
import { OfficialDocCard } from "@/components/globe/OfficialDocCard";
import { leaderPanelHref, leadersInNewsText, peopleNewsFrom } from "@/lib/leadership/leaderIndex";
import { OFFICIAL_DOCS } from "@/data/officialDocs";
import { docsForFlash } from "@/lib/officialDocs/match";
import { newsItemMatchText } from "@/lib/news/matchText";
import {
  FRED_ONLY_TICKER_SYMBOLS,
  STOCK_TICKER_SYMBOLS,
  tickerDisplayName,
} from "@/lib/stockTickers";
import {
  clampIntelStackClearancePx,
  INTEL_STACK_CLEARANCE_COLLAPSED,
  initialIntelDockCollapsed,
  readIntelDockCollapsed,
  resolveBreakingSos,
  resolveIntelStackClearance,
  resolveIntelStackMode,
  writeIntelDockCollapsed,
} from "@/lib/news/intelStackMode";
import {
  buildTodayBriefing,
  dismissTodayBriefing,
  isTodayBriefingDismissed,
  type TodayBriefing,
} from "@/lib/news/todayBriefing";
import {
  companyThemeSymbols,
  type CompanyThemeId,
} from "@/lib/themeCompanyAssets";
import { liveNewsPollMs } from "@/lib/liveRenderGuard";
import {
  matchesTheaterFilter,
  type IntelTheaterFilter,
  type MapFlyTarget,
} from "@/lib/news/theaterMap";
import { resolveEconomyArticleFlyTarget } from "@/lib/news/economyMapFly";
import { canShowNudge, markNudgeShown } from "@/lib/onboardingBudget";
import { visibleInterval } from "@/lib/visibleInterval";
import { recordLivePacket } from "@/lib/liveTelemetry";
import { SHOW_INVESTMENT_UI } from "@/lib/investmentUi";
import { LineIcon } from "@/components/ui/LineIcon";
import { CoreCompanyNewsPanel } from "@/components/CoreCompanyNewsPanel";
import { RightDock, type RightDockEntry } from "@/components/globe/RightDock";
import { SignalDrawerSections } from "@/components/globe/desk/SignalDrawerSections";
import { RegionBoardPanel } from "@/components/globe/desk/RegionBoardPanel";
import { translateTextsBatch } from "@/lib/koreanTranslate";
import {
  DEFENSE_DOC_FILED_EVENT,
  DEFENSE_TAB_PULSE_CLASS,
  pulseDefenseTabState,
  runDefenseDocFiledMotion,
  type DefenseDocFiledDetail,
} from "@/lib/liveDesk/defenseDocFiled";
import { INTEL_DRAWER_TITLE } from "@/lib/news/breakingFeed";
import { getFlashShelfStackItem, useFlashShelf } from "@/lib/flashReadShelf";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { ConvergenceObservation } from "@/lib/exerciseConvergenceWatch";

const INTEL_DRAG_HINT_KEY = "straitdesk-intel-drag-hint-v1";

/** SSR에서는 useEffect, 브라우저에서는 페인트 전에 도는 useLayoutEffect — 새 행 클래스를 한 프레임 늦게 붙이지 않는다 */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function readIntelDragHintDismissed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(INTEL_DRAG_HINT_KEY) === "1";
  } catch {
    return true;
  }
}

/** 미열람 + 이번 세션 온보딩 예산이 남아 있을 때만 (가장 낮은 우선순위) */
function shouldOfferIntelDragHint(): boolean {
  return canShowNudge("intelDragHint", !readIntelDragHintDismissed());
}

function dismissIntelDragHint(): void {
  if (typeof window === "undefined") return;
  markNudgeShown("intelDragHint");
}

function IntelNewsCloseButton({
  onClick,
  ariaLabel,
  className = "",
}: {
  onClick: () => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`tap-target flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/5 text-base leading-none text-white/80 transition hover:border-white/40 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60 active:scale-95 ${className}`}
    >
      ✕
    </button>
  );
}

/** 하단부 통일(2026-12-25): 지정학·경제 화면 모두 같은 중립 톤이라 화면 구분 값을 받지 않는다 */
function IntelDragDismissHint() {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // 미열람 + 세션 예산 잔여일 때만 (가장 낮은 우선순위 넛지)
    setVisible(shouldOfferIntelDragHint());
  }, []);

  /** 이 코치마크가 떠 있는 동안에는 「상황이 바뀌면 알려드릴까요?」 같은 옵트인 배너를 미룬다 */
  useEffect(() => {
    if (!visible) return undefined;
    return claimNonUrgentNotice("intelDragHint");
  }, [visible]);

  const hide = useCallback(() => {
    dismissIntelDragHint();
    setVisible(false);
  }, []);

  if (!visible) return null;

  const tone = "border-white/15 bg-white/5 text-white";
  const subTone = "text-white/75";
  const btnTone = "border-white/20 text-white/85 hover:bg-white/10";

  return (
    <div
      className={`mx-3 flex shrink-0 items-start gap-2.5 rounded-xl border px-3 py-2.5 shadow-lg ${tone}`}
      role="note"
    >
      <span className="mt-0.5 shrink-0 text-sm leading-none opacity-85" aria-hidden>
        ↓
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold">{t("intelDragDismissTitle")}</p>
        <p className={`mt-0.5 text-meta leading-snug ${subTone}`}>{t("intelDragDismissBody")}</p>
      </div>
      <button
        type="button"
        onClick={hide}
        className={`shrink-0 rounded-lg border px-2.5 py-1 text-micro font-medium transition ${btnTone}`}
      >
        {t("intelDragDismissGotIt")}
      </button>
    </div>
  );
}

export type IntelSheetPrimaryTab = "flash" | "trading" | "signal" | "region" | "reports" | "original";
/** 「트레이딩」 안쪽 알약 — 시장·거시 · 기업 · 이관된 도크(에너지·지진·해양·회랑·차단·긴급공시·무기수출) */
export type TradingPill = "market-macro" | "corporate" | "quake" | "maritime" | "corridors" | "outage" | "filings";
/** 「시그널」 안쪽 알약 — 보드·조기경보·UKMTO·국방부·군사동향·전선·육상·동향 (+ 텔레그램·VIINA·GDELT) */
export type SignalPill = "board" | "early" | "ukmto" | "defense" | "mil" | "front" | "trend" | "gdelt" | "viina" | "telegram";
/** 「자료·보고서」 안쪽 알약 — 인물·보고서함·싱크탱크·1차 원문·영상 */
export type ReportsPill = "voices" | "shelf" | "thinktank" | "primary" | "video";

/**
 * 하단 서랍 탭 이름 (2026-12-26 대개편).
 * 상위 탭은 4개(트레이딩·시그널·자료·보고서·원문)로 압축했다.
 * 옛 이름(news·corporate·market-macro·people·video·telegram·viina·gdelt)은 그대로 받아
 * 안쪽 알약으로 옮긴다 — `openNewsPanel(theater, tab, ...)` 시그니처를 깨지 않기 위해서다.
 */
export type IntelSheetTab =
  | IntelSheetPrimaryTab
  | "news"
  | "corporate"
  | "market-macro"
  | "people"
  | "video"
  | "telegram"
  | "viina"
  | "gdelt";

export type IntelDrawerLocation = {
  primary: IntelSheetPrimaryTab;
  tradingPill?: TradingPill;
  signalPill?: SignalPill;
  reportsPill?: ReportsPill;
};

/** 옛 탭 이름 → 새 상위 탭 + 안쪽 알약 */
export function resolveIntelDrawerLocation(tab: IntelSheetTab): IntelDrawerLocation {
  switch (tab) {
    case "flash":
    case "trading":
    case "signal":
    case "region":
    case "reports":
    case "original":
      return { primary: tab };
    case "news":
      return { primary: "signal", signalPill: "board" };
    case "corporate":
      return { primary: "trading", tradingPill: "corporate" };
    case "market-macro":
      return { primary: "trading", tradingPill: "market-macro" };
    case "people":
      return { primary: "reports", reportsPill: "voices" };
    case "video":
      return { primary: "reports", reportsPill: "video" };
    case "telegram":
      return { primary: "signal", signalPill: "telegram" };
    case "viina":
      return { primary: "signal", signalPill: "viina" };
    case "gdelt":
      return { primary: "signal", signalPill: "gdelt" };
    default:
      return { primary: "trading" };
  }
}

/** 「원문」 탭에 띄울 기사 — 노트 보고서의 「하단에서 원문 보기」가 넘긴다 */
export type OriginalReaderTarget = {
  id: string;
  /** 화면에 쓰는 제목(이미 번역된 제목이 있으면 그것) */
  title: string;
  /** 원문 언어 제목 */
  titleOriginal: string | null;
  /** 원문 언어 본문 발췌 */
  bodyOriginal: string | null;
  /** 이미 받아 둔 한국어 번역 본문(있으면) */
  bodyKo: string | null;
  source: string;
  at: number;
  url: string | null;
};

/** StackItem → 「원문」 탭에 띄울 기사 — 새 번역 없이 이미 받아 둔 필드만 쓴다 */
export function originalTargetFromStackItem(item: StackItem): OriginalReaderTarget {
  const ev = item.liveua;
  const rawBody = (ev?.body || item.detailEn || (item.source === "rss" ? "" : item.detail) || "").trim();
  const bodyOriginal = rawBody.replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim() || null;
  const bodyKo = (ev?.bodyKo || "").replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim() || null;
  return {
    id: item.id,
    title: item.title,
    titleOriginal: item.titleEn?.trim() || null,
    bodyOriginal,
    bodyKo,
    source: item.sourceLabel ?? item.source,
    at: item.at,
    url: item.url ?? ev?.sourceUrl ?? null,
  };
}

/** 경제 Intel 전체화면 — RSS · 증시 · 주요기업 · 테마 · 동영상 */
export type EconomyIntelTab =
  | "news"
  | "market-macro"
  | "video"
  | "markets"
  | "majors"
  | "shipping-choke"
  | "aviation";

export type BottomIntelStackHandle = {
  openNewsPanel: (
    theater?: IntelTheaterFilter,
    tab?: IntelSheetTab,
    economyTab?: EconomyIntelTab,
    original?: OriginalReaderTarget | null,
  ) => void;
  closeNewsPanel: () => void;
};
const POLL_MS_FALLBACK = 90_000;
const NEWS_STREAM_FAST_POLL_MS = 60_000;

const HERO_STATUS_LABELS: Record<
  HeroBreakingItem["heroStatus"],
  { ko: string; en: string }
> = {
  // 판정(확인·유력·단독 보도·자료 없음)이 없는 옛 스냅샷의 대체 표기 — 같은 단어를 쓴다.
  // heroStatus 의 unverified 는 "독립 보도 없이 국영·당사자 발표뿐"이라는 뜻이라 자료 없음과 같은 칸이다.
  confirmed: { ko: "확인", en: "Confirmed" },
  breaking: { ko: "속보", en: "Breaking" },
  unverified: { ko: "자료 없음", en: "No source" },
};

const ECONOMY_HERO_STATUS_LABELS: Record<
  HeroBreakingItem["heroStatus"],
  { ko: string; en: string }
> = {
  confirmed: { ko: "시장 반영", en: "Priced in" },
  breaking: { ko: "속보", en: "Breaking" },
  unverified: { ko: "자료 없음", en: "No source" },
};

function heroStatusLabel(
  status: HeroBreakingItem["heroStatus"],
  lang: LabelLanguage,
  economy = false,
  verdict?: HeroBreakingItem["verdict"],
): string {
  // 지정학 속보는 확인·유력·단독 보도·자료 없음(독립 매체 수)로 말한다. 시장 뉴스는 기존 표기 유지.
  if (!economy && verdict) return flashVerdictLabel(verdict.verdict, lang === "en" ? "en" : "ko");
  const map = economy ? ECONOMY_HERO_STATUS_LABELS : HERO_STATUS_LABELS;
  return lang === "en" ? map[status].en : map[status].ko;
}

type NewsStreamContextValue = {
  payload: NewsStreamPayload | null;
  refresh: () => void;
  showTier3: boolean;
  setShowTier3: (v: boolean) => void;
  theaterFilter: IntelTheaterFilter;
  setTheaterFilter: (v: IntelTheaterFilter) => void;
  preferEconomyNews: boolean;
  viewPackages: ViewPackageId[];
  labelLanguage: LabelLanguage;
  /** 한글 모드: 서버 번역 누락 시 클라이언트에서 제목 보정 */
  localizedTitle: (item: {
    id: string;
    title: string;
    titleKo?: string | null;
    category?: string | null;
    source?: string | null;
    trustTier?: number | null;
    heroStatus?: string | null;
  }) => string;
  localizedSummary: (item: {
    id: string;
    summary?: string | null;
    bodyKo?: string | null;
  }) => string | undefined;
  /** 하단 「속보 피드」 — 뉴스 스트림과 우측에서 내려온 기사 목록을 한 줄 목록으로 합친 것 */
  feedEntries: readonly BreakingFeedEntry[];
  /** 안읽음 속보 수 — 하단 바 배지 `+N` / `99+` */
  feedUnreadCount: number;
  /** 새 속보가 막 도착해 짧게 점멸하는 중인가 */
  feedPulsing: boolean;
  /** 하단 창을 펼쳐 읽었을 때 안읽음을 0으로 */
  markFeedRead: () => void;
};

const NewsStreamContext = createContext<NewsStreamContextValue | null>(null);

export function useNewsStreamContext() {
  const ctx = useContext(NewsStreamContext);
  if (!ctx) throw new Error("NewsStreamProvider required");
  return ctx;
}

function emptyPayload(): NewsStreamPayload {
  return {
    fetchedAt: new Date().toISOString(),
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: {
      total: 0,
      tier1: 0,
      tier2: 0,
      tier3: 0,
      economy: 0,
      theaters: {} as Record<NewsStreamItem["theater"], number>,
      genres: {},
    },
  };
}

function sortNewsItems(
  items: NewsStreamItem[],
  preferEconomy: boolean,
  theaterScores: Record<string, number> = {},
): NewsStreamItem[] {
  return sortNewsByInterest(items, theaterScores, preferEconomy);
}

function filterNewsByQuery(items: NewsStreamItem[], query: string): NewsStreamItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      (item.titleKo?.toLowerCase().includes(q) ?? false) ||
      item.source.toLowerCase().includes(q) ||
      (item.summary?.toLowerCase().includes(q) ?? false) ||
      (item.bodyKo?.toLowerCase().includes(q) ?? false),
  );
}

function newsItemsToSearchResults(
  items: NewsStreamItem[],
  lang: LabelLanguage,
  titleOf?: (item: NewsStreamItem) => string,
): IntelSearchResult[] {
  return items.map((item) => ({
    id: item.id,
    title: titleOf ? titleOf(item) : displayNewsItemTitle(item, lang),
    subtitle: item.source,
    badge:
      item.trustTier === 1
        ? lang === "en"
          ? "Verified"
          : "확인"
        : item.trustTier === 2
          ? lang === "en"
            ? "Secondary"
            : "보완"
          : lang === "en"
            ? "Breaking"
            : "속보",
  }));
}

function formatAge(minutes: number, lang: LabelLanguage = "ko"): string {
  const en = lang === "en";
  if (minutes < 1) return en ? "Just now" : "방금";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  return en ? `${Math.floor(hours / 24)}d ago` : `${Math.floor(hours / 24)}일 전`;
}


function heroShellClass(
  status: HeroBreakingItem["heroStatus"],
  economy = false,
  brightBackdrop = false,
): string {
  // 밝은 지형(주간 위성·사막·설원) 위에서는 92~95% 짙은 바탕으로 자동 전환 — 흰 글자가 지형에 묻히지 않게
  if (brightBackdrop) {
    const fade = "bg-slate-950 transition-colors duration-300";
    if (economy) {
      if (status === "confirmed") return `border-emerald-400/50 ${fade}`;
      if (status === "unverified") return `border-amber-400/60 ${fade}`;
      return `border-emerald-300/45 ${fade}`;
    }
    if (status === "confirmed") return `border-red-400/55 hero-breaking-confirmed ${fade}`;
    if (status === "unverified") return `border-amber-400/60 hero-breaking-unverified ${fade}`;
    return `border-rose-400/50 hero-breaking-breaking ${fade}`;
  }
  if (economy) {
    if (status === "confirmed") return "border-emerald-400/45 bg-emerald-950";
    if (status === "unverified") return "border-amber-400/55 bg-amber-950";
    return "border-emerald-300/40 bg-emerald-950";
  }
  if (status === "confirmed") return "border-red-400/45 bg-[#140a0a] hero-breaking-confirmed";
  if (status === "unverified") return "border-amber-400/55 bg-amber-950 hero-breaking-unverified";
  return "border-rose-400/45 bg-[#140f0a] hero-breaking-breaking";
}

function heroBadgeClass(status: HeroBreakingItem["heroStatus"], economy = false): string {
  if (economy) {
    if (status === "confirmed") return "border-emerald-400/40 bg-emerald-500/20 text-emerald-100";
    if (status === "unverified") return "border-amber-400/45 bg-amber-500/15 text-amber-100";
    return "border-emerald-300/40 bg-emerald-500/15 text-emerald-100";
  }
  if (status === "confirmed") return "border-red-400/40 bg-red-500/20 text-red-100";
  if (status === "unverified") return "border-amber-400/45 bg-amber-500/15 text-amber-100";
  return "border-rose-400/40 bg-rose-500/15 text-rose-100";
}

type NewsStreamProviderProps = {
  visible: boolean;
  children?: ReactNode;
  theaterFilter: IntelTheaterFilter;
  onTheaterFilterChange: (v: IntelTheaterFilter) => void;
  viewPackages?: ViewPackageId[];
  labelLanguage?: LabelLanguage;
  /** 지도 네온 태그용 — 폴링 페이로드 동기화 */
  onPayloadChange?: (payload: NewsStreamPayload | null) => void;
  /** 우측 시그널 데스크에서 하단 속보 피드로 내려온 기사 목록 */
  extraFeedEntries?: readonly BreakingFeedEntry[];
};

export function NewsStreamProvider({
  visible,
  children,
  theaterFilter,
  onTheaterFilterChange,
  viewPackages = [],
  labelLanguage = "ko",
  onPayloadChange,
  extraFeedEntries = [],
}: NewsStreamProviderProps) {
  const [payload, setPayload] = useState<NewsStreamPayload | null>(null);
  const [showTier3, setShowTier3] = useState(true);
  const preferEconomyNews = isEconomyNewsMode(viewPackages);
  const packagesKey = viewPackages.join(",");
  const langKey = labelLanguage;
  const onPayloadChangeRef = useRef(onPayloadChange);
  onPayloadChangeRef.current = onPayloadChange;
  /** 마지막으로 화면에 올린 응답 — fetchedAt만 다른 응답은 다시 올리지 않는다 */
  const lastPayloadRef = useRef<NewsStreamPayload | null>(null);

  const refresh = useCallback(async (options?: { live?: boolean }) => {
    try {
      const params = new URLSearchParams();
      if (viewPackages.length > 0) {
        params.set("packages", viewPackages.join(","));
      }
      // 지정학·지경학 모두 — 한글 모드면 서버가 제목/요약을 KO로 번역
      params.set("lang", labelLanguage === "en" ? "en" : "ko");
      if (options?.live === true) params.set("live", "1");
      const qs = params.toString() ? `?${params.toString()}` : "";
      const newsRes = await fetch(`/api/news-stream${qs}`, { cache: "no-store" });
      const data = (await newsRes.json()) as NewsStreamPayload;
      const next = newsRes.ok ? data : { ...emptyPayload(), error: data.error };
      // 받은 응답이 실제로 있을 때만 수신 시각을 적는다(오류 응답은 세지 않는다)
      if (newsRes.ok) recordLivePacket("news");
      // 내용이 같으면(대기 중 재시도 응답은 예외) 이전 payload 참조를 유지한다
      if (!sameNewsStreamPayload(lastPayloadRef.current, next)) {
        lastPayloadRef.current = next;
        setPayload(next);
        onPayloadChangeRef.current?.(next);
      }
    } catch {
      if (lastPayloadRef.current == null) {
        const next = emptyPayload();
        lastPayloadRef.current = next;
        setPayload(next);
        onPayloadChangeRef.current?.(next);
      }
    }
  }, [labelLanguage, viewPackages]);

  useEffect(() => {
    if (!visible) return;
    void refresh();
    // 속보창 카드가 실시간으로 쌓이도록 60초(엣지 캐시 20초 위)까지 당긴다(2027-01-02)
    return visibleInterval(
      () => void refresh(),
      Math.min(liveNewsPollMs() || POLL_MS_FALLBACK, NEWS_STREAM_FAST_POLL_MS),
    );
  }, [refresh, visible, packagesKey, langKey]);

  /**
   * 「모으는 중」(pending)으로 먼저 온 응답은 몇 초 뒤 다시 묻는다.
   * 기본 폴링(2분 30초)을 기다리면 뼈대가 그동안 서 있게 된다.
   * 두 번 연달아 「모으는 중」이면 짧게 다시 묻지 않고 `live=1`로 빌드가 끝날 때까지
   * 기다려 받는다. 서버 쪽 빌드가 멈춰 있어도 뼈대가 끝없이 서 있지 않게 한다.
   */
  const pendingRetriesRef = useRef(0);
  useEffect(() => {
    if (!payload?.pending) {
      pendingRetriesRef.current = 0;
      return;
    }
    if (!visible || pendingRetriesRef.current >= 6) return;
    const timer = window.setTimeout(() => {
      pendingRetriesRef.current += 1;
      void refresh({ live: shouldFetchNewsLive(pendingRetriesRef.current) });
    }, 4_000);
    return () => window.clearTimeout(timer);
  }, [payload, visible, refresh]);

  /** 영문 모드: 원문 유지. 한글 모드: titleKo/bodyKo가 없거나 영문이면 클라이언트 재번역 */
  const localizeEntries = useMemo(() => {
    if (labelLanguage === "en") return [];
    const entries: Array<{ key: string; text: string }> = [];
    const payloadIds = new Set<string>();
    const pushItem = (item: {
      id: string;
      title: string;
      titleKo?: string | null;
      summary?: string | null;
      bodyKo?: string | null;
      category?: string | null;
      source?: string | null;
      translationHeld?: boolean;
    }) => {
      payloadIds.add(item.id);
      // titleKo가 한국어면 클라 번역 스킵 — KO 필드가 1차. 영문이 남아 있으면 다시 번역한다.
      // 편집 데스크가 뜻이 뒤집혀 버린 제목(translationHeld)은 다시 번역하지 않는다 — 같은 오역이 다시 뜬다
      const koTitle = item.titleKo?.trim();
      if (!item.translationHeld && (!koTitle || !isMostlyKorean(koTitle))) {
        entries.push({
          key: `t:${item.id}`,
          text: koTitle || newsTitleBase(item, "ko"),
        });
      }
      const koBody = item.bodyKo?.trim();
      if (item.summary?.trim() && !(koBody && isMostlyKorean(koBody))) {
        entries.push({ key: `s:${item.id}`, text: koBody || item.summary });
      }
    };
    if (payload) {
      if (payload.hero) pushItem(payload.hero);
      for (const h of payload.flashHeroes ?? []) pushItem(h);
      for (const item of payload.verified) pushItem(item);
      for (const item of payload.stateMedia) pushItem(item);
    }
    // 우측에서 내려온 기사(전선·선박·물리·시장)도 하단 피드에 그대로 섞인다 —
    // 제목·요약이 영문이면 같은 번역 맵에 올려 배치로 번역한다(이미 한글이면 훅이 거른다).
    entries.push(...breakingFeedTranslationEntries(extraFeedEntries, payloadIds));
    return entries;
  }, [payload, extraFeedEntries, labelLanguage]);

  const localizedMap = useLocalizedTextMap(localizeEntries, "ko");

  const localizedTitle = useCallback(
    (item: {
      id: string;
      title: string;
      titleKo?: string | null;
      category?: string | null;
      source?: string | null;
      trustTier?: number | null;
      heroStatus?: string | null;
      translationHeld?: boolean;
    }) => {
      const markOpts = {
        trustTier: item.trustTier,
        heroStatus: item.heroStatus,
      };
      if (labelLanguage === "en") {
        return displayNewsItemTitle(item, "en");
      }
      // KO: 한국어 titleKo가 1차 — 없거나 영문이면 클라 번역 맵 / NewFeeds 치환
      const koTitle = item.titleKo?.trim();
      if (koTitle && isMostlyKorean(koTitle)) {
        return withUnverifiedTitleMark(koTitle, "ko", markOpts);
      }
      const base = koTitle || newsTitleBase(item, "ko");
      if (item.translationHeld) return withUnverifiedTitleMark(withTranslationHeldMark(base, "ko", true), "ko", markOpts);
      const translated = localizedDisplayText(localizedMap, `t:${item.id}`, base);
      return withUnverifiedTitleMark(translated, "ko", markOpts);
    },
    [labelLanguage, localizedMap],
  );

  const localizedSummary = useCallback(
    (item: { id: string; summary?: string | null; bodyKo?: string | null }) => {
      if (labelLanguage === "en") return displayNewsItemBody(item, "en");
      const koBody = item.bodyKo?.trim();
      if (koBody && isMostlyKorean(koBody)) return koBody;
      const base = koBody || item.summary?.trim();
      if (!base) return undefined;
      return localizedDisplayText(localizedMap, `s:${item.id}`, base);
    },
    [labelLanguage, localizedMap],
  );

  /**
   * 하단 「속보 피드」 목록 — 뉴스 스트림(히어로·급보·확인·보완·관영)과 우측에서 내려온
   * 기사 목록(전선·선박·물리·시장)을 id 중복 없이 합친다.
   */
  const feedEntries = useMemo(() => {
    const merged = mergeBreakingFeedEntries(
      breakingFeedEntriesFromPayload(payload, {
        lang: labelLanguage === "en" ? "en" : "ko",
        localize: localizedTitle,
        localizeSummary: localizedSummary,
      }),
      extraFeedEntries,
    );
    if (labelLanguage === "en") return merged;
    // 스트림 밖(전선·선박·물리·시장)에서 온 줄의 제목·요약을 클라이언트 번역 맵으로 채운다.
    // 스트림 항목(newsItem)은 위 localize/localizeSummary가 번역과 미확인 표기까지 이미 마쳤다.
    return localizeBreakingFeedEntries(merged, "ko", (entry) =>
      entry.newsItem
        ? {}
        : {
            title: localizedMap.get(`t:${entry.id}`),
            summary: entry.summary ? localizedMap.get(`s:${entry.id}`) : undefined,
          },
    );
  }, [payload, labelLanguage, localizedTitle, localizedSummary, extraFeedEntries, localizedMap]);

  /** 메일함처럼 쌓이는 안읽음 — 첫 응답은 읽은 것으로 보고, 새 id가 들어올 때만 더한다 */
  const unreadStateRef = useRef<BreakingFeedUnreadState>(EMPTY_BREAKING_FEED_UNREAD);
  const [feedUnread, setFeedUnread] = useState<readonly string[]>([]);
  const [feedPulsing, setFeedPulsing] = useState(false);
  const pulseTimerRef = useRef<number | null>(null);
  useEffect(() => {
    const { state, added } = advanceBreakingFeedUnread(
      unreadStateRef.current,
      feedEntries.map((entry) => entry.id),
    );
    unreadStateRef.current = state;
    if (added.length === 0 || state.unread.length === 0) return;
    setFeedUnread(state.unread);
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = breakingFeedPulseMs(reducedMotion);
    if (ms <= 0) return;
    setFeedPulsing(true);
    if (pulseTimerRef.current != null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      pulseTimerRef.current = null;
      setFeedPulsing(false);
    }, ms);
  }, [feedEntries]);
  useEffect(
    () => () => {
      if (pulseTimerRef.current != null) window.clearTimeout(pulseTimerRef.current);
    },
    [],
  );
  const markFeedRead = useCallback(() => {
    const prev = unreadStateRef.current;
    const next = markBreakingFeedRead(prev);
    if (next === prev) return;
    unreadStateRef.current = next;
    setFeedUnread([]);
    setFeedPulsing(false);
    if (pulseTimerRef.current != null) {
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
  }, []);

  /** 컨텍스트 값은 의존 값이 바뀔 때만 새 객체가 된다 — 프로바이더 재렌더로 소비자가 전부 다시 그려지지 않게 */
  const contextValue = useMemo<NewsStreamContextValue>(
    () => ({
      payload,
      refresh,
      showTier3,
      setShowTier3,
      theaterFilter,
      setTheaterFilter: onTheaterFilterChange,
      preferEconomyNews,
      viewPackages,
      labelLanguage,
      localizedTitle,
      localizedSummary,
      feedEntries,
      feedUnreadCount: feedUnread.length,
      feedPulsing,
      markFeedRead,
    }),
    [
      payload,
      refresh,
      showTier3,
      theaterFilter,
      onTheaterFilterChange,
      preferEconomyNews,
      viewPackages,
      labelLanguage,
      localizedTitle,
      localizedSummary,
      feedEntries,
      feedUnread.length,
      feedPulsing,
      markFeedRead,
    ],
  );

  return (
    <NewsStreamContext.Provider value={contextValue}>
      {children}
    </NewsStreamContext.Provider>
  );
}

type IntelCompactBarProps = {
  viewerMode?: ViewerMode;
  /**
   * 모바일 우크라 전선 등 — 투데이칩을 숨기고 뉴스·시황 FAB만 유지한다.
   * 전선 지도 가독성을 지키면서 Intel 시트 진입 경로를 남긴다.
   */
  fabOnly?: boolean;
  /**
   * `4 인프라`(관측) 모드처럼 하단 「현위치 / 헤드라인」 서랍이 지구본을 가리면 안 되는 모드 —
   * 진입할 때 접어 두고, 사용자가 손잡이를 누르면 이 모드에 있는 동안은 펼침을 유지한다.
   */
  collapsedByDefault?: boolean;
  onOpenSheet: (theater?: IntelTheaterFilter) => void;
  /** 현위치 태그 클릭 → 우측 전장 속보 패널 */
  onOpenCurrentLocationNews?: () => void;
  /** 현재 지도 중심 전장 (현위치 태그) */
  currentLocationTheater?: IntelTheaterFilter | null;
  /** 하단 창 뒤 지구본 밝기 판정용 — 지도 중심·고도·좌표 접근자 */
  backdropProbe?: BottomBackdropProbe | null;
  /** 오늘 핫한 곳 → 맵 fly-to */
  onFlyToTheater?: (theater: NewsTheater) => void;
  /** 맞춤 칩 → 레이어 ON */
  onEnableLayer?: (layerKey: string) => void;
  /** 헤드라인 `[지도 ▸]` — 사용자가 그 버튼을 눌렀을 때만 그 좌표로 카메라를 옮긴다 */
  onFlyToCoords?: (lat: number, lng: number) => void;
};

function TodayHotspotChip({
  briefing,
  economy,
  brightBackdrop = false,
  onOpen,
  onDismiss,
}: {
  briefing: TodayBriefing;
  economy?: boolean;
  brightBackdrop?: boolean;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const { t } = useLocale();
  return (
    <div
      className={`pointer-events-auto overflow-hidden rounded-2xl border shadow-xl transition-colors duration-300 ${
        economy
          ? brightBackdrop
            ? "border-emerald-400/35 bg-slate-950"
            : "border-emerald-400/25 bg-[#071018]"
          : brightBackdrop
            ? "border-amber-400/40 bg-slate-950"
            : "border-amber-400/30 bg-[#120e08]"
      }`}
      role="status"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <span
          className={`text-micro font-bold uppercase tracking-[0.18em] ${
            economy ? "text-emerald-200/90" : "text-amber-200/90"
          }`}
        >
          {t("todayHotLabel")}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          className="text-micro text-slate-500 transition hover:text-slate-300"
        >
          {t("todayHotDismiss")}
        </button>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col gap-1 px-3 py-2.5 text-left transition hover:brightness-110"
      >
        <p className="font-news-headline text-xs font-semibold leading-snug text-slate-50">{briefing.headline}</p>
        <ol className="space-y-0.5 text-meta leading-5 text-slate-400">
          {briefing.lines.map((line, i) => (
            <li key={i} className="line-clamp-2">
              <span className="mr-1 text-slate-600">{i + 1}.</span>
              {line}
            </li>
          ))}
        </ol>
        <span
          className={`mt-1 text-micro font-semibold uppercase tracking-wider ${
            economy ? "text-emerald-300/90" : "text-amber-300/90"
          }`}
        >
          {t("todayHotOpen")} →
        </span>
      </button>
    </div>
  );
}

/**
 * 하단 「헤드라인」 띠 — 알림 등급(A·S) 히어로 한 줄.
 *
 * 2026-12-27: 1건 고정 표시에 이동 수단이 없던 것을 고쳤다.
 *  - 헤더 오른쪽 `< 1/N >` — 같은 목록(히어로 → 전선별 급보 후보)을 **사용자가 직접 누를 때만** 넘긴다.
 *    자동 슬라이드는 없다. 1건뿐이면 넘김 단추·카운터를 아예 그리지 않는다.
 *  - `[지도 ▸]` — 그 헤드라인에 실제 좌표(`lat`·`lng`)가 있을 때만 뜨고, **명시적으로 눌렀을 때만** 카메라를 옮긴다.
 *    헤드라인을 넘기거나 열기를 눌러도 지도는 움직이지 않는다.
 */
export function HeroHeadlineBanner({
  items,
  index,
  onStep,
  onFlyToCoords,
  onOpenSheet,
  economy = false,
  brightBackdrop = false,
  viewerMode = "conflict",
  unreadCount = 0,
  pulsing = false,
}: {
  /** 헤드라인 목록 — 0번은 지금 히어로, 이어서 전선별 급보 후보 */
  items: readonly HeroBreakingItem[];
  /** 지금 보여 주는 항목의 위치 */
  index: number;
  /** 좌우 `<` `>` 넘김 — 눌렀을 때만 목록을 넘긴다 */
  onStep: (delta: -1 | 1) => void;
  /** `[지도 ▸]` — 명시적으로 눌렀을 때만 그 좌표로 이동한다. 없으면 단추도 숨는다 */
  onFlyToCoords?: (lat: number, lng: number) => void;
  onOpenSheet: (theater?: IntelTheaterFilter) => void;
  economy?: boolean;
  brightBackdrop?: boolean;
  viewerMode?: ViewerMode;
  unreadCount?: number;
  pulsing?: boolean;
}) {
  const { lang, t } = useLocale();
  const { localizedTitle } = useNewsStreamContext();
  const count = items.length;
  const safeIndex = count > 0 ? Math.min(Math.max(Math.trunc(index), 0), count - 1) : 0;
  const hero = items[safeIndex] ?? items[0];
  if (!hero) return null;
  const showPager = count > 1;
  const coords = headlineStripCoords(hero);
  const statusText = heroStatusLabel(hero.heroStatus, lang, economy, hero.verdict);
  const title = localizedTitle(hero);
  const unreadBadge = formatUnreadBadge(unreadCount);
  return (
    <div
      className={`intel-hero-enter pointer-events-auto overflow-hidden rounded-t-2xl border border-b-0 border-t-2 border-slate-700/80 shadow-2xl ${pulsing ? "breaking-feed-pulse" : ""} ${heroShellClass(hero.heroStatus, economy, brightBackdrop)}`}
      role="status"
      aria-live="polite"
      aria-label={`${lang === "en" ? "Breaking" : "속보"}: ${title}`}
      data-breaking-feed-banner
      data-breaking-feed-pulse={pulsing ? "1" : undefined}
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-black/20 px-3 py-1.5">
        <span className="text-micro font-bold uppercase tracking-[0.22em] text-red-200/90">
          {lang === "en" ? "Headline" : "헤드라인"}
        </span>
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-micro text-slate-500">{theaterLabel(hero.theater, lang)}</span>
          {showPager ? (
            <div
              className="flex shrink-0 items-center gap-0.5"
              role="group"
              aria-label={lang === "en" ? "Flip headlines" : "헤드라인 넘기기"}
              data-headline-pager
            >
              <button
                type="button"
                data-headline-prev
                onClick={() => onStep(-1)}
                aria-label={lang === "en" ? "Previous headline" : "이전 헤드라인"}
                className="tap-target tap-square flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 font-mono text-sm leading-none text-slate-200 transition hover:border-sky-300/60 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-300/70 active:scale-95"
              >
                <span aria-hidden>{"<"}</span>
              </button>
              <span
                data-headline-counter
                aria-label={lang === "en" ? `${safeIndex + 1} of ${count}` : `${count}건 중 ${safeIndex + 1}번째`}
                className="min-w-[2.4rem] shrink-0 text-center font-mono text-micro tabular-nums text-slate-300"
              >
                {safeIndex + 1}/{count}
              </span>
              <button
                type="button"
                data-headline-next
                onClick={() => onStep(1)}
                aria-label={lang === "en" ? "Next headline" : "다음 헤드라인"}
                className="tap-target tap-square flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 font-mono text-sm leading-none text-slate-200 transition hover:border-sky-300/60 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-300/70 active:scale-95"
              >
                <span aria-hidden>{">"}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onOpenSheet(hero.theater)}
        className="hero-open-cta flex w-full flex-col text-left transition hover:brightness-110 active:scale-[0.995]"
      >
        <div className="flex min-h-[44px] items-center gap-2.5 px-3 py-2.5">
          {hero.heroStatus === "unverified" ? (
            <span className="shrink-0 text-sm text-amber-300" aria-hidden>
              ⚠
            </span>
          ) : (
            <span className="shrink-0 text-micro text-red-400" aria-hidden>
              ●
            </span>
          )}
          <span
            title={
              !economy && hero.verdict
                ? flashVerdictTitle(hero.verdict, lang === "en" ? "en" : "ko")
                : undefined
            }
            className={`shrink-0 rounded-full border px-2 py-0.5 text-micro font-semibold uppercase tracking-wide ${heroBadgeClass(hero.heroStatus, economy)}`}
          >
            {statusText}
          </span>
          <span className="font-news-headline min-w-0 flex-1 truncate text-sm font-semibold leading-snug text-slate-50">
            {hero.heroStatus === "unverified"
              ? lang === "ko"
                ? `${hero.source}에 따르면 `
                : `${hero.source}${t("heroAccordingTo")}`
              : ""}
            {title}
          </span>
          <span className="shrink-0 text-micro text-slate-500">
            {formatAge(hero.ageMinutes, lang)}
          </span>
          {unreadBadge ? (
            <span
              data-breaking-feed-unread
              className="shrink-0 rounded-full bg-red-500 px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-white"
              aria-label={lang === "en" ? `${unreadCount} unread` : `안읽음 ${unreadCount}건`}
            >
              {unreadBadge}
            </span>
          ) : null}
          <span className="hero-open-cta-arrow shrink-0 text-micro font-bold uppercase tracking-wider text-sky-300">
            {t("openPanel")}
          </span>
        </div>
      </button>
      <EventMarketReactionCard
          theater={hero.theater}
          ageMinutes={hero.ageMinutes}
          prominent
          viewerMode={viewerMode}
        />
      <CounterfactualInvestCard
        theater={hero.theater}
        ageMinutes={hero.ageMinutes}
        viewerMode={viewerMode}
        prominent
      />
      {hero.link || (coords && onFlyToCoords) ? (
        <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-white/10 px-2 py-1.5">
          {coords && onFlyToCoords ? (
            <HoverHint
              placement="top"
              title={lang === "en" ? "Move map to this headline" : "이 헤드라인 위치로 지도 이동"}
              detail={
                lang === "en"
                  ? "Only moves when you press this button · headlines never move the map on their own"
                  : "이 버튼을 눌렀을 때만 지도가 움직입니다 · 헤드라인을 넘기는 것만으로는 이동하지 않습니다"
              }
            >
              <button
                type="button"
                data-headline-map-jump
                onClick={() => onFlyToCoords(coords.lat, coords.lng)}
                aria-label={
                  lang === "en"
                    ? `Move map to this headline's location (${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)})`
                    : `이 헤드라인 위치로 지도 이동 (${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)})`
                }
                className="rounded-lg border border-sky-400/55 bg-sky-500/15 px-2 py-1 text-micro font-semibold text-sky-100 transition hover:border-sky-300 hover:bg-sky-500/25 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-300/70 active:scale-95"
              >
                {lang === "en" ? "Map" : "지도"} <span aria-hidden>▸</span>
              </button>
            </HoverHint>
          ) : null}
          {hero.link ? (
            <HoverHint placement="top" title={t("hoverOpenArticle")} detail={t("hoverOpenArticleHint")}>
              <a
                href={hero.link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="rounded-lg border border-slate-600/60 px-2 py-1 text-micro text-slate-300 hover:border-slate-400 hover:text-slate-100"
              >
                {t("openOriginal")}
              </a>
            </HoverHint>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const FEED_CHIP_TONE: Record<BreakingFeedKind, string> = {
  // 하단부 통일(2026-12-25): 바탕을 칠하지 않고 글자와 얇은 테두리로만 갈래를 가른다
  breaking: "border-rose-300/45 text-rose-200",
  verified: "border-emerald-300/40 text-emerald-200",
  secondary: "border-white/20 text-white/75",
  state: "border-amber-300/40 text-amber-100",
  economy: "border-emerald-300/40 text-emerald-200",
  field: "border-rose-300/45 text-rose-200",
  shipping: "border-white/20 text-white/75",
  physical: "border-amber-300/40 text-amber-100",
};

/**
 * 하단 서랍 열기 손잡이 (2026-12-26).
 * 우측이 「속보」 창으로 돌아갔으니 1줄 속보 헤드라인 바는 같은 말을 두 번 하는 꼴이었다.
 * 그래서 접힌 바는 「시그널 · 원문」 서랍 열기 손잡이 하나로 줄이고, 안읽음 배지만 남긴다.
 * 지구본 지형과 분리되도록 불투명한 다크 바탕(bg-slate-950)과 선명한 윗선을 쓴다.
 */
function IntelDrawerHandle({
  unreadCount,
  pulsing,
  lang,
  onOpen,
}: {
  unreadCount: number;
  pulsing: boolean;
  lang: LabelLanguage;
  onOpen: () => void;
}) {
  const badge = formatUnreadBadge(unreadCount);
  const label = lang === "en" ? INTEL_DRAWER_TITLE.en : INTEL_DRAWER_TITLE.ko;
  const shelfCount = useFlashShelf().length;
  const [landed, setLanded] = useState(false);
  const prevShelfRef = useRef<number | null>(null);
  useEffect(() => {
    const prev = prevShelfRef.current;
    prevShelfRef.current = shelfCount;
    // 처음 그릴 때(저장돼 있던 수)는 반짝이지 않고, 읽은 카드가 더 내려왔을 때만 한 번 반짝인다
    if (prev == null || shelfCount <= prev) return;
    setLanded(true);
    const timer = window.setTimeout(() => setLanded(false), 700);
    return () => window.clearTimeout(timer);
  }, [shelfCount]);
  return (
    <button
      type="button"
      onClick={onOpen}
      data-intel-drawer-handle
      data-flash-shelf-count={shelfCount > 0 ? shelfCount : undefined}
      data-breaking-feed-pulse={pulsing ? "1" : undefined}
      aria-label={
        lang === "en"
          ? `Open signal & original drawer${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`
          : `시그널 · 원문 서랍 열기${unreadCount > 0 ? `, 안읽음 ${unreadCount}건` : ""}`
      }
      className={`flex min-h-[44px] w-full items-center gap-2 border-t border-slate-700/80 bg-slate-950 px-3 py-2 text-left transition-colors hover:bg-slate-900/95 ${pulsing ? "breaking-feed-pulse" : ""} ${landed ? "flash-shelf-land" : ""}`}
    >
      <span className="intel-news-sheet__handle shrink-0" aria-hidden />
      <span className="shrink-0 font-mono text-micro font-bold uppercase tracking-[0.14em] text-rose-300">{label}</span>
      <span className="min-w-0 flex-1 truncate text-meta font-medium text-slate-400">
        {lang === "en" ? "Flash · Trading · Signals · Reports · Original" : "속보 · 트레이딩 · 시그널 · 자료 · 원문"}
        {shelfCount > 0 ? (
          <span data-flash-shelf-note className="ml-2 tabular-nums text-white/55">
            {lang === "en" ? `Read flashes ${shelfCount}` : `읽은 속보 ${shelfCount}`}
          </span>
        ) : null}
      </span>
      {badge ? (
        <span
          data-breaking-feed-unread
          aria-label={lang === "en" ? `${unreadCount} unread` : `안읽음 ${unreadCount}건`}
          className="shrink-0 rounded-full bg-red-500 px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-white"
        >
          {badge}
        </span>
      ) : null}
      <span className="shrink-0 font-mono text-micro leading-none text-slate-500" aria-hidden>
        ▴
      </span>
    </button>
  );
}

export const DynamicIntelStack = memo(function DynamicIntelStack({
  viewerMode = "conflict",
  fabOnly = false,
  collapsedByDefault = false,
  onOpenSheet,
  onOpenCurrentLocationNews,
  currentLocationTheater = null,
  backdropProbe = null,
  onFlyToTheater,
  onEnableLayer,
  onFlyToCoords,
}: IntelCompactBarProps) {
  const { lang, t } = useLocale();
  const {
    payload,
    preferEconomyNews,
    theaterFilter,
    localizedTitle,
    feedUnreadCount,
    feedPulsing,
    markFeedRead,
  } = useNewsStreamContext();
  const isEconomy = viewerMode === "economy" || preferEconomyNews;
  /** 밝은 지형(주간 위성·사막·설원) 위에서 하단 창을 짙은 불투명으로 자동 전환 */
  const basemapTone = useBasemapTone();
  const brightBackdrop = useBottomNewsBackdropBright(basemapTone, backdropProbe);
  const locationTheater =
    currentLocationTheater && currentLocationTheater !== "all"
      ? currentLocationTheater
      : theaterFilter && theaterFilter !== "all"
        ? theaterFilter
        : null;
  const timelineMode: ViewerMode = isEconomy ? "economy" : "conflict";
  const hero = payload?.hero ?? null;
  const mode = resolveIntelStackMode(hero);
  const isAlert = mode === "alert";
  /**
   * 하단 헤드라인 띠 목록 — 지금 히어로가 0번, 이어서 전선별 급보 후보(`flashHeroes`).
   * 페이지 위치는 index가 아니라 id로 기억한다 — 새 속보가 들어와 목록이 바뀌어도 보던 헤드라인을
   * 유지하고, 그 헤드라인이 빠지면 0번(지금 히어로)으로 돌아간다. 자동으로 넘어가는 일은 없다.
   */
  const headlineItems = useMemo(() => headlineStripItems(payload), [payload]);
  const [headlineId, setHeadlineId] = useState<string | null>(null);
  const headlineIndex = headlineIndexForId(headlineItems, headlineId);
  const stepHeadline = useCallback(
    (delta: -1 | 1) => {
      setHeadlineId((prev) => {
        if (headlineItems.length < 2) return prev;
        const cur = headlineIndexForId(headlineItems, prev);
        const next = stepHeadlineIndex(cur, delta, headlineItems.length);
        return headlineItems[next]?.id ?? prev;
      });
    },
    [headlineItems],
  );
  /** 하단 바를 눌러 펼쳐 읽으면 안읽음을 0으로 되돌린다 */
  const openFeed = useCallback(() => {
    markFeedRead();
    onOpenSheet("all");
  }, [markFeedRead, onOpenSheet]);
  const [todayHidden, setTodayHidden] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const lastBreakingHeroIdRef = useRef<string | null>(null);
  /** pending: 방향 판별 전 · active: 하향 dismiss 드래그 확정(위로 스크롤은 가로채지 않음) */
  const dockDragRef = useRef<{
    pointerId: number;
    startY: number;
    pending: boolean;
    active: boolean;
  } | null>(null);
  const [dockDragY, setDockDragY] = useState(0);
  const stackRootRef = useRef<HTMLDivElement>(null);

  /** S급만 SOS 모스 (A는 배너만 · 사이렌 없음). 귀중 속보 양피지가 타전하면 그쪽으로 음향 위임 */
  useEffect(() => {
    if (!isAlert || !hero?.id || !resolveBreakingSos(hero)) {
      if (!isAlert) lastBreakingHeroIdRef.current = null;
      return;
    }
    if (lastBreakingHeroIdRef.current === hero.id) return;
    if (
      wasBreakingFlashClaimed(hero.id) ||
      shouldOpenBreakingFlash(hero, isEconomy)
    ) {
      lastBreakingHeroIdRef.current = hero.id;
      return;
    }
    lastBreakingHeroIdRef.current = hero.id;
    const bed = isEconomy
      ? resolveEconomyFlashBed(`${hero.title} ${hero.summary ?? ""}`)
      : resolveConflictFlashBed(`${hero.title} ${hero.summary ?? ""}`);
    emitBreakingDispatchSound({ bed });
  }, [isAlert, hero, hero?.id, hero?.breakingRank, isEconomy]);

  useEffect(() => {
    setTodayHidden(isTodayBriefingDismissed());
    // 4 인프라(관측) 진입 — 하단 현위치·헤드라인 서랍을 접어 지구본을 가리지 않게 한다(지시 2027-01-01).
    // 이 효과는 `collapsedByDefault` 가 바뀔 때만 다시 돈다 — 사용자가 펼치면(setDockCollapsed(false))
    // 모드가 그대로인 한 다시 접지 않는다.
    setDockCollapsed(initialIntelDockCollapsed(collapsedByDefault, readIntelDockCollapsed()));
  }, [collapsedByDefault]);

  const collapseDock = useCallback(() => {
    setDockCollapsed(true);
    writeIntelDockCollapsed(true);
    setDockDragY(0);
    dismissIntelDragHint();
  }, []);

  const expandDock = useCallback(() => {
    setDockCollapsed(false);
    writeIntelDockCollapsed(false);
    setDockDragY(0);
  }, []);

  const todayBriefing = useMemo(() => {
    if (fabOnly || isAlert || todayHidden || dockCollapsed) return null;
    return buildTodayBriefing(payload, lang, localizedTitle);
  }, [fabOnly, isAlert, todayHidden, dockCollapsed, payload, lang, localizedTitle]);

  /** 스택 실측 높이 → clearance. 하드코딩 rem(+today 7.5rem)이 중하단으로 뜨던 원인 제거 */
  useEffect(() => {
    const root = document.documentElement;
    const el = stackRootRef.current;
    const fallback = () => {
      // 실측을 못 하면 스택 윗변 표시는 걷는다 — 기둥은 예전처럼 clearance 값만 쓴다
      root.style.removeProperty("--bottom-intel-stack-top");
      if (fabOnly) {
        root.style.setProperty("--bottom-intel-stack-clearance", "4.5rem");
        return;
      }
      if (dockCollapsed) {
        root.style.setProperty(
          "--bottom-intel-stack-clearance",
          INTEL_STACK_CLEARANCE_COLLAPSED,
        );
        return;
      }
      root.style.setProperty(
        "--bottom-intel-stack-clearance",
        resolveIntelStackClearance(mode, viewerMode),
      );
    };

    if (!el) {
      fallback();
      return;
    }

    const publish = () => {
      const h = el.getBoundingClientRect().height;
      if (!Number.isFinite(h) || h < 8) {
        fallback();
        return;
      }
      const px = clampIntelStackClearancePx(h);
      root.style.setProperty("--bottom-intel-stack-clearance", `${px}px`);
      /**
       * 2026-12-27 겹침 수리 — clearance 는 36vh 상한(clamp)이 걸리면 스택 실제 높이보다 작아진다.
       * 그때도 하단 기둥(「레이어 · 상태」 + 면책)과 범례 알약이 스택을 덮지 않도록,
       * 스택의 실제 윗변(바닥 여백 0.75rem + 8px 틈새)을 따로 적어 둔다(globals.css 가 max로 고른다).
       */
      root.style.setProperty("--bottom-intel-stack-top", `${Math.ceil(h) + 12 + 8}px`);
    };

    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    window.addEventListener("resize", publish);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", publish);
      root.style.removeProperty("--bottom-intel-stack-top");
      root.style.setProperty(
        "--bottom-intel-stack-clearance",
        resolveIntelStackClearance("calm", viewerMode),
      );
    };
  }, [fabOnly, dockCollapsed, mode, viewerMode, todayBriefing, isAlert]);

  const showFab = fabOnly || !isAlert || dockCollapsed;

  const handleTodayOpen = useCallback(() => {
    if (!todayBriefing) return;
    onFlyToTheater?.(todayBriefing.theater);
    onOpenSheet(todayBriefing.theater);
  }, [todayBriefing, onFlyToTheater, onOpenSheet]);

  const handleTodayDismiss = useCallback(() => {
    dismissTodayBriefing();
    setTodayHidden(true);
  }, []);

  const onDockHandlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    dockDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      pending: true,
      active: false,
    };
  }, []);

  const onDockHandlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dockDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = event.clientY - drag.startY;
    if (drag.pending) {
      if (delta <= -8) {
        // 위로 스와이프 → 스크롤/제스처에 양보 (capture 하지 않음)
        dockDragRef.current = null;
        setDockDragY(0);
        return;
      }
      if (delta < 10) return;
      drag.pending = false;
      drag.active = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
    }
    if (!drag.active) return;
    setDockDragY(Math.max(0, delta));
  }, []);

  const onDockHandlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dockDragRef.current;
      dockDragRef.current = null;
      if (!drag || drag.pointerId !== event.pointerId) return;
      if (drag.active) {
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          /* ignore */
        }
        const delta = Math.max(0, event.clientY - drag.startY);
        if (delta > 56) collapseDock();
        else setDockDragY(0);
        return;
      }
      setDockDragY(0);
    },
    [collapseDock],
  );

  if (fabOnly) {
    return (
      <div
        ref={stackRootRef}
        id="bottom-intel-compact"
        className="intel-stack intel-stack--fab-only pointer-events-none flex flex-col items-center"
      >
        <HoverHint
          placement="top"
          title={isEconomy ? t("hoverEconomyFab") : t("hoverIntelFab")}
          detail={isEconomy ? t("hoverEconomyFabHint") : t("hoverIntelFabHint")}
        >
          <button
            type="button"
            onClick={() => onOpenSheet("all")}
            aria-label={isEconomy ? t("hoverEconomyFabOpenAria") : t("hoverIntelFabOpenAria")}
            className={`intel-mini-fab tap-target pointer-events-auto flex h-11 shrink-0 items-center justify-center gap-1.5 px-3 rounded-xl border text-sm shadow-lg transition ${
              isEconomy
                ? "border-emerald-300/55 bg-emerald-900/95 text-emerald-50 ring-1 ring-emerald-300/25 hover:border-emerald-200/40 hover:bg-emerald-900/90"
                : "border-sky-300/55 bg-[#0d2a55] text-sky-50 ring-1 ring-sky-300/25 hover:border-sky-200/40 hover:bg-[#0c2040]/90"
            }`}
          >
            <span className="text-xl leading-none" aria-hidden>
                <LineIcon name={isEconomy ? "trend" : "news"} size={20} />
              </span>
              <span className="text-meta font-semibold tracking-tight">
                {isEconomy ? (lang === "en" ? "Markets" : "시황") : lang === "en" ? INTEL_DRAWER_TITLE.en : INTEL_DRAWER_TITLE.ko}
              </span>
          </button>
        </HoverHint>
      </div>
    );
  }

  if (dockCollapsed) {
    return (
        <div
          ref={stackRootRef}
          id="bottom-intel-compact"
          className="intel-stack intel-stack--collapsed pointer-events-none flex w-[min(94vw,420px)] flex-col items-stretch"
        >
        <div
          className={`intel-stack-panel pointer-events-auto flex items-center gap-2 rounded-2xl border border-t-2 border-slate-700/80 bg-slate-950 px-3 py-2 shadow-2xl transition-colors duration-300 ${feedPulsing ? "breaking-feed-pulse" : ""}`}
        >
          <button
            type="button"
            onClick={expandDock}
            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-left"
            aria-label={t("intelDockExpandAria")}
          >
            <span className="intel-news-sheet__handle shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block text-meta font-medium text-sky-50/90">
                {t("intelDockGlobeFullscreen")}
              </span>
              <span className="block truncate text-micro text-sky-200/55">
                {t("intelDockExpandHint")}
              </span>
            </span>
            {formatUnreadBadge(feedUnreadCount) ? (
              <span
                data-breaking-feed-unread
                aria-label={lang === "en" ? `${feedUnreadCount} unread` : `안읽음 ${feedUnreadCount}건`}
                className="ml-auto shrink-0 rounded-full bg-red-500 px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-white"
              >
                {formatUnreadBadge(feedUnreadCount)}
              </span>
            ) : null}
          </button>
          <HoverHint
            placement="top"
            title={isEconomy ? t("hoverEconomyFab") : t("hoverIntelFab")}
            detail={isEconomy ? t("hoverEconomyFabHint") : t("hoverIntelFabHint")}
          >
            <button
              type="button"
              onClick={() => {
                expandDock();
                openFeed();
              }}
              aria-label={isEconomy ? t("hoverEconomyFabOpenAria") : t("hoverIntelFabOpenAria")}
              className={`intel-mini-fab tap-target flex h-11 shrink-0 items-center justify-center gap-1.5 px-3 rounded-xl border text-sm transition ${
                isEconomy
                  ? "border-emerald-300/55 bg-emerald-900/95 text-emerald-50 ring-1 ring-emerald-300/25"
                  : "border-sky-300/55 bg-[#0d2a55] text-sky-50 ring-1 ring-sky-300/25"
              }`}
            >
              <span className="text-xl leading-none" aria-hidden>
                <LineIcon name={isEconomy ? "trend" : "news"} size={20} />
              </span>
              <span className="text-meta font-semibold tracking-tight">
                {isEconomy ? (lang === "en" ? "Markets" : "시황") : lang === "en" ? INTEL_DRAWER_TITLE.en : INTEL_DRAWER_TITLE.ko}
              </span>
            </button>
          </HoverHint>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stackRootRef}
      id="bottom-intel-compact"
      className={`intel-stack pointer-events-none flex w-[min(96vw,720px)] flex-col items-stretch gap-2 ${
        isAlert ? "intel-stack--alert w-[min(96vw,860px)]" : "intel-stack--calm"
      }`}
      style={
        dockDragY > 0
          ? { transform: `translate(-50%, ${dockDragY}px)` }
          : undefined
      }
    >
      {!fabOnly && locationTheater && onOpenCurrentLocationNews ? (
        <button
          type="button"
          onClick={onOpenCurrentLocationNews}
          className={`pointer-events-auto flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left shadow-xl transition-colors duration-300 hover:brightness-110 active:scale-[0.99] ${
            isEconomy
              ? brightBackdrop
                ? "border-emerald-400/40 bg-slate-950"
                : "border-emerald-400/30 bg-[#071018]"
              : brightBackdrop
                ? "border-sky-400/45 bg-slate-950"
                : "border-sky-400/35 bg-[#0a1428]"
          }`}
          aria-label={
            lang === "en"
              ? `Open breaking news for ${theaterLabel(locationTheater, lang)}`
              : `${theaterLabel(locationTheater, lang)} 현위치 속보 열기`
          }
        >
          <span className="min-w-0">
            <span
              className={`block text-micro font-bold uppercase tracking-[0.18em] ${
                isEconomy ? "text-emerald-200/90" : "text-sky-200/90"
              }`}
            >
              {lang === "en" ? "Current location" : "현위치"}
            </span>
            <span className="mt-0.5 block truncate text-xs font-semibold text-slate-50">
              {theaterLabel(locationTheater, lang)}
              <span className="ml-1.5 font-normal text-slate-400">
                {lang === "en" ? "· related flash" : "· 관련 속보"}
              </span>
            </span>
          </span>
          <span
            className={`shrink-0 text-micro font-semibold uppercase tracking-wider ${
              isEconomy ? "text-emerald-300/90" : "text-sky-300/90"
            }`}
          >
            {lang === "en" ? "Open →" : "열기 →"}
          </span>
        </button>
      ) : null}

      {todayBriefing ? (
        <TodayHotspotChip
          briefing={todayBriefing}
          economy={isEconomy}
          brightBackdrop={brightBackdrop}
          onOpen={handleTodayOpen}
          onDismiss={handleTodayDismiss}
        />
      ) : null}

      {!fabOnly && !dockCollapsed ? (
        <InterestRecommendChips
          economy={isEconomy}
          onFlyToTheater={onFlyToTheater}
          onOpenSheet={onOpenSheet}
          onEnableLayer={onEnableLayer}
        />
      ) : null}

      <div
        className={`intel-stack-panel pointer-events-auto flex flex-col overflow-hidden rounded-2xl shadow-2xl transition-colors duration-300 ${
          isAlert
            ? `border ${
                isEconomy
                  ? brightBackdrop
                    ? "intel-stack-panel--alert border-emerald-400/40 bg-slate-950"
                    : "intel-stack-panel--alert border-emerald-400/30 bg-[#071018]"
                  : brightBackdrop
                    ? "intel-stack-panel--alert border-rose-400/45 bg-slate-950"
                    : "intel-stack-panel--alert border-rose-400/30 bg-[#0a0c14]"
              } border-t-2 border-slate-700/80`
            : "border-t-2 border-slate-700/80 bg-slate-950"
        }`}
      >
        {isAlert ? (
          <>
            <div
              className="intel-drag-handle flex cursor-grab touch-pan-y flex-col items-center gap-1 px-3 pb-1 pt-2 active:cursor-grabbing"
              onPointerDown={onDockHandlePointerDown}
              onPointerMove={onDockHandlePointerMove}
              onPointerUp={onDockHandlePointerUp}
              onPointerCancel={onDockHandlePointerUp}
              role="slider"
              aria-valuemin={0}
              aria-valuemax={1}
              aria-valuenow={0}
              aria-label={t("intelDockCollapseAria")}
              title={t("intelDockCollapseHint")}
            >
              <span className="intel-news-sheet__handle" aria-hidden />
              <span className="text-micro tracking-wide text-sky-200/60">
                {t("intelDockCollapseHint")}
              </span>
            </div>
            <IntelDragDismissHint />
          </>
        ) : null}

        {isAlert && hero ? (
          <HeroHeadlineBanner
            items={headlineItems}
            index={headlineIndex}
            onStep={stepHeadline}
            onFlyToCoords={onFlyToCoords}
            onOpenSheet={onOpenSheet}
            economy={isEconomy}
            brightBackdrop={brightBackdrop}
            viewerMode={timelineMode}
            unreadCount={feedUnreadCount}
            pulsing={headlineIndex === 0 && feedPulsing}
          />
        ) : null}

        {!isAlert ? (
          <IntelDrawerHandle
            unreadCount={feedUnreadCount}
            pulsing={feedPulsing}
            lang={lang}
            onOpen={openFeed}
          />
        ) : null}

        {!isAlert && hero ? (
          <>
            <EventMarketReactionCard
              theater={hero.theater}
              ageMinutes={hero.ageMinutes}
              prominent
              viewerMode={timelineMode}
            />
            <CounterfactualInvestCard
              theater={hero.theater}
              ageMinutes={hero.ageMinutes}
              viewerMode={timelineMode}
              prominent
            />
          </>
        ) : null}
      </div>

      {showFab ? (
        <div className="flex items-end justify-center">
          <HoverHint
            placement="top"
            title={isEconomy ? t("hoverEconomyFab") : t("hoverIntelFab")}
            detail={isEconomy ? t("hoverEconomyFabHint") : t("hoverIntelFabHint")}
          >
            <button
              type="button"
              onClick={() => onOpenSheet("all")}
              aria-label={isEconomy ? t("hoverEconomyFabOpenAria") : t("hoverIntelFabOpenAria")}
              className={`intel-mini-fab tap-target pointer-events-auto flex h-11 shrink-0 items-center justify-center gap-1.5 px-3 rounded-xl border text-sm shadow-lg transition ${
                isEconomy
                  ? "border-emerald-300/55 bg-emerald-900/95 text-emerald-50 ring-1 ring-emerald-300/25 hover:border-emerald-200/40 hover:bg-emerald-900/90"
                  : "border-sky-300/55 bg-[#0d2a55] text-sky-50 ring-1 ring-sky-300/25 hover:border-sky-200/40 hover:bg-[#0c2040]/90"
              }`}
            >
              <span className="text-xl leading-none" aria-hidden>
                <LineIcon name={isEconomy ? "trend" : "news"} size={20} />
              </span>
              <span className="text-meta font-semibold tracking-tight">
                {isEconomy ? (lang === "en" ? "Markets" : "시황") : lang === "en" ? INTEL_DRAWER_TITLE.en : INTEL_DRAWER_TITLE.ko}
              </span>
            </button>
          </HoverHint>
        </div>
      ) : null}
    </div>
  );
});

/** @deprecated alias — use DynamicIntelStack */
export const IntelCompactBar = DynamicIntelStack;

function EconomyGenreChipBar({
  filter,
  onChange,
  payload,
}: {
  filter: EconomyGenreFilter;
  onChange: (v: EconomyGenreFilter) => void;
  payload: NewsStreamPayload | null;
}) {
  const { lang, t } = useLocale();
  const economyCount = payload?.stats.economy ?? 0;
  const chips: Array<{ id: EconomyGenreFilter; label: string; count?: number; hint: string }> = [
    {
      id: "all",
      label: t("econGenreAll"),
      count: economyCount,
      hint: t("econGenreAllHint"),
    },
    ...ECONOMY_GENRE_ORDER.map((id) => ({
      id,
      label: economyGenreLabel(id, lang),
      count: payload?.stats.genres?.[id],
      hint: economyGenreHint(id, lang),
    })),
  ];

  return (
    <div className="shrink-0 border-b border-white/10 px-3 py-2">
      <p className="mb-1.5 text-micro font-medium text-white/40">
        {t("econGenreBar")}
      </p>
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {chips.map((chip) => {
          const active = filter === chip.id;
          const hasItems = chip.id === "all" || (chip.count ?? 0) > 0;
          return (
            <HoverHint key={chip.id} placement="bottom" title={chip.label} detail={chip.hint}>
              <button
                type="button"
                onClick={() => onChange(chip.id)}
                className={sheetChipClass(active, hasItems)}
              >
                {chip.label}
                {chip.count != null && chip.count > 0 ? (
                  <span className="ml-1 text-micro opacity-70">{chip.count}</span>
                ) : null}
              </button>
            </HoverHint>
          );
        })}
      </div>
    </div>
  );
}

function FlyToMapButton({
  onClick,
  label,
}: {
  onClick: () => void;
  label?: string;
}) {
  const { t, lang } = useLocale();
  const buttonLabel = label ?? (lang === "en" ? "View on map" : "지도보러가기");
  return (
    <HoverHint
      placement="top"
      title={t("hoverViewOnMap")}
      detail={t("hoverViewOnMapHint")}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClick();
        }}
        className={`shrink-0 ${SHEET_ACTION}`}
      >
        {buttonLabel}
      </button>
    </HoverHint>
  );
}

type IntelSheetTabBarProps = {
  active: IntelSheetPrimaryTab;
  onChange: (tab: IntelSheetPrimaryTab) => void;
  newsCount: number;
  peopleCount: number;
  marketMacroCount: number;
  telegramCount: number;
  viinaCount: number;
  gdeltCount: number;
  showTelegram: boolean;
  showViina: boolean;
  showGdelt: boolean;
  economyMode?: boolean;
};

/**
 * 하단 서랍 상위 탭 줄 — 2026-12-26 대개편으로 네 칸만 둔다.
 *  트레이딩(기본) · 시그널 · 자료·보고서 · 원문
 * 열다섯 탭을 한 줄에 늘어놓지 않는다. 세부 갈래는 탭 아래 압축 알약 줄이 맡는다.
 * 지경학 모드는 예전 경제 탭 줄을 그대로 둔다.
 */
function IntelSheetTabBar({
  active,
  onChange,
  newsCount,
  peopleCount,
  marketMacroCount,
  telegramCount,
  viinaCount,
  gdeltCount,
  showTelegram,
  showViina,
  showGdelt,
  economyMode = false,
  economyTab = "news",
  onEconomyTabChange,
}: IntelSheetTabBarProps & {
  economyTab?: EconomyIntelTab;
  onEconomyTabChange?: (tab: EconomyIntelTab) => void;
}) {
  void telegramCount;
  void viinaCount;
  void gdeltCount;
  void showTelegram;
  void showViina;
  void showGdelt;
  const { t } = useLocale();
  const isCompactUi = useCompactUi();
  const shelfCount = useFlashShelf().length;
  if (economyMode) {
    const economyBtn = (tab: EconomyIntelTab, label: string) => (
      <button
        key={tab}
        type="button"
        onClick={() => onEconomyTabChange?.(tab)}
        className={sheetTabClass(economyTab === tab)}
      >
        {label}
        {tab === "news" && newsCount > 0 ? (
          <span className={SHEET_TAB_COUNT}>{newsCount}</span>
        ) : null}
      </button>
    );
    return (
      <div
        id="intel-sheet-tabs"
        className={SHEET_BAR}
      >
        {SHOW_INVESTMENT_UI ? economyBtn("markets", t("intelSheetMarketsTab")) : null}
        {economyBtn("majors", t("intelSheetMajorsTab"))}
        {/* 데스크톱: 해운·초크는 우측 레일 — 모바일만 시트 탭 유지 */}
        {isCompactUi
          ? economyBtn("shipping-choke", t("intelSheetShippingChokeTab"))
          : null}
        {economyBtn("aviation", t("intelSheetAviationTab"))}
        {economyBtn("news", "RSS · 속보")}
        {economyBtn("market-macro", t("intelSheetMarketMacroTab"))}
        {economyBtn("video", t("intelSheetVideoTab"))}
      </div>
    );
  }

  const primaryBtn = (tab: IntelSheetPrimaryTab, label: string, count?: number) => (
    <button
      key={tab}
      type="button"
      role="tab"
      aria-selected={active === tab}
      data-intel-primary-tab={tab}
      onClick={() => onChange(tab)}
      className={sheetTabClass(active === tab)}
    >
      {label}
      {count != null && count > 0 ? <span className={SHEET_TAB_COUNT}>{count}</span> : null}
    </button>
  );

  return (
    <div id="intel-sheet-tabs" className={SHEET_BAR} role="tablist" aria-label={t("intelDrawerHandle")}>
      {primaryBtn("flash", t("intelDrawerFlashTab"), shelfCount)}
      {primaryBtn("trading", t("intelDrawerTradingTab"), marketMacroCount)}
      {primaryBtn("signal", t("intelDrawerSignalTab"))}
      {primaryBtn("region", t("intelDrawerRegionTab"))}
      {primaryBtn("reports", t("intelDrawerReportsTab"), peopleCount)}
      {primaryBtn("original", t("intelDrawerOriginalTab"))}
    </div>
  );
}

type IntelNewsSheetProps = {
  open: boolean;
  /** 다른 하단 패널(항로 위험도 스트립)이 열려 있는 동안 이 시트를 아래로 물린다 */
  suppressed?: boolean;
  onClose: () => void;
  onOpen?: () => void;
  onFlyToMap?: (target: MapFlyTarget) => void;
  /** 뉴스 인사이트 우측 패널 */
  onOpenNewsInsight?: (item: NewsStreamItem) => void;
  /** 뉴스 항목·검색 결과를 눌렀을 때 — 외부 원문 대신 그 사건의 양피지 사건 파일을 연다 */
  onOpenNewsDossier?: (item: NewsStreamItem) => void;
  /** 하단으로 내려온 우측 기사(전선·선박·물리·시장)를 눌렀을 때 — 그 사건 파일을 연다 */
  onOpenFeedStackItem?: (item: StackItem) => void;
  showTelegram?: boolean;
  telegramAlerts?: TelegramAlert[];
  telegramLive?: boolean;
  telegramStatus?: "idle" | "loading" | "ok" | "error" | "stub" | "waiting";
  telegramNeedsAuth?: boolean;
  telegramSessionExists?: boolean;
  telegramEmbedMode?: boolean;
  telegramChannelCount?: number;
  showViina?: boolean;
  viinaEvents?: ViinaFrontEvent[];
  viinaControlDate?: string | null;
  viinaRuCellCount?: number;
  viinaLoading?: boolean;
  onViinaFlyTo?: (event: ViinaFrontEvent) => void;
  showGdelt?: boolean;
  gdeltAlerts?: MenuCoreAlert[];
  gdeltLiveStatus?: "idle" | "loading" | "ok" | "error";
  gdeltErrorMessage?: string | null;
  onGdeltSelect?: (alert: MenuCoreAlert) => void;
  onCloseGdeltLayer?: () => void;
  initialIntelTab?: IntelSheetTab;
  autoOpenOnMount?: boolean;
  onCloseTelegramLayer?: () => void;
  /** 텔레그램 본문 지명 → 지도 fly (지정학) */
  onTelegramFlyToPlace?: (place: { lat: number; lng: number; label: string }) => void;
  /** 뉴스 신뢰도 등급 패널 */
  onOpenTrust?: () => void;
  /** 하단 창 뒤 지구본 밝기 판정용 — 지도 중심·고도·좌표 접근자 */
  backdropProbe?: BottomBackdropProbe | null;
  /** ── 「시그널」·「자료·보고서」 알약이 쓰는 이미 받아 둔 자료 (새 요청 없음) ── */
  items?: readonly StackItem[];
  shipIds?: ReadonlySet<string>;
  newsPool?: readonly NewsStreamItem[];
  marketLinks?: ReadonlyMap<string, NewsMarketLink>;
  ukmtoIncidents?: readonly UkmtoIncidentPoint[] | null;
  ukmtoStatus?: "idle" | "loading" | "ok" | "error";
  onOpenUkmtoAlertA4?: (incident: UkmtoIncidentPoint) => void;
  onOpenUkmtoBrief?: (incident: UkmtoIncidentPoint) => void;
  convergenceObservations?: readonly ConvergenceObservation[];
  /** 알약 안의 시그널 행을 누르면 — 노트 보고서가 먼저 열린다 */
  onSelectStackItem?: (id: string) => void;
  onFlyToCoords?: (lat: number, lng: number) => void;
  /** 우측에서 하단으로 옮긴 8개 도크(전선·육상·에너지·지진·해양·동향·회랑·차단·싱크탱크·긴급공시·무기수출) */
  dockEntries?: RightDockEntry[];
  dockOpenRequest?: { id: string; nonce: number } | null;
  onDockActiveChange?: (id: string | null) => void;
};

const EMPTY_DOCK_ENTRIES: RightDockEntry[] = [];
const EMPTY_STACK_ITEMS: readonly StackItem[] = [];
const EMPTY_SHIP_IDS: ReadonlySet<string> = new Set<string>();
const EMPTY_NEWS_POOL: readonly NewsStreamItem[] = [];
const EMPTY_CONVERGENCE_OBSERVATIONS: readonly ConvergenceObservation[] = [];

/**
 * 하단 뉴스 시트 — memo(forwardRef)로 감싼다.
 *
 * 닫혀 있을 때(기본 상태)도 DOM은 `visibility:hidden` 시트로 남아 있어서, 부모(GlobeDashboard)가
 * 호버·폴링·타이머로 다시 그려질 때마다 이 3,900줄 시트 본문(목록·시장·거시 피드)이 통째로
 * 다시 계산됐다. 시트에 넘기는 콜백·probe는 GlobeDashboard에서 useStableCallback/useMemo로
 * 고정 참조가 되었으므로, 값이 그대로면 여기서 렌더를 건너뛴다.
 * (뉴스 스트림·언어·테마 같은 context가 바뀌면 그때는 그대로 다시 그린다.)
 */
export const IntelNewsSheet = memo(
  forwardRef<BottomIntelStackHandle, IntelNewsSheetProps>(
  function IntelNewsSheet(
    {
      open,
      suppressed = false,
      onClose,
      onOpen,
      onOpenNewsInsight,
      onOpenNewsDossier,
      onOpenFeedStackItem,
      showTelegram = false,
      telegramAlerts = [],
      telegramLive = false,
      telegramStatus = "idle",
      telegramNeedsAuth,
      telegramSessionExists,
      telegramEmbedMode = true,
      telegramChannelCount = 0,
      showViina = false,
      viinaEvents = [],
      viinaControlDate = null,
      viinaRuCellCount = 0,
      viinaLoading = false,
      onViinaFlyTo,
      showGdelt = false,
      gdeltAlerts = [],
      gdeltLiveStatus = "idle",
      gdeltErrorMessage = null,
      onGdeltSelect,
      onCloseGdeltLayer,
      initialIntelTab = "trading",
      autoOpenOnMount = false,
      onCloseTelegramLayer: _onCloseTelegramLayer,
      onTelegramFlyToPlace,
      onOpenTrust,
      backdropProbe = null,
      items = EMPTY_STACK_ITEMS,
      shipIds = EMPTY_SHIP_IDS,
      newsPool = EMPTY_NEWS_POOL,
      marketLinks,
      ukmtoIncidents,
      ukmtoStatus,
      onOpenUkmtoAlertA4,
      onOpenUkmtoBrief,
      convergenceObservations = EMPTY_CONVERGENCE_OBSERVATIONS,
      onSelectStackItem,
      onFlyToCoords,
      dockEntries = EMPTY_DOCK_ENTRIES,
      dockOpenRequest,
      onDockActiveChange,
    },
    ref,
  ) {
    void _onCloseTelegramLayer;
    const {
      payload,
      refresh,
      showTier3,
      setShowTier3,
      theaterFilter,
      setTheaterFilter,
      preferEconomyNews,
      viewPackages,
      labelLanguage,
      localizedTitle,
      feedEntries,
      markFeedRead,
    } = useNewsStreamContext();
    const { lang, t } = useLocale();
    /** 밝은 지형(주간 위성·사막·설원) 위에서 시트를 더 짙게 — 흰 글자 가독성 */
    const basemapTone = useBasemapTone();
    const brightBackdrop = useBottomNewsBackdropBright(basemapTone, backdropProbe);
    const isCompactUi = useCompactUi();
    const { profile: interestProfile } = useInterestProfile(
      preferEconomyNews ? "economy" : "conflict",
    );
    const interestTheaterBoost = useMemo(
      () => interestTheaterScores(interestProfile),
      [interestProfile],
    );
    const initialLocation = useMemo(() => resolveIntelDrawerLocation(initialIntelTab), [initialIntelTab]);
    const [primaryTab, setPrimaryTab] = useState<IntelSheetPrimaryTab>(initialLocation.primary);
    const [tradingPill, setTradingPill] = useState<TradingPill>(initialLocation.tradingPill ?? "market-macro");
    const [signalPill, setSignalPill] = useState<SignalPill>(initialLocation.signalPill ?? "board");
    const [reportsPill, setReportsPill] = useState<ReportsPill>(initialLocation.reportsPill ?? "voices");
    /** 「원문」 탭에 띄울 기사 — 노트 보고서의 「하단에서 원문 보기」가 넘긴다 */
    const [originalTarget, setOriginalTarget] = useState<OriginalReaderTarget | null>(null);
    const [economyTab, setEconomyTab] = useState<EconomyIntelTab>("news");
    const [economyGenre, setEconomyGenre] = useState<EconomyGenreFilter>("all");
    const [marketMacroFilter, setMarketMacroFilter] = useState<MarketMacroFilter>("all");
    const marketMacroFeed = useMarketMacroFeed(labelLanguage === "en" ? "en" : "ko");
    const [newsSearchQuery, setNewsSearchQuery] = useState("");
    const [marketsSearchQuery, setMarketsSearchQuery] = useState("");
    const autoOpenedRef = useRef(false);
    const sheetDragRef = useRef<{
      pointerId: number;
      startY: number;
      pending: boolean;
      active: boolean;
    } | null>(null);
    const [sheetDragY, setSheetDragY] = useState(0);
    const [sheetDragging, setSheetDragging] = useState(false);

    const handleLeaveTelegramTab = useCallback(() => {
      setSignalPill("board");
    }, []);

    /** [기업] 탭의 「동시간대 지정학 이벤트」 단서 — 이미 받아 둔 뉴스스트림을 그대로 나눠 준다(추가 요청 없음) */
    const corporateNewsStream = useMemo(
      () => (payload ? [...(payload.verified ?? []), ...(payload.stateMedia ?? [])] : []),
      [payload],
    );

    const handleCloseGdeltLayer = useCallback(() => {
      setSignalPill("board");
      onCloseGdeltLayer?.();
    }, [onCloseGdeltLayer]);

    useEffect(() => {
      if (signalPill === "telegram" && !showTelegram) setSignalPill("board");
    }, [signalPill, showTelegram]);

    const telegramRegionFilter =
      theaterFilter === "russia-ukraine"
        ? ("ukraine" as const)
        : theaterFilter === "middle-east"
          ? ("middle-east" as const)
          : ("all" as const);

    useEffect(() => {
      if (signalPill === "gdelt" && !showGdelt) setSignalPill("board");
    }, [signalPill, showGdelt]);

    useEffect(() => {
      if (signalPill === "viina" && !showViina) setSignalPill("board");
    }, [signalPill, showViina]);

    /**
     * 다른 화면(시안 Flash 배너·양피지 등)이 도크 칸을 열어 달라고 하면——
     * 이제 도크는 하단 서랍 안에 있으므로 그 알약 자리로 옮긴다.
     */
    const seenDockRequestRef = useRef<number | null>(null);
    useEffect(() => {
      if (!open || !dockOpenRequest || seenDockRequestRef.current === dockOpenRequest.nonce) return;
      seenDockRequestRef.current = dockOpenRequest.nonce;
      const id = dockOpenRequest.id;
      if (id === "quake" || id === "maritime" || id === "corridors" || id === "outage" || id === "filings") {
        setPrimaryTab("trading");
        setTradingPill(id);
      } else if (id === "front" || id === "trend") {
        setPrimaryTab("signal");
        setSignalPill(id);
      } else if (id === "thinktank") {
        setPrimaryTab("reports");
        setReportsPill("thinktank");
      }
    }, [open, dockOpenRequest]);

    /** 국방부 A4가 닫히면 공문 배지가 시그널 서랍의 「국방부」 알약으로 날아간다 */
    const [defensePillPulse, setDefensePillPulse] = useState(false);
    const defensePulseRef = useRef<ReturnType<typeof pulseDefenseTabState> | null>(null);
    const pulseDefensePill = useCallback(() => {
      if (!defensePulseRef.current) {
        defensePulseRef.current = pulseDefenseTabState(setDefensePillPulse, {
          setTimeout: (fn, ms) => window.setTimeout(fn, ms),
          clearTimeout: (id) => window.clearTimeout(id),
        });
      }
      defensePulseRef.current.land();
    }, []);
    useEffect(() => () => defensePulseRef.current?.cancel(), []);
    useEffect(() => {
      if (!open) return undefined;
      const onFiled = (event: Event) => {
        const detail = (event as CustomEvent<DefenseDocFiledDetail>).detail ?? null;
        setPrimaryTab("signal");
        setSignalPill("defense");
        window.requestAnimationFrame(() =>
          window.requestAnimationFrame(() => {
            runDefenseDocFiledMotion(detail, { en: lang === "en", onLanded: pulseDefensePill });
          }),
        );
      };
      window.addEventListener(DEFENSE_DOC_FILED_EVENT, onFiled);
      return () => window.removeEventListener(DEFENSE_DOC_FILED_EVENT, onFiled);
    }, [open, lang, pulseDefensePill]);

    const openNewsPanel = useCallback(
      (
        theater: IntelTheaterFilter = "all",
        tab: IntelSheetTab = "trading",
        economyTabNext?: EconomyIntelTab,
        original?: OriginalReaderTarget | null,
      ) => {
        setTheaterFilter(theater);
        const loc = resolveIntelDrawerLocation(tab);
        setPrimaryTab(loc.primary);
        if (loc.tradingPill) setTradingPill(loc.tradingPill);
        if (loc.signalPill) setSignalPill(loc.signalPill);
        if (loc.reportsPill) setReportsPill(loc.reportsPill);
        if (loc.primary === "original") setOriginalTarget(original ?? null);
        if (economyTabNext) {
          // 데스크톱 해운·초크는 우측 레일 — 시트로는 뉴스 폴백
          setEconomyTab(
            !isCompactUi && economyTabNext === "shipping-choke"
              ? "news"
              : economyTabNext,
          );
        }
        void refresh();
        onOpen?.();
      },
      [isCompactUi, onOpen, refresh, setTheaterFilter],
    );

    useEffect(() => {
      if (!isCompactUi && economyTab === "shipping-choke") {
        setEconomyTab("news");
      }
    }, [economyTab, isCompactUi]);

    useEffect(() => {
      if (!autoOpenOnMount || autoOpenedRef.current) return;
      autoOpenedRef.current = true;
      openNewsPanel("all", initialIntelTab);
    }, [autoOpenOnMount, initialIntelTab, openNewsPanel]);

    const closeNewsPanel = useCallback(() => {
      setSheetDragY(0);
      setSheetDragging(false);
      dismissIntelDragHint();
      writeIntelDockCollapsed(true);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("cv-intel-dock-collapse"));
      }
      onClose();
    }, [onClose]);

    useEffect(() => {
      if (!open) {
        setSheetDragY(0);
        setSheetDragging(false);
      }
    }, [open]);

    const onSheetHandlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      sheetDragRef.current = {
        pointerId: event.pointerId,
        startY: event.clientY,
        pending: true,
        active: false,
      };
    }, []);

    const onSheetHandlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = sheetDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const delta = event.clientY - drag.startY;
      if (drag.pending) {
        if (delta <= -8) {
          // 위로 스와이프 → 본문 스크롤에 양보
          sheetDragRef.current = null;
          setSheetDragging(false);
          setSheetDragY(0);
          return;
        }
        if (delta < 10) return;
        drag.pending = false;
        drag.active = true;
        setSheetDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          /* ignore */
        }
      }
      if (!drag.active) return;
      setSheetDragY(Math.max(0, delta));
    }, []);

    const onSheetHandlePointerUp = useCallback(
      (event: ReactPointerEvent<HTMLDivElement>) => {
        const drag = sheetDragRef.current;
        sheetDragRef.current = null;
        setSheetDragging(false);
        if (!drag || drag.pointerId !== event.pointerId) return;
        if (drag.active) {
          try {
            event.currentTarget.releasePointerCapture(event.pointerId);
          } catch {
            /* ignore */
          }
          const delta = Math.max(0, event.clientY - drag.startY);
          if (delta > 72) closeNewsPanel();
          else setSheetDragY(0);
          return;
        }
        setSheetDragY(0);
      },
      [closeNewsPanel],
    );

    useImperativeHandle(
      bindableImperativeRef(ref),
      () => ({
        openNewsPanel,
        closeNewsPanel,
      }),
      [openNewsPanel, closeNewsPanel],
    );

    useEffect(() => {
      if (!preferEconomyNews) return;
      // 지경학 기본은 RSS·속보. 전장 칩이 숨겨지므로 지역 필터도 리셋.
      setEconomyTab("news");
      setEconomyGenre("all");
      setTheaterFilter("all");
      setNewsSearchQuery("");
      setMarketsSearchQuery("");
    }, [preferEconomyNews, setTheaterFilter]);

    const matchesEconomyItem = useCallback(
      (item: NewsStreamItem) => {
        if (preferEconomyNews) {
          // TheaterChipBar가 지경학에선 숨김 — 전장 필터를 적용하면 목록이 비어 보임
          if (item.feedTopic !== "economy") return false;
          // 동남아·남미·아프리카는 지정학 전용 — 지경학 시트에 절대 노출하지 않음
          if (isGeopoliticsOnlyTheater(item.theater)) return false;
          return matchesEconomyGenreItem(item, economyGenre);
        }
        return matchesTheaterFilter(item.theater, theaterFilter);
      },
      [theaterFilter, preferEconomyNews, economyGenre],
    );
    /**
     * 펼친 「속보 피드」 목록 — 뉴스 스트림과 우측에서 내려온 기사(전선·선박·물리·시장)를
     * 한 목록으로 합치고, 검색어·전장/장르 필터·관영 토글만 적용한다.
     */
    const visibleFeedEntries = useMemo(() => {
      const q = newsSearchQuery.trim().toLowerCase();
      const base = feedEntries.filter((entry) => {
        const item = entry.newsItem;
        if (preferEconomyNews) {
          const economyEntry = entry.kind === "economy" || item?.feedTopic === "economy";
          if (!economyEntry) return false;
          if (entry.theater && isGeopoliticsOnlyTheater(entry.theater)) return false;
          if (item && economyGenre !== "all" && !matchesEconomyGenreItem(item, economyGenre)) return false;
        } else if (theaterFilter !== "all") {
          if (!entry.theater || !matchesTheaterFilter(entry.theater, theaterFilter)) return false;
        }
        if (entry.kind === "state" && !showTier3) return false;
        if (!q) return true;
        return `${entry.title} ${entry.source} ${entry.summary ?? ""}`.toLowerCase().includes(q);
      });
      // 최신순 — 1시간 안쪽에서만 관심 전장 가점을 tie-break로 쓴다
      return [...base].sort((a, b) => {
        const at = b.at - a.at;
        if (Math.abs(at) > 60 * 60_000) return at;
        const boost = (entry: BreakingFeedEntry) =>
          entry.theater ? interestTheaterBoost[entry.theater] ?? 0 : 0;
        return at || boost(b) - boost(a);
      });
    }, [
      feedEntries,
      newsSearchQuery,
      preferEconomyNews,
      economyGenre,
      theaterFilter,
      showTier3,
      interestTheaterBoost,
    ]);
    const tier1Items = sortNewsItems(
      payload?.verified.filter((i) => i.trustTier === 1 && matchesEconomyItem(i)) ?? [],
      preferEconomyNews,
      interestTheaterBoost,
    );
    const tier2Items = sortNewsItems(
      payload?.verified.filter((i) => i.trustTier === 2 && matchesEconomyItem(i)) ?? [],
      preferEconomyNews,
      interestTheaterBoost,
    );
    const tier3Items = sortNewsItems(
      payload?.stateMedia.filter((i) => matchesEconomyItem(i)) ?? [],
      preferEconomyNews,
      interestTheaterBoost,
    );
    const allEconomyNews = useMemo(
      () => [...tier1Items, ...tier2Items, ...(showTier3 ? tier3Items : [])],
      [showTier3, tier1Items, tier2Items, tier3Items],
    );
    const newsSearchResults = useMemo(
      () => newsItemsToSearchResults(filterNewsByQuery(allEconomyNews, newsSearchQuery), lang, localizedTitle),
      [allEconomyNews, newsSearchQuery, lang, localizedTitle],
    );
    const newsById = useMemo(() => new Map(allEconomyNews.map((i) => [i.id, i])), [allEconomyNews]);
    /**
     * 인물동향 탭 — 지구본이 이미 받은 속보 중 조직도 인물의 이름이 제목에 나온 것만.
     * 새로 수집하지 않고, 확인·보완·속보를 한 목록으로 합쳤다.
     */
    const peopleNews = useMemo(
      () =>
        peopleNewsFrom(
          payload
            ? [
                ...(payload.flashHeroes ?? []),
                ...(payload.hero ? [payload.hero] : []),
                ...payload.verified,
                ...payload.stateMedia,
              ]
            : [],
          lang,
          40,
        ),
      [payload, lang],
    );
    const economyThemeTab: CompanyThemeId | null =
      economyTab === "majors" ||
      economyTab === "shipping-choke" ||
      economyTab === "aviation"
        ? economyTab
        : null;

    const marketsSearchResults = useMemo(() => {
      const q = marketsSearchQuery.trim().toLowerCase();
      if (!q) return [];
      const themeSymbols =
        economyThemeTab != null ? new Set(companyThemeSymbols(economyThemeTab)) : null;
      const catalog = [...STOCK_TICKER_SYMBOLS, ...FRED_ONLY_TICKER_SYMBOLS].filter((t) =>
        themeSymbols ? themeSymbols.has(t.symbol) : true,
      );
      return catalog
        .filter((t) => {
          const name = tickerDisplayName(t.symbol, lang).toLowerCase();
          return (
            name.includes(q) ||
            t.label.toLowerCase().includes(q) ||
            t.symbol.toLowerCase().includes(q)
          );
        })
        .slice(0, 8)
        .map((t) => ({
          id: t.symbol,
          title: tickerDisplayName(t.symbol, lang),
          subtitle: t.symbol,
        }));
    }, [lang, marketsSearchQuery, economyThemeTab]);
    /**
     * 「속보 피드」 새 행 등장 — 목록 전체를 다시 그리지 않고, 폴링으로 새로 들어온 id만
     * 위에서 미끄러져 내려앉게 표시한다. 첫 응답의 묶음 전체는 기준선으로만 기억하고,
     * 이미 본 id는 순서가 바뀌거나 빠졌다 돌아와도 다시 새 행이 되지 않는다.
     */
    const reducedMotion = useReducedMotion();
    const seenFeedStateRef = useRef<BreakingFeedSeenState>(EMPTY_BREAKING_FEED_SEEN);
    /** 첫 뉴스 스트림 응답(또는 우측에서 먼저 온 목록이 기준선일 때의 그 첫 응답)은 통째로 기준선 — 초기 묶음을 새 소식처럼 튀게 하지 않는다 */
    const payloadBaselineRef = useRef(false);
    const [freshRowIds, setFreshRowIds] = useState<ReadonlySet<string>>(() => new Set());
    const freshRowTimersRef = useRef<Map<string, number>>(new Map());
    const feedListVisible = open && !suppressed && preferEconomyNews && economyTab === "news";
    useIsoLayoutEffect(() => {
      const payloadReady = payload !== null && payload.pending !== true;
      const firstPayloadBaseline = payloadReady && !payloadBaselineRef.current;
      if (payloadReady) payloadBaselineRef.current = true;
      const { state, fresh } = advanceBreakingFeedSeen(
        seenFeedStateRef.current,
        feedEntries.map((entry) => entry.id),
      );
      seenFeedStateRef.current = state;
      if (fresh.length === 0 || !feedListVisible || firstPayloadBaseline) return;
      // 첫 방문은 GlobeDashboard와 같은 기기 힌트로 저사양을 가늠하고, 저장된 설정이 있으면 그 값을 따른다
      const ultraLite = hasStoredPerfPrefs()
        ? loadPerfPrefs().ultraLite
        : estimateWeakDeviceHint();
      if (!breakingFeedRowMotionEnabled({ reducedMotion, ultraLite })) return;
      // 지금 화면에 걸러져 보이지 않는 새 id는 기다렸다 애니메이션하지 않는다
      const visibleIds = new Set(visibleFeedEntries.map((entry) => entry.id));
      const shown = fresh.filter((id) => visibleIds.has(id));
      if (shown.length === 0) return;
      setFreshRowIds((cur) => {
        const next = new Set(cur);
        for (const id of shown) next.add(id);
        return next;
      });
      for (const id of shown) {
        const prevTimer = freshRowTimersRef.current.get(id);
        if (prevTimer != null) window.clearTimeout(prevTimer);
        const timer = window.setTimeout(() => {
          freshRowTimersRef.current.delete(id);
          setFreshRowIds((cur) => {
            if (!cur.has(id)) return cur;
            const next = new Set(cur);
            next.delete(id);
            return next;
          });
        }, BREAKING_FEED_ROW_HIGHLIGHT_MS);
        freshRowTimersRef.current.set(id, timer);
      }
    }, [feedEntries, visibleFeedEntries, feedListVisible, reducedMotion, payload]);
    useEffect(
      () => () => {
        for (const timer of freshRowTimersRef.current.values()) window.clearTimeout(timer);
        freshRowTimersRef.current.clear();
      },
      [],
    );
    // 속보 피드를 펼쳐 읽으면 안읽음 배지를 0으로 되돌린다 — 열려 있는 동안 새 속보가 와도 읽은 것으로 본다
    useEffect(() => {
      if (open) markFeedRead();
    }, [open, feedEntries, markFeedRead]);

    const tradingPills: Array<{ id: TradingPill; label: string }> = [
      { id: "market-macro", label: t("intelPillMarketMacro") },
      { id: "corporate", label: t("intelPillCorporate") },
      { id: "quake", label: t("intelPillEnergy") },
      { id: "maritime", label: t("intelPillMaritime") },
      { id: "corridors", label: t("intelPillCorridors") },
      { id: "outage", label: t("intelPillOutage") },
      { id: "filings", label: t("intelPillFilings") },
    ];
    const signalPills: Array<{ id: SignalPill; label: string }> = [
      { id: "board", label: t("intelPillBoard") },
      { id: "early", label: t("intelPillEarly") },
      { id: "ukmto", label: t("intelPillUkmto") },
      { id: "defense", label: t("intelPillDefense") },
      { id: "mil", label: t("intelPillMil") },
      { id: "front", label: t("intelPillFront") },
      { id: "trend", label: t("intelPillTrend") },
      ...(showGdelt && !preferEconomyNews ? [{ id: "gdelt" as const, label: t("intelPillGdelt") }] : []),
      ...(showViina && !preferEconomyNews ? [{ id: "viina" as const, label: t("intelPillViina") }] : []),
      ...(showTelegram && !preferEconomyNews ? [{ id: "telegram" as const, label: t("intelPillTelegram") }] : []),
    ];
    const reportsPills: Array<{ id: ReportsPill; label: string }> = [
      { id: "voices", label: t("intelPillVoices") },
      { id: "shelf", label: t("intelPillShelf") },
      { id: "thinktank", label: t("intelPillThinkTank") },
      { id: "primary", label: t("intelPillPrimary") },
      { id: "video", label: t("intelPillVideo") },
    ];
    const pillRowClass =
      "flex shrink-0 items-stretch gap-1 overflow-x-auto border-b border-white/10 bg-black/25 px-3 py-1.5";
    const pillBtnClass = (on: boolean) =>
      `flex shrink-0 items-baseline gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-micro leading-none transition-colors ${
        on
          ? "border-amber-400/70 bg-amber-400/15 font-semibold text-amber-100"
          : "border-white/15 bg-white/5 text-white/60 hover:border-white/30 hover:text-white/90"
      }`;
    /** 하단으로 옮긴 8개 도크 중 한 칸 — 알약 하나에 해당하는 칸만 연다 */
    const renderDockPill = (id: string) => {
      const entry = dockEntries.find((e) => e.id === id) ?? null;
      if (!entry) {
        return (
          <div className="px-4 py-8 text-center text-sm text-white/55" data-intel-dock-missing>
            {lang === "en" ? "This panel is not available right now." : "지금은 이 패널을 열 수 없습니다."}
          </div>
        );
      }
      return (
        <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto px-2 py-2" data-intel-dock-pill={id}>
          <RightDock
            lang={labelLanguage}
            entries={[entry]}
            embedded
            defaultOpenId={entry.id}
            openRequest={dockOpenRequest}
            onActiveChange={onDockActiveChange}
          />
        </div>
      );
    };
    const signalSectionsProps = {
      lang: labelLanguage,
      items: items as StackItem[],
      shipIds,
      newsPool,
      marketLinks,
      onSelect: (id: string) => onSelectStackItem?.(id),
      onFlyToCoords,
      defenseDocs: null,
      ukmtoIncidents,
      ukmtoStatus,
      onOpenUkmtoAlertA4,
      onOpenUkmtoBrief,
      convergenceObservations,
      stateMediaFeed: payload?.stateMedia ?? EMPTY_NEWS_POOL,
      showCategoryTabs: false,
      loading: payload == null,
    } as const;
    const signalPillIsSection =
      signalPill === "board" ||
      signalPill === "early" ||
      signalPill === "ukmto" ||
      signalPill === "defense" ||
      signalPill === "mil";
    const sheetTitle = (() => {
      if (preferEconomyNews) {
        return economyTab === "markets"
          ? t("intelSheetMarkets")
          : economyTab === "majors"
            ? t("intelSheetMajors")
            : economyTab === "shipping-choke"
              ? t("intelSheetShippingChoke")
              : economyTab === "aviation"
                ? t("intelSheetAviation")
                : economyTab === "market-macro"
                  ? t("intelSheetMarketMacro")
                  : economyTab === "video"
                    ? t("intelSheetVideo")
                    : t("intelSheetEconomyNews");
      }
      if (primaryTab === "flash") return t("intelDrawerFlashTitle");
      if (primaryTab === "trading") {
        const pill = tradingPills.find((p) => p.id === tradingPill);
        return pill ? `${t("intelDrawerTradingTab")} · ${pill.label}` : t("intelDrawerTradingTab");
      }
      if (primaryTab === "signal") {
        const pill = signalPills.find((p) => p.id === signalPill);
        return pill ? `${t("intelDrawerSignalTab")} · ${pill.label}` : t("intelDrawerSignalTab");
      }
      if (primaryTab === "region") return t("intelDrawerRegionTab");
      if (primaryTab === "reports") {
        const pill = reportsPills.find((p) => p.id === reportsPill);
        return pill ? `${t("intelDrawerReportsTab")} · ${pill.label}` : t("intelDrawerReportsTab");
      }
      return t("intelDrawerOriginalTab");
    })();

    return (
      <div
        id="intel-news-sheet"
        className={`intel-news-sheet fixed inset-x-0 bottom-0 z-[600] flex flex-col ${
          open ? "intel-news-sheet--open" : ""
        } ${sheetDragging ? "intel-news-sheet--dragging" : ""} ${
          brightBackdrop ? "intel-news-sheet--bright-backdrop" : ""
        }`}
        role="dialog"
        aria-modal="false"
        aria-label={preferEconomyNews ? t("intelSheetEconomyNews") : sheetTitle}
        aria-hidden={!open || suppressed}
        style={
          suppressed
            ? { transform: "translateY(110%)", pointerEvents: "none" }
            : open && sheetDragY > 0
              ? { transform: `translateY(${sheetDragY}px)` }
              : undefined
        }
      >
        <div
          className="intel-drag-handle flex shrink-0 cursor-grab touch-pan-y flex-col items-center gap-1 px-3 pb-1 pt-2 active:cursor-grabbing"
          onPointerDown={onSheetHandlePointerDown}
          onPointerMove={onSheetHandlePointerMove}
          onPointerUp={onSheetHandlePointerUp}
          onPointerCancel={onSheetHandlePointerUp}
          role="slider"
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={0}
          aria-label={t("intelDockCollapseAria")}
          title={t("intelDockCollapseHint")}
        >
          <span className="intel-news-sheet__handle" aria-hidden />
          <span className="text-micro tracking-wide text-white/40">
            {t("intelDockCollapseHint")}
          </span>
        </div>
        {open ? <IntelDragDismissHint /> : null}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 pb-3 pt-1.5">
          <div className="min-w-0">
            <p className="text-micro tracking-[0.18em] text-white/40">
              {preferEconomyNews ? t("breakingFeedTitle") : lang === "en" ? INTEL_DRAWER_TITLE.en : INTEL_DRAWER_TITLE.ko}
            </p>
            <p className="text-sm font-semibold text-white" data-intel-sheet-title>
              {sheetTitle}
              {!preferEconomyNews && primaryTab === "trading" && tradingPill === "market-macro" ? (
                <span className="ml-2 text-xs font-normal tabular-nums text-white/40">
                  {marketMacroFeed.items.length}
                  {t("itemsCount")}
                </span>
              ) : null}
              {preferEconomyNews && economyTab === "market-macro" ? (
                <span className="ml-2 text-xs font-normal tabular-nums text-white/40">
                  {marketMacroFeed.items.length}
                  {t("itemsCount")}
                </span>
              ) : null}
              {preferEconomyNews && economyTab === "news" ? (
                <>
                  <span className="ml-2 text-xs font-normal tabular-nums text-white/40">
                    {payload?.verified.length ?? 0}
                    {t("itemsCount")}
                    {(payload?.stats.economy ?? 0) > 0 ? (
                      <span className="ml-1 text-white/55">
                        · {t("economyCount")} {payload!.stats.economy}
                      </span>
                    ) : null}
                  </span>
                  <span className="ml-2 rounded border border-white/15 px-1.5 py-0.5 text-micro font-normal text-white/55">
                    {lang === "ko" ? t("translationKo") : t("translationEn")}
                  </span>
                </>
              ) : null}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {preferEconomyNews && economyTab === "news" ? (
              <>
                {onOpenTrust ? (
                  <button
                    type="button"
                    onClick={onOpenTrust}
                    className="text-micro font-medium text-white/55 underline-offset-2 transition hover:text-white hover:underline"
                  >
                    {lang === "en" ? "What are tiers?" : "등급이란?"}
                  </button>
                ) : null}
                <HoverHint
                  placement="bottom"
                  title={t("hoverTier3Title")}
                  detail={t("hoverTier3Hint")}
                >
                  <label className="flex cursor-pointer items-center gap-1.5 text-micro text-white/55">
                    <input
                      type="checkbox"
                      checked={showTier3}
                      onChange={(e) => setShowTier3(e.target.checked)}
                      className="h-3 w-3 accent-amber-400"
                    />
                    {t("tier3Toggle")}
                  </label>
                </HoverHint>
              </>
            ) : null}
            <HoverHint placement="bottom" title={t("closeNewsDock")} detail={t("hoverBackToMapHint")}>
              <IntelNewsCloseButton
                onClick={closeNewsPanel}
                ariaLabel={t("closeNewsGlobeOnlyAria")}
              />
            </HoverHint>
          </div>
        </div>

        <IntelSheetTabBar
          active={primaryTab}
          onChange={(next) => {
            setPrimaryTab(next);
            // 「원문」 탭을 직접 누르면 참고문헌 목록부터 — 원문 한 건은 노트 보고서의 「하단에서 원문 보기」로만 연다
            if (next === "original") setOriginalTarget(null);
            if (next === "signal") setSignalPill((p) => p);
          }}
          peopleCount={peopleNews.length}
          marketMacroCount={marketMacroFeed.items.length}
          newsCount={
            preferEconomyNews
              ? (payload?.stats.economy ?? payload?.verified.filter((i) => i.feedTopic === "economy").length ?? 0)
              : (payload?.verified.length ?? 0)
          }
          telegramCount={telegramAlerts.length}
          viinaCount={viinaEvents.length}
          gdeltCount={gdeltAlerts.length}
          showTelegram={showTelegram && !preferEconomyNews}
          showViina={showViina && !preferEconomyNews}
          showGdelt={showGdelt && !preferEconomyNews}
          economyMode={preferEconomyNews}
          economyTab={economyTab}
          onEconomyTabChange={setEconomyTab}
        />

        {preferEconomyNews &&
        (economyTab === "news" ||
          economyTab === "markets" ||
          economyThemeTab != null) ? (
          <div className="shrink-0 border-b border-white/10 px-4 py-2.5">
            {economyTab === "news" ? (
              <IntelSheetSearchBar
                placeholder="뉴스 키워드 검색…"
                query={newsSearchQuery}
                onQueryChange={setNewsSearchQuery}
                results={newsSearchResults}
                onSelect={(result) => {
                  const item = newsById.get(result.id);
                  if (!item) return;
                  // 외부 원문 대신 그 사건의 양피지 사건 파일을 연다(원문은 사건 파일 안에서)
                  if (onOpenNewsDossier) {
                    onOpenNewsDossier(item);
                    return;
                  }
                  if (item.link) openExternalUrl(item.link);
                }}
                tone="emerald"
              />
            ) : (
              <IntelSheetSearchBar
                placeholder="종목·티커 검색…"
                query={marketsSearchQuery}
                onQueryChange={setMarketsSearchQuery}
                results={marketsSearchResults}
                onSelect={(result) => setMarketsSearchQuery(result.subtitle ?? result.title)}
                tone="emerald"
              />
            )}
          </div>
        ) : null}

        {preferEconomyNews && economyTab === "news" ? (
          <EconomyGenreChipBar filter={economyGenre} onChange={setEconomyGenre} payload={payload} />
        ) : null}

        {preferEconomyNews ? (
          economyTab === "markets" ? (
            <IntelRelatedMarketsPanel
              theaterFilter="all"
              fullPage
              searchQuery={marketsSearchQuery}
              newsItems={payload ? [...payload.verified, ...payload.stateMedia] : []}
            />
          ) : economyThemeTab != null ? (
            <ThemeCompanyBoard themeId={economyThemeTab} fullPage searchQuery={marketsSearchQuery} />
          ) : economyTab === "video" ? (
            <VideoNewsPanel active={open} viewPackages={viewPackages} labelLanguage={labelLanguage} economyMode />
          ) : economyTab === "market-macro" ? (
            <MarketMacroNewsPanel
              feed={marketMacroFeed}
              filter={marketMacroFilter}
              onFilterChange={setMarketMacroFilter}
              onOpenNewsDossier={onOpenNewsDossier}
              onOpenNewsInsight={onOpenNewsInsight}
            />
          ) : economyTab === "news" ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
                <p className="text-micro font-semibold text-white/55" data-intel-original-feed-label>
                  {lang === "en" ? "BREAKING FEED" : "속보 피드"}
                </p>
                <p className="text-micro tabular-nums text-white/40">
                  {visibleFeedEntries.length}
                  {t("itemsCount")}
                </p>
              </div>
              <div className="intel-scroll-y min-h-0 flex-1 py-1">
                {!payload && feedEntries.length === 0 ? (
                  <div className="mx-3 space-y-3 py-2" aria-busy>
                    <IntelChipSkeletonRow count={4} />
                    <PanelSkeletonLines rows={6} />
                    <p className="text-center text-sm text-white/55">{t("intelStreamSyncing")}</p>
                  </div>
                ) : visibleFeedEntries.length === 0 ? (
                  !payload || payload.pending ? (
                    <NewsFeedSkeleton en={lang === "en"} rows={3} tone="navy" />
                  ) : (
                    <div className="px-4 py-8" data-news-empty>
                      <p className="text-center text-sm text-white/55">
                        {newsSearchQuery.trim()
                          ? lang === "en"
                            ? `Nothing matched “${newsSearchQuery.trim()}”.`
                            : `"${newsSearchQuery.trim()}" 검색 결과가 없습니다.`
                          : economyGenre !== "all"
                            ? lang === "en"
                              ? `No news in ${economyGenreLabel(economyGenre, lang)}.`
                              : `${economyGenreLabel(economyGenre, lang)} 카테고리 뉴스가 없습니다.`
                            : theaterFilter !== "all"
                              ? lang === "en"
                                ? `No news for ${theaterLabel(theaterFilter, lang)} right now. This batch may not cover it.`
                                : `${theaterLabel(theaterFilter, lang)} 전장 뉴스가 지금은 없습니다. 이번 묶음에 그 전장 소식이 없었습니다.`
                              : t("breakingFeedEmpty")}
                      </p>
                      {newsSearchQuery.trim() ? (
                        <div className="mt-3 flex justify-center">
                          <button
                            type="button"
                            onClick={() => setNewsSearchQuery("")}
                            className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-medium text-white/85 transition hover:border-white/35 hover:bg-white/5"
                            data-news-empty-reset="search"
                          >
                            {lang === "en" ? "Clear the search" : "검색 지우기"}
                          </button>
                        </div>
                      ) : economyGenre !== "all" || theaterFilter !== "all" ? (
                        <div className="mt-3 flex justify-center">
                          <button
                            type="button"
                            onClick={() => {
                              setEconomyGenre("all");
                              setTheaterFilter("all");
                            }}
                            className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-medium text-white/85 transition hover:border-white/35 hover:bg-white/5"
                            data-news-empty-reset="filter"
                          >
                            {lang === "en" ? "Back to all news" : "전체 보기로 돌아가기"}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  )
                ) : (
                  <ul className="divide-y divide-white/5" data-breaking-feed-list>
                    {visibleFeedEntries.map((entry) => (
                      <BreakingFeedRow
                        key={entry.id}
                        entry={entry}
                        lang={lang}
                        fresh={freshRowIds.has(entry.id)}
                        onOpenNewsDossier={onOpenNewsDossier}
                        onOpenFeedStackItem={onOpenFeedStackItem}
                      />
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : null
        ) : primaryTab === "flash" ? (
          <FlashShelfPanel
            lang={lang}
            onOpenNewsDossier={onOpenNewsDossier}
            onOpenFeedStackItem={onOpenFeedStackItem}
          />
        ) : primaryTab === "trading" ? (
          <>
            <div className={pillRowClass} role="tablist" aria-label={t("intelDrawerTradingTab")} data-intel-pill-row="trading">
              {tradingPills.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={tradingPill === p.id}
                  data-intel-pill={p.id}
                  data-intel-sheet-tab={p.id === "corporate" ? "corporate" : undefined}
                  onClick={() => setTradingPill(p.id)}
                  className={pillBtnClass(tradingPill === p.id)}
                >
                  {p.label}
                  {p.id === "market-macro" && marketMacroFeed.items.length > 0 ? (
                    <span className="tabular-nums opacity-70">{marketMacroFeed.items.length}</span>
                  ) : null}
                </button>
              ))}
            </div>
            {tradingPill === "market-macro" ? (
              <MarketMacroNewsPanel
                feed={marketMacroFeed}
                filter={marketMacroFilter}
                onFilterChange={setMarketMacroFilter}
                onOpenNewsDossier={onOpenNewsDossier}
                onOpenNewsInsight={onOpenNewsInsight}
              />
            ) : tradingPill === "corporate" ? (
              <CoreCompanyNewsPanel
                active={open && !suppressed}
                lang={labelLanguage === "en" ? "en" : "ko"}
                newsStream={corporateNewsStream}
                newsStreamStatus={payload ? "ready" : "loading"}
              />
            ) : (
              renderDockPill(tradingPill)
            )}
          </>
        ) : primaryTab === "signal" ? (
          <>
            <div className={pillRowClass} role="tablist" aria-label={t("intelDrawerSignalTab")} data-intel-pill-row="signal">
              {signalPills.map((p) => {
                const on = signalPill === p.id;
                const pulsing = p.id === "defense" && defensePillPulse;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    data-intel-pill={p.id}
                    data-desk-cat-tab={p.id === "defense" ? "defense" : undefined}
                    data-desk-cat-pulse={pulsing ? "1" : undefined}
                    onClick={() => setSignalPill(p.id)}
                    className={`${pillBtnClass(on)} ${pulsing ? DEFENSE_TAB_PULSE_CLASS : ""}`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            {signalPillIsSection ? (
              <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto" data-intel-signal-pill={signalPill}>
                <SignalDrawerSections {...signalSectionsProps} pill={signalPill} />
              </div>
            ) : signalPill === "gdelt" ? (
              <GdeltAlertPanel
                alerts={gdeltAlerts}
                liveStatus={gdeltLiveStatus}
                errorMessage={gdeltErrorMessage}
                onSelect={onGdeltSelect ?? (() => {})}
                onClose={onCloseGdeltLayer ? handleCloseGdeltLayer : undefined}
                fullPage
                lang={labelLanguage}
              />
            ) : signalPill === "viina" ? (
              <ViinaFrontEventsPanel
                events={viinaEvents}
                controlDate={viinaControlDate}
                ruCellCount={viinaRuCellCount}
                loading={viinaLoading}
                onFlyTo={onViinaFlyTo}
              />
            ) : signalPill === "telegram" ? (
              <TelegramIntelFeed
                alerts={telegramAlerts}
                live={telegramLive}
                liveStatus={telegramStatus}
                needsAuth={telegramNeedsAuth}
                sessionExists={telegramSessionExists}
                embedMode={telegramEmbedMode}
                channelCount={telegramChannelCount}
                fullPage
                compactUi
                mediaFilter="all"
                onClose={handleLeaveTelegramTab}
                onFlyToPlace={onTelegramFlyToPlace}
                regionFilter={telegramRegionFilter}
              />
            ) : signalPill === "front" || signalPill === "trend" ? (
              renderDockPill(signalPill)
            ) : (
              <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto" data-intel-signal-pill="board">
                <SignalDrawerSections {...signalSectionsProps} pill="board" />
              </div>
            )}
          </>
        ) : primaryTab === "region" ? (
          <RegionBoardPanel
            en={labelLanguage === "en"}
            items={items}
            ukmtoIncidents={ukmtoIncidents}
            ukmtoStatus={ukmtoStatus}
            onSelectStackItem={onSelectStackItem}
            onOpenUkmtoAlertA4={onOpenUkmtoAlertA4}
            onFlyToCoords={onFlyToCoords}
          />
        ) : primaryTab === "reports" ? (
          <>
            <div className={pillRowClass} role="tablist" aria-label={t("intelDrawerReportsTab")} data-intel-pill-row="reports">
              {reportsPills.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={reportsPill === p.id}
                  data-intel-pill={p.id}
                  data-intel-sheet-tab={p.id === "voices" ? "people" : undefined}
                  onClick={() => setReportsPill(p.id)}
                  className={pillBtnClass(reportsPill === p.id)}
                >
                  {p.label}
                  {p.id === "voices" && peopleNews.length > 0 ? (
                    <span className="tabular-nums opacity-70">{peopleNews.length}</span>
                  ) : null}
                </button>
              ))}
            </div>
            {reportsPill === "voices" ? (
              <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto" data-intel-reports-pill="voices">
                <SignalDrawerSections {...signalSectionsProps} pill="voices" />
              </div>
            ) : reportsPill === "shelf" ? (
              <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto" data-intel-reports-pill="shelf">
                <SignalDrawerSections {...signalSectionsProps} pill="shelf" />
                <SignalDrawerSections {...signalSectionsProps} pill="thinktank" />
              </div>
            ) : reportsPill === "thinktank" ? (
              renderDockPill("thinktank")
            ) : reportsPill === "primary" ? (
              <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto" data-intel-reports-pill="primary">
                <SignalDrawerSections {...signalSectionsProps} pill="primary" />
              </div>
            ) : (
              <VideoNewsPanel active={open} viewPackages={viewPackages} labelLanguage={labelLanguage} economyMode={false} />
            )}
          </>
        ) : (
          <OriginalArticlePanel
            target={originalTarget}
            lang={lang}
            onBackToList={() => setOriginalTarget(null)}
          />
        )}

        <div className="flex shrink-0 items-center justify-center border-t border-white/10 px-4 py-3">
          <HoverHint placement="top" title={t("closeNewsDock")} detail={t("hoverCloseNewsHint")}>
            <IntelNewsCloseButton
              onClick={closeNewsPanel}
              ariaLabel={t("closeNewsGlobeOnlyAria")}
              className="h-10 w-10 text-lg"
            />
          </HoverHint>
        </div>
      </div>
    );
  },
  ),
);

/**
 * 「원문」 탭 — 두 갈래로 쓴다(2026-12-27, 필성: 「속보원문이 아니라 심층원문인데 참고문헌 느낌」).
 *
 *  1) 노트 보고서의 「하단에서 원문 보기」로 원문 한 건이 넘어오면(`target` 있음):
 *     원문 언어 제목·본문 발췌를 그대로 보여 주고 「원문 기사 열기 ↗」로 잇는다.
 *     위의 「← 참고문헌 목록」을 누르면 언제든 기본 참고문헌 목록으로 돌아간다.
 *  2) 「원문」 탭을 직접 열면(`target === null`):
 *     저장소에 검증된 심층 1차 원문·공식 문서·조약·연구보고서를 유형별 참고문헌 목록으로 보여 준다.
 *     새 API·번역 호출 0 — `ORIGINAL_REFERENCES` 정적 카탈로그만 그린다.
 *
 * 「번역」 버튼을 직접 눌렀을 때만 기존 번역 파이프(서버 30일 캐시·일일 글자 상한·한 요청 합치기)로
 * 한 건을 요청한다 — 자동 번역 없음.
 */
export function OriginalArticlePanel({
  target,
  lang,
  onBackToList,
  references = ORIGINAL_REFERENCES,
}: {
  target: OriginalReaderTarget | null;
  lang: LabelLanguage;
  /** 「← 참고문헌 목록」 — 상위에서 originalTarget을 비운다 */
  onBackToList?: () => void;
  /** 참고문헌 카탈로그 — 화면은 기본값 ORIGINAL_REFERENCES, 테스트가 주입한다 */
  references?: readonly OriginalReference[];
}) {
  const en = lang === "en";
  const { t } = useLocale();
  const [translating, setTranslating] = useState(false);
  const [translatedTitle, setTranslatedTitle] = useState<string | null>(null);
  const [translatedBody, setTranslatedBody] = useState<string | null>(null);
  const [translateError, setTranslateError] = useState(false);
  useEffect(() => {
    setTranslatedTitle(null);
    setTranslatedBody(null);
    setTranslateError(false);
    setTranslating(false);
  }, [target?.id]);
  if (!target) {
    return <OriginalReferenceLibrary items={references} lang={lang} />;
  }
  const href = safeHttpUrl(target.url);
  const originalTitle = target.titleOriginal || target.title;
  const originalBody = target.bodyOriginal;
  const alreadyKorean = Boolean(originalBody && isMostlyKorean(originalBody));
  const canTranslate = !en && !alreadyKorean && Boolean(originalBody || originalTitle);
  const translate = async () => {
    if (translating || !canTranslate) return;
    setTranslating(true);
    setTranslateError(false);
    try {
      const texts = originalBody ? [originalTitle, originalBody] : [originalTitle];
      const out = await translateTextsBatch(texts, "ko");
      const nextTitle = out[0] ?? originalTitle;
      const nextBody = originalBody ? out[1] ?? originalBody : null;
      setTranslatedTitle(nextTitle);
      setTranslatedBody(nextBody);
    } catch {
      setTranslateError(true);
    } finally {
      setTranslating(false);
    }
  };
  return (
    <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto px-4 py-3" data-intel-original>
      <button
        type="button"
        onClick={() => onBackToList?.()}
        className={`${SHEET_BACK} mb-2`}
        data-intel-original-back
      >
        {t("intelRefsBack")}
      </button>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-micro text-white/50">
        <span data-intel-original-source>{target.source}</span>
        <span className="tabular-nums">{formatFeedClock(target.at)}</span>
        <span className="rounded border border-white/15 px-1.5 py-0.5 text-micro text-white/55">
          {en ? "Original text" : "원문"}
        </span>
      </div>
      <h3
        className="mt-1.5 font-news-headline text-base font-semibold leading-snug text-white"
        lang={target.titleOriginal ? "en" : undefined}
        data-intel-original-title
      >
        {originalTitle}
      </h3>
      {target.titleOriginal && target.title && target.title !== target.titleOriginal ? (
        <p className="mt-1 text-meta leading-snug text-white/60" data-intel-original-title-ko>
          {target.title}
        </p>
      ) : null}
      <div className="mt-3 border-t border-white/10 pt-2">
        <p className="text-micro font-semibold uppercase tracking-wide text-white/45">
          {en ? "Article excerpt" : "원문 발췌"}
        </p>
        {originalBody ? (
          <p lang="en" className="mt-1 whitespace-pre-line text-sm leading-relaxed text-white/85" data-intel-original-body>
            {originalBody}
          </p>
        ) : (
          <p className="mt-1 text-sm leading-snug text-white/50" data-intel-original-body-empty>
            {en
              ? "The article body was not stored. Open the original article to read it."
              : "원문 본문을 받아 두지 않았습니다. 원문 기사에서 확인하세요."}
          </p>
        )}
      </div>
      {target.bodyKo && !translatedBody ? (
        <div className="mt-3 border-t border-white/10 pt-2" data-intel-original-body-ko>
          <p className="text-micro font-semibold uppercase tracking-wide text-white/45">
            {en ? "Stored Korean translation" : "이미 받아 둔 한국어 번역"}
          </p>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-white/85">{target.bodyKo}</p>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={SHEET_ACTION_PRIMARY}
            data-intel-original-open
          >
            {en ? "Open original article ↗" : "원문 기사 열기 ↗"}
          </a>
        ) : (
          <span className="text-micro text-white/45">{en ? "No original link" : "원문 주소 없음"}</span>
        )}
        {canTranslate ? (
          <button
            type="button"
            onClick={() => void translate()}
            disabled={translating}
            className={SHEET_ACTION}
            data-intel-original-translate
          >
            {translating ? (en ? "Translating…" : "번역 중…") : en ? "Translate" : "번역"}
          </button>
        ) : null}
        <span className="text-micro text-white/40">
          {en ? "Translation runs only when you press it." : "번역은 이 버튼을 눌렀을 때만 한 건으로 요청합니다."}
        </span>
      </div>
      {translateError ? (
        <p className="mt-2 text-meta text-rose-300">
          {en ? "Translation failed. The original stays as is." : "번역에 실패했습니다. 원문을 그대로 둡니다."}
        </p>
      ) : null}
      {translatedBody || translatedTitle ? (
        <div className="mt-3 border-t border-white/10 pt-2" data-intel-original-translated>
          <p className="text-micro font-semibold uppercase tracking-wide text-amber-200/80">
            {en ? "Machine translation" : "번역문"}
          </p>
          {translatedTitle ? <p className="mt-1 text-sm font-semibold text-white/90">{translatedTitle}</p> : null}
          {translatedBody ? (
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-white/85">{translatedBody}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 「원문」 탭 기본 화면 — 심층 1차 원문 · 참고문헌 목록.
 *
 * 번호([1], [2] …) · 발행기관 · 날짜 · 문서 제목 · 유형 태그 · 「원문 열기 ↗」로 된 참고문헌 목록을
 * 유형별 섹션(연례보고서 / 정부·국방 공식 문서 / 국제기구 / 싱크탱크·연구 / 법령·조약)으로 나눠 보여 준다.
 * 실제 데이터가 있는 유형만 섹션·필터 칩에 선다. 지도 이동(flyTo) 없음 — 링크는 새 탭으로만 연다.
 * 새 API·번역 호출 0 — 넘겨받은 정적 카탈로그(`ORIGINAL_REFERENCES`)만 그린다.
 */
export function OriginalReferenceLibrary({
  items = ORIGINAL_REFERENCES,
  lang,
  initialKind = "all",
}: {
  items?: readonly OriginalReference[];
  lang: LabelLanguage;
  initialKind?: OriginalReferenceKind | "all";
}) {
  const en = lang === "en";
  const { t } = useLocale();
  const [kind, setKind] = useState<OriginalReferenceKind | "all">(initialKind);
  const present = useMemo(() => originalReferenceKindsPresent(items), [items]);
  // 필터로 고른 갈래가 사라졌으면 「전체」로 되돌린다
  const activeKind: OriginalReferenceKind | "all" =
    kind !== "all" && present.some((row) => row.kind === kind) ? kind : "all";
  const groups = useMemo(
    () => groupOriginalReferences(filterOriginalReferences(items, activeKind)),
    [items, activeKind],
  );

  if (items.length === 0) {
    return (
      <div className="px-4 py-10 text-center text-sm text-white/55" data-intel-refs-empty>
        {t("intelRefsEmpty")}
      </div>
    );
  }

  const chips: Array<{ id: OriginalReferenceKind | "all"; label: string; count: number }> = [
    { id: "all", label: t("intelRefsAll"), count: items.length },
    ...present.map((row) => ({
      id: row.kind,
      label: ORIGINAL_REFERENCE_KIND_LABEL[row.kind][en ? "en" : "ko"],
      count: row.count,
    })),
  ];

  return (
    <div
      className="intel-scroll-y min-h-0 flex-1 overflow-y-auto px-4 py-3"
      data-intel-refs
      data-intel-refs-kind={activeKind}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h3
          className="font-mono text-micro font-bold uppercase tracking-[0.14em] text-amber-200/85"
          data-intel-refs-eyebrow
        >
          {t("intelRefsEyebrow")}
        </h3>
        <span className="font-mono text-micro tabular-nums text-white/45" data-intel-refs-total>
          {en ? `${items.length} references` : `참고문헌 ${items.length}건`}
        </span>
      </div>
      <p className="mt-1 text-meta leading-snug text-white/55">{t("intelRefsIntro")}</p>

      <div
        className="mt-2.5 flex flex-wrap gap-1.5"
        role="group"
        aria-label={t("intelRefsFilterAria")}
        data-intel-refs-filters
      >
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            aria-pressed={activeKind === chip.id}
            data-intel-refs-filter={chip.id}
            onClick={() => setKind(chip.id)}
            className={sheetChipClass(activeKind === chip.id)}
          >
            {chip.label}
            <span className="ml-1 tabular-nums opacity-70">{chip.count}</span>
          </button>
        ))}
      </div>

      <div aria-label={t("intelRefsListAria")}>
        {groups.map((group) => (
          <section key={group.kind} data-intel-refs-section={group.kind} className="mt-4">
            <div className="flex items-baseline gap-2">
              <h4
                className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-white/80"
                data-intel-refs-section-label
              >
                {ORIGINAL_REFERENCE_KIND_LABEL[group.kind][en ? "en" : "ko"]}
              </h4>
              <span
                className="rounded-full border border-white/15 px-1.5 py-0.5 font-mono text-micro leading-none tabular-nums text-white/60"
                data-intel-refs-section-count
              >
                {group.items.length}
              </span>
              <span aria-hidden className="h-px flex-1 bg-white/10" />
            </div>
            <ol className="mt-1.5 space-y-2">
              {group.items.map((ref) => {
                const href = safeHttpUrl(ref.url);
                return (
                  <li
                    key={ref.id}
                    data-intel-ref-id={ref.id}
                    data-intel-ref-kind={ref.kind}
                    className="border-t border-white/10 pt-2 first:border-t-0 first:pt-0"
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className="w-8 shrink-0 pt-0.5 font-mono text-micro font-semibold tabular-nums text-amber-200/80"
                        data-intel-ref-number
                      >
                        {`[${ref.n}]`}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-micro text-white/50">
                          <span className="font-semibold text-white/75" data-intel-ref-publisher>
                            {en ? ref.publisherEn : ref.publisherKo}
                          </span>
                          <span aria-hidden>·</span>
                          <span className="tabular-nums" data-intel-ref-date>
                            {ref.date ?? t("intelRefsDateUnknown")}
                          </span>
                          <span
                            className="rounded-[2px] border border-white/15 px-1.5 py-0.5 leading-none text-white/60"
                            data-intel-ref-tag
                          >
                            {en ? ref.tagEn : ref.tagKo}
                          </span>
                        </div>
                        <p
                          className="mt-1 text-meta font-semibold leading-snug text-white/90"
                          data-intel-ref-title
                        >
                          {en ? ref.titleEn : ref.titleKo}
                        </p>
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center text-micro font-medium text-amber-100 underline decoration-amber-200/40 underline-offset-2 transition hover:text-amber-50 hover:decoration-amber-200/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60"
                            data-intel-ref-open
                          >
                            {t("intelRefsOpen")}
                          </a>
                        ) : (
                          <span className="mt-1 inline-block text-micro text-white/35" data-intel-ref-no-url>
                            {en ? "No original link" : "원문 주소 없음"}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

/**
 * 하단 서랍 「속보」 탭 — 우측 속보창에서 읽은 카드가 내려와 쌓이는 자리 (2027-01-02, 필성 지시).
 * 최근에 읽은 순으로 넓은 한 줄씩 깔고, 새로 내려온 줄은 잠깐 강조한다.
 * 이 탭에는 번역·AI 호출이 없다. 카드가 들고 있던 제목·출처·시각·원문 주소만 쓴다.
 */
function FlashShelfPanel({
  lang,
  onOpenNewsDossier,
  onOpenFeedStackItem,
}: {
  lang: LabelLanguage;
  onOpenNewsDossier?: (item: NewsStreamItem) => void;
  onOpenFeedStackItem?: (item: StackItem) => void;
}) {
  const shelf = useFlashShelf();
  const en = lang === "en";
  const entries = useMemo<BreakingFeedEntry[]>(
    () =>
      shelf.map((e) => ({
        id: e.id,
        title: en && e.titleEn ? e.titleEn : e.title,
        titleEn: e.titleEn,
        kind: "breaking",
        source: e.source,
        at: e.at,
        url: e.url,
        priority: 0,
        stackItem: getFlashShelfStackItem(e.id),
      })),
    [shelf, en],
  );
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const seenRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const seen = seenRef.current;
    const ids = shelf.map((e) => e.id);
    if (!seen) {
      seenRef.current = new Set(ids);
      return;
    }
    const added = ids.filter((id) => !seen.has(id));
    for (const id of ids) seen.add(id);
    if (added.length === 0) return;
    setFresh(new Set(added));
    const timer = window.setTimeout(() => setFresh(new Set()), 1600);
    return () => window.clearTimeout(timer);
  }, [shelf]);
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <p className="text-micro font-semibold text-white/55" data-flash-shelf-label>
          {en ? "READ FLASHES" : "읽은 속보"}
        </p>
        <p className="text-micro tabular-nums text-white/40">
          {shelf.length}
          {en ? " items" : "건"}
        </p>
      </div>
      <div className="intel-scroll-y min-h-0 flex-1 py-1" data-flash-shelf-panel>
        {entries.length === 0 ? (
          <div className="px-4 py-8" data-flash-shelf-empty>
            <p className="text-center text-sm text-white/55">
              {en
                ? "Flashes you open on the right panel land here, newest first."
                : "우측 속보창에서 연 속보가 여기로 내려와 쌓입니다. 최근에 읽은 것이 맨 위에 옵니다."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/5" data-breaking-feed-list data-flash-shelf-list>
            {entries.map((entry) => (
              <BreakingFeedRow
                key={entry.id}
                entry={entry}
                lang={lang}
                fresh={fresh.has(entry.id)}
                onOpenNewsDossier={onOpenNewsDossier}
                onOpenFeedStackItem={onOpenFeedStackItem}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function BreakingFeedRow({
  entry,
  lang,
  fresh = false,
  onOpenNewsDossier,
  onOpenFeedStackItem,
}: {
  entry: BreakingFeedEntry;
  lang: LabelLanguage;
  /** 폴링으로 새로 들어와 지금 등장 모션이 걸린 행인가 */
  fresh?: boolean;
  onOpenNewsDossier?: (item: NewsStreamItem) => void;
  onOpenFeedStackItem?: (item: StackItem) => void;
}) {
  const clock = formatFeedClock(entry.at);
  const secondary = [
    entry.source,
    entry.theater ? theaterLabel(entry.theater, lang) : null,
    entry.summary?.trim() || null,
  ]
    .filter(Boolean)
    .join(" · ");
  const rowClass =
    "grid w-full grid-cols-[3.1rem_4.4rem_minmax(0,1fr)] items-baseline gap-x-2 px-3 py-2 text-left transition-colors hover:bg-white/5";
  const body = (
    <>
      <span className="text-micro tabular-nums leading-5 text-white/40">{clock}</span>
      <span
        data-breaking-feed-kind={entry.kind}
        className={`justify-self-start rounded-[2px] border px-1.5 py-0.5 text-micro font-semibold leading-none ${FEED_CHIP_TONE[entry.kind]}`}
      >
        {breakingFeedCategoryLabel(entry.kind, lang === "en" ? "en" : "ko")}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-news-headline text-sm font-semibold leading-5 text-white">
          {entry.title}
        </span>
        {secondary ? (
          <span className="mt-0.5 block truncate text-micro leading-4 text-white/55">
            {secondary}
          </span>
        ) : null}
      </span>
    </>
  );
  // 원문 주소는 안전한 http(s)만 — 스크립트 스킴·빈 주소는 링크를 만들지 않는다
  const originalUrl = safeHttpUrl(entry.url);
  const dossierItem = entry.newsItem && onOpenNewsDossier ? entry.newsItem : null;
  const stackItem = entry.stackItem && onOpenFeedStackItem ? entry.stackItem : null;
  const hasDossier = Boolean(dossierItem || stackItem);
  const openDossier = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    event.preventDefault();
    event.stopPropagation();
    if (dossierItem) onOpenNewsDossier?.(dossierItem);
    else if (stackItem) onOpenFeedStackItem?.(stackItem);
  };
  // 행을 누르면 원문 기사를 새 탭으로 연다. 예전에는 사건 파일 버튼이 행 전체를 덮어
  // 원문 주소로 갈 길이 없었고, 수신함 필터에 걸린 기사는 시트만 닫히고 아무것도 열리지 않았다.
  const main = originalUrl ? (
    <a
      href={originalUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      title={lang === "en" ? "Open original article in a new tab" : "새 탭에서 원문 기사 열기"}
      className={rowClass}
      data-breaking-feed-original-link
    >
      {body}
    </a>
  ) : hasDossier ? (
    <button
      type="button"
      onClick={openDossier}
      title={lang === "en" ? "Open the case file" : "양피지 사건 파일 열기"}
      className={rowClass}
    >
      {body}
    </button>
  ) : (
    <div className={rowClass}>{body}</div>
  );
  return (
    <li
      data-breaking-feed-row={entry.kind}
      data-breaking-feed-fresh={fresh ? "1" : undefined}
      className={fresh ? "relative isolate breaking-feed-row--new" : undefined}
    >
      {main}
      {originalUrl || hasDossier ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 pb-1.5 pl-[calc(0.75rem+3.1rem+4.4rem+1rem)] text-micro">
          {originalUrl ? (
            <a
              href={originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => event.stopPropagation()}
              data-breaking-feed-open-original
              className={SHEET_ACTION}
            >
              {lang === "en" ? "Open original ↗" : "원문 열기 ↗"}
            </a>
          ) : null}
          {hasDossier ? (
            <button
              type="button"
              onClick={openDossier}
              data-breaking-feed-open-dossier
              className={SHEET_ACTION}
            >
              {lang === "en" ? "Case file" : "사건 파일"}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function MarketMacroNewsPanel({
  feed,
  filter,
  onFilterChange,
  onOpenNewsDossier,
  onOpenNewsInsight,
}: {
  feed: MarketMacroFeedSnapshot;
  filter: MarketMacroFilter;
  onFilterChange: (filter: MarketMacroFilter) => void;
  onOpenNewsDossier?: (item: NewsStreamItem) => void;
  onOpenNewsInsight?: (item: NewsStreamItem) => void;
}) {
  const { lang, t } = useLocale();
  const entries = useMemo(() => filterMarketMacroEntries(feed.items, filter), [feed.items, filter]);
  const loading = feed.pending && feed.items.length === 0;
  // 시장·거시 피드는 뉴스 스트림과 패키지가 달라 Provider 번역 맵에 없는 기사가 섞인다 —
  // 한국어가 아닌 제목·요약만 같은 번역 파이프라인에 올려 배치로 번역한다.
  const localizeEntries = useMemo(() => {
    if (lang === "en") return [];
    const out: Array<{ key: string; text: string }> = [];
    for (const entry of entries) {
      const item = entry.item;
      const koTitle = item.titleKo?.trim();
      if ((!koTitle || !isMostlyKorean(koTitle)) && (koTitle || item.title?.trim())) {
        out.push({ key: `t:${item.id}`, text: koTitle || item.title });
      }
      const koBody = item.bodyKo?.trim();
      if (item.summary?.trim() && !(koBody && isMostlyKorean(koBody))) {
        out.push({ key: `s:${item.id}`, text: koBody || item.summary });
      }
    }
    return out;
  }, [entries, lang]);
  const localizedMap = useLocalizedTextMap(localizeEntries, lang === "en" ? "en" : "ko");
  const displayEntries = useMemo(() => {
    if (lang === "en") return entries;
    return entries.map((entry) => {
      const item = entry.item;
      const mappedTitle = localizedMap.get(`t:${item.id}`);
      const mappedBody = localizedMap.get(`s:${item.id}`);
      const titleKo = mappedTitle ?? item.titleKo;
      const bodyKo = mappedBody ?? item.bodyKo;
      if (titleKo === item.titleKo && bodyKo === item.bodyKo) return entry;
      return { ...entry, item: { ...item, titleKo, bodyKo } };
    });
  }, [entries, lang, localizedMap]);

  return (
    <>
      <div className="shrink-0 border-b border-white/10 px-4 py-2">
        <p className="text-meta leading-snug text-white/55">{t("marketMacroHint")}</p>
      </div>
      <div
        className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-white/10 px-3 py-2"
        role="tablist"
        aria-label={t("marketMacroFilterAria")}
      >
        {MARKET_MACRO_FILTERS.map((id) => {
          const on = filter === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onFilterChange(id)}
              className={sheetChipClass(on)}
            >
              {marketMacroFilterLabel(id, lang)}
            </button>
          );
        })}
      </div>
      <div className="intel-scroll-y min-h-0 flex-1 px-1 py-2">
        {loading ? (
          <div className="mx-3 space-y-3 py-2" aria-busy>
            <NewsFeedSkeleton en={lang === "en"} rows={3} tone="navy" />
            <p className="text-center text-sm text-white/40">{t("marketMacroLoading")}</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="mx-3 border-y border-white/10 px-4 py-8" data-market-macro-empty>
            <p className="text-center text-sm text-white/55">{t("marketMacroEmpty")}</p>
          </div>
        ) : (
          <div className="border-y border-white/10">
            <ul className="divide-y divide-white/5">
              {displayEntries.map((entry) => (
                <NewsRow
                  key={entry.item.id}
                  item={entry.item}
                  marker="◆"
                  onOpenNewsInsight={onOpenNewsInsight}
                  onOpenNewsDossier={onOpenNewsDossier}
                  marketCategory={marketMacroCategoryLabel(entry.category, lang)}
                  showOriginal
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}

export function NewsRow({
  item,
  tier3,
  economyMode,
  onFlyToTheater,
  onFlyToMap,
  onOpenNewsInsight,
  onOpenNewsDossier,
  marketCategory,
  showOriginal = false,
}: {
  item: NewsStreamItem;
  marker?: string;
  tier3?: boolean;
  economyMode?: boolean;
  onFlyToTheater?: (theater: NewsTheater) => void;
  onFlyToMap?: (target: MapFlyTarget) => void;
  onOpenNewsInsight?: (item: NewsStreamItem) => void;
  onOpenNewsDossier?: (item: NewsStreamItem) => void;
  /** 시장·거시 뉴스 갈래 뱃지 */
  marketCategory?: string;
  /** 생 URL 대신 깔끔한 「원문 열기」 버튼 */
  showOriginal?: boolean;
}) {
  const { lang, t } = useLocale();
  const { localizedTitle, localizedSummary } = useNewsStreamContext();
  const tierLabel =
    item.trustTier === 1
      ? lang === "en"
        ? "Verified"
        : "확인"
      : item.trustTier === 2
        ? lang === "en"
          ? "Secondary"
          : "보완"
        : lang === "en"
          ? "Breaking"
          : "속보";
  const displayTitle = localizedTitle(item);
  const displaySummary = localizedSummary(item);
  const mediaProfile = describeMedia(item.source, item.link);
  const mediaLabel = lang === "en" ? mediaProfile.labelEn : mediaProfile.label;
  const evidenceText = newsItemMatchText(item);
  const evidenceDocs = docsForFlash(
    evidenceText,
    OFFICIAL_DOCS,
    Number.isFinite(Date.parse(item.pubDate)) ? Date.parse(item.pubDate) : null,
  );
  const [docsOpen, setDocsOpen] = useState(false);
  const genre =
    economyMode && item.econGenre
      ? economyGenreLabel(item.econGenre, lang)
      : null;
  const chokeTag = chokepointFocusTag(
    `${item.title} ${item.summary ?? ""}`,
    lang === "en" ? "en" : "ko",
  );
  /** 카드에 붙는 인물 뱃지 — 속보 제목에 이름이 나온 사람만, 최대 두 명 */
  const leaderHits = useMemo(
    () => leadersInNewsText(`${displayTitle} ${item.source}`),
    [displayTitle, item.source],
  );

  const economyFly = economyMode
    ? resolveEconomyArticleFlyTarget(item.title, item.summary)
    : null;
  const showEconomyFly = Boolean(economyFly && onFlyToMap);
  const showConflictFly = Boolean(!economyMode && onFlyToTheater);
  const showInsight = Boolean(onOpenNewsInsight);
  // 원문 링크는 안전한 http(s)만 — 스크립트 스킴·빈 주소는 링크를 만들지 않는다
  const safeLink = safeHttpUrl(item.link);

  const pubAt = Date.parse(item.pubDate);
  const clock = Number.isFinite(pubAt) ? formatFeedClock(pubAt) : "--:--";
  const secondary = [
    item.source,
    mediaLabel || null,
    genre,
    chokeTag ? (lang === "en" ? `Choke · ${chokeTag}` : `초크 · ${chokeTag}`) : null,
    displaySummary || null,
  ]
    .filter(Boolean)
    .join(" · ");
  const tagClass = sheetTagClass(
    marketCategory || genre || tier3
      ? "neutral"
      : item.trustTier === 1
        ? "verified"
        : item.trustTier === 2
          ? "secondary"
          : "breaking",
  );
  const rowBody = (
    <>
      <span className="text-micro tabular-nums leading-5 text-white/40">{clock}</span>
      <span className={tagClass}>
        {marketCategory ?? tierLabel}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-news-headline text-sm font-semibold leading-5 text-white">
          {displayTitle}
        </span>
        {secondary ? (
          <span className="mt-0.5 block truncate text-micro leading-4 text-white/55">{secondary}</span>
        ) : null}
      </span>
    </>
  );
  const rowGrid =
    "grid w-full grid-cols-[3.1rem_4.4rem_minmax(0,1fr)] items-baseline gap-x-2 px-3 py-2 text-left transition-colors hover:bg-white/5";
  return (
    <li className="relative" data-news-row>
      {/* 행 본체는 원문 기사로만 간다 — 사건 파일은 아래 별도 단추로 문을 나둔다 */}
      {safeLink ? (
        <a
          href={safeLink}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={lang === "en" ? "Open original article in a new tab" : "새 탭에서 원문 기사 열기"}
          data-news-row-original-link
          className={rowGrid}
        >
          {rowBody}
        </a>
      ) : (
        <div className={rowGrid}>{rowBody}</div>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 pb-2 pl-[calc(0.75rem+3.1rem+4.4rem+1rem)] text-micro">
        {showInsight ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenNewsInsight?.(item);
            }}
            data-news-row-open-insight
            className={SHEET_ACTION_PRIMARY}
          >
            {lang === "en" ? "Insight" : "인사이트"}
          </button>
        ) : null}
        {showEconomyFly && economyFly ? (
          <FlyToMapButton onClick={() => onFlyToMap?.(economyFly)} />
        ) : showConflictFly ? (
          <FlyToMapButton onClick={() => onFlyToTheater?.(item.theater)} />
        ) : null}
        {evidenceDocs.length > 0 ? (
          <button
            type="button"
            className={SHEET_ACTION}
            aria-expanded={docsOpen}
            onClick={() => setDocsOpen((value) => !value)}
          >
            {lang === "en" ? `Source documents (${evidenceDocs.length})` : `근거 문서 ${evidenceDocs.length}건`} {docsOpen ? "▲" : "▼"}
          </button>
        ) : null}
        {onOpenNewsDossier ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenNewsDossier(item);
            }}
            data-news-row-open-dossier
            className={SHEET_ACTION}
          >
            {lang === "en" ? "Case file" : "사건 파일"}
          </button>
        ) : null}
        {showOriginal && safeLink ? (
          <a
            href={safeLink}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            data-news-row-open-original
            className={SHEET_ACTION}
          >
            {t("marketMacroOpenOriginal")}
          </a>
        ) : null}
      </div>
      {leaderHits.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2" data-news-leaders>
          <span className="text-micro text-white/40">{lang === "en" ? "People" : "인물"}</span>
          {leaderHits.map((hit) => (
            <Link
              key={hit.leader.id}
              href={leaderPanelHref(hit.leader.id)}
              title={lang === "en" ? hit.leader.titleEn : hit.leader.titleKo}
              className="rounded-full border border-white/15 px-2 py-0.5 text-micro font-medium text-white/80 transition hover:border-white/30 hover:text-white"
            >
              {lang === "en" ? hit.leader.nameEn : hit.leader.nameKo}
            </Link>
          ))}
        </div>
      ) : null}
      {docsOpen && evidenceDocs.length > 0 ? (
        <ul className="grid gap-1.5 px-3 pb-2">
          {evidenceDocs.map((doc) => (
            <OfficialDocCard key={doc.id} doc={doc} en={lang === "en"} tone="dark" />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
