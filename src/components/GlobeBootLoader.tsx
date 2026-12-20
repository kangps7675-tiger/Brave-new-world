"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import type { ViinaRenderMeta } from "@/data/geoTypes";
import type { RuntimeConfig } from "@/lib/runtimeConfig.types";
import { initRuntimeConfig } from "@/lib/runtimeConfig.client";
import {
  BUNDLE_PROGRESS_CAP,
  WAITING_GLOBE_BASE,
  combineBootProgress,
  waitingGlobeCrawlBonus,
} from "@/lib/bootLoadingProgress";
import { GlobeLoadingScreen } from "@/components/GlobeLoadingScreen";
import { LandingCurtain } from "@/components/landing/LandingCurtain";
import { LanguageGateOverlay } from "@/components/LanguageGateOverlay";
import { setLandingCurtainActive } from "@/lib/landingCurtainState";
import { loadLayerPrefs, type LabelLanguage } from "@/lib/layerPrefs";
import { publishLandingLanguage, readLandingLanguageChoice } from "@/lib/landingLanguage";
import { KeyboardGuide } from "@/components/globe/KeyboardGuide";
import {
  detectMobileScreen,
  landingCurtainDecision,
  markGlobeVisited,
  type LandingCurtainDecision,
} from "@/lib/landingCurtainPolicy";
import { isLandingCurtainLifted, markLandingCurtainLifted } from "@/lib/landingCurtainEntry";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { UnsupportedBrowserNotice } from "@/components/UnsupportedBrowserNotice";
import { detectWebglSupport, type WebglSupport } from "@/lib/webglSupport";
import { prefetchUkraineControl } from "@/lib/viinaPrefetch";
import { prefetchDisputeHatchPaths } from "@/lib/disputeHatchPrefetch";
import { prefetchNeptun } from "@/lib/neptunPrefetch";
import { runWhenIdle } from "@/lib/deferIdle";
import type { GlobeDashboardProps } from "@/components/GlobeDashboard";
import {
  resolveMergedViewConfig,
  shouldShowModePicker,
  type MergedViewConfig,
} from "@/lib/viewPackages";

type DashboardComponent = ComponentType<GlobeDashboardProps>;

/**
 * P1-2: 피커 진입 전 진행률 애니메이션의 **상한**.
 *
 * 예전에는 이 값이 고정 지속시간이었다 — 번들이 이미 로드된 뒤에도
 * 1.4초를 꽉 채워 애니메이션을 돌렸다. 준비가 끝났는데 기다리게 하는 건
 * 도허티 임계 관점에서 순수 손실이다. 이제 Dashboard가 준비되면 즉시
 * 종료하고, 아직이면 최대 이만큼만 기다린다.
 */
const PICKER_LOADING_MAX_MS = 1400;
/** 준비 완료 후 최소한의 시각적 연결감만 남긴 페이드 (720 → 250) */
const LOADING_FADE_MS = 250;
/** onBootReady 미수신 시 로딩 강제 해제 — 실제 준비될 때까지 오버레이 유지 */
const DASHBOARD_BOOT_TIMEOUT_MS = 45_000;

export function GlobeBootLoader({
  viinaMeta,
  runtimeConfig,
}: {
  viinaMeta: ViinaRenderMeta;
  runtimeConfig: RuntimeConfig;
}) {
  initRuntimeConfig(runtimeConfig);

  /**
   * WebGL2 감지 (P0-1) — 지도 엔진(maplibre-gl v5)의 하드 요구사항.
   * SSR/hydration 불일치를 피하려고 초기값은 null, 마운트 후 1회 판정한다.
   * 판정 전에는 기존 로딩 화면이 그대로 보이므로 깜빡임이 없다.
   */
  const [webglSupport, setWebglSupport] = useState<WebglSupport | null>(null);
  useEffect(() => {
    setWebglSupport(detectWebglSupport());
  }, []);
  const mapUnsupported = webglSupport != null && webglSupport !== "webgl2";

  const needsPickerRef = useRef(shouldShowModePicker());

  /**
   * 로딩 창 대신 랜딩 막(LandingCurtain)을 띄운다. 지구본은 그 아래에서 그대로 부팅하고,
   * 준비가 끝나도 막은 사람이 "지구본 보기"를 누를 때까지 남는다.
   * localStorage·URL을 읽으므로 마운트 후에 정한다 — 그 전 한 프레임은 같은 바탕색만 칠한다.
   *
   * 공유 링크로 왔으면 막을 건너뛰고 바로 지구본을 보여 준다(`landingCurtainDecision`).
   * 재방문자에게도 막을 띄운다(2026-12-07) — 재접속하면 소개부터 본다.
   * 모바일(폰·폭 768px 미만)은 첫 화면이 앱 화면(MobileHomeView)이므로 막을 세우지 않는다(2026-12-10).
   * 폰 여부는 마운트 뒤에만 알 수 있으니 여기(effect)에서 판정해 결정 함수에 넘긴다.
   */
  const [curtainMode, setCurtainMode] = useState<boolean | null>(null);
  const curtainModeRef = useRef(false);
  /** PC·태블릿 `/` 랜딩 — 2026-12-20부터 Base44 소개 막 대신 새 360° 히어로(LanguageGateOverlay)가 맡는다 */
  const [heroLanding, setHeroLanding] = useState(false);
  const [heroLandingDone, setHeroLandingDone] = useState(false);
  const [heroLang, setHeroLang] = useState<LabelLanguage>("ko");
  const [globeBootDone, setGlobeBootDone] = useState(false);
  useEffect(() => {
    const isMobile = detectMobileScreen();
    const decision: LandingCurtainDecision = needsPickerRef.current
      ? { show: false, reason: "landing-off" }
      : landingCurtainDecision({ isMobile });
    if (
      decision.reason === "shared-link" ||
      decision.reason === "returning" ||
      decision.reason === "direct-entry" ||
      decision.reason === "auto-reload-return"
    ) {
      markGlobeVisited();
    }
    // 자동 리로드로 돌아온 페이지는 이미 랜딩을 지났다 — 막을 걷은 것으로 기록해야
    // 이 페이지에서 또 자동 리로드가 일어나도 다시 랜딩으로 튕기지 않는다.
    if (decision.reason === "auto-reload-return") {
      markLandingCurtainLifted();
    }
    /**
     * PC·태블릿(폭 768px 이상)에서 랜딩을 띄우는 자리는 새 360° 풀스크린 히어로가 맡는다.
     * Base44 소개 막(LandingCurtain)은 모바일에서 `?landing=1`로 명시적으로 다시 열 때만 남는다.
     * 둘 다 지구본 위를 덮고, 언어를 고르면 닫히며 배경 영상도 함께 언마운트된다.
     */
    const useHero = decision.show && !isMobile;
    const useCurtain = decision.show && isMobile;
    curtainModeRef.current = useCurtain;
    setCurtainMode(useCurtain);
    setHeroLanding(useHero);
    if (useHero) {
      setHeroLang(readLandingLanguageChoice() ?? loadLayerPrefs().labelLanguage);
    }
  }, []);

  /** 새 히어로 랜딩에서 언어를 고르면 곧장 입장한다 — 예전 소개 막의 「지구본 열기」와 같은 길 */
  const handleHeroSelect = useCallback((lang: LabelLanguage) => {
    publishLandingLanguage(lang);
    markLandingCurtainLifted();
    markGlobeVisited();
    setHeroLandingDone(true);
  }, []);
  const heroLandingUp = heroLanding && !heroLandingDone;

  const [Dashboard, setDashboard] = useState<DashboardComponent | null>(null);
  const [bundleProgress, setBundleProgress] = useState(0);
  const [dashboardProgress, setDashboardProgress] = useState(0);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [fading, setFading] = useState(false);
  const [pickerDone] = useState(() => !needsPickerRef.current);
  /** 패키지 선택 화면 표시 가능 (초기 로딩 페이드 완료 후) */
  const [loadingDismissed, setLoadingDismissed] = useState(() => !needsPickerRef.current);
  const [pickerLoadingProgress, setPickerLoadingProgress] = useState(0);
  const [pickerLoadingAnimating, setPickerLoadingAnimating] = useState(false);
  /** 데이터 끝·지도 대기 중 soft-crawl 보너스 (멈춘 98% 체감 방지) */
  const [globeWaitBonus, setGlobeWaitBonus] = useState(0);
  const [viewConfig] = useState<MergedViewConfig>(() => resolveMergedViewConfig());
  /**
   * 로딩 셰이더가 WebGL 컨텍스트를 반납한 다음 프레임에 지도를 마운트한다.
   * 같은 커밋에서 yieldGpu와 <Map>이 같이 뜨면 저사양 GPU에서 생성 실패가 난다.
   */
  const [mapMountAllowed, setMapMountAllowed] = useState(false);

  const prePickerOverlayDoneRef = useRef(!needsPickerRef.current);
  const dashboardOverlayDoneRef = useRef(false);
  const bootReadyRef = useRef(false);
  const pickerLoadingStartedRef = useRef(false);
  const dashboardBootTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // 지도를 못 그리는 환경에서는 8천 줄짜리 대시보드 청크를 받을 이유가 없다.
    if (webglSupport == null || mapUnsupported) return;
    let cancelled = false;
    void import("@/components/GlobeDashboard").then((mod) => {
      if (!cancelled) setDashboard(() => mod.GlobeDashboard);
    });
    return () => {
      cancelled = true;
    };
  }, [mapUnsupported, webglSupport]);

  useEffect(() => {
    // 지도 렌더가 불가능하면 프리페치도 낭비다. 대시보드 청크가 온 뒤에만
    // 돌려서 첫 JS 파싱·MapLibre와 대역/메인스레드를 안 싸운다.
    if (webglSupport == null || mapUnsupported || !Dashboard) return;
    const cancel = runWhenIdle(() => {
      if (viinaMeta.available) {
        void prefetchUkraineControl();
      }
      void prefetchDisputeHatchPaths("overview");
      void prefetchNeptun();
    }, 4_000);
    return cancel;
  }, [Dashboard, mapUnsupported, viinaMeta.available, webglSupport]);

  useEffect(() => {
    if (Dashboard) return;
    const start = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / 9000);
      const next = Math.min(BUNDLE_PROGRESS_CAP, t * BUNDLE_PROGRESS_CAP + 2);
      setBundleProgress((prev) => (Math.abs(prev - next) < 0.4 ? prev : next));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [Dashboard]);

  const dismissLoadingOverlay = useCallback((onHidden?: () => void) => {
    setFading(true);
    window.setTimeout(() => {
      setOverlayVisible(false);
      setFading(false);
      onHidden?.();
    }, LOADING_FADE_MS);
  }, []);

  /** 패키지 선택 전 초기 로딩 종료 — dashboard 부트와 별도 */
  const finishPrePickerLoading = useCallback(() => {
    if (prePickerOverlayDoneRef.current) return;
    prePickerOverlayDoneRef.current = true;
    dismissLoadingOverlay(() => setLoadingDismissed(true));
  }, [dismissLoadingOverlay]);

  /** 대시보드 데이터·지구본 준비 완료 후 최종 로딩 종료 */
  const finishDashboardLoading = useCallback(() => {
    if (dashboardOverlayDoneRef.current) return;
    dashboardOverlayDoneRef.current = true;
    if (dashboardBootTimerRef.current != null) {
      clearTimeout(dashboardBootTimerRef.current);
      dashboardBootTimerRef.current = null;
    }
    setDashboardProgress(100);
    if (curtainModeRef.current) {
      setGlobeBootDone(true);
      return;
    }
    dismissLoadingOverlay();
  }, [dismissLoadingOverlay]);

  const handleBootReady = useCallback(() => {
    bootReadyRef.current = true;
    finishDashboardLoading();
  }, [finishDashboardLoading]);

  useEffect(() => {
    return () => {
      if (dashboardBootTimerRef.current != null) {
        clearTimeout(dashboardBootTimerRef.current);
      }
    };
  }, []);

  /** 신규 유저: 번들 로드 후 로딩 100% → 페이드 → 패키지 선택 */
  useEffect(() => {
    if (!Dashboard || pickerDone || loadingDismissed || pickerLoadingStartedRef.current) return;
    pickerLoadingStartedRef.current = true;
    setPickerLoadingAnimating(true);

    const startPct = combineBootProgress(BUNDLE_PROGRESS_CAP, 0, true);
    const start = performance.now();
    let raf = 0;

    /**
     * P1-2: 이 이펙트는 Dashboard가 이미 준비된 뒤에 시작된다(가드 조건 참조).
     * 즉 여기서 기다리는 시간은 **전부 장식**이다. 100%까지 훑는 짧은 모션만
     * 남기고(진행률이 순간이동하면 오히려 어색하다) 상한을 넘기지 않는다.
     * 240ms면 눈이 변화를 따라가기에 충분하고 도허티 임계 안에 들어온다.
     */
    const durationMs = Math.min(PICKER_LOADING_MAX_MS, 240);

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - t) ** 2;
      setPickerLoadingProgress(Math.round(startPct + (100 - startPct) * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      finishPrePickerLoading();
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [Dashboard, finishPrePickerLoading, loadingDismissed, pickerDone]);

  const showLoadingOverlay = overlayVisible;
  /** 패키지 완료(또는 기존 유저) — 로딩 셰이더 GPU 반납 신호 */
  const dashboardReady = pickerDone && Dashboard !== null;
  /**
   * 한 번 GPU를 넘기면 셰이더를 다시 켜지 않는다.
   * dashboardReady가 한 프레임이라도 꺼지면 컨텍스트를 잃었다가
   * 지구본 로딩이 처음부터 다시 재생된다.
   */
  const shaderYieldedRef = useRef(false);
  if (dashboardReady) shaderYieldedRef.current = true;
  const yieldShader = shaderYieldedRef.current;
  /** 셰이더를 내린 다음 프레임에만 지도를 붙인다. 한 번 붙으면 내리지 않는다. */
  const mountDashboard = mapMountAllowed && Dashboard !== null;

  useEffect(() => {
    if (!dashboardReady) return;
    const id = window.requestAnimationFrame(() => {
      setMapMountAllowed(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [dashboardReady]);

  /**
   * 데이터는 끝났는데 지도 엔진만 남는 구간 — %가 한자리에 박히지 않게
   * 천천히 올라가게 한다. 100%는 onBootReady(실제 완료)에서만.
   */
  useEffect(() => {
    if (!mountDashboard || !overlayVisible) {
      setGlobeWaitBonus(0);
      return;
    }
    if (dashboardProgress >= 100 || dashboardProgress < WAITING_GLOBE_BASE) {
      setGlobeWaitBonus(0);
      return;
    }
    const start = performance.now();
    const tick = () => {
      setGlobeWaitBonus(waitingGlobeCrawlBonus(performance.now() - start));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [dashboardProgress, mountDashboard, overlayVisible]);

  /**
   * shouldShowModePicker()가 꺼진 기본 경로에서는 예전 beginDashboardLoading()이
   * 호출되지 않아 45초 failsafe가 안 걸렸고, globeReady/isLoading이 안 풀리면
   * 스플래시가 영구 고착됐다. 대시보드 마운트 시 타이머가 없으면 여기서 보강한다.
   */
  useEffect(() => {
    if (!mountDashboard) return;
    if (dashboardOverlayDoneRef.current) return;
    if (dashboardBootTimerRef.current != null) return;
    dashboardBootTimerRef.current = setTimeout(() => {
      finishDashboardLoading();
    }, DASHBOARD_BOOT_TIMEOUT_MS);
  }, [finishDashboardLoading, mountDashboard]);

  const dashboardForDisplay =
    dashboardProgress >= WAITING_GLOBE_BASE && dashboardProgress < 100
      ? Math.min(
          99,
          Math.max(dashboardProgress, WAITING_GLOBE_BASE + globeWaitBonus),
        )
      : dashboardProgress;

  const returningUserProgress = combineBootProgress(
    bundleProgress,
    dashboardForDisplay,
    Dashboard !== null,
  );

  const rawDisplayProgress =
    !pickerDone && !loadingDismissed
      ? pickerLoadingAnimating
        ? pickerLoadingProgress
        : returningUserProgress
      : returningUserProgress;
  /** 진행률이 뒤로 가면 로딩이 다시 시작된 것처럼 보인다. */
  const progressFloorRef = useRef(0);
  const displayProgress = Math.max(progressFloorRef.current, rawDisplayProgress);
  progressFloorRef.current = displayProgress;

  /**
   * WebGL2 없음 — 지도를 그릴 수 없다. 검은 화면 대신 이유·해결책·텍스트 브리핑.
   * 로딩 오버레이/피커보다 먼저 반환해 스플래시 고착을 원천 차단한다.
   */
  if (webglSupport != null && webglSupport !== "webgl2") {
    return (
      <ErrorBoundary name="globe-boot-unsupported">
        <UnsupportedBrowserNotice support={webglSupport} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary name="globe-boot">
      {mountDashboard ? (
        <Dashboard
          viinaMeta={viinaMeta}
          initialViewConfig={viewConfig}
          onBootProgress={setDashboardProgress}
          onBootReady={handleBootReady}
          introCurtainActive={heroLandingUp || (showLoadingOverlay && curtainMode !== false)}
          bootOverlayUp={showLoadingOverlay}
        />
      ) : null}
      {showLoadingOverlay && curtainMode == null ? (
        <div aria-hidden style={{ position: "fixed", inset: 0, zIndex: 700, background: "#06070a" }} />
      ) : null}
      {showLoadingOverlay && curtainMode === true && !isLandingCurtainLifted() ? (
        <LandingCurtain
          progress={displayProgress}
          ready={globeBootDone}
          onLifted={() => {
            // 막을 걷었다 = 지구본에 들어갔다 — 다음 방문부터는 같은 막을 다시 세우지 않는다.
            markGlobeVisited();
            setOverlayVisible(false);
          }}
        />
      ) : null}
      <KeyboardGuide />
      {showLoadingOverlay && curtainMode === false && !heroLandingUp ? (
        <GlobeLoadingScreen
          progress={displayProgress}
          fading={fading}
          yieldGpu={yieldShader}
          waitingForMap={
            dashboardProgress >= WAITING_GLOBE_BASE && dashboardProgress < 100
          }
        />
      ) : null}
      {heroLandingUp ? <HeroLandingLayer lang={heroLang} onSelect={handleHeroSelect} /> : null}
    </ErrorBoundary>
  );
}

/**
 * PC·태블릿 첫 화면을 덮는 새 360° 랜딩 — LanguageGateOverlay를 그대로 쓴다.
 * 떠 있는 동안에는 소개 막(LandingCurtain)과 같은 표시를 세워 속보 팝업·양피지·본 지구본 소리를 막는다.
 * (본 지구본 소리 잠금 자체는 LanguageGateOverlay가 연다)
 */
function HeroLandingLayer({
  lang,
  onSelect,
}: {
  lang: LabelLanguage;
  onSelect: (lang: LabelLanguage) => void;
}) {
  useLayoutEffect(() => {
    setLandingCurtainActive(true);
    return () => setLandingCurtainActive(false);
  }, []);
  return <LanguageGateOverlay lang={lang} onSelect={onSelect} />;
}
