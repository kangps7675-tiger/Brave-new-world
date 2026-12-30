"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { PolymarketPanel } from "@/components/globe/PolymarketPanel";
import {
  PolymarketSpikeCard,
  shouldShowSpikeCardStack,
  type PolymarketSpikeCardProps,
} from "@/components/globe/polymarket/PolymarketSpikeCard";
import { usePolymarketMarketsFeed } from "@/components/globe/polymarket/usePolymarketMarketsFeed";
import { usePolymarketSpikeAlerts } from "@/components/globe/polymarket/usePolymarketSpikeAlerts";
import { usePolymarketSpikePrefs } from "@/components/globe/polymarket/usePolymarketSpikePrefs";
import { usePolymarketSpikeTrigger } from "@/components/globe/polymarket/usePolymarketSpikeTrigger";
import { useKalshiFeed } from "@/components/globe/kalshi/useKalshiFeed";
import { useFuturesQuotes } from "@/components/globe/markets/useFuturesQuotes";
import { PM_ALERT, PM_INK, PM_MUTED, PM_OK, PM_PAPER, PM_RULE, PM_TERMINAL_VARS } from "@/components/globe/polymarket/paper";
import { zc } from "@/lib/uiStack";
import { useFirstVisitTourActive } from "@/lib/firstVisitTourState";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { bestBannerCause, type BannerCauseItem } from "@/lib/flashBanner";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { MarketIcon } from "@/components/globe/dockIcons";
import { MarketGridDesk } from "@/components/globe/markets/MarketGridDesk";
import { MacroDeskTerminal, type MacroDeskSection } from "@/components/globe/macro/MacroDeskTerminal";
import { usePredictionMarketFlashPulse } from "@/hooks/usePredictionMarketFlashPulse";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { predictionMarketPulseClass } from "@/lib/predictionMarketFlashPulse";
import {
  executePolymarketAlertOpen,
  planPolymarketAlertOpen,
  preloadPolymarketAlertFocusDictionaries,
} from "@/lib/polymarket/alertFocus";
import type { SequenceRequest } from "@/lib/flyThenOpenSequence";

/**
 * 큰 창의 세 칸(2026-12-19, 필성 지시). 「호가창」은 선물·옵션·환율·방산주식 차트 격자,
 * 「폴리마켓·칼시」는 예측시장 목록·칼시 괴리·거시 신호(`PolymarketPanel`),
 * 「매크로 데스크」는 M2 · 달러 유동성·COT · 기관 매크로 데스크를 전체 폭으로 보는 칸이다.
 */
export type MarketWindowCategory = "orderbook" | "prediction" | "macro";

export const MARKET_WINDOW_CATEGORIES: readonly {
  id: MarketWindowCategory;
  labelKo: string;
  labelEn: string;
}[] = [
  { id: "orderbook", labelKo: "호가창", labelEn: "Order book" },
  { id: "prediction", labelKo: "폴리마켓·칼시", labelEn: "Polymarket · Kalshi" },
  { id: "macro", labelKo: "매크로 데스크", labelEn: "Macro desk" },
];

/**
 * 상단 nav 의 Polymarket 칩 — 늘 보이는 대표 마켓 확률·24시간 변동.
 *
 * 누르면 종이 팝오버가 내려오고, 그 안에 20개 목록(미니 그래프 포함)이 있다.
 * 마켓 한 줄을 누르면 보고서 창이 열린다. 첫 진입 자동 열기도 이 칸이 맡는다
 * (팝오버가 닫혀 있어도 패널이 살아 있어야 자동 열기가 걸린다).
 *
 * 목록과 실시간 값은 이 칸이 한 번만 받아 칩과 팝오버에 같이 내려 준다. 전에는 둘이
 * 각자 받아서 칩의 25.4%와 목록 첫 줄의 28%가 서로 다른 순간의 값이었다.
 *
 * 급등·급락도 이 칸이 본다. 목록을 열어 두지 않았을 때가 오히려 알림이 필요한 순간이라,
 * 화면이 보이는 동안에는 20건을 계속 받아 두고 3%p 넘는 움직임을 잡는다.
 */
export function PolymarketNavChip({
  lang,
  onGoToLocation,
  focusMarketId = null,
  onFocusConsumed,
  autoOpen = true,
  variant = "chip",
  causeNews = [],
  open: openProp,
  onOpenChange,
  ultraLite = false,
  companionOpen = false,
  onToggleCompanion,
  categoryRequest = null,
  onCategoryRequestConsumed,
  compact = false,
  flyThenOpen,
  flyTo,
}: {
  lang: LabelLanguage;
  onGoToLocation?: (lat: number, lng: number) => void;
  /**
   * 급변 알림 카드 클릭 → 연관 지역으로 비행·줌인 뒤 보고서 창 — 「먼저 날아간 뒤 → 창」 시퀀스
   * (useFlyThenOpen). 없으면 flyTo 로 바로 이동한다.
   */
  flyThenOpen?: (req: SequenceRequest) => void;
  /** 급변 알림 클릭의 즉시 이동(모션 줄이기·라이트 모드, duration 0) — useGlobeCamera.flyTo */
  flyTo?: (
    lat: number,
    lng: number,
    altitude?: number,
    durationMs?: number,
    camera?: { pitch?: number; bearing?: number },
  ) => void;
  focusMarketId?: string | null;
  onFocusConsumed?: () => void;
  /** 첫 진입 자동 열기 허용 — 랜딩 막이 떠 있는 동안에는 false로 받아 대기한다 */
  autoOpen?: boolean;
  /**
   * chip: 상단 바의 가로 칩(기본). rail: 왼쪽 세로 독의 정사각 아이콘.
   * 독에 꽂으면 팝오버를 오른쪽으로 열어야 한다 — 아래쪽으로 열면 화면 밖으로 나간다.
   * headless: 단추 없이 숨은 자리에만 마운트한다 — 예측시장 보드의 「전체 창」같이
   * 바깥에서 `open`을 쥐고 열 때. 포털 창과 급변 카드·급변 감시는 그대로 돌아간다.
   */
  variant?: "chip" | "rail" | "headless";
  /** 급변 카드가 «왜 튀었나»로 붙일 최근 속보들 — 칩이 마켓과 걸린 글을 찾는다 */
  causeNews?: readonly BannerCauseItem[];
  /** 전체 창을 열어 두었는가 — 주면 부모가 쥐는 제어 모드(예측시장 보드의 「전체 창」) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 저사양(ultra-lite) 모드 — 시장 Flash 깜빡임을 정지 점으로 바꾼다 */
  ultraLite?: boolean;
  /**
   * 보조 창(왼쪽 독 옆 「오늘 시장이 움직인 사안」 작은 보드, MarketMoversCard)이 큰 창 옆에 함께 열려 있는가.
   * 2026-12-22 지시 "기존 작은 창은 큰 창의 보조창으로 킬 수 있게" — 큰 창 머리의 「보조 창」 단추가 여닫는다.
   */
  companionOpen?: boolean;
  /** 보조 창 여닫기 — 없으면 큰 창 머리에 「보조 창」 단추를 그리지 않는다(컴팩트 화면·폰) */
  onToggleCompanion?: () => void;
  /** 바깥 매크로 줄의 「전체 창」처럼 특정 칸·구분으로 바로 열라는 요청 */
  categoryRequest?: {
    category: MarketWindowCategory;
    macroSection?: MacroDeskSection;
    nonce: number;
  } | null;
  onCategoryRequestConsumed?: () => void;
  /** 모바일 컴팩트 — 예측시장 칸을 좁은 화면용으로 그린다(창 머리 탭을 촘촘히) */
  compact?: boolean;
}) {
  const en = lang === "en";
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = openProp ?? uncontrolledOpen;
  /**
   * 시장 관련 Flash가 뜨면 칩이 잠깐 깜빡인다(2026-12-22, 필성 지시 "시장관련된건 예측시장이 깜빡깜빡").
   * 예측시장 창을 열면(open) 지운다. 버튼이 없는 headless(독 화면)는 감시하지 않는다 —
   * 그 화면의 입구는 왼쪽 독 「예측시장」 칸이 맡는다(DashboardTopChrome).
   */
  const pmFlashPulse = usePredictionMarketFlashPulse({
    acknowledged: open,
    ultraLite,
    enabled: variant !== "headless",
  });
  const pmFlashClass =
    pmFlashPulse.mode === "none" ? "" : ` ${predictionMarketPulseClass(pmFlashPulse.mode)}`;
  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );
  /** 보고서 창으로 크게 본 마켓 — 팝오버를 닫아도 이 토큰은 계속 받는다 */
  const [focusTokenId, setFocusTokenId] = useState<string | null>(null);
  /** 급변 카드를 눌러 열 마켓 — 패널이 보고서 창을 열면 비운다 */
  const [alertMarketId, setAlertMarketId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  /** 첫 방문 투어 중에는 같은 상단 가운데 자리라 급변 카드 묶음을 잠시 내린다 — 카드는 남아 있다가 투어가 끝나면 다시 뜬다 */
  const firstVisitTourActive = useFirstVisitTourActive();
  /**
   * 큰 창에서 보고 있는 칸. 예측시장 보드의 「전체 창」(headless)으로 열면 호가창부터,
   * 상단 칩(예측 시장 확률을 보여 주는 단추)으로 열면 폴리마켓·칼시부터 연다.
   */
  const [category, setCategory] = useState<MarketWindowCategory>(
    variant === "headless" ? "orderbook" : "prediction",
  );
  /** 매크로 데스크 칸 안에서 보고 있는 구분 — M2 / 달러 유동성·COT / 기관 매크로 */
  const [macroSection, setMacroSection] = useState<MacroDeskSection>("m2");
  // 특정 마켓을 열라는 요청(검색·급변 카드)이 오면 그 마켓이 있는 칸으로 넘긴다
  useEffect(() => {
    if (focusMarketId != null || alertMarketId != null) setCategory("prediction");
  }, [focusMarketId, alertMarketId]);
  // 바깥(시장 보드의 매크로 줄)에서 칸을 지정해 열면 그 칸으로 맞춘다
  useEffect(() => {
    if (!categoryRequest) return;
    setCategory(categoryRequest.category);
    if (categoryRequest.macroSection) setMacroSection(categoryRequest.macroSection);
    onCategoryRequestConsumed?.();
  }, [categoryRequest, onCategoryRequestConsumed]);
  const feed = usePolymarketMarketsFeed({ active: open, focusTokenId, alertWatch: true });
  /**
   * 급변 카드의 «왜 튀었나» — 수신함 속보 중 이 마켓과 걸린 글을 찾는다.
   * 근거 API를 기다리지 않고 이미 손에 있는 목록에서 찾으므로, 카드가 뜰 때 바로 적힌다.
   */
  const causeFor = useCallback(
    (market: PolymarketMarket) => bestBannerCause(market, causeNews, Date.now()),
    [causeNews],
  );
  // Kalshi와 선물 시세는 팝오버를 열 때만 받는다 — 닫혀 있어도 굳이 부르지 않는다
  const kalshi = useKalshiFeed({ active: open });
  const futures = useFuturesQuotes(open);
  const { autoOpen: autoOpenOnSpike, soundOn, toggleAutoOpen, toggleSound, rule, changeRule } = usePolymarketSpikePrefs();
  const { alerts, dismiss, dismissAll, hold, release } = usePolymarketSpikeAlerts({
    markets: feed.markets,
    prices: feed.live.prices,
    // 랜딩 막이 떠 있는 동안에는 카드를 띄우지 않는다(autoOpen은 "첫 화면이 준비됐는가"를 뜻한다)
    enabled: autoOpen,
    autoOpen: autoOpenOnSpike,
    onAutoOpen: setAlertMarketId,
    rule,
    causeFor,
    sparkFor: feed.sparkFor,
  });

  // Escape면 접는다. 바깥을 누르는 것은 뒤의 막(scrim)이 받는다
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  /**
   * 급변 알림 클릭용 사전(화약고·세계 도시)을 미리 불러 둔다 — 메인 번들에는 넣지 않고
   * 클릭할 때 이미 손에 있게 한다(2026-12-23「알림창 누르면 연관 지역으로 FLY to」).
   */
  useEffect(() => {
    void preloadPolymarketAlertFocusDictionaries();
  }, []);

  /**
   * 급변 알림 카드 클릭 — 그 마켓 질문의 연관 지역(해역·국가·도시)을 결정론적으로 찾아
   * 지구본을 그 지역으로 비행·줌인(줌 4.5~6.5)하고 그 마켓 보고서 창을 연다.
   *  - 연관 지역을 못 찾으면 날아가지 않고 기존처럼 창만 연다
   *  - 모션 줄이기·라이트 모드(ultraLite)면 긴 애니메이션 없이 즉시 이동
   */
  const openSpikeAlert = useCallback(
    (market: PolymarketMarket) => {
      const plan = planPolymarketAlertOpen(market, {
        reducedMotion: prefersReducedMotion(),
        liteMode: ultraLite,
      });
      executePolymarketAlertOpen(plan, {
        open: () => setAlertMarketId(market.id),
        flyThenOpen,
        flyTo,
      });
    },
    [flyThenOpen, flyTo, ultraLite],
  );

  // 큰 창은 body로 포털을 열어야 한다. 칩이 왼쪽 독(transform 상자) 안에 있어 fixed가 화면 기준으로 안 잡힌다
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const headline = feed.headline;
  const toggle = useCallback(() => setOpen(!open), [setOpen, open]);
  /**
   * 세 칸 모두 터미널(IBM Carbon 먹색) 바탕이다(2026-12-27 필성 「예측시장 … 폴리마켓 창 … IBM 컨셉 맞추고」).
   * 예전엔 폴리마켓·칼시 칸만 종이 바탕이었다. 그 칸 안의 목록·띠는 `PM_TERMINAL_VARS`로 같은 먹색을 쓴다.
   * 보고서 창(마켓 한 줄을 누르면 뜨는 창)은 body로 포털이라 그대로 종이다.
   */
  const terminalChrome = true;

  const change = headline?.change24h ?? null;
  const changeText = change == null ? "" : formatChangePoints(change);

  return (
    <div className="relative" ref={wrapRef} data-polymarket-nav-chip data-polymarket-variant={variant}>
      {variant === "headless" ? null : (
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={en ? "Open prediction markets" : "예측 시장 열기"}
        data-pm-flash-pulse={pmFlashPulse.mode === "none" ? undefined : pmFlashPulse.mode}
        className={
          variant === "rail"
            ? `group relative flex h-11 w-12 flex-col items-center justify-center rounded-[2px] border transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-info ${
                open
                  ? "border-cv-info/60 bg-cv-termRaised text-cv-termText shadow-[inset_0_0_0_1px_rgb(var(--cv-info)/0.25)]"
                  : "border-transparent text-cv-termMuted hover:border-cv-termLine hover:bg-cv-termPanel hover:text-cv-termText"
              }${pmFlashClass}`
            : `relative flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border px-2.5 py-1 font-mono text-meta transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus${pmFlashClass}`
        }
        title={
          variant === "rail" && headline
            ? `${headline.question} · ${formatProbabilityPercent(headline.probability)}`
            : undefined
        }
        style={
          variant === "rail"
            ? undefined
            : open
              ? { borderColor: PM_INK, background: PM_PAPER, color: PM_INK }
              : {
                  borderColor: "rgba(245,239,228,0.78)",
                  background: "rgba(245,239,228,0.16)",
                  color: "#FBF6EA",
                  boxShadow: "0 0 0 1px rgba(245,239,228,0.16), 0 4px 14px rgba(4,12,28,0.4)",
                }
        }
      >
        {variant === "rail" ? (
          <>
            {/* 선택 표시 — 열려 있을 때 왼쪽 2px 막대(파랑 #38bdf8) */}
            {open ? <span aria-hidden className="absolute -left-1 top-2 h-7 w-[2px] rounded-none bg-cv-info" /> : null}
            {/* 살아 있는 값인지 한눈에 — 값이 도착하면 점이 켜진다 */}
            <span
              aria-hidden
              data-pm-live-dot
              className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${headline ? "bg-cv-ok motion-safe:animate-pulse" : "bg-cv-termMuted"}`}
            />
            <span aria-hidden className="flex h-6 w-6 items-center justify-center">
              {MarketIcon}
            </span>
            <span className="mt-0.5 text-center text-micro font-medium leading-[1.05]">
              {en ? "Markets" : "예측시장"}
            </span>
          </>
        ) : (
          <>
            <span
              aria-hidden
              data-pm-live-dot
              className={`inline-block h-1.5 w-1.5 rounded-full ${headline ? "motion-safe:animate-pulse" : ""}`}
              style={{ background: headline ? PM_OK : PM_RULE }}
            />
            <span className="font-semibold">{en ? "Polymarket" : "예측 시장"}</span>
            {headline ? (
              <span className="font-mono text-micro tabular-nums">{formatProbabilityPercent(headline.probability)}</span>
            ) : feed.listError ? (
              <span className="font-mono text-micro">—</span>
            ) : null}
            {changeText ? (
              <span
                className="font-mono text-micro tabular-nums"
                style={{ color: open ? (change != null && change < 0 ? PM_ALERT : PM_OK) : "rgba(247,241,230,0.9)" }}
              >
                {changeText}
              </span>
            ) : null}
          </>
        )}
      </button>
      )}

      {headline ? (
        <span className="sr-only">
          {en
            ? `Headline market: ${headline.question} at ${formatProbabilityPercent(headline.probability)}`
            : `대표 마켓: ${headline.question} ${formatProbabilityPercent(headline.probability)}`}
        </span>
      ) : null}

      {/*
        큰 창. 닫혀 있어도 마운트해 둔다 — 첫 진입 자동 열기와 목록 로딩이 여기서 걸린다.
        hidden 이면 화면·스크린리더에 남지 않고, 포털로 뜨는 보고서 창만 따로 뜬다.
        작은 팝오버(26rem)에는 매크로 신호·일정·목록이 눌려 들어가 읽을 수 없어 가운데 큰 창으로 바꿨다.
      */}
      {mounted
        ? createPortal(
            <div className={open ? "" : "hidden"} aria-hidden={open ? undefined : true} data-pm-popover-open={open ? "" : undefined}>
              <div
                className={`fixed inset-0 bg-black/55 ${zc("panelScrim")}`}
                onMouseDown={() => setOpen(false)}
                aria-hidden
              />
              <div
                role="dialog"
                aria-label={en ? "Order book, prediction markets and macro desks" : "호가창 · 예측 시장 · 매크로 데스크"}
                data-market-window
                data-market-window-category={category}
                data-pm-companion-open={companionOpen ? "1" : undefined}
                className={`fixed top-1/2 flex max-h-[88vh] -translate-y-1/2 flex-col overflow-hidden border shadow-2xl ${zc("panel")} ${
                  companionOpen
                    ? "left-[calc(4.5rem+22rem+0.75rem)] right-3 mx-auto max-w-[64rem]"
                    : "left-1/2 w-[min(64rem,94vw)] -translate-x-1/2"
                } ${
                  terminalChrome ? "border-cv-termLine bg-cv-termBg text-cv-termText" : ""
                }`}
                style={PM_TERMINAL_VARS as CSSProperties}
              >
                {/* 세 칸 머리 — 칸 이름 단추와 닫기. 칸마다 창 바탕(터미널/종이)을 따른다 */}
                <div
                  className={`flex shrink-0 items-stretch border-b ${
                    terminalChrome ? "border-cv-termLine bg-cv-termPanel" : ""
                  }`}
                  style={terminalChrome ? undefined : { borderColor: PM_RULE, background: PM_PAPER }}
                >
                  <div role="tablist" aria-label={en ? "Window section" : "창 구분"} className="flex min-w-0 flex-1 items-stretch overflow-x-auto">
                    {MARKET_WINDOW_CATEGORIES.map((item) => {
                      const on = category === item.id;
                      const dark = terminalChrome;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={on}
                          data-market-window-tab={item.id}
                          onClick={() => setCategory(item.id)}
                          className={`whitespace-nowrap border-b-2 px-2.5 py-2 font-mono text-meta font-semibold tracking-[0.04em] transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-2px] sm:px-4 ${
                            dark
                              ? on
                                ? "border-cv-amber text-cv-termText focus-visible:outline-cv-amber"
                                : "border-transparent text-cv-termMuted hover:text-cv-termText focus-visible:outline-cv-amber"
                              : "focus-visible:outline-current"
                          }`}
                          style={
                            dark
                              ? undefined
                              : on
                                ? { borderColor: PM_INK, color: PM_INK }
                                : { borderColor: "transparent", color: PM_MUTED }
                          }
                        >
                          {en ? item.labelEn : item.labelKo}
                        </button>
                      );
                    })}
                  </div>
                  {onToggleCompanion ? (
                    <button
                      type="button"
                      onClick={onToggleCompanion}
                      aria-pressed={companionOpen}
                      data-pm-companion-toggle
                      aria-label={
                        en
                          ? "Toggle the small prediction market board beside this window"
                          : "이 창 옆에 작은 예측시장 보드(오늘 시장이 움직인 사안) 함께 열기/닫기"
                      }
                      title={
                        en
                          ? "Small board beside this window — today's market movers"
                          : "보조 창 — 오늘 시장이 움직인 사안(작은 보드)"
                      }
                      className={`my-1.5 mr-1 shrink-0 border px-2 py-0.5 font-mono text-meta ${
                        terminalChrome
                          ? companionOpen
                            ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                            : "border-cv-termLine bg-cv-termBg text-cv-termText"
                          : ""
                      }`}
                      style={
                        terminalChrome
                          ? undefined
                          : companionOpen
                            ? { borderColor: PM_INK, color: PM_INK, background: "rgba(245,239,228,0.65)" }
                            : { borderColor: PM_RULE, color: PM_MUTED, background: PM_PAPER }
                      }
                    >
                      {en ? "Side board" : "보조 창"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label={en ? "Close" : "닫기"}
                    className={`my-1.5 mr-2 shrink-0 border px-2 py-0.5 font-mono text-meta ${
                      terminalChrome ? "border-cv-termLine bg-cv-termBg text-cv-termText" : ""
                    }`}
                    style={terminalChrome ? undefined : { borderColor: PM_RULE, color: PM_INK, background: PM_PAPER }}
                  >
                    ✕
                  </button>
                </div>
                {category === "orderbook" ? (
                  <div className="min-h-0 flex-1 overflow-y-auto" data-market-window-body="orderbook">
                    <MarketGridDesk lang={lang} active={open && category === "orderbook"} />
                  </div>
                ) : null}
                {category === "macro" ? (
                  <div className="min-h-0 flex-1 overflow-y-auto" data-market-window-body="macro">
                    <MacroDeskTerminal
                      lang={lang}
                      active={open && category === "macro"}
                      section={macroSection}
                      onSectionChange={setMacroSection}
                    />
                  </div>
                ) : null}
                {/* 예측시장 칸은 다른 칸을 보는 동안에도 마운트해 둔다 — 급변 카드·검색이 고른 마켓 보고서를 여기서 연다 */}
                <div
                  className={category === "prediction" ? "min-h-0 flex-1 overflow-y-auto" : "hidden"}
                  data-market-window-body="prediction"
                >
                  <PolymarketPanel
          lang={lang}
          compact={compact}
          feed={feed}
          onGoToLocation={onGoToLocation}
          focusMarketId={focusMarketId ?? alertMarketId}
          onFocusConsumed={() => {
            onFocusConsumed?.();
            setAlertMarketId(null);
          }}
          // 첫 진입에 마켓 보고서 창을 저절로 열지 않는다(2026-12-19).
          // 첫 방문마다 거래가 큰 마켓 하나의 보고서(큰 창)가 화면을 덮어 지구본이 보이지 않았고,
          // 근거·보유자·큰손·시계열 요청이 한꺼번에 나가 로딩을 무겁게 했다.
          // 마켓 보고서는 사용자가 칩을 누를 때만 연다.
          autoOpenHeadline={false}
          onLiveFocusChange={setFocusTokenId}
          autoOpenAlerts={autoOpenOnSpike}
          onToggleAutoOpenAlerts={toggleAutoOpen}
          spikeSoundOn={soundOn}
          onToggleSpikeSound={toggleSound}
          spikeRule={rule}
          onChangeSpikeRule={changeRule}
          kalshi={kalshi}
          futures={futures}
          active={open && category === "prediction"}
          news={causeNews}
        />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {/*
        급변 카드 — 가운데 위에 띄운다. 왼쪽 독·오른쪽 도크·아래 인텔 피드와 겹치지 않는 자리다.
        칩은 왼쪽 독 안(transform이 걸린 상자)에 있어서 fixed가 화면 기준으로 잡히지 않는다.
        그래서 body로 포털을 연다.
        큰 예측시장 창이 열려 있으면 띄우지 않는다 — 같은 층(panel)이라 창 가운데에 카드가
        쌓여 차트·목록·선행 신호를 가렸다(2026-12-22 점검).
      */}
      {typeof document !== "undefined" && !firstVisitTourActive && shouldShowSpikeCardStack({ dialogOpen: open, alertCount: alerts.length })
        ? createPortal(
            <div
              className={`pointer-events-none fixed inset-x-0 top-16 flex flex-col items-center gap-2 px-3 ${zc("panel")}`}
              data-polymarket-spike-stack
            >
              {alerts.map((alert) => (
                <PolymarketSpikeCardWithTrigger
                  key={alert.key}
                  lang={lang}
                  alert={alert}
                  autoOpen={autoOpenOnSpike}
                  onToggleAutoOpen={toggleAutoOpen}
                  onOpen={() => {
                    // 창을 열면 나머지 카드도 내린다 — 비행·줌인 뒤 그 마켓 보고서를 연다
                    dismissAll();
                    openSpikeAlert(alert.market);
                  }}
                  onClose={() => dismiss(alert.key)}
                  onHold={() => hold(alert.key)}
                  onRelease={() => release(alert.key)}
                />
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/**
 * 카드 한 장에 «왜 움직였나» 한 줄을 붙인다.
 *
 * 훅은 카드마다 따로 돌아야 해서(마켓이 다르다) 배열 안에서 부를 수 없고, 그래서 한 겹 씌운다.
 * 카드 자신은 조회를 모르는 채 글자만 받는다.
 */
function PolymarketSpikeCardWithTrigger(props: Omit<PolymarketSpikeCardProps, "trigger">) {
  const trigger = usePolymarketSpikeTrigger({
    market: props.alert.market,
    lang: props.lang,
    move: {
      at: props.alert.move.at,
      delta: props.alert.move.delta,
      from: props.alert.move.from,
      to: props.alert.move.to,
      windowMs: props.alert.move.windowMs,
    },
  });
  return <PolymarketSpikeCard {...props} trigger={trigger} />;
}
