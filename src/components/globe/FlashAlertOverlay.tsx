"use client";

import { useTr } from "@/hooks/useTr";
import { openExternalUrl } from "@/lib/externalLinkGuard";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useMobileFlashBlocked } from "@/hooks/useMobileFlashBlocked";
import { useLandingCurtainActive } from "@/lib/landingCurtainState";
import { useFirstVisitTourActive } from "@/lib/firstVisitTourState";
import { coordLabel } from "@/lib/dossier/build";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatMarketQuote } from "@/lib/flashBanner";
import { openMacroReport } from "@/lib/macroReportStore";
import { openFilingA4 } from "@/lib/filingA4Store";
import { openFilingsDock } from "@/lib/filingDockStore";
import { openConditionalRulesPanel } from "@/lib/conditionalRulesFocus";
import {
  buildBreakingMarketChipsForSymbols,
  pickBreakingMarketChips,
  sparklinePoints,
  validSparkline,
  type BreakingMarketChip,
} from "@/lib/breakingMarketLink";
import { buildAssetFlashInsight, buildFlashReasonLine } from "@/lib/flashBannerInsight";
import { capexContextFor } from "@/lib/capexContext";
import type { FacilityFocus } from "@/lib/facilityFocus";
import { CapexContextRow } from "@/components/CapexContextRow";
import { focusBreakingMarket } from "@/lib/breakingMarketFocus";
import { openAssetCard } from "@/lib/assetCardFocus";
import { assetHasOverlayChart } from "@/lib/assetFlashAlert";
import {
  PHYSICAL_ASSET_CAVEAT,
  PHYSICAL_SIGNAL_CAVEAT,
} from "@/lib/physicalAnomalyFlash";
import { BaselineChip } from "@/components/globe/BaselineChip";
import { BriefCardDownloadButton } from "@/components/globe/BriefCardDownloadButton";
import { briefCardInputFromConvergence } from "@/lib/briefCardCanvas";
import { loadStockTickers } from "@/lib/stockTickersClient";
import {
  formatTickerChangePercent,
  formatTickerPrice,
  tickerChangeTone,
  tickerDisplayName,
  type StockTickerItem,
} from "@/lib/stockTickers";
import { openCommodityOverlay } from "@/lib/commodityPolymarketOverlay";
import { usePaperFlyOnUnmount } from "@/hooks/usePaperFlyOnUnmount";
import { z, zc } from "@/lib/uiStack";
import {
  BREAKING_BANNER_MS,
  clearFlashEdge,
  dismissFlashBanner,
  FLASH_EDGE_SOFT,
  FLASH_EDGE_STRONG,
  FLASH_PULSE_MS,
  FLASH_SCAN_COLOR,
  flashTone,
  flashPulseDelays,
  flashTotalMs,
  getFlashAlertState,
  subscribeFlashAlert,
  type FlashAlert,
} from "@/lib/flashAlert";
import { LineIcon } from "@/components/ui/LineIcon";
import {
  ALLIANCE_GREYZONE_BADGE,
  ALLIANCE_GREYZONE_PHASE_LABEL,
  ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT,
  detectAllianceGreyzoneSignal,
  type AllianceGreyzoneSignal,
} from "@/lib/allianceGreyzoneSignals";
import {
  classifyTraderTriggerForAlert,
  traderTriggerCaveat,
  traderTriggerKindLabel,
  traderTriggerStateLabel,
  traderTriggerSymbols,
} from "@/lib/traderGeopoliticalTriggers";
import { TRADER_TRIGGER_TONE } from "@/components/globe/TraderTriggersStrip";
import { playFlashAlertSound } from "@/lib/flashAlertSound";
import {
  RETRO_COPY,
  formatRetroNewsSource,
  formatRetroSignalLine,
} from "@/lib/retroactiveFollowup";

/**
 * 화면 가장자리 번쩍 + 위쪽 가운데 속보 배너.
 *
 * 지구본을 보고 있든 오른쪽 도크를 읽고 있든, 새 소식이 들어오면 화면 테두리가 먼저 반응한다.
 * 지도가 아니라 화면에 걸린 층이라 어느 화면에서도 같은 자리에 선다. 본문에는 포털로 붙여,
 * 좌우 독의 transform에 휘둘려 fixed가 어긋나는 일을 막는다.
 *
 * 두 가지를 그린다.
 *  - 테두리: 종류마다 색이 다르고(급등 초록 · 급락 붉은색 · 속보 호박빛 · 실물시장 급변 보라 · 매크로 파랑 · 국책투자 금색)
 *    폴리마켓·실물시장은 세 번, 속보는 여섯 번 튄다.
 *    한 겹이 아니라 여러 겹을 시간차로 겹쳐 그려서 "팍, 팍, 팍" 하고 끊어지게 만든다.
 *  - 속보 배너: 제목·발행처·좌표를 10초 동안 들고 선다. 누르면 그 자리로 날아가고, 닫을 수 있다.
 *
 * 모션 줄이기(prefers-reduced-motion)면 번쩍이지 않는다. 같은 시간 동안 같은 색 테두리를
 * 정지 상태로 두르고, 배너는 그대로 선다(읽을 것을 빼앗지 않는다).
 *
 * 테두리와 배너는 따로 산다. 폴리마켓 번쩍임이 속보보다 세도, 이미 선 속보 배너는 제 시간을 채운다.
 */
/**
 * 속보 배너를 눌렀을 때 — 실물 시장 급변이면 겹침 차트를, 매크로 배너면 매크로 리포트를 연다.
 * 그 밖의 속보 배너는 좌표가 있으면 지구본을 그 자리로 옮기고(`onFlyTo`),
 * 배너가 가리킨 속보의 양피지 사건 파일(근거·교차검증)도 함께 연다(`onOpenBreakingDossier`).
 * 어느 쪽이든 배너는 내린다. 누른 결과를 한 곳에 모아 단위 테스트가 그대로 부를 수 있게 한다.
 */
export function activateFlashBanner(
  alert: FlashAlert,
  handlers: {
    onFlyTo?: (lat: number, lng: number) => void;
    /** 속보 배너를 눌렀을 때 그 속보의 양피지 사건 파일을 연다 */
    onOpenBreakingDossier?: (alert: FlashAlert) => void;
    /** 후속 교차확인의 선행 신호가 예측시장이면 그 마켓 창을 연다 */
    onOpenMarket?: (marketId: string) => void;
  } = {},
): void {
  // 후속 교차확인 — 선행 신호가 있던 자리(또는 시장)로 옮기고, 후속 속보의 사건 파일을 연다.
  // 두 기록은 배너 안에 이미 나란히 있으므로 누르는 즉시 교차확인으로 이어진다.
  if (alert.retroactive) {
    const signal = alert.retroactive.signal;
    const lat = signal.lat ?? alert.lat;
    const lng = signal.lng ?? alert.lng;
    if (lat != null && lng != null) handlers.onFlyTo?.(lat, lng);
    if (alert.retroactive.marketId) {
      handlers.onOpenMarket?.(alert.retroactive.marketId);
    } else if (alert.title.trim()) {
      handlers.onOpenBreakingDossier?.(alert);
    }
    dismissFlashBanner(alert.id);
    return;
  }
  // 교차 조건 경보 — 사용자가 세운 규칙이 맞선 순간이다. 누르면 그 규칙을 볼 수 있게 시장 보드의 조건 칸을 연다.
  if (alert.category === "rule") {
    openConditionalRulesPanel();
    dismissFlashBanner(alert.id);
    return;
  }
  // 1차 공시·FMS — 외부 링크로 바로 튕기지 않고 A4 원문 창을 먼저 띄운다.
  // A4 레코드가 없으면 원문 주소를 새 탭으로, 그것도 없으면 도크의 「공시·FMS」 칸을 연다.
  if (alert.category === "filing") {
    if (alert.officialRecord) {
      openFilingA4(alert.officialRecord);
    } else if (alert.url) {
      if (typeof window !== "undefined") openExternalUrl(alert.url);
    } else {
      openFilingsDock();
    }
    dismissFlashBanner(alert.id);
    return;
  }
  // 전선 수렴 경보 — 지구본을 그 화약고로 옮기고 배너만 내린다(사건 파일은 없다).
  if (alert.theaterConvergence) {
    if (alert.lat != null && alert.lng != null) handlers.onFlyTo?.(alert.lat, alert.lng);
    dismissFlashBanner(alert.id);
    return;
  }
  // 물리 신호 — 지구본을 그 자리로 옮기고, 구조적으로 연결된 참고 자산이 있으면
  // 시장 보드의 자산 상세 카드(차트·선행신호·시차 레이더)까지 바로 연다.
  if (alert.physicalAnomaly) {
    if (alert.lat != null && alert.lng != null) handlers.onFlyTo?.(alert.lat, alert.lng);
    const first = alert.physicalAnomaly.relatedAssets[0];
    if (first) openAssetCard(first);
    dismissFlashBanner(alert.id);
    return;
  }
  if (alert.marketSurge) {
    // 겹침 차트가 있는 원자재·금리 심볼은 기존 차트를, 나머지 개별 자산은 자산 상세 카드를 연다.
    if (assetHasOverlayChart(alert.marketSurge.symbol)) {
      openCommodityOverlay(alert.marketSurge.symbol);
    } else {
      openAssetCard(alert.marketSurge.symbol);
    }
    dismissFlashBanner(alert.id);
    return;
  }
  if (alert.macro) {
    openMacroReport(alert.macro.row);
    dismissFlashBanner(alert.id);
    return;
  }
  // 글로벌 증시 장 시작·장 마감 — 이동할 좌표도, 열 사건 파일도 없다. 배너만 내린다.
  if (alert.marketSession) {
    dismissFlashBanner(alert.id);
    return;
  }
  if (alert.lat != null && alert.lng != null) handlers.onFlyTo?.(alert.lat, alert.lng);
  // 속보 배너는 지도로 가는 것과 함께 그 속보의 양피지 사건 파일을 바로 연다.
  // 실물 시장 급변인데 값이 비어(정규화에서 버려져) 일반 속보처럼 남은 건은 열지 않는다.
  if (alert.kind !== "market_surge" && alert.title.trim()) {
    handlers.onOpenBreakingDossier?.(alert);
  }
  dismissFlashBanner(alert.id);
}

/**
 * 배너의 자산 칩을 눌렀을 때 — 지구본을 속보 자리로 옮기고, 속보 시점 시세 창을 연다.
 * 창은 `focusBreakingMarket`이 세운 상태를 `BreakingMarketPinWindow`가 읽어 그린다.
 * 시세가 없어 칩이 없으면 이 함수를 부를 일도 없다.
 */
export function activateBreakingAsset(
  alert: FlashAlert,
  symbol: string,
  handlers: { onFlyTo?: (lat: number, lng: number) => void } = {},
): void {
  if (!symbol.trim()) return;
  if (alert.lat != null && alert.lng != null) handlers.onFlyTo?.(alert.lat, alert.lng);
  focusBreakingMarket({ symbol, at: alert.at, title: alert.title });
  dismissFlashBanner(alert.id);
}

/**
 * Flash 경보 오버레이를 그릴지 — 순수 판단(2026-12-21).
 * 모바일(mobileBlocked)이면 테두리·배너가 서 있어도 절대 그리지 않는다.
 * 데스크톱에서는 예전 규칙 그대로다(마운트됨 · 랜딩 막 아님 · 로딩 보류 아님 · 테두리나 배너가 섬).
 */
export function shouldRenderFlashAlertOverlay(input: {
  mounted: boolean;
  mobileBlocked: boolean;
  landingCurtainActive: boolean;
  suspended: boolean;
  /**
   * 첫 방문 투어가 열려 있는 동안 — 투어 말풍선과 같은 상단 가운데 자리라 배너·테두리를 그리지 않는다.
   * (2026-12-30 실서버: 속보 배너가 투어 본문과 「다음」·「투어 스킵」을 가렸다)
   */
  firstVisitTourActive?: boolean;
  showEdge: boolean;
  showBanner: boolean;
}): boolean {
  if (!input.mounted) return false;
  if (input.mobileBlocked) return false;
  if (input.landingCurtainActive || input.suspended || input.firstVisitTourActive) return false;
  return input.showEdge || input.showBanner;
}

export function FlashAlertOverlay({
  lang,
  suspended = false,
  onFlyTo,
  onOpenBreakingDossier,
  onOpenMarket,
}: {
  lang: LabelLanguage;
  /** 로딩 중 — 배너·테두리·소리를 모두 내린다(2026-12-19 사용자 지시 "로딩중에 flash 속보 뜨지 않아야 함") */
  suspended?: boolean;
  /** 배너를 눌렀을 때 그 좌표로 — 없으면 배너는 닫기만 된다 */
  onFlyTo?: (lat: number, lng: number) => void;
  /** 속보 배너를 눌렀을 때 그 속보의 양피지 사건 파일을 연다 */
  onOpenBreakingDossier?: (alert: FlashAlert) => void;
  /** 후속 교차확인의 선행 신호가 예측시장이면 그 마켓을 연다 */
  onOpenMarket?: (marketId: string) => void;
}) {
  const en = lang === "en";
  const reducedMotion = useReducedMotion();
  const state = useSyncExternalStore(subscribeFlashAlert, getFlashAlertState, getFlashAlertState);
  const landingCurtainActive = useLandingCurtainActive();
  /** 첫 방문 투어가 열려 있는 동안 — 투어 말풍선을 덮지 않게 배너·테두리·소리를 함께 잠시 내린다 */
  const firstVisitTourActive = useFirstVisitTourActive();
  /**
   * 모바일(폰 · Compact 모바일 뷰포트 · 터치 · 모바일 UA · 네이티브 앱)에서는 Flash 경보를
   * 아예 그리지 않는다(2026-12-21 「1067에 flash 경보 빼주고」). 데스크톱은 그대로다.
   */
  const mobileFlashBlocked = useMobileFlashBlocked();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // 모바일로 바뀌는 순간 이미 서 있던 배너·테두리도 치운다 — 넓히다 다시 돌아와도 묵은 경보가 남지 않게
  useEffect(() => {
    if (!mobileFlashBlocked) return;
    dismissFlashBanner();
    clearFlashEdge();
  }, [mobileFlashBlocked, state.banner, state.edge]);

  /**
   * Flash 소리 — 새 Flash가 설 때마다 종류별로 한 번 울린다.
   * 폴리마켓 급변은 이미 소리가 있었지만 속보·매크로·전력/BGP·공시·국책 투자처럼
   * pushFlashAlert만 부르던 감시자들은 조용했다(2026-12-19 "flash 알람 뜰 때 소리가
   * 하나도 안 들려"). 여기 한 자리에서 모든 Flash에 소리를 붙인다.
   * 같은 id가 테두리와 배너에 같이 올 수 있어 id로 한 번만 울린다.
   */
  const soundedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (suspended || mobileFlashBlocked) return;
    const alerts = [state.edge, state.banner].filter((a): a is FlashAlert => a != null);
    for (const alert of alerts) {
      if (soundedRef.current.has(alert.id)) continue;
      soundedRef.current.add(alert.id);
      if (soundedRef.current.size > 40) {
        const first = soundedRef.current.values().next().value;
        if (first != null) soundedRef.current.delete(first);
      }
      // 첫 방문 투어 중에는 배너를 숨기므로 소리도 내지 않는다 — id는 소비해 투어가 끝난 뒤 몰아 울리지 않는다.
      // (첫 진입 30초 사운드 유예 `entrySoundGrace`는 그대로 그 모듈이 맡는다 — 여기서는 손대지 않는다)
      if (firstVisitTourActive) continue;
      playFlashAlertSound(alert);
    }
  }, [state.edge, state.banner, suspended, mobileFlashBlocked, firstVisitTourActive]);

  // ── 테두리 ────────────────────────────────────────────────────────
  const { edge, edgeSeq } = state;
  /** 지금 그리는 테두리의 seq — 펄스가 다 돈 뒤 스스로 지운다 */
  const [edgeOn, setEdgeOn] = useState(0);
  useEffect(() => {
    if (!edge || mobileFlashBlocked) return undefined;
    setEdgeOn(edgeSeq);
    const total = flashTotalMs(edge.kind);
    const timer = window.setTimeout(() => {
      setEdgeOn((cur) => (cur === edgeSeq ? 0 : cur));
      clearFlashEdge(edge.id);
    }, total + 60);
    return () => window.clearTimeout(timer);
  }, [edge, edgeSeq, mobileFlashBlocked]);
  const showEdge = edge != null && edgeOn === edgeSeq;
  const edgeTone = edge ? flashTone(edge) : "breaking";

  // ── 배너 ──────────────────────────────────────────────────────────
  const { banner, bannerSeq } = state;
  const [bannerOn, setBannerOn] = useState(0);
  useEffect(() => {
    if (!banner || mobileFlashBlocked) return undefined;
    setBannerOn(bannerSeq);
    const timer = window.setTimeout(() => {
      setBannerOn((cur) => (cur === bannerSeq ? 0 : cur));
      dismissFlashBanner(banner.id);
    }, BREAKING_BANNER_MS);
    return () => window.clearTimeout(timer);
  }, [banner, bannerSeq, mobileFlashBlocked]);
  const showBanner = banner != null && bannerOn === bannerSeq;
  /** 속보 배너의 영향 자산 칩이 읽을 시세 — 배너가 설 때만 한 번 받는다(캐시된 응답을 나눠 쓴다) */
  const [tickers, setTickers] = useState<StockTickerItem[] | null>(null);
  useEffect(() => {
    if (!banner || banner.macro || banner.category === "filing" || banner.retroactive || banner.theaterConvergence) return undefined;
    let cancelled = false;
    loadStockTickers()
      .then((snapshot) => {
        if (!cancelled) setTickers(snapshot.tickers);
      })
      .catch(() => {
        // 시세를 못 받으면 칩을 만들지 않는다 — 빈 값을 지어내지 않는다
      });
    return () => {
      cancelled = true;
    };
  }, [banner]);

  const openBanner = useCallback(
    (alert: FlashAlert) =>
      activateFlashBanner(alert, { onFlyTo, onOpenBreakingDossier, onOpenMarket }),
    [onFlyTo, onOpenBreakingDossier, onOpenMarket],
  );
  /**
   * 배너의 자산 칩 — 데이터가 없으면 빈 배열이다.
   * 물리 신호는 assetSignalLink로 고른 «참고 노출 자산» 심볼만 직접 칩으로 세운다(억지로 글에서 찾지 않는다).
   */
  const bannerChips = useMemo(() => {
    if (!banner) return [];
    if (banner.physicalAnomaly) {
      return buildBreakingMarketChipsForSymbols(banner.physicalAnomaly.relatedAssets, tickers ?? [], 4);
    }
    if (banner.macro || banner.marketSurge || banner.category === "filing" || banner.retroactive || banner.marketSession || banner.theaterConvergence) return [];
    const text = [banner.title, banner.text].filter(Boolean).join("\n");
    // 금색 국책투자 배너 — 동일 산업군 참고 상장사 칩에 시세를 붙인다(투자 권유 아님)
    if (flashTone(banner) === "gold") {
      const capex = capexContextFor(banner.title, banner.text);
      if (capex) return buildBreakingMarketChipsForSymbols(capex.tickers, tickers ?? [], 5);
    }
    return pickBreakingMarketChips(text, tickers ?? []);
  }, [banner, tickers]);
  /**
   * 배너 미니 스파크라인 — 알림에 실린 점을 먼저 쓰고, 없으면 같은 응답의 시세에서 찾는다.
   * 급변 배너는 `marketSurge.symbol`의 시세에서, 나머지는 칩이 고른 자산에서 가져온다.
   * 점이 2개 미만이면 null이라 그래프를 그리지 않는다.
   */
  const bannerSparkline = useMemo(() => {
    if (!banner) return null;
    const direct = validSparkline(banner.sparkline);
    if (direct) return direct;
    if (banner.marketSurge && tickers) {
      const ticker = tickers.find((item) => item.symbol === banner.marketSurge!.symbol);
      return validSparkline(ticker?.sparkline);
    }
    return null;
  }, [banner, tickers]);

  if (typeof document === "undefined") return null;
  // 모바일에서는 어떤 상태여도 Flash 경보를 그리지 않는다
  if (
    !shouldRenderFlashAlertOverlay({
      mounted,
      mobileBlocked: mobileFlashBlocked,
      landingCurtainActive,
      suspended,
      firstVisitTourActive,
      showEdge,
      showBanner,
    })
  ) {
    return null;
  }

  return createPortal(
    <>
      {/*
        테두리는 지도·독·창 위에, 그러나 게이트(800)·양피지(900) 아래에 둔다.
        사건 파일을 읽는 사람의 종이 위로 붉은 빛이 번지면 읽던 줄을 놓친다.
      */}
      <div
        className={`pointer-events-none fixed inset-0 ${zc("immersive")}`}
        data-flash-alert={showEdge ? edge?.kind : undefined}
      >
        {showEdge && edge ? (
          reducedMotion ? (
            <span
              aria-hidden
              className="cv-flash-edge-hold absolute inset-0"
              style={
                {
                  "--flash-strong": FLASH_EDGE_STRONG[edgeTone],
                  "--flash-soft": FLASH_EDGE_SOFT[edgeTone],
                } as CSSProperties
              }
            />
          ) : (
            <span aria-hidden className="absolute inset-0">
              {/* 스캐늘인 — 테두리가 튀는 동안 화면을 한 번 훑는다. 테두리만으로는 지도가 밝은 화면에서 묻힌다 */}
              <span
                className="cv-flash-scan absolute inset-0"
                style={
                  {
                    "--flash-strong": FLASH_EDGE_STRONG[edgeTone],
                    "--flash-soft": FLASH_EDGE_SOFT[edgeTone],
                    "--flash-scan": FLASH_SCAN_COLOR[edgeTone],
                    "--flash-pulse-ms": `${flashTotalMs(edge.kind)}ms`,
                  } as CSSProperties
                }
              />
              {flashPulseDelays(edge.kind).map((delay) => (
                <span
                  key={`${edge.id}:${delay}`}
                  className="cv-flash-edge absolute inset-0"
                  style={
                    {
                      "--flash-strong": FLASH_EDGE_STRONG[edgeTone],
                      "--flash-soft": FLASH_EDGE_SOFT[edgeTone],
                      "--flash-pulse-ms": `${FLASH_PULSE_MS[edge.kind]}ms`,
                      animationDelay: `${delay}ms`,
                    } as CSSProperties
                  }
                />
              ))}
            </span>
          )
        ) : null}
      </div>

      {/*
        배너는 가장 위 층(toast)에 둔다 — 사건 파일을 읽고 있든 창을 열어 두었든
        «지금 새 소식이 왔다»는 것은 화면 어디에 있든 보여야 한다. 닫기 버튼이 있어 10초를
        기다리지 않고 바로 치울 수 있다.
      */}
      {showBanner && banner ? (
        <div
          className={`pointer-events-none fixed inset-x-0 top-14 flex justify-center px-3 sm:top-16 ${zc("toast")}`}
          data-flash-banner={banner.kind}
        >
          <BreakingFlashBanner
            lang={en ? "en" : "ko"}
            alert={banner}
            chips={bannerChips}
            sparkline={bannerSparkline}
            onOpen={() => openBanner(banner)}
            onAssetOpen={(symbol) => {
              if (banner.physicalAnomaly) {
                if (banner.lat != null && banner.lng != null) onFlyTo?.(banner.lat, banner.lng);
                openAssetCard(symbol);
                dismissFlashBanner(banner.id);
                return;
              }
              activateBreakingAsset(banner, symbol, { onFlyTo });
            }}
            onDismiss={() => dismissFlashBanner(banner.id)}
            onCapexFocus={(focus) => {
              if (Number.isFinite(focus.lat) && Number.isFinite(focus.lng)) onFlyTo?.(focus.lat, focus.lng);
              dismissFlashBanner(banner.id);
            }}
          />
        </div>
      ) : null}
    </>,
    document.body,
  );
}

/**
 * 위쪽 가운데 «속보» 배너 — 한 줄 제목, 발행처, 좌표.
 *
 * 누르면 그 자리로 날아간다(지구본을 보던 사람의 시선을 좌표까지 옮기는 일).
 * 좌표가 없으면 누를 것이 없으므로 본문을 버튼이 아니라 글자로 둔다.
 *
 * 10초가 지나거나 닫으면 종이처럼 접혀 속보 수신함으로 날아간다(모션 줄이기면 그냥 내려간다).
 */
export function BreakingFlashBanner({
  lang,
  alert,
  chips = [],
  sparkline = null,
  onOpen,
  onAssetOpen,
  onCapexFocus,
  onDismiss,
}: {
  lang: LabelLanguage;
  alert: FlashAlert;
  /** 속보와 걸린 실제 시세 칩 — 없으면 자산 줄을 그리지 않는다 */
  chips?: readonly BreakingMarketChip[];
  /** 오버레이가 찾아 둔 스파크라인 점 — 없으면 알림·칩에 실린 점을 쓴다 */
  sparkline?: readonly number[] | null;
  onOpen: () => void;
  /** 자산 칩을 눌렀을 때 — 그 심볼의 속보 시점 시세 창을 연다 */
  onAssetOpen?: (symbol: string) => void;
  /** 국책투자 금색 배너의 「대표 거점 이동」 — 지구본을 실존 거점으로 옮긴다 */
  onCapexFocus?: (focus: FacilityFocus) => void;
  onDismiss: () => void;
}) {
  const en = lang === "en";
  const retro = alert.retroactive ?? null;
  const tr = useTr(
    [alert.title, alert.market?.question, retro?.signal.titleKo, retro?.signal.titleEn, retro?.news.title].filter(
      (text): text is string => Boolean(text),
    ),
    lang,
  );
  /** 후속 교차확인 배너의 경과 시간——"2시간 전 · 아무아이 정유 고열점 36.7MW" */
  const retroNow = Date.now();
  // 내려갈 때 속보 수신함으로 날아간다. 수신함이 열려 있으면 단추가 없으니 열린 창으로 간다
  const paperRef = useRef<HTMLDivElement>(null);
  usePaperFlyOnUnmount(
    paperRef,
    { targets: ["[data-desk-inbox-toggle]", "[data-live-flash-desk]"], zIndex: z("toast") },
  );
  const hasCoords = alert.lat != null && alert.lng != null;
  const macro = alert.macro ?? null;
  /** 실물 시장 급변 — 보라색 테두리·배지, 누르면 원자재×폴리마켓 겹침 차트(또는 자산 상세 카드) */
  const surge = alert.marketSurge ?? null;
  /** 물리 신호 — 연한 주황(orange-300) 배너, 문구는 «원인 미확인 · 물리 신호 급증» */
  const physical = alert.physicalAnomaly ?? null;
  /** 전선 수렴 경보 — 3개 이상 독립 축 동시 활성. 관측 사실과 축 이름만 적는다 */
  const convergence = alert.theaterConvergence ?? null;
  /** 글로벌 증시 장 시작·장 마감 — 황금색(gold) 테두리·배지·글로우, 누를 것이 없다 */
  const session = alert.marketSession ?? null;
  const surgeHasOverlay = surge ? assetHasOverlayChart(surge.symbol) : false;
  const assetInsight = surge ? buildAssetFlashInsight(surge, en ? "en" : "ko") : null;
  /** 보통 속보는 좌표가 없어도 누르면 양피지 사건 파일이 열린다 */
  const ruleAlert = alert.category === "rule";
  const opensDossier = !surge && !macro && !physical && !convergence && !session && alert.kind !== "market_surge" && !ruleAlert; 
  /** 국책·전략 인프라 투자 — 금색 테두리·배지·금색 글씨, 누르면 그 자리로 */
  const gold = !surge && !macro && !session && flashTone(alert) === "gold";
  /** 금색 국책투자 배너의 동일 산업군 참고 상장사·대표 거점 */
  const capex = gold ? capexContextFor(alert.title, alert.text) : null;
  /** 긴급공시·무기수출 — 시안(cyan) 테두리·배지. 누르면 A4 원문 창(또는 원문·도크) */
  const filing = alert.category === "filing";
  /** 회색지대 드론·영공 침범 / 동맹 조약·NATO 4·5조·공식 완화 — 전용 배지와 강조 칩 */
  const allianceGrey: AllianceGreyzoneSignal | null =
    !retro && !surge && !macro && !physical && !convergence && !filing && alert.kind === "breaking" && alert.category !== "rule"
      ? detectAllianceGreyzoneSignal({
          title: alert.title,
          titleKo: alert.title,
          summary: alert.text ?? null,
          link: alert.url ?? null,
          source: alert.source ?? null,
          publisher: alert.source ?? null,
          category: alert.category,
        })
      : null;
  const allianceGreyPhaseLabel = allianceGrey
    ? en
      ? ALLIANCE_GREYZONE_PHASE_LABEL[allianceGrey.phase].en
      : ALLIANCE_GREYZONE_PHASE_LABEL[allianceGrey.phase].ko
    : "";
  const allianceGreyBorder = allianceGrey
    ? allianceGrey.kind === "alliance_treaty_trigger"
      ? allianceGrey.phase === "deescalation"
        ? "rgba(52,211,153,0.65)"
        : "#ef4444"
      : "#22d3ee"
    : "#ef4444";
  const allianceGreyInk = allianceGrey
    ? allianceGrey.kind === "alliance_treaty_trigger"
      ? allianceGrey.phase === "deescalation"
        ? "#34d399"
        : "#ef4444"
      : "#22d3ee"
    : "#ef4444";
  const allianceGreyBg = allianceGrey
    ? allianceGrey.kind === "alliance_treaty_trigger"
      ? allianceGrey.phase === "deescalation"
        ? "rgba(52,211,153,0.12)"
        : "rgba(239,68,68,0.12)"
      : "rgba(34,211,238,0.12)"
    : "rgba(239,68,68,0.12)";
  const clickable = hasCoords || macro != null || surge != null || physical != null || convergence != null || opensDossier || filing || ruleAlert;
  const coords = hasCoords ? coordLabel(alert.lat as number, alert.lng as number) : null;
  /** «왜 맨 위로 튀었나» — 해협·자산·예측시장 신호가 걸리면 맥락 한 줄, 없으면 분류 · 발행처 */
  const reason = buildFlashReasonLine(alert, { lang: en ? "en" : "ko", chips });
  const reasonLine = reason.line;
  /**
   * 트레이더 선행 트리거 배지 — 선사 운항 중단·공급 불가항력·대사관 철수·금융제재 실사실이 제목에 걸릴 때만.
   * 추측·논평·부인은 판별기가 먼저 거른다. 참고 심볼은 투자 권유 아님 문구와 함께만 붙인다.
   */
  const traderTrigger =
    alert.kind === "breaking" && !surge && !macro && !physical && !convergence && !retro && alert.category !== "rule"
      ? classifyTraderTriggerForAlert({ title: alert.title, text: alert.text })
      : null;
  /** 매크로 배너 한 줄 — 임박(D-0·D-1)인지, 연결된 시장의 급변인지 */
  const macroLine = macro
    ? macro.trigger === "result"
      ? [macro.result?.detail, macro.result?.source].filter(Boolean).join(" · ")
      : macro.trigger === "imminent"
      ? en
        ? `D-${macro.row.event.daysUntil} · official calendar`
        : `D-${macro.row.event.daysUntil} · 공식 일정`
      : en
        ? "Linked macro market moved sharply"
        : "연결된 매크로 시장이 크게 움직였습니다"
    : null;
  const openLabel = filing
    ? alert.officialRecord
      ? en
        ? "Open A4 record →"
        : "A4 원문 보기 →"
      : alert.url
        ? en
          ? "Open original →"
          : "원문 열기 →"
        : en
          ? "Open filings · arms sales →"
          : "긴급공시·무기수출 열기 →"
    : ruleAlert
      ? en
        ? "Open my rules →"
        : "내 조건 경보 열기 →"
      : convergence
    ? en
      ? "Show on globe →"
      : "지구본에서 보기 →"
      : physical
    ? physical.relatedAssets.length > 0
      ? en
        ? "Open asset card →"
        : "자산 카드 열기 →"
      : en
        ? "Show on globe →"
        : "지구본에서 보기 →"
      : surge
    ? surgeHasOverlay
      ? en
        ? "Open overlap chart →"
        : "겹침 차트 열기 →"
      : en
        ? "Open asset card →"
        : "자산 카드 열기 →"
    : macro
      ? en
        ? "Open macro report →"
        : "매크로 리포트 열기 →"
      : en
        ? "Open case file →"
        : "사건 파일 열기 →";
  const openTitle = filing
    ? en
      ? "Open the primary record on A4"
      : "A4 원문 창으로 열기"
    : ruleAlert
      ? en
        ? "Open the cross-condition alerts panel"
        : "교차 조건 경보 칸 열기"
      : convergence
    ? en
      ? "Show the zone on the globe"
      : "지구본에서 이 권역 보기"
      : physical
    ? physical.relatedAssets.length > 0
      ? en
        ? "Open the related asset card and lead-lag radar"
        : "연관 자산 카드·시차 레이더 열기"
      : en
        ? "Show the location on the globe"
        : "지구본에서 위치 보기"
      : surge
    ? surgeHasOverlay
      ? en
        ? "Open commodity × Polymarket overlap chart"
        : "원자재·폴리마켓 겹침 차트 열기"
      : en
        ? "Open the asset card and lead-lag radar"
        : "자산 카드·시차 레이더 열기"
    : macro
      ? en
        ? "Open the macro report"
        : "매크로 리포트 열기"
      : en
        ? "Open the case file"
        : "양피지 사건 파일 열기";
  /** 실물 시장 급변은 등락률 숫자만 초록/빨강 — 테두리·배지는 보라색 */
  const surgeTone = surge ? tickerChangeTone(surge.changePercent) : "flat";
  /**
   * 배너 안 미니 등락 그래프 — 알림에 실린 점, 오버레이가 찾은 점, 속보에 붙은 첫 자산 칩 순서.
   * 점이 2개 미만이면 null이고 그래프 자리를 아예 두지 않는다.
   */
  const sparkData =
    validSparkline(sparkline) ??
    validSparkline(alert.sparkline) ??
    (surge ? null : validSparkline(chips[0]?.sparkline));
  const sparkTone: FlashSparkTone = surge
    ? surgeTone
    : alert.kind === "surge"
      ? "up"
      : alert.kind === "drop"
        ? "down"
        : chips[0]?.tone ?? sparklineTone(sparkData);
  const spark = sparkData ? { data: sparkData, tone: sparkTone } : null;
  const surgeToneText = {
    up: "text-cv-up",
    down: "text-cv-down",
    flat: "text-cv-termMuted",
  } as const;
  /**
   * 시장 반응 줄 — 이 속보와 걸린 예측 마켓이 있을 때만 선다.
   * 질문은 번역해 보여 준다(영문 질문이 한국어 배너에 그대로 박히지 않게). 숫자는 받은 값 그대로다.
   */
  const market = alert.market;
  const marketLine = market ? formatMarketQuote({ ...market, question: tr(market.question) }) : null;

  /**
   * 후속 교차확인 배너 — ① 선행 신호(언제·무엇)와 ② 방금 뜬 후속 속보(제목·출처·시각·원문)를
   * 나란히 놓고, 둘 사이의 관계는 «연관 가능성(미확인)»으로만 적는다.
   * 누르면 선행 신호 자리(또는 시장)로 가고, 원문 링크는 새 탭에서 연다.
   */
  const retroBody = retro ? (
    <span className="mt-0.5 block" data-flash-retro data-flash-retro-relation={retro.relation}>
      <span className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-stretch">
        <span
          className="block min-w-0 rounded-[2px] border border-cv-termLine bg-cv-layer2/55 px-1.5 py-1"
          data-flash-retro-signal
        >
          <span className="block font-mono text-micro font-extrabold uppercase tracking-[0.08em] text-teal-300">
            {RETRO_COPY.signalLabel[en ? "en" : "ko"]} · {en ? retro.kindLabelEn : retro.kindLabelKo}
          </span>
          <span className="mt-0.5 block font-sans text-caption font-bold leading-snug text-cv-text">
            {formatRetroSignalLine(
              {
                signaledAt: retro.signal.at,
                titleKo: tr(retro.signal.titleKo),
                titleEn: retro.signal.titleEn,
              },
              retroNow,
              en,
            )}
          </span>
        </span>
        <span aria-hidden className="hidden items-center justify-center font-mono text-meta text-teal-300/80 sm:flex">
          →
        </span>
        <span
          className="block min-w-0 rounded-[2px] border border-teal-400/40 bg-cv-layer2/55 px-1.5 py-1"
          data-flash-retro-news
          data-flash-retro-verified={retro.news.verified === true ? "true" : "false"}
        >
          <span className="block font-mono text-micro font-extrabold uppercase tracking-[0.08em] text-teal-300">
            {RETRO_COPY.newsLabel[en ? "en" : "ko"]}
          </span>
          <span className="mt-0.5 line-clamp-2 block font-sans text-caption font-bold leading-snug text-cv-text" data-flash-retro-news-title>
            {tr(retro.news.title)}
          </span>
          <span className="mt-0.5 block font-mono text-micro text-cv-termMuted" data-flash-retro-news-source>
            {formatRetroNewsSource(retro.news, retroNow, en)}
          </span>
        </span>
      </span>
      <span
        className="mt-1 block font-sans text-micro font-bold leading-snug text-teal-200"
        data-flash-retro-relation-line
      >
        {RETRO_COPY.relation[retro.relation][en ? "en" : "ko"]}
      </span>
      {(en ? retro.insightEn : retro.insightKo) ? (
        <span
          className="mt-0.5 block font-sans text-caption leading-snug text-cv-text2"
          data-flash-retro-insight
        >
          {en ? retro.insightEn : retro.insightKo}
        </span>
      ) : null}
      <span
        className="mt-0.5 block font-sans text-micro leading-snug text-cv-termMuted"
        data-flash-retro-caveat
      >
        {RETRO_COPY.caveat[en ? "en" : "ko"]}
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="font-mono text-micro font-bold leading-none text-cv-amberText underline-offset-2 hover:underline"
          data-breaking-flash-open
        >
          {RETRO_COPY.openCrossCheck[en ? "en" : "ko"]} →
        </button>
        {retro.news.url ? (
          <a
            href={retro.news.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-micro font-bold leading-none text-cv-amberText underline-offset-2 hover:underline"
            data-flash-retro-source-link
          >
            {RETRO_COPY.openOriginal[en ? "en" : "ko"]} ↗
          </a>
        ) : null}
      </span>
    </span>
  ) : null;

  const physicalBody = physical ? (
    <>
      <span className="mt-0.5 flex items-start gap-2">
        <span
          className="min-w-0 flex-1 block font-sans text-body font-bold leading-[1.3] text-[#fed7aa]"
          data-flash-physical-caveat
        >
          {en ? PHYSICAL_SIGNAL_CAVEAT.en : PHYSICAL_SIGNAL_CAVEAT.ko}
        </span>
      </span>
      <span className="mt-1 flex items-start gap-1" data-flash-physical-fact>
        <span
          aria-hidden
          className="mt-[1px] shrink-0 bg-[#fdba74]/20 px-1 font-mono text-micro font-extrabold leading-[1.35] text-[#fdba74]"
        >
          {en ? physical.sensorEn : physical.sensorKo}
        </span>
        <span className="min-w-0 flex-1 font-sans text-micro font-medium leading-snug text-cv-text2">
          {en ? physical.factEn : physical.factKo}
        </span>
      </span>
      {physical.baseline ? (
        <span className="mt-1 block" data-flash-physical-baseline>
          <BaselineChip baseline={physical.baseline} lang={en ? "en" : "ko"} variant="orange" />
        </span>
      ) : null}
      {coords ? (
        <span className="mt-1 block font-mono text-micro leading-none text-cv-text3">
          <span aria-hidden>⌖ </span>
          {coords}
        </span>
      ) : null}
    </>
  ) : null;

  /**
   * 글로벌 증시 장 시작·장 마감 — 황금 배지와 두 줄(제목·거래소). 누를 것이 없다.
   * 숫자나 전망을 지어내지 않고, 정해진 시각과 거래소 이름만 적는다.
   */
  const sessionBody = session ? (
    <span data-flash-market-session-body={session.event}>
      <span className="mt-0.5 flex items-start gap-2">
        <span
          className="min-w-0 flex-1 block font-sans text-body font-bold leading-[1.3] text-[#fef3c7]"
          data-flash-market-session-headline
        >
          {en ? session.headlineEn : session.headlineKo}
        </span>
      </span>
      <span className="mt-1 flex items-start gap-1">
        <span
          aria-hidden
          className="mt-[1px] shrink-0 bg-yellow-400/15 px-1 font-mono text-micro font-extrabold leading-[1.35] text-yellow-300"
        >
          {session.event === "market-open" ? (en ? "OPEN" : "개장") : en ? "CLOSE" : "마감"}
        </span>
        <span
          className="min-w-0 flex-1 font-sans text-micro font-medium leading-snug text-cv-text2"
          data-flash-market-session-detail
        >
          {en ? session.detailEn : session.detailKo}
        </span>
      </span>
      <span className="mt-1 block font-mono text-micro leading-none text-cv-text3">
        {en ? "Local exchange time" : "거래소 현지 시각"} · {session.localTime}
      </span>
    </span>
  ) : null;

  const convergenceBody = convergence ? (
    <span className="mt-0.5 block" data-flash-convergence data-flash-convergence-tier={convergence.tier}>
      <span className="block font-sans text-body font-bold leading-[1.3] text-cv-text" data-flash-convergence-title>
        {en ? convergence.titleEn : convergence.titleKo}
      </span>
      <span className="mt-1 flex flex-wrap items-center gap-1" data-flash-convergence-axes>
        {(en ? convergence.axisLabelsEn : convergence.axisLabelsKo).map((label, i) => (
          <span
            key={`${label}:${i}`}
            className="rounded-[2px] border border-cv-termLine bg-cv-layer2 px-1 font-mono text-micro font-bold leading-[1.5] text-cv-amberText"
            data-flash-convergence-axis
          >
            {label}
          </span>
        ))}
        <span className="ml-1 font-mono text-micro text-cv-termMuted">
          {en ? `${convergence.axisCount} independent axes` : `독립 축 ${convergence.axisCount}개`}
        </span>
      </span>
      {convergence.factKo || convergence.factEn ? (
        <span className="mt-1 block font-sans text-micro leading-snug text-cv-text2" data-flash-convergence-fact>
          {en ? convergence.factEn : convergence.factKo}
        </span>
      ) : null}
      <span className="mt-1 block font-mono text-micro leading-snug text-cv-termMuted" data-flash-convergence-caveat>
        {en ? "Observed facts and axis names only" : "관측 사실과 축 이름만 표시"}
      </span>
    </span>
  ) : null;

  const body = convergence ? (
    convergenceBody
  ) : physical ? (
    physicalBody
  ) : session ? (
    sessionBody
  ) : surge ? (
    <>
      <span className="mt-0.5 flex items-center gap-2">
        <span
          className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-sans text-body font-bold leading-[1.3] text-cv-text"
          data-flash-surge-main
        >
          <span>{tickerDisplayName(surge.symbol, en ? "en" : "ko")}</span>
          <span className="font-mono text-micro font-bold text-violet-300" dir="ltr">
            {surge.symbol}
          </span>
          {surge.price != null ? (
            <span className="font-mono text-meta font-medium tabular-nums text-cv-text2">
              {formatTickerPrice(surge.price)}
            </span>
          ) : null}
          <span
            className={`font-mono text-body font-extrabold tabular-nums ${surgeToneText[surgeTone]}`}
            data-flash-surge-change
          >
            {formatTickerChangePercent(surge.changePercent)}
          </span>
        </span>
        {spark ? <FlashBannerSpark data={spark.data} tone={spark.tone} width={96} height={28} /> : null}
      </span>
      {assetInsight ? (
        <span className="mt-1 flex items-start gap-1" data-flash-asset-insight>
          <span
            aria-hidden
            className="mt-[1px] shrink-0 bg-cv-layer2 px-1 font-mono text-micro font-extrabold leading-[1.35] text-cv-text2"
          >
            {en ? "WHY" : "왜"}
          </span>
          <span className="min-w-0 flex-1 font-sans text-micro font-bold leading-snug text-cv-text2">
            {assetInsight}
          </span>
        </span>
      ) : null}
      {marketLine ? (
        <span className="mt-1 flex items-start gap-1" data-breaking-flash-market>
          <span
            aria-hidden
            className="mt-[1px] shrink-0 bg-cv-layer2 px-1 font-mono text-micro font-extrabold uppercase leading-[1.35] tracking-[0.02em] text-cv-text2"
          >
            Polymarket
          </span>
          <span className="min-w-0 flex-1 font-mono text-micro font-bold leading-snug tabular-nums text-cv-text">
            {marketLine}
          </span>
        </span>
      ) : null}
    </>
  ) : (
    <>
      {allianceGrey ? (
        <span
          className="mb-1 flex flex-wrap items-center gap-1"
          data-flash-alliance-grey={allianceGrey.kind}
          data-flash-alliance-phase={allianceGrey.phase}
          data-flash-alliance-rule={allianceGrey.matchedRule}
        >
          <span
            className="border px-1.5 py-[2px] font-mono text-micro font-bold leading-none"
            style={{
              borderColor: allianceGreyBorder,
              color: allianceGrey.phase === "triggered" ? "#02040a" : allianceGreyInk,
              background: allianceGrey.phase === "triggered" ? "#ef4444" : allianceGreyBg,
            }}
            data-flash-alliance-chip={allianceGrey.kind}
          >
            {en ? ALLIANCE_GREYZONE_BADGE[allianceGrey.kind].en : ALLIANCE_GREYZONE_BADGE[allianceGrey.kind].ko}
          </span>
          <span
            className="border px-1.5 py-[2px] font-mono text-micro font-bold leading-none"
            style={{
              borderColor: "rgba(245,158,11,0.6)",
              color: "#f59e0b",
              background: "rgba(245,158,11,0.10)",
            }}
            data-flash-alliance-phase-chip={allianceGrey.phase}
          >
            {allianceGreyPhaseLabel}
          </span>
        </span>
      ) : null}
      <span className="mt-0.5 flex items-start gap-2">
        <span className="min-w-0 flex-1 block font-sans text-body font-bold leading-[1.3] text-cv-text">
          <span className="line-clamp-2">{tr(alert.title)}</span>
        </span>
        {spark ? <FlashBannerSpark data={spark.data} tone={spark.tone} /> : null}
      </span>
      {allianceGrey ? (
        <span className="mt-1 flex flex-wrap items-center gap-1" data-flash-alliance-symbols>
          <span className="shrink-0 bg-cv-layer2 px-1 font-mono text-micro font-extrabold leading-[1.35] text-cv-text2">
            {en ? "REF" : "참고"}
          </span>
          {allianceGrey.relatedSymbols.map((symbol) => (
            <span
              key={symbol}
              className="border px-1 font-mono text-micro font-semibold leading-[1.35]"
              style={{
                borderColor: "rgba(245,158,11,0.55)",
                color: "#f59e0b",
                background: "rgba(245,158,11,0.10)",
              }}
              data-flash-alliance-symbol={symbol}
            >
              {symbol}
            </span>
          ))}
          <span className="font-sans text-micro leading-snug text-cv-termMuted">
            {en ? ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.en : ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.ko}
          </span>
        </span>
      ) : null}
      {reasonLine ? (
        <span className="mt-1 flex items-start gap-1" data-breaking-flash-reason data-flash-reason-kind={reason.contextual ? "insight" : "fallback"}>
          <span
            aria-hidden
            className="mt-[1px] shrink-0 bg-cv-layer2 px-1 font-mono text-micro font-extrabold leading-[1.35] text-cv-text2"
          >
            {en ? "WHY" : "왜"}
          </span>
          <span className="min-w-0 flex-1 font-sans text-micro font-bold leading-snug text-cv-text2">
            {reasonLine}
          </span>
        </span>
      ) : null}
      {ruleAlert && alert.text ? (
        <span
          className="mt-1 line-clamp-2 block font-mono text-micro leading-snug text-cv-text2"
          data-breaking-flash-rule
        >
          {alert.text}
        </span>
      ) : null}
      {traderTrigger ? (
        <span
          className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
          data-flash-trader-trigger={traderTrigger.kind}
          data-flash-trader-state={traderTrigger.state}
        >
          <span
            className="shrink-0 border px-1 font-mono text-micro font-extrabold leading-[1.35]"
            style={{
              borderColor: TRADER_TRIGGER_TONE[traderTrigger.state].border,
              color: TRADER_TRIGGER_TONE[traderTrigger.state].ink,
              background: TRADER_TRIGGER_TONE[traderTrigger.state].bg,
            }}
          >
            {en ? "TRADER TRIGGER" : "트레이더 선행 트리거"} ·{" "}
            {traderTriggerKindLabel(traderTrigger.kind, en ? "en" : "ko")}
          </span>
          <span
            className="font-mono text-micro font-bold leading-snug"
            style={{ color: TRADER_TRIGGER_TONE[traderTrigger.state].ink }}
            data-flash-trader-state-label
          >
            {traderTriggerStateLabel(traderTrigger.state, en ? "en" : "ko")}
          </span>
          <span className="font-mono text-micro leading-snug text-cv-text2" data-flash-trader-symbols>
            {traderTriggerSymbols(traderTrigger.kind).join(" · ")}
          </span>
          <span className="font-mono text-micro leading-snug text-cv-termMuted" data-flash-trader-caveat>
            {traderTriggerCaveat(en ? "en" : "ko")}
          </span>
        </span>
      ) : null}
      {/* 사건과 시장 반응을 한 장에 — 「지정학 사건 → 예측시장이 이만큼 움직였다」가 이 배너의 값이다 */}
      {marketLine ? (
        <span className="mt-1 flex items-start gap-1" data-breaking-flash-market>
          <span
            aria-hidden
            className="mt-[1px] shrink-0 bg-cv-layer2 px-1 font-mono text-micro font-extrabold uppercase leading-[1.35] tracking-[0.02em] text-cv-text2"
          >
            Polymarket
          </span>
          <span className="min-w-0 flex-1 font-mono text-micro font-bold leading-snug tabular-nums text-cv-text">
            {marketLine}
          </span>
        </span>
      ) : null}
      {/* 매크로 일정 배너 — 임박(D-0·D-1) 또는 연결된 시장 급변일 때만 선다 */}
      {macroLine ? (
        <span className="mt-1 flex items-start gap-1" data-breaking-flash-macro>
          <span
            aria-hidden
            className="mt-[1px] shrink-0 bg-cv-layer2 px-1 font-mono text-micro font-extrabold uppercase leading-[1.35] tracking-[0.02em] text-cv-text2"
          >
            {en ? "Macro" : "매크로"}
          </span>
          <span className="min-w-0 flex-1 font-mono text-micro font-bold leading-snug text-cv-text2">
            {macroLine}
          </span>
        </span>
      ) : null}
      {coords ? (
        <span className="mt-1 block font-mono text-micro leading-none text-cv-text3">
          <span aria-hidden>⌖ </span>
          {coords}
        </span>
      ) : null}
    </>
  );

  return (
    <div
      ref={paperRef}
      role="alert"
      data-breaking-flash-banner
      data-flash-convergence-tier={convergence ? convergence.tier : undefined}
      className={`breaking-banner-pop pointer-events-auto flex w-[min(36rem,calc(100vw-1.5rem))] items-start gap-2 px-3 py-2 ${
        physical
          ? "rounded-[2px] border border-orange-300/70 border-l-4 border-l-[#fb923c] bg-cv-termBg shadow-[0_0_28px_rgba(253,186,116,0.30),0_12px_32px_rgba(0,0,0,0.55)]"
          : convergence
          ? convergence.tier === "critical"
            ? "rounded-[2px] border border-red-400/70 border-l-4 border-l-[#ef4444] bg-cv-termBg shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
            : "rounded-[2px] border border-amber-400/60 border-l-4 border-l-[#f59e0b] bg-cv-termBg shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
          : retro
          ? "rounded-[2px] border border-teal-400/55 border-l-4 border-l-[#2dd4bf] bg-cv-termBg shadow-[0_0_28px_rgba(45,212,191,0.22),0_12px_32px_rgba(0,0,0,0.55)]"
          : filing
          ? "rounded-[2px] border border-cyan-400/55 border-l-4 border-l-[#22d3ee] bg-cv-termBg shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
          : ruleAlert
            ? "rounded-[2px] border border-sky-400/55 border-l-4 border-l-[#38bdf8] bg-cv-termBg shadow-[0_0_28px_rgba(56,189,248,0.22),0_12px_32px_rgba(0,0,0,0.55)]"
            : allianceGrey
              ? allianceGrey.kind === "alliance_treaty_trigger"
                ? allianceGrey.phase === "deescalation"
                  ? "rounded-[2px] border border-emerald-400/60 border-l-4 border-l-[#34d399] bg-cv-termBg shadow-[0_0_28px_rgba(52,211,153,0.22),0_12px_32px_rgba(0,0,0,0.55)]"
                  : "rounded-[2px] border border-red-400/70 border-l-4 border-l-[#ef4444] bg-cv-termBg shadow-[0_0_28px_rgba(239,68,68,0.28),0_12px_32px_rgba(0,0,0,0.55)]"
                : "rounded-[2px] border border-cyan-400/65 border-l-4 border-l-[#22d3ee] bg-cv-termBg shadow-[0_0_28px_rgba(34,211,238,0.24),0_12px_32px_rgba(0,0,0,0.55)]"
            : gold || session
            ? "rounded-[2px] border border-yellow-400/55 border-l-4 border-l-[#eab308] bg-cv-termBg shadow-[0_0_28px_rgba(234,179,8,0.28),0_12px_32px_rgba(0,0,0,0.55)]"
            : `border border-l-4 ${
                surge
                  ? "border-violet-500/70 border-l-[#a855f7]"
                  : macro
                    ? "border-cv-termLine border-l-cv-info"
                    : "border-cv-termLine border-l-cv-danger"
              } bg-cv-termBg shadow-[0_12px_32px_rgba(0,0,0,0.65)]`
      }`}
    >
      <span
        className={`flex shrink-0 items-center gap-1 self-start px-2 py-1 font-mono text-meta font-extrabold uppercase leading-none tracking-[0.12em] ${
          physical
            ? "rounded-[2px] border border-orange-300/70 bg-[#fdba74] text-[#1f1206]"
            : convergence
            ? convergence.tier === "critical"
              ? "rounded-[2px] border border-red-400/70 bg-[#ef4444] text-[#1a0606]"
              : "rounded-[2px] border border-amber-400/70 bg-amber-400/15 text-amber-300"
            : retro
            ? "rounded-[2px] border border-teal-400/60 bg-teal-400/10 text-teal-300"
            : filing
            ? "border border-cyan-400/60 bg-cyan-400/10 text-cyan-300"
            : ruleAlert
              ? "border border-sky-400/60 bg-sky-400/10 text-sky-300"
              : gold || session
              ? "rounded-[2px] border border-yellow-400/70 bg-yellow-400/15 text-yellow-300"
              : surge
                ? "bg-[#a855f7] text-[#160a2a]"
                : macro
                  ? "bg-cv-info text-cv-bg"
                  : "bg-cv-danger text-cv-bg"
        }`}
        data-breaking-flash-badge
        data-flash-badge-tone={retro ? "followup" : physical ? "physical" : convergence ? "convergence" : gold || session ? "gold" : undefined}
        data-flash-market-session={session ? `${session.market}:${session.event}` : undefined}
      >
        <LineIcon name={retro ? "clock" : session ? "clock" : gold ? "trend" : "bolt"} size={14} />
        {retro
          ? RETRO_COPY.badge[en ? "en" : "ko"]
          : convergence
          ? en
            ? convergence.tier === "critical"
              ? "CONVERGENCE · HIGH"
              : "CONVERGENCE"
            : convergence.tier === "critical"
              ? "수렴 경보 · 고강도"
              : "수렴 경보"
          : physical
          ? en
            ? "PHYSICAL SIGNAL"
            : "물리 신호"
          : filing
          ? en
            ? "FILINGS · ARMS SALES"
            : "긴급공시·무기수출"
          : ruleAlert
            ? en
              ? "MY RULE"
              : "내 조건"
            : session
            ? session.event === "market-open"
              ? en
                ? "MARKET OPEN"
                : "장 시작"
              : en
                ? "MARKET CLOSE"
                : "장 마감"
            : gold
            ? en
              ? "STRATEGIC CAPEX"
              : "국책 투자"
            : surge
              ? en
                ? "MARKET SURGE"
                : "실물시장 급변"
              : en
                ? "BREAKING"
                : "속보"}
      </span>
      <div className="min-w-0 flex-1">
        {retro ? (
          <div className="min-w-0 text-left">{retroBody}</div>
        ) : clickable ? (
          <button
            type="button"
            onClick={onOpen}
            className="block w-full min-w-0 text-left"
            title={openTitle}
            data-breaking-flash-open
          >
            {body}
            <span className={`mt-1.5 block font-mono text-micro font-bold leading-none text-cv-amberText`}>
              {openLabel}
            </span>
          </button>
        ) : (
          <div className="min-w-0 text-left">{body}</div>
        )}
        {convergence ? (
          <div className="mt-1.5" data-flash-convergence-brief>
            <BriefCardDownloadButton
              input={briefCardInputFromConvergence({
                convergence,
                lat: alert.lat,
                lng: alert.lng,
                observedAt: alert.at,
                source: en ? "CrossCheckGlobe convergence radar" : alert.source,
                lang,
              })}
              lang={lang}
            />
          </div>
        ) : null}
        {allianceGrey && alert.market?.url ? (
          <a
            href={alert.market.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 font-mono text-micro font-bold leading-none text-cv-amberText underline-offset-2 hover:underline"
            data-flash-alliance-market="polymarket"
          >
            {en ? "Open prediction market ↗" : "예측시장 열기 ↗"}
          </a>
        ) : null}
        {capex ? (
          <div className="mt-1.5" data-breaking-capex>
            <CapexContextRow
              lang={en ? "en" : "ko"}
              context={capex}
              tickers={chips.map((chip) => ({
                symbol: chip.symbol,
                label: chip.symbol,
                price: chip.price,
                changePercent: chip.changePercent,
                changeBasis: "prev-day" as const,
                sparkline: chip.sparkline,
              }))}
              tone="terminal"
              maxTickers={8}
              onTicker={onAssetOpen}
              onFocus={onCapexFocus}
            />
          </div>
        ) : chips.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1" data-breaking-flash-assets>
            <span
              aria-hidden
              className="shrink-0 bg-[#fdba74]/15 px-1 font-mono text-micro font-extrabold leading-[1.35] text-[#fdba74]"
              data-flash-physical-asset-caveat={physical ? "1" : undefined}
            >
              {physical
                ? en
                  ? PHYSICAL_ASSET_CAVEAT.en
                  : PHYSICAL_ASSET_CAVEAT.ko
                : en
                  ? "ASSETS"
                  : "자산"}
            </span>
            {chips.map((chip) => (
              <BreakingAssetChip
                key={chip.symbol}
                chip={chip}
                lang={en ? "en" : "ko"}
                onOpen={onAssetOpen ? () => onAssetOpen(chip.symbol) : undefined}
              />
            ))}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={en ? "Close breaking banner" : "속보 배너 닫기"}
        className="shrink-0 px-1.5 py-0.5 font-mono text-caption leading-none text-cv-termMuted hover:text-cv-amberText"
      >
        ✕
      </button>
    </div>
  );
}

const CHIP_SPARK_STROKE = {
  up: "#34d399",
  down: "#ef4444",
  flat: "#94a3b8",
} as const;

export type FlashSparkTone = "up" | "down" | "flat";

/**
 * 배너 미니 등락 그래프 색 — 국내 거래 관례(상승 빨강 · 하락 파랑).
 * 값이 그대로면 슬레이트.
 */
export const FLASH_BANNER_SPARK_STROKE: Record<FlashSparkTone, string> = {
  up: "#ef4444",
  down: "#3b82f6",
  flat: "#94a3b8",
};

/** 점이 없거나 한 점이면 flat — 첫 점과 끝 점을 견줘 방향만 본다 */
export function sparklineTone(values: readonly number[] | null | undefined): FlashSparkTone {
  if (!values || values.length < 2) return "flat";
  const first = values[0]!;
  const last = values[values.length - 1]!;
  if (!Number.isFinite(first) || !Number.isFinite(last)) return "flat";
  const eps = Math.max(1e-9, Math.abs(first) * 0.0005);
  if (Math.abs(last - first) <= eps) return "flat";
  return last > first ? "up" : "down";
}

/**
 * Flash 배너 안 미니 스파크라인 — 실제 점만 그린다(점이 2개 미만이거나 깨졌으면 null).
 * 최고·최저 범위를 옅은 점선으로 깔고 마지막 점에 동그라미를 찍어 어느 쪽으로 꺾였는지
 * 글자를 읽기 전에 보이게 한다.
 */
export function FlashBannerSpark({
  data,
  tone,
  width = 88,
  height = 26,
}: {
  data: readonly number[];
  tone: FlashSparkTone;
  width?: number;
  height?: number;
}) {
  const points = sparklinePoints(data, width, height, 3);
  if (!points || points.length < 2) return null;
  const stroke = FLASH_BANNER_SPARK_STROKE[tone];
  const last = points[points.length - 1]!;
  const ys = points.map((p) => p.y);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const path = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `M0,${height} L${points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" L")} L${width},${height} Z`;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0"
      aria-hidden
      data-flash-banner-spark
      data-flash-spark-tone={tone}
      data-flash-spark-points={points.length}
    >
      <line
        x1="0"
        x2={width}
        y1={top}
        y2={top}
        stroke={stroke}
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      <line
        x1="0"
        x2={width}
        y1={bottom}
        y2={bottom}
        stroke={stroke}
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      <path d={area} fill={stroke} fillOpacity="0.1" />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={path}
      />
      <circle cx={last.x.toFixed(1)} cy={last.y.toFixed(1)} r="1.8" fill={stroke} />
    </svg>
  );
}

const CHIP_TONE_TEXT = {
  up: "text-cv-up",
  down: "text-cv-down",
  flat: "text-cv-termMuted",
} as const;

/** 배너 칩 안의 미니 스파크라인 — 실제 응답의 일봉 점을 그대로 그린다 */
function BreakingAssetSpark({ data, tone }: { data: number[]; tone: keyof typeof CHIP_SPARK_STROKE }) {
  const width = 44;
  const height = 14;
  const points = sparklinePoints(data, width, height, 1.5);
  if (!points) return null;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0"
      aria-hidden
      data-breaking-asset-spark
    >
      <polyline
        fill="none"
        stroke={CHIP_SPARK_STROKE[tone]}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
      />
    </svg>
  );
}

/**
 * 속보 배너의 자산 칩 — 심볼 + 전일 대비 등락률 + 미니 스파크라인.
 * 누르면 그 자산의 속보 시점 시세 창이 열린다(지구본도 속보 자리로 간다).
 */
export function BreakingAssetChip({
  chip,
  lang,
  onOpen,
}: {
  chip: BreakingMarketChip;
  lang: "ko" | "en";
  onOpen?: () => void;
}) {
  const name = tickerDisplayName(chip.symbol, lang);
  const title =
    lang === "en"
      ? `${name} · ${chip.symbol} — open chart at breaking time`
      : `${name} · ${chip.symbol} — 속보 시점 그래프 열기`;
  const content = (
    <>
      <span className="font-bold leading-none text-cv-text">{chip.symbol}</span>
      <span className={`font-bold leading-none tabular-nums ${CHIP_TONE_TEXT[chip.tone]}`}>
        {formatTickerChangePercent(chip.changePercent)}
      </span>
      <BreakingAssetSpark data={chip.sparkline} tone={chip.tone} />
    </>
  );
  if (!onOpen) {
    return (
      <span
        data-breaking-asset={chip.symbol}
        className="inline-flex items-center gap-1.5 border border-cv-line/70 bg-cv-layer2/60 px-1.5 py-1 font-mono text-micro leading-none"
      >
        {content}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      title={title}
      aria-label={title}
      data-breaking-asset={chip.symbol}
      className="inline-flex items-center gap-1.5 border border-cv-line/70 bg-cv-layer2/60 px-1.5 py-1 font-mono text-micro leading-none transition hover:border-cv-focus focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
    >
      {content}
    </button>
  );
}
