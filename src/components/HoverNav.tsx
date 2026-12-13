"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getNavMenuGroups } from "@/data/econNavRegions";
import {
  HUB_DEFINITIONS,
  selectionForAlly,
  selectionForArms,
  selectionForClaim,
  selectionForHubNetwork,
  hubLabelOf,
  allyLabelOf,
  claimTextOf,
  selectionForDisputesOverview,
  type HubDefinition,
} from "@/data/hubNav";
import { SIPRI_ARMS_LENS_ENABLED } from "@/lib/licensing/sipriPolicy";
import {
  toNavSelection,
  type NavMenuGroup,
  type NavMenuItem,
  type NavSelection,
  type NavSubItem,
} from "@/data/navRegions";
import type { ChromeKeywordSuggestion, ChromeSearchHit } from "@/lib/chromeSearch";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { HUB_CLAIMS_HEADING, HUB_NETWORK_DESC, HUB_NETWORK_SUFFIX } from "@/data/hubNavEn";
import { t } from "@/lib/uiStrings";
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
   * legacy: 호버로 메뉴를 열던 옵션. 항상 클릭(토글 버튼)만 사용 — hoverReveal은 무시.
   * @deprecated
   */
  hoverReveal?: boolean;
  /** 역사지도 — Cliopatria 연도 영토 (영토분쟁과 별도 카테고리) */
  onHistoryMapOpen?: () => void;
};

/**
 * 도구 줄(예측 시장 칩·분기점 쪽지)은 검색 줄보다 낮은 층(200 < 300)이라, 거기서 내려오는
 * 팝오버가 검색창 뒤로 깔려 겹쳐 보였다. 팝오버가 열려 있는 동안만 줄 전체를 검색 줄 위로 올린다.
 * 도구 줄은 검색 줄 위쪽에 있고 검색 결과는 아래로 열려서, 올려도 검색 드롭다운을 가리지 않는다.
 * 열린 팝오버는 각자 표식을 단다: [data-pm-popover-open](예측 시장), [data-major-schedules-window](분기점).
 */
export const NAV_STRIP_RAISE_WHEN_POPOVER_OPEN =
  "has-[[data-pm-popover-open]]:z-[500] has-[[data-major-schedules-window]]:z-[500]";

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
  hoverReveal: _hoverReveal = false,
  onHistoryMapOpen,
}: HoverNavProps) {
  void _hoverReveal;
  const [navOpen, setNavOpen] = useState(false);
  const [hubMenuOpen, setHubMenuOpen] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [openHubId, setOpenHubId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const isEconomy = viewerMode === "economy";
  const light = useBasemapTone() === "light";
  const chrome = getViewerChrome(viewerMode);
  const navGroups = useMemo(() => getNavMenuGroups(viewerMode), [viewerMode]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setNavOpen(false);
        setHubMenuOpen(false);
        setOpenKey(null);
        setOpenHubId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleSelect(
    group: NavMenuGroup,
    item: NavMenuItem | NavSubItem,
    parentLabel?: string,
  ) {
    onNavigate(toNavSelection(item, group.id, parentLabel));
    setOpenKey(null);
    setOpenHubId(null);
    setNavOpen(false);
    setHubMenuOpen(false);
  }

  function handleHubNavigate(selection: NavSelection) {
    onNavigate(selection);
    setOpenHubId(null);
    setNavOpen(false);
    setHubMenuOpen(false);
  }

  function handleSearchPick(hit: ChromeSearchHit) {
    onSearchSelect(hit);
    onQueryChange("");
    setNavOpen(false);
    setHubMenuOpen(false);
    setOpenKey(null);
    setOpenHubId(null);
  }

  const borderTone = light
    ? isEconomy
      ? "border-emerald-800/20"
      : "border-slate-400/25"
    : isEconomy
      ? "border-emerald-200/10"
      : "border-sky-200/10";
  const bgTone = light
    ? "bg-white"
    : isEconomy
      ? "bg-[#0a1f18]/45"
      : "bg-[#162a48]/45";
  const menuBg = light
    ? "bg-white"
    : isEconomy
      ? "bg-[#0a1f18]/75"
      : "bg-[#162a48]/75";
  const accentHover = light
    ? isEconomy
      ? "hover:bg-emerald-700/10"
      : "hover:bg-cyan-700/10"
    : isEconomy
      ? "hover:bg-emerald-400/10"
      : "hover:bg-sky-400/10";
  const accentActive = light
    ? isEconomy
      ? "bg-emerald-700/12 text-emerald-950 shadow-[inset_0_0_0_1px_rgba(4,120,87,0.35)]"
      : "bg-cyan-700/12 text-slate-900 shadow-[inset_0_0_0_1px_rgba(14,116,144,0.35)]"
    : isEconomy
      ? "bg-emerald-400/15 text-emerald-50 shadow-[inset_0_0_0_1px_rgba(52,211,153,0.25)]"
      : "bg-sky-400/15 text-sky-50 shadow-[inset_0_0_0_1px_rgba(125,211,252,0.25)]";

  const menuExpanded = isEconomy ? navOpen : hubMenuOpen;

  /** 데스크톱: 접힌 크롬(검색+leading+belowNav) 높이만 — 드롭다운은 absolute라 inset/지구본에 미포함 */
  useEffect(() => {
    const root = document.documentElement;
    if (compact) {
      root.style.setProperty("--hover-nav-height", "0px");
      root.style.setProperty("--hover-nav-base-height", "0px");
      return;
    }
    const el = chromeRef.current;
    if (!el) return;
    const publish = () => {
      const h = Math.max(0, Math.ceil(el.getBoundingClientRect().height));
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
          className={`relative rounded-2xl border ${borderTone} ${bgTone} shadow-lg backdrop-blur-xl transition-all duration-300 ${
            menuExpanded ? "rounded-b-none border-b-0" : ""
          }`}
        >
          <div className="flex flex-wrap items-center gap-1 px-2 py-1 sm:gap-x-2 sm:gap-y-1 sm:px-3 sm:py-2">
            <SearchIcon
              className={`shrink-0 ${
                light
                  ? "text-slate-500"
                  : isEconomy
                    ? "text-emerald-200/50"
                    : "text-sky-200/50"
              }`}
            />
            <input
              value={query}
              onChange={(event) => {
                const next = event.target.value;
                onQueryChange(next);
                if (next.trim()) {
                  setNavOpen(false);
                  setHubMenuOpen(false);
                  setOpenKey(null);
                  setOpenHubId(null);
                }
              }}
              placeholder={
                labelLanguage === "en" && chrome.searchPlaceholder === "지명 · 국가 · 분쟁 · 기사"
                  ? "Place · country · conflict · article"
                  : chrome.searchPlaceholder
              }
              autoComplete="off"
              spellCheck={false}
              className={`min-w-[5.5rem] flex-1 bg-transparent text-xs outline-none placeholder:opacity-40 sm:text-sm ${
                light
                  ? "text-slate-800 placeholder:text-slate-500"
                  : isEconomy
                    ? "text-emerald-50/90 placeholder:text-emerald-100/35"
                    : "text-sky-50/90 placeholder:text-sky-100/35"
              }`}
            />
            {query ? (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-xs transition hover:opacity-90 ${
                  light
                    ? "text-slate-500 hover:text-slate-800"
                    : isEconomy
                      ? "text-emerald-100/40 hover:text-emerald-50"
                      : "text-sky-100/40 hover:text-sky-50"
                }`}
                aria-label="검색어 지우기"
              >
                ✕
              </button>
            ) : null}
            {onAskLayersOpen ? (
              <button
                type="button"
                id="ask-layers-button"
                onClick={onAskLayersOpen}
                aria-haspopup="dialog"
                aria-label={askLayersLabel || (isEconomy ? "Ask layers" : "묻기")}
                title={askLayersLabel || (isEconomy ? "Ask → layers" : "묻기 → 레이어")}
                className={`flex h-7 shrink-0 items-center gap-1 rounded-lg border px-1.5 text-meta font-medium transition sm:text-xs ${
                  light
                    ? isEconomy
                      ? "border-emerald-700/35 bg-emerald-700/10 text-emerald-950 hover:border-emerald-700/55 hover:bg-emerald-700/15"
                      : "border-cyan-700/35 bg-cyan-700/10 text-slate-900 hover:border-cyan-700/55 hover:bg-cyan-700/15"
                    : isEconomy
                      ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-50 hover:border-emerald-300/55 hover:bg-emerald-400/25"
                      : "border-sky-300/35 bg-sky-400/15 text-sky-50 hover:border-sky-300/55 hover:bg-sky-400/25"
                }`}
              >
                <span aria-hidden>✧</span>
                <span className="hidden xs:inline sm:inline">
                  {askLayersLabel || (isEconomy ? "Ask" : "묻기")}
                </span>
              </button>
            ) : null}
            {!isEconomy ? (
              <>
                <button
                  type="button"
                  aria-label={labelLanguage === "en" ? "Territorial disputes archive" : "영토분쟁 아카이브"}
                  title={labelLanguage === "en" ? "Territorial disputes" : "영토분쟁"}
                  onClick={() => handleHubNavigate(selectionForDisputesOverview(labelLanguage))}
                  className="flex h-7 shrink-0 items-center gap-1 rounded-lg border border-rose-300/30 bg-rose-500/15 px-1.5 text-meta font-medium text-rose-50 transition hover:border-rose-200/45 hover:bg-rose-500/25 sm:text-xs"
                >
                  <span className="hidden xs:inline sm:inline">
                    {t("disputesOverviewNav", labelLanguage)}
                  </span>
                </button>
                {onHistoryMapOpen ? (
                <button
                  type="button"
                  aria-label="역사지도 · 연도 영토"
                  title="역사지도"
                  aria-pressed={viewerMode === "history"}
                  onClick={() => {
                    setHubMenuOpen(false);
                    setOpenHubId(null);
                    onHistoryMapOpen?.();
                  }}
                  className={`flex h-7 shrink-0 items-center gap-1 rounded-lg border px-1.5 text-meta font-medium transition sm:text-xs ${
                    viewerMode === "history"
                      ? "border-amber-300/45 bg-amber-400/25 text-amber-50"
                      : "border-amber-300/30 bg-amber-500/15 text-amber-50 hover:border-amber-200/45 hover:bg-amber-500/25"
                  }`}
                >
                  <span className="hidden xs:inline sm:inline">
                    {t("navPowderKeg", labelLanguage)}
                  </span>
                </button>
                ) : null}
                <button
                  type="button"
                  aria-expanded={hubMenuOpen}
                  aria-label={labelLanguage === "en" ? "Hub menu" : "허브 메뉴"}
                  title={labelLanguage === "en" ? "Hubs" : "허브"}
                  onClick={() => {
                    setHubMenuOpen((v) => !v);
                    setOpenHubId(null);
                  }}
                  className={`flex h-7 shrink-0 items-center gap-1 rounded-lg border px-1.5 text-meta font-medium transition sm:text-xs ${
                    hubMenuOpen
                      ? "border-sky-300/40 bg-sky-400/20 text-sky-50"
                      : "border-sky-200/20 bg-sky-400/10 text-sky-100/80 hover:border-sky-300/35"
                  }`}
                >
                  <span className="hidden xs:inline sm:inline">
                    {t("navHubsMenu", labelLanguage)}
                  </span>
                  <ChevronDown className={`transition ${hubMenuOpen ? "rotate-180" : ""}`} />
                </button>
              </>
            ) : (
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

          {query.trim() ? (
            <div
              className={`absolute left-0 right-0 top-full z-[400] max-h-72 overflow-y-auto rounded-b-2xl border border-t-0 ${borderTone} ${menuBg} shadow-2xl backdrop-blur-xl`}
              role="listbox"
              aria-label={labelLanguage === "en" ? "Search results" : "검색 결과"}
            >
              {keywordSuggestions.length > 0 ? (
                <div
                  className={`border-b ${borderTone} px-3 py-2`}
                  role="group"
                  aria-label={
                    labelLanguage === "en" ? "Keyword suggestions" : "키워드 자동완성"
                  }
                >
                  <p
                    className={`mb-1.5 text-micro uppercase tracking-[0.16em] ${
                      light
                        ? "text-slate-500"
                        : isEconomy
                          ? "text-emerald-100/45"
                          : "text-sky-100/45"
                    }`}
                  >
                    {labelLanguage === "en" ? "Keywords" : "키워드"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {keywordSuggestions.map((tip) => (
                      <button
                        key={`kw-${tip.keyword}`}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => onKeywordSelect?.(tip.keyword)}
                        className={`rounded-full border px-2.5 py-1 text-meta transition ${
                          light
                            ? isEconomy
                              ? "border-emerald-700/30 bg-emerald-700/10 text-emerald-950 hover:bg-emerald-700/15"
                              : "border-cyan-700/30 bg-cyan-700/10 text-slate-900 hover:bg-cyan-700/15"
                            : isEconomy
                              ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-50 hover:bg-emerald-400/20"
                              : "border-sky-300/30 bg-sky-400/10 text-sky-50 hover:bg-sky-400/20"
                        }`}
                      >
                        <span className="font-medium">{tip.keyword}</span>
                        <span className="ml-1 opacity-50">{tip.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {searchResults.length > 0 ? (
                searchResults.map((hit) => {
                  if (hit.kind === "news") {
                    const article = hit.article;
                    return (
                      <button
                        key={`news-${article.id}`}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => handleSearchPick(hit)}
                        className={`flex w-full items-center justify-between border-b ${borderTone} px-4 py-2.5 text-left text-sm transition last:border-b-0 ${accentHover}`}
                      >
                        <span className="min-w-0">
                          <span
                            className={`block truncate ${
                              light
                                ? "text-slate-900"
                                : isEconomy
                                  ? "text-emerald-50/95"
                                  : "text-sky-50/95"
                            }`}
                          >
                            {article.title}
                          </span>
                          <span
                            className={`block truncate text-xs ${
                              light
                                ? "text-slate-500"
                                : isEconomy
                                  ? "text-emerald-100/40"
                                  : "text-sky-100/40"
                            }`}
                          >
                            {(article.publisher || article.source) +
                              (labelLanguage === "en"
                                ? " · open in insight"
                                : " · 인사이트로 열기")}
                          </span>
                        </span>
                        <span
                          className={`ml-2 shrink-0 rounded-full border px-2 py-0.5 text-micro uppercase ${
                            light
                              ? "border-amber-600/40 text-amber-800"
                              : isEconomy
                                ? "border-emerald-200/25 text-emerald-100/70"
                                : "border-amber-200/30 text-amber-100/80"
                          }`}
                        >
                          {labelLanguage === "en" ? "news" : "기사"}
                        </span>
                      </button>
                    );
                  }

                  const place = hit.place;
                  const primary =
                    labelLanguage === "ko" && place.nameKo?.trim()
                      ? place.nameKo
                      : place.name;
                  const secondary =
                    labelLanguage === "ko" && place.nameKo?.trim() && place.nameKo !== place.name
                      ? `${place.name} · ${place.country}`
                      : place.country;
                  return (
                    <button
                      key={place.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => handleSearchPick(hit)}
                      className={`flex w-full items-center justify-between border-b ${borderTone} px-4 py-2.5 text-left text-sm transition last:border-b-0 ${accentHover}`}
                    >
                      <span className="min-w-0">
                        <span
                          className={`block truncate ${
                            light
                              ? "text-slate-900"
                              : isEconomy
                                ? "text-emerald-50/95"
                                : "text-sky-50/95"
                          }`}
                        >
                          {primary}
                        </span>
                        <span
                          className={`block truncate text-xs ${
                            light
                              ? "text-slate-500"
                              : isEconomy
                                ? "text-emerald-100/40"
                                : "text-sky-100/40"
                          }`}
                        >
                          {secondary}
                        </span>
                      </span>
                      <span
                        className={`ml-2 shrink-0 rounded-full border px-2 py-0.5 text-micro uppercase ${
                          light
                            ? "border-slate-300/60 text-slate-500"
                            : isEconomy
                              ? "border-emerald-200/15 text-emerald-100/45"
                              : "border-sky-200/15 text-sky-100/45"
                        }`}
                      >
                        {place.type}
                      </span>
                    </button>
                  );
                })
              ) : keywordSuggestions.length === 0 ? (
                <div
                  className={`px-4 py-3 text-xs ${
                    light
                      ? "text-slate-500"
                      : isEconomy
                        ? "text-emerald-100/45"
                        : "text-sky-100/45"
                  }`}
                >
                  <p>
                    {labelLanguage === "en"
                      ? `No places or articles match “${query.trim()}”. Try a city, country, dispute, or headline.`
                      : `“${query.trim()}”에 맞는 장소·기사가 없습니다. 지명·국가·분쟁·기사 제목으로 검색해 보세요.`}
                  </p>
                  {onAskLayersOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        onAskLayersOpen();
                        onQueryChange("");
                        setNavOpen(false);
                      }}
                      className={`mt-2 rounded-lg border px-2.5 py-1.5 text-meta font-medium transition ${
                        light
                          ? isEconomy
                            ? "border-emerald-700/40 bg-emerald-700/10 text-emerald-950 hover:bg-emerald-700/15"
                            : "border-cyan-700/40 bg-cyan-700/10 text-slate-900 hover:bg-cyan-700/15"
                          : isEconomy
                            ? "border-emerald-300/40 bg-emerald-400/15 text-emerald-50 hover:bg-emerald-400/25"
                            : "border-sky-300/40 bg-sky-400/15 text-sky-50 hover:bg-sky-400/25"
                      }`}
                    >
                      {askLayersLabel ||
                        (labelLanguage === "en"
                          ? "Try Ask to turn on layers"
                          : "묻기로 레이어 켜기")}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {!isEconomy ? (
          <div
            className={`absolute left-0 right-0 top-full z-[400] overflow-hidden rounded-b-2xl border ${borderTone} border-t-0 ${menuBg} shadow-xl backdrop-blur-xl transition-all duration-300 ease-out ${
              hubMenuOpen
                ? "max-h-[min(78vh,36rem)] opacity-100"
                : "pointer-events-none max-h-0 border-transparent opacity-0 shadow-none"
            }`}
          >
            <div className="max-h-[min(78vh,36rem)] space-y-2 overflow-y-auto px-2 py-2">
              <ul className="space-y-1">
                {HUB_DEFINITIONS.map((hub) => (
                  <HubDropdown
                    key={hub.id}
                    hub={hub}
                    open={openHubId === hub.id}
                    labelLanguage={labelLanguage}
                    onToggle={() =>
                      setOpenHubId((prev) => (prev === hub.id ? null : hub.id))
                    }
                    onNavigate={handleHubNavigate}
                  />
                ))}
              </ul>
              {compact && compactMenuExtra ? (
                <div className="space-y-2 border-t border-sky-200/10 pt-2">{compactMenuExtra}</div>
              ) : null}
            </div>
          </div>
        ) : null}

        {isEconomy ? (
          <div
            className={`absolute left-0 right-0 top-full z-[400] overflow-hidden rounded-b-2xl border ${borderTone} border-t-0 ${menuBg} shadow-xl backdrop-blur-xl transition-all duration-300 ease-out ${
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
                                  : "text-emerald-100/85 hover:bg-white/8 hover:text-white"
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

function HubDropdown({
  hub,
  open,
  labelLanguage,
  onToggle,
  onNavigate,
}: {
  hub: HubDefinition;
  open: boolean;
  labelLanguage: LabelLanguage;
  onToggle: () => void;
  onNavigate: (selection: NavSelection) => void;
}) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-2 rounded-full border px-3 py-2 text-left text-xs transition ${
          open
            ? "border-sky-300/35 bg-sky-400/15 text-sky-50"
            : "border-sky-200/15 bg-sky-400/5 text-sky-100/85 hover:border-sky-300/30 hover:bg-sky-400/10"
        }`}
        style={open ? { boxShadow: `inset 0 0 0 1px ${hub.color}` } : undefined}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: hub.color }}
            aria-hidden
          />
          <span className="truncate font-medium">{hubLabelOf(hub, labelLanguage)}</span>
        </span>
        <ChevronDown className={`shrink-0 opacity-50 transition ${open ? "rotate-180" : ""}`} />
      </button>

      <div
        className={`overflow-hidden transition-all duration-300 ease-out ${
          open ? "mt-1 max-h-[28rem] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <div className="space-y-0.5 rounded-xl border border-sky-200/10 bg-[#0c1a30]/75 py-1.5 pl-2 pr-1.5">
          <button
            type="button"
            onClick={() => onNavigate(selectionForHubNetwork(hub, labelLanguage))}
            className="w-full rounded-lg px-2.5 py-2 text-left text-xs text-sky-50 transition hover:bg-sky-400/10"
          >
            <span className="font-medium">{hubLabelOf(hub, labelLanguage)} · {HUB_NETWORK_SUFFIX[labelLanguage]}</span>
            <span className="mt-0.5 block text-micro leading-4 text-sky-100/45">{HUB_NETWORK_DESC[labelLanguage]}</span>
          </button>

          <p className="mt-1.5 px-2 text-micro uppercase tracking-[0.18em] text-sky-200/45">
            {t("navAllyCountries", labelLanguage)}
          </p>
          <div className="mt-0.5 space-y-0.5">
            {hub.allies.map((ally) => (
              <button
                key={ally.code}
                type="button"
                onClick={() => onNavigate(selectionForAlly(hub, ally, labelLanguage))}
                className="block w-full rounded-md px-2.5 py-1.5 text-left text-meta text-sky-100/90 transition hover:bg-white/5"
              >
                {allyLabelOf(ally, labelLanguage)}
              </button>
            ))}
          </div>

          <p className="mt-1.5 px-2 text-micro uppercase tracking-[0.18em] text-sky-200/45">
            {HUB_CLAIMS_HEADING[labelLanguage]}
          </p>
          <div className="mt-0.5 space-y-0.5">
            {hub.claims.map((claim) => (
              <button
                key={claim.id}
                type="button"
                onClick={() => onNavigate(selectionForClaim(hub, claim, labelLanguage))}
                className="block w-full rounded-md px-2.5 py-1.5 text-left text-meta transition hover:bg-white/5"
              >
                <span className="text-sky-50/95">{claimTextOf(claim, labelLanguage).label}</span>
                <span className="mt-0.5 block text-micro leading-4 text-sky-100/40">{claimTextOf(claim, labelLanguage).description}</span>
              </button>
            ))}
          </div>

          <div className="mt-1.5 grid grid-cols-1 gap-0.5 border-t border-sky-200/10 pt-1.5">
            {SIPRI_ARMS_LENS_ENABLED ? (
              <button
                type="button"
                onClick={() => onNavigate(selectionForArms(hub, labelLanguage))}
                className="rounded-md px-2.5 py-2 text-left text-meta text-orange-100/90 transition hover:bg-orange-400/10"
              >
                무기거래 (SIPRI)
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onNavigate(selectionForDisputesOverview(labelLanguage))}
              className="rounded-md px-2.5 py-2 text-left text-meta text-rose-100/90 transition hover:bg-rose-400/10"
            >
              {labelLanguage === "en" ? "Territorial disputes archive" : "영토분쟁 아카이브"}
            </button>
          </div>
        </div>
      </div>
    </li>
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
