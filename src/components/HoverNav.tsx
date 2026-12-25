"use client";

import { SHOW_TOP_BAR_ASK_BUTTON } from "@/lib/firstScreenChrome";
import { safeNavigationHref } from "@/lib/safeHttpUrl";
import { isImeComposingKey } from "@/lib/imeKeyGuard";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getNavMenuGroups } from "@/data/econNavRegions";
import {
  toNavSelection,
  type NavMenuGroup,
  type NavMenuItem,
  type NavSelection,
  type NavSubItem,
} from "@/data/navRegions";
import type {
  ChromeKeywordSuggestion,
  ChromeSearchHit,
  ChromeSearchNewsHit,
  ChromeSearchPlaceHit,
} from "@/lib/chromeSearch";
import {
  UnifiedSearchResults,
  type UnifiedSearchHandle,
} from "@/components/search/UnifiedSearchResults";
import {
  COMMAND_PALETTE_ACTIONS,
  searchCommandPaletteActions,
  type CommandPaletteActionDef,
  type CommandPaletteActionId,
} from "@/lib/commandPaletteActions";
import { useUnifiedSearchExtras } from "@/hooks/useUnifiedSearchExtras";
import {
  createDocSearchIndex,
  createMarketSearchIndex,
  searchDocHits,
  searchMarketHits,
  type SearchDoc,
  type UnifiedHit,
  type UnifiedResult,
} from "@/lib/unifiedSearch";
import { searchCommands } from "@/lib/searchCommands";
import { searchPublicCases } from "@/lib/caseFile/publicCaseSearch";
import { usePublicCases } from "@/lib/caseFile/usePublicCases";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { getViewerChrome } from "@/lib/viewerChrome";
import type { ViewerMode } from "@/lib/viewPackages";
import { useBasemapTone } from "@/hooks/useBasemapTone";
import { zc } from "@/lib/uiStack";

type HoverNavProps = {
  viewerMode: ViewerMode;
  onNavigate: (selection: NavSelection) => void;
  lastUpdated: string | null;
  liveStatus: "idle" | "loading" | "ok" | "error";
  query: string;
  onQueryChange: (value: string) => void;
  searchResults: ChromeSearchHit[];
  /** 기사 말뭉치에서 뽑은 키워드 자동완성 */
  keywordSuggestions?: ChromeKeywordSuggestion[];
  onSearchSelect: (hit: ChromeSearchHit) => void;
  /** 공식 문서 결과를 골랐을 때 — 원문으로 보낸다 */
  onOpenDoc?: (doc: SearchDoc) => void;
  /** 예측 시장 결과를 골랐을 때 — 그 마켓을 연다 */
  onOpenMarket?: (market: PolymarketMarket) => void;
  /** 키워드 클릭 → 검색어 채움 (결과 패널 유지) */
  onKeywordSelect?: (keyword: string) => void;
  /** 좁은 화면 — 패딩·드롭다운 하단 슬롯(전장·프리셋) 등 모바일 전용 */
  compact?: boolean;
  /** compact 드롭다운 하단 슬롯 (전장·프리셋 등) */
  compactMenuExtra?: ReactNode;
  /**
   * 검색창 **위** — 최상단 고정 스트립 (요약본·레이어·장면·시계 등).
   * LTR: 보조 도구(좌) → 상태(우).
   */
  aboveNav?: ReactNode;
  /**
   * 검색 행 **왼쪽** — 렌즈(Job) 등 1급 컨트롤.
   * LTR: Job → 찾기 → 묻기 → 아카이브.
   */
  leadingSlot?: ReactNode;
  /** 검색·메뉴 **바로 아래** (레거시 슬롯 — 렌즈는 leadingSlot 권장) */
  belowNav?: ReactNode;
  /** 데스크톱 확장 시 우측 도구·경보 슬롯 (포털 타깃 #hover-nav-desktop-tools) */
  showDesktopToolsSlot?: boolean;
  /** 검색창 옆 「묻기」— 레이어 자동 ON 오버레이 */
  onAskLayersOpen?: () => void;
  askLayersLabel?: string;
  /** UI 문구 언어 (이벤트 메뉴 등) */
  labelLanguage?: LabelLanguage;
  /**
   * ⌘K 자연어 커맨드 팔레트 — 실제 핸들러가 있는 액션만 넘긴다(더미 액션 0건).
   * 핸들러가 없는 액션은 목록·검색 결과에 절대 나오지 않는다.
   */
  paletteActionHandlers?: Partial<Record<CommandPaletteActionId, () => void>>;
  /**
   * legacy: 호버로 메뉴를 열던 옵션. 항상 클릭(토글 버튼)만 사용 — hoverReveal은 무시.
   * @deprecated
   */
  hoverReveal?: boolean;
};

/**
 * 도구 줄(예측 시장 칩·분기점 쪽지)은 검색 줄보다 낮은 층(200 < 300)이라, 거기서 내려오는
 * 팝오버가 검색창 뒤로 깔려 겹쳐 보였다. 팝오버가 열려 있는 동안만 줄 전체를 검색 줄 위로 올린다.
 * 도구 줄은 검색 줄 위쪽에 있고 검색 결과는 아래로 열려서, 올려도 검색 드롭다운을 가리지 않는다.
 * 열린 팝오버는 각자 표식을 단다: [data-pm-popover-open](예측 시장), [data-major-schedules-window](분기점),
 * [data-situation-window](상단 상황 알약의 브리핑 판 — 이게 빠져 있어 판이 검색창 뒤에 깔렸다).
 */
export const NAV_STRIP_RAISE_WHEN_POPOVER_OPEN =
  "has-[[data-pm-popover-open]]:z-[500] has-[[data-major-schedules-window]]:z-[500] has-[[data-situation-window]]:z-[500] has-[[data-trader-watch-drilldown]]:z-[500]";

export function HoverNav({
  viewerMode,
  onNavigate,
  lastUpdated,
  liveStatus,
  query,
  onQueryChange,
  searchResults,
  keywordSuggestions = [],
  onSearchSelect,
  onOpenDoc,
  onOpenMarket,
  onKeywordSelect,
  compact = false,
  compactMenuExtra,
  aboveNav,
  leadingSlot,
  belowNav,
  showDesktopToolsSlot = false,
  onAskLayersOpen,
  askLayersLabel,
  labelLanguage = "ko",
  paletteActionHandlers,
  hoverReveal: _hoverReveal = false,
}: HoverNavProps) {
  void _hoverReveal;
  const [navOpen, setNavOpen] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeDescendant, setActiveDescendant] = useState<string | null>(null);
  const [isMac, setIsMac] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<UnifiedSearchHandle>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const isEconomy = viewerMode === "economy";
  const light = useBasemapTone() === "light";
  const chrome = getViewerChrome(viewerMode);
  const navGroups = useMemo(() => getNavMenuGroups(viewerMode), [viewerMode]);

  useEffect(() => {
    const platform = `${navigator.platform ?? ""} ${navigator.userAgent ?? ""}`;
    setIsMac(/mac|iphone|ipad|ipod/i.test(platform));
  }, []);

  /**
   * 현재 검색어에 맞는 빠른 실행 액션. 핸들러가 실제로 있는 액션만 넣는다.
   * 라이트 모드는 compact에서 핸들러가 일찍 돌아가므로(no-op) 아예 내보내지 않는다.
   */
  const paletteActions = useMemo<CommandPaletteActionDef[]>(() => {
    const availableIds: CommandPaletteActionId[] = [];
    for (const def of COMMAND_PALETTE_ACTIONS) {
      if (typeof paletteActionHandlers?.[def.id] !== "function") continue;
      if (def.id === "toggle-lite" && compact) continue;
      availableIds.push(def.id);
    }
    return searchCommandPaletteActions(query, { availableIds });
  }, [query, paletteActionHandlers, compact]);

  /**
   * 통합 검색의 두 갈래 — 공식 자료·예측 시장. 검색어가 있을 때만 받아 온다.
   * 지명·속보는 부모(GlobeDashboard)가 이미 색인을 들고 있어 그대로 받는다.
   */
  const extras = useUnifiedSearchExtras({
    query,
    active: !isEconomy && query.trim().length > 0,
  });
  const publicCases = usePublicCases(!isEconomy && query.trim().length >= 2);
  const docIndex = useMemo(() => createDocSearchIndex(extras.docs), [extras.docs]);
  const marketIndex = useMemo(() => createMarketSearchIndex(extras.markets), [extras.markets]);
  const unifiedResults = useMemo<UnifiedResult>(
    () => ({
      place: searchResults.filter((hit): hit is ChromeSearchPlaceHit => hit.kind === "place").slice(0, 6),
      news: searchResults.filter((hit): hit is ChromeSearchNewsHit => hit.kind === "news").slice(0, 6),
      doc: searchDocHits(query, docIndex, 5),
      market: searchMarketHits(query, marketIndex, 4),
      command: [...searchCommands(query, 4), ...searchPublicCases(publicCases, query, 4)],
    }),
    [searchResults, query, docIndex, marketIndex, publicCases],
  );

  /**
   * 검색창으로 바로 가는 키: Ctrl/⌘+K 와 «/».
   * 입력칸·글상자에 글을 쓰는 중이면 «/»는 그대로 글자로 들어가게 둔다(Ctrl/⌘+K는 어디서나).
   */
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      // 한글 IME 조합 중에는 Ctrl/⌘+K·/ 를 가로채지 않는다(keyCode 229 포함)
      if (event.defaultPrevented || isImeComposingKey(event)) return;
      const input = searchInputRef.current;
      if (!input) return;
      const isChord = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k";
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      const isSlash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !typing;
      if (!isChord && !isSlash) return;
      event.preventDefault();
      setPaletteOpen(true);
      input.focus();
      input.select();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setNavOpen(false);
        setOpenKey(null);
        setPaletteOpen(false);
        setActiveDescendant(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function closePalette() {
    setPaletteOpen(false);
    setActiveDescendant(null);
  }

  /** 빠른 실행 액션 하나를 골랐을 때 — 검색창은 닫고 실제 핸들러를 부른다 */
  function handlePaletteActionPick(action: CommandPaletteActionDef) {
    const run = paletteActionHandlers?.[action.id];
    if (!run) return;
    closePalette();
    onQueryChange("");
    setNavOpen(false);
    setOpenKey(null);
    searchInputRef.current?.blur();
    run();
  }

  function handleSelect(
    group: NavMenuGroup,
    item: NavMenuItem | NavSubItem,
    parentLabel?: string,
  ) {
    onNavigate(toNavSelection(item, group.id, parentLabel));
    setOpenKey(null);
    setNavOpen(false);
  }

  function handleSearchPick(hit: ChromeSearchHit) {
    onSearchSelect(hit);
    closePalette();
    onQueryChange("");
    setNavOpen(false);
    setOpenKey(null);
    searchInputRef.current?.blur();
  }

  /** 통합 검색에서 한 줄을 골랐을 때 — 갈래마다 가는 곳이 다르다 */
  function handleUnifiedPick(row: UnifiedHit) {
    if (row.category === "place" || row.category === "news") {
      handleSearchPick(row.hit);
      return;
    }
    if (row.category === "command") {
      // 지구본 상태를 잃지 않게 새 탭으로 연다 — http(s)·내부 경로만(스크립트 스킴 차단)
      const safeHref = safeNavigationHref(row.hit.href);
      if (safeHref) window.open(safeHref, "_blank", "noopener");
    } else if (row.category === "doc") {
      onOpenDoc?.(row.hit.doc);
    } else {
      onOpenMarket?.(row.hit.market);
    }
    closePalette();
    onQueryChange("");
    setNavOpen(false);
    setOpenKey(null);
    searchInputRef.current?.blur();
  }

  const borderTone = light
    ? isEconomy
      ? "border-emerald-800/20"
      : "border-slate-400/25"
    : isEconomy
      ? "border-emerald-200/10"
      : "border-cv-termLine";
  const bgTone = light
    ? "bg-white"
    : isEconomy
      ? "bg-[#0a1f18]/88"
      : "bg-cv-termBg/95";
  const menuBg = light
    ? "bg-white"
    : isEconomy
      ? "bg-[#0a1f18]/90"
      : "bg-cv-termBg";
  const accentHover = light
    ? isEconomy
      ? "hover:bg-emerald-700/10"
      : "hover:bg-cyan-700/10"
    : isEconomy
      ? "hover:bg-emerald-400/10"
      : "hover:bg-cv-amber/10";
  const accentActive = light
    ? isEconomy
      ? "bg-emerald-700/10 text-emerald-950 shadow-[inset_0_0_0_1px_rgba(4,120,87,0.35)]"
      : "bg-cyan-700/10 text-slate-900 shadow-[inset_0_0_0_1px_rgba(14,116,144,0.35)]"
    : isEconomy
      ? "bg-emerald-400/15 text-emerald-50 shadow-[inset_0_0_0_1px_rgba(52,211,153,0.25)]"
      : "bg-cv-amber/10 text-cv-amberText shadow-[inset_0_0_0_1px_rgb(var(--cv-amber)/0.35)]";

  const menuExpanded = isEconomy && navOpen;

  /** 데스크톱: 접힌 크롬(검색+leading+belowNav) 높이만 — 드롭다운은 absolute라 inset/지구본에 미포함 */
  useEffect(() => {
    const root = document.documentElement;
    const el = chromeRef.current;
    if (compact) {
      root.style.setProperty("--hover-nav-height", "0px");
      root.style.setProperty("--hover-nav-base-height", "0px");
    }
    if (!el) return;
    const publish = () => {
      const h = Math.max(0, Math.ceil(el.getBoundingClientRect().height));
      // 컴팩트에서도 실제로 보이는 크롬 높이는 따로 적어 둔다 — 첫 화면 히어로가 그 아래에 앉는다
      root.style.setProperty("--hover-nav-visible-height", `${h}px`);
      if (compact) return;
      root.style.setProperty("--hover-nav-height", `${h}px`);
      root.style.setProperty("--hover-nav-base-height", `${h}px`);
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact, aboveNav, leadingSlot, belowNav, showDesktopToolsSlot]);

  /**
   * 검색 줄 폭 — 예전에는 데스크톱에서도 24rem이라, 안내문(Place · country · conflict · article)이
   * 「Ask」·「Territorial disputes」 단추 밑에서 잘렸다(2026-12-13 가독성 지적). 칩 폭을 뺀 만큼을
   * 34rem까지 열어 두고, 그래도 좁으면 칩이 다음 줄로 내려가게 한다.
   */
  const searchMaxClass = compact
    ? "max-w-full"
    : isEconomy
      ? `max-w-[min(24rem,calc(100vw-var(--mode-index-chip-width,12rem)-3rem))] sm:max-w-[min(34rem,calc(100vw-var(--mode-index-chip-width,14rem)-3.5rem))] ${
          menuExpanded ? "sm:max-w-[min(48rem,calc(100vw-4rem))]" : ""
        }`
      : "max-w-[min(24rem,calc(100vw-var(--mode-index-chip-width,12rem)-3rem))] sm:max-w-[min(34rem,calc(100vw-var(--mode-index-chip-width,14rem)-3.5rem))]";

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 top-0 flex flex-col ${
        menuExpanded ? zc("navMenu") : zc("nav")
      }`}
      style={{
        paddingTop: "max(0.35rem, env(safe-area-inset-top, 0px))",
      }}
    >
      <div
        ref={chromeRef}
        className={`flex w-full flex-col items-stretch ${
          compact ? "px-[3.4rem] sm:px-14" : "mt-1"
        }`}
        style={
          compact
            ? undefined
            : {
                /* 좌 peep·우 상시 지표와 검색/렌즈가 겹치지 않게 */
                paddingLeft:
                  "max(0.75rem, env(safe-area-inset-left, 0px))",
                paddingRight:
                  "max(0.75rem, calc(var(--mode-index-chip-width, 0px) + 0.85rem))",
              }
        }
      >
      <div className="mx-auto flex w-full max-w-6xl flex-col items-stretch gap-1">
      {/* 최상단 스트립 — LTR: 도구(좌) → 시계(우) */}
      {aboveNav || showDesktopToolsSlot || belowNav ? (
        <div
          className={`pointer-events-auto flex w-full flex-col gap-1 bg-transparent ${
            menuExpanded ? "relative z-[100]" : "relative z-[200]"
          } ${NAV_STRIP_RAISE_WHEN_POPOVER_OPEN}`}
        >
          {aboveNav ? (
            <div className="flex w-full items-center bg-transparent px-1 sm:px-2">
              {aboveNav}
            </div>
          ) : null}
          {showDesktopToolsSlot ? (
            <div
              id="hover-nav-desktop-tools"
              className="flex w-full flex-wrap items-center justify-start gap-2 bg-transparent px-1 sm:px-2"
            />
          ) : null}
          {/*
           * 보조 줄(정치일정·상황 요약)은 검색 줄 아래가 아니라 도구 줄 바로 밑에 둔다.
           * 예전에는 검색 줄 다음에 따로 떨어져 왼쪽 위 버튼이 세 줄로 흩어지고
           * 둘째 줄과 셋째 줄 사이가 60px 넘게 벌어졌다(2026-12-11).
           */}
          {belowNav ? (
            <div className="relative flex w-full flex-wrap items-start justify-start gap-2 bg-transparent px-1 sm:px-2">
              {belowNav}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* LTR 주 행: 렌즈(좌) → 검색·묻기(중) · belowNav는 보조 */}
      <div className="pointer-events-auto flex w-full flex-col gap-1">
      <div
        className={`flex w-full flex-wrap items-center gap-2 ${
          leadingSlot ? "justify-start" : "justify-center"
        }`}
      >
      {leadingSlot ? (
        <div
          className={`pointer-events-auto w-full shrink-0 sm:w-auto ${
            menuExpanded ? "relative z-[100]" : "relative z-[200]"
          }`}
        >
          {leadingSlot}
        </div>
      ) : null}
      <nav
        id="app-hover-nav"
        ref={navRef}
        className={`relative min-w-0 flex-1 ${
          menuExpanded ? zc("navMenu") : zc("nav")
        } ${
          leadingSlot
            ? "max-w-full sm:max-w-[min(36rem,calc(100vw-var(--mode-index-chip-width,14rem)-12rem))]"
            : searchMaxClass
        } ${isEconomy ? "hover-nav--economy font-nav-economy" : "hover-nav--conflict"}`}
      >
        <div
          className={`relative border ${isEconomy ? "rounded-2xl" : "rounded-[2px]"} ${borderTone} ${bgTone} shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-all duration-300 ${
            menuExpanded ? "rounded-b-none border-b-0" : ""
          }`}
        >
          <div className="flex flex-wrap items-center gap-1 px-2 py-1 sm:gap-x-2 sm:gap-y-1 sm:px-3 sm:py-1.5">
            <SearchIcon
              className={`shrink-0 ${
                light
                  ? "text-slate-500"
                  : isEconomy
                    ? "text-emerald-200/50"
                    : "text-cv-amberText"
              }`}
            />
            <input
              ref={searchInputRef}
              value={query}
              role="combobox"
              aria-expanded={paletteOpen}
              aria-controls="unified-search-listbox"
              aria-autocomplete="list"
              aria-activedescendant={paletteOpen && activeDescendant ? activeDescendant : undefined}
              aria-label={labelLanguage === "en" ? "Search and quick actions" : "검색 및 빠른 실행"}
              onFocus={() => setPaletteOpen(true)}
              onChange={(event) => {
                const next = event.target.value;
                setPaletteOpen(true);
                onQueryChange(next);
                if (next.trim()) {
                  setNavOpen(false);
                  setOpenKey(null);
                }
              }}
              onKeyDown={(event) => {
                // 한글 IME 조합 중 Enter·Arrow·Escape는 입력기 몫으로 남긴다(확정·조합 취소)
                if (isImeComposingKey(event)) return;
                if (event.key === "Escape") {
                  if (!paletteOpen) return;
                  event.preventDefault();
                  closePalette();
                  onQueryChange("");
                  searchInputRef.current?.blur();
                  return;
                }
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  if (!paletteOpen) setPaletteOpen(true);
                  event.preventDefault();
                  resultsRef.current?.moveActive(event.key === "ArrowDown" ? 1 : -1);
                  return;
                }
                if (event.key === "Enter" && paletteOpen) {
                  if (resultsRef.current?.runActive()) event.preventDefault();
                }
              }}
              placeholder={
                labelLanguage === "en" && chrome.searchPlaceholder === "지명 · 국가 · 분쟁 · 기사"
                  ? "Place · country · conflict · article"
                  : chrome.searchPlaceholder
              }
              autoComplete="off"
              spellCheck={false}
              className={`min-w-[5.5rem] flex-1 bg-transparent outline-none placeholder:opacity-60 ${
                light
                  ? "text-xs text-slate-800 placeholder:text-slate-500 sm:text-sm"
                  : isEconomy
                    ? "text-xs text-emerald-50/90 placeholder:text-emerald-100/35 sm:text-sm"
                    : "font-mono text-meta tracking-wide text-cv-termText placeholder:text-cv-termMuted"
              }`}
            />
            {query ? (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                className={`shrink-0 px-1.5 py-0.5 text-xs transition hover:opacity-90 ${
                  isEconomy ? "rounded-full" : "rounded-[2px]"
                } ${
                  light
                    ? "text-slate-500 hover:text-slate-800"
                    : isEconomy
                      ? "text-emerald-100/40 hover:text-emerald-50"
                      : "text-cv-termMuted hover:text-cv-amberText"
                }`}
                aria-label="검색어 지우기"
              >
                ✕
              </button>
            ) : null}
            <button
              type="button"
              data-search-kbd-trigger
              onClick={() => {
                setPaletteOpen(true);
                searchInputRef.current?.focus();
              }}
              aria-label={labelLanguage === "en" ? "Open command palette" : "커맨드 팔레트 열기"}
              title={labelLanguage === "en" ? "Quick actions (⌘K / Ctrl+K)" : "빠른 실행 (⌘K / Ctrl+K)"}
              className={`${compact ? "hidden" : "hidden shrink-0 sm:inline-flex"} items-center gap-1 border px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.08em] transition ${
                isEconomy ? "rounded-lg" : "rounded-[2px]"
              } ${
                light
                  ? "border-slate-400/40 text-slate-500 hover:border-slate-500/60 hover:text-slate-800"
                  : isEconomy
                    ? "border-emerald-200/20 text-emerald-100/50 hover:border-emerald-300/40 hover:text-emerald-50"
                    : "border-cv-termLine text-cv-termMuted hover:border-cv-amber/50 hover:text-cv-amberText"
              }`}
            >
              <kbd data-search-kbd-badge className="font-mono">
                {isMac ? "⌘K" : "Ctrl+K"}
              </kbd>
            </button>
            {SHOW_TOP_BAR_ASK_BUTTON && onAskLayersOpen ? (
              <button
                type="button"
                id="ask-layers-button"
                onClick={onAskLayersOpen}
                aria-haspopup="dialog"
                aria-label={askLayersLabel || (isEconomy ? "Ask layers" : "묻기")}
                title={askLayersLabel || (isEconomy ? "Ask → layers" : "묻기 → 레이어")}
                className={`flex h-7 shrink-0 items-center gap-1 border px-1.5 font-mono text-micro font-semibold uppercase tracking-[0.06em] transition sm:text-micro ${
                  isEconomy ? "rounded-lg" : "rounded-[2px]"
                } ${
                  light
                    ? isEconomy
                      ? "border-emerald-700/35 bg-emerald-700/10 text-emerald-950 hover:border-emerald-700/55 hover:bg-emerald-700/15"
                      : "border-cyan-700/35 bg-cyan-700/10 text-slate-900 hover:border-cyan-700/55 hover:bg-cyan-700/15"
                    : isEconomy
                      ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-50 hover:border-emerald-300/55 hover:bg-emerald-400/25"
                      : "border-cv-amber/45 bg-cv-amber/10 text-cv-amberText hover:border-cv-amber/70 hover:bg-cv-amber/20"
                }`}
              >
                <span aria-hidden>✧</span>
                <span className="hidden xs:inline sm:inline">
                  {askLayersLabel || (isEconomy ? "Ask" : "묻기")}
                </span>
              </button>
            ) : null}
            {!isEconomy ? null : (
              <button
                type="button"
                aria-expanded={navOpen}
                aria-label="탐색 메뉴"
                onClick={() => setNavOpen((v) => !v)}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                  navOpen
                    ? "border-emerald-300/40 bg-emerald-400/20 text-emerald-50"
                    : "border-emerald-200/20 bg-emerald-400/10 text-emerald-100/80 hover:border-emerald-300/35"
                }`}
              >
                <ChevronDown className={`transition ${navOpen ? "rotate-180" : ""}`} />
              </button>
            )}
          </div>

          {(paletteOpen || query.trim()) &&
          (query.trim().length > 0 || paletteActions.length > 0) ? (
            <UnifiedSearchResults
              ref={resultsRef}
              query={query}
              en={labelLanguage === "en"}
              tone={light ? "light" : "dark"}
              economy={isEconomy}
              results={unifiedResults}
              keywordSuggestions={keywordSuggestions}
              docsLoading={extras.docsLoading}
              marketsLoading={extras.marketsLoading}
              actions={paletteActions}
              onKeyword={onKeywordSelect}
              onPickAction={handlePaletteActionPick}
              onActiveIdChange={setActiveDescendant}
              onAskLayers={
                onAskLayersOpen
                  ? () => {
                      onAskLayersOpen();
                      onQueryChange("");
                      closePalette();
                      setNavOpen(false);
                    }
                  : undefined
              }
              askLayersLabel={askLayersLabel}
              onPick={handleUnifiedPick}
            />
          ) : null}
        </div>

        {isEconomy ? (
          <div
            className={`absolute left-0 right-0 top-full z-[400] overflow-hidden rounded-b-2xl border ${borderTone} border-t-0 ${menuBg} shadow-xl transition-all duration-300 ease-out ${
              navOpen ? "max-h-[80vh] opacity-100" : "pointer-events-none max-h-0 opacity-0"
            }`}
          >
            <div className="px-4 py-3">
              <div className="mb-3 flex items-center justify-between gap-3 px-1">
                <p className="text-micro uppercase tracking-[0.28em] text-emerald-200/80">
                  {chrome.navHeaderLabel}
                </p>
                <p className="text-micro text-emerald-100/45">
                  {liveStatus === "loading" && "로컬 데이터 로딩 중…"}
                  {liveStatus === "ok" && lastUpdated && `로컬 갱신 ${formatShortTime(lastUpdated)}`}
                  {liveStatus === "error" && "로컬 데이터 로드 실패"}
                  {liveStatus === "idle" && "로컬 데이터"}
                </p>
              </div>

              <div className="flex flex-wrap items-start justify-start gap-x-8 gap-y-4">
                {navGroups.map((group) => (
                  <div key={group.id} className="min-w-[260px]">
                    <p className="mb-2 px-1 text-micro uppercase tracking-[0.22em] text-emerald-100/55">
                      {group.label}
                    </p>
                    <ul className="space-y-1">
                      {group.items.map((item) => {
                        const key = `${group.id}:${item.id}`;
                        const isOpen = openKey === key;
                        const hasSubs = item.subItems.length > 0;

                        return (
                          <li
                            key={item.id}
                            className="relative"
                            onMouseEnter={() => hasSubs && setOpenKey(key)}
                            onMouseLeave={() => isOpen && setOpenKey(null)}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelect(group, item)}
                              className={`flex w-full items-center justify-between gap-2 rounded-full px-3 py-1.5 text-left text-xs transition-all duration-200 ${
                                isOpen
                                  ? accentActive
                                  : "text-emerald-100/85 hover:bg-white/10 hover:text-white"
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              {hasSubs && (
                                <ChevronDown
                                  className={`shrink-0 opacity-45 transition-transform duration-200 ${isOpen ? "rotate-180 opacity-70" : ""}`}
                                />
                              )}
                            </button>

                            {hasSubs && (
                              <div
                                className={`overflow-hidden transition-all duration-300 ease-out ${
                                  isOpen ? "mt-1 max-h-56 opacity-100" : "max-h-0 opacity-0"
                                }`}
                              >
                                <div className="space-y-0.5 rounded-xl bg-[#0f1d35]/60 py-1 pl-2 pr-1">
                                  {item.subItems.map((sub) => (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      onClick={() => handleSelect(group, sub, item.label)}
                                      className={`block w-full rounded-lg px-2.5 py-2 text-left text-xs transition ${accentHover}`}
                                    >
                                      <span className="block text-emerald-50/95">{sub.label}</span>
                                      <span className="mt-0.5 block text-micro leading-4 text-emerald-100/40">
                                        {sub.description}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
              {compact && compactMenuExtra ? (
                <div className="mt-3 space-y-2 border-t border-emerald-200/10 pt-3">{compactMenuExtra}</div>
              ) : null}
            </div>
          </div>
        ) : null}
      </nav>
      </div>

      </div>
      </div>
      </div>
    </div>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.5 10.5L13.5 13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ChevronDown({ className }: { className?: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" className={className} aria-hidden>
      <path
        d="M2.5 4.5L6 8L9.5 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function formatShortTime(iso: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));
}
