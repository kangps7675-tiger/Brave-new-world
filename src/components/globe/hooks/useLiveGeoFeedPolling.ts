"use client";

import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { ConflictEvent, FirmsFire } from "@/data/geoTypes";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import { repairMaritimeAlert } from "@/lib/maritimeAlertCoords";
import { parseNavareaApiPayload, type NavareaFeaturePoint } from "@/lib/navareaHatch";
import {
  parseLaunchHazardsApiPayload,
  type LaunchHazardPrecursor,
} from "@/lib/launchHazardZones";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { CrossStraitSignalPayload } from "@/lib/crossStraitSignal";
import type { ReefWatchPayload } from "@/lib/reefWatch";
import type { PublicShipObservation } from "@/lib/shipMovements/types";
import { isClientApiStubMode } from "@/lib/apiStubMode";
import { dataPath } from "@/lib/dataProfile";
import { runWhenIdle } from "@/lib/deferIdle";
import { ENTRY_GATE } from "@/lib/entryOverview";
import { getGlobeLod, type GlobeLod } from "@/lib/globeLod";
import {
  firmsLiveFetchMax,
  liveFirmsPollMs,
  liveGdeltPollMs,
  liveNavareaPollMs,
  shouldDeferLiveNetworkRefresh,
} from "@/lib/liveRenderGuard";
import { filterFirmsToTheaters } from "@/lib/firmsTheaters";
import { recordLivePacket } from "@/lib/liveTelemetry";
import { createFirstCommitGate } from "@/lib/liveLayerStagger";
import { VIEWPORT_RADIUS_BY_TIER, viewToBbox } from "@/lib/viewportCull";
import type { ViewerChromePreset } from "@/lib/viewerChrome";
import type { ViewState } from "@/components/globe/types";
import { visibleInterval } from "@/lib/visibleInterval";
import { emptyArray, reuseEmpty, sameContent } from "@/lib/pollingDedupe";
import { fetchClientJson } from "@/lib/clientJsonCache";

type BasicStatus = "idle" | "loading" | "ok" | "error";

type UseLiveGeoFeedPollingOptions = {
  /** false면 어떤 요청도 보내지 않는다 — 폰(지구본 미마운트)에서 부팅 부하를 막는다(2026-12-21) */
  enabled?: boolean;
  isCameraMovingRef: MutableRefObject<boolean>;
  isEconomyViewer: boolean;
  globeReady: boolean;
  isCameraMoving: boolean;
  layerAltitude: number;
  layerViewState: ViewState;
  globeLod: GlobeLod;
  applyGeneration: number;
  immediateUntilRef: MutableRefObject<number>;
  labelLanguage: string;
  viewerChromePreset: ViewerChromePreset;
  shouldFetchGdeltFeed: boolean;
  showCyberIncidents: boolean;
  showElectionEvents: boolean;
  showFirmsFires: boolean;
  showUkmtoIncidents: boolean;
  showNavareaWarnings: boolean;
  /** 군사훈련 통제구역도 같은 스냅샷을 쓰므로 둘 중 하나만 켜져도 받는다 */
  showMilitaryWarningZones: boolean;
  /** 미사일·발사체 낙하 위험구역 — 같은 NAVAREA 스냅샷 + /api/notam 의 launchHazards */
  showLaunchHazards: boolean;
  showShipMovesLayer: boolean;
  showMilitaryExercises: boolean;
  showEastAsiaAdiz: boolean;
  showChinaTaiwanIncidents: boolean;
  showReefWatch: boolean;
  firmsBboxRef: MutableRefObject<string>;
  firmsFetchBusyRef: MutableRefObject<boolean>;
  setCyberEvents: Dispatch<SetStateAction<ConflictEvent[]>>;
  setElectionEvents: Dispatch<SetStateAction<ConflictEvent[]>>;
  setGdeltEvents: Dispatch<SetStateAction<ConflictEvent[]>>;
  setGdeltLoading: Dispatch<SetStateAction<boolean>>;
  setGdeltError: Dispatch<SetStateAction<string | null>>;
  setGdeltFetchedAt: Dispatch<SetStateAction<string | null>>;
  setFirmsFires: Dispatch<SetStateAction<FirmsFire[]>>;
  setFirmsLoading: Dispatch<SetStateAction<boolean>>;
  setFirmsError: Dispatch<SetStateAction<string | null>>;
  setUkmtoIncidents: Dispatch<SetStateAction<UkmtoIncidentPoint[]>>;
  setUkmtoStatus: Dispatch<SetStateAction<BasicStatus>>;
  setNavareaFeatures: Dispatch<SetStateAction<NavareaFeaturePoint[]>>;
  setNavareaStatus: Dispatch<SetStateAction<BasicStatus>>;
  setLaunchHazards: Dispatch<SetStateAction<LaunchHazardPrecursor[]>>;
  setLaunchHazardsStatus: Dispatch<SetStateAction<BasicStatus>>;
  setMilitaryExercises: Dispatch<SetStateAction<MilitaryExercise[]>>;
  setMilitaryExercisesStatus: Dispatch<SetStateAction<BasicStatus>>;
  setShipMovesMap: Dispatch<SetStateAction<PublicShipObservation[]>>;
  setShipMovesTimeline: Dispatch<SetStateAction<PublicShipObservation[]>>;
  setShipMovesLoading: Dispatch<SetStateAction<boolean>>;
  setShipMovesDisclaimer: Dispatch<SetStateAction<string | null>>;
  setCrossStraitSignal: Dispatch<SetStateAction<CrossStraitSignalPayload | null>>;
  setCrossStraitSignalStatus: Dispatch<SetStateAction<BasicStatus>>;
  setReefWatch: Dispatch<SetStateAction<ReefWatchPayload | null>>;
  setReefWatchStatus: Dispatch<SetStateAction<BasicStatus>>;
};

const LANDING_COVERED_SELECTOR = '[data-landing-covered="true"]';

/**
 * 탭이 숨거나 랜딩(360° 히어로·언어 게이트)이 지구본을 덮고 있으면 지오피드 폴링을 쉰다.
 * GlobeDashboard가 덮개 동안 `<main data-landing-covered="true">`를 달아 준다(PR #1091).
 * 값없이 안전하게: document가 없는 SSR·테스트에서는 멈추지 않는다.
 */
export function isLiveGeoFeedPollingPaused(): boolean {
  if (typeof document === "undefined") return false;
  if (document.hidden) return true;
  return document.querySelector(LANDING_COVERED_SELECTOR) !== null;
}

/** document.hidden · [data-landing-covered="true"] 변화를 구독해 폴링 정지 여부를 상태로 돌려준다 */
function useGeoFeedPollingPause(): boolean {
  const [paused, setPaused] = useState<boolean>(() => isLiveGeoFeedPollingPaused());

  useEffect(() => {
    const sync = () => {
      const next = isLiveGeoFeedPollingPaused();
      setPaused((prev) => (prev === next ? prev : next));
    };
    sync();
    document.addEventListener("visibilitychange", sync);

    if (typeof MutationObserver === "undefined") {
      return () => document.removeEventListener("visibilitychange", sync);
    }

    /** 노드 자신이나 하위에 덮개 표식이 있는지 */
    const hasCover = (node: Node): boolean =>
      node instanceof Element &&
      (node.matches(LANDING_COVERED_SELECTOR) ||
        node.querySelector(LANDING_COVERED_SELECTOR) !== null);

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes") {
          sync();
          return;
        }
        if (record.type !== "childList") continue;
        for (const node of record.addedNodes) {
          if (hasCover(node)) {
            sync();
            return;
          }
        }
        for (const node of record.removedNodes) {
          if (hasCover(node)) {
            sync();
            return;
          }
        }
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-landing-covered"],
      childList: true,
      subtree: true,
    });

    return () => {
      document.removeEventListener("visibilitychange", sync);
      observer.disconnect();
    };
  }, []);

  return paused;
}

/**
 * 사이버·선거·GDELT · FIRMS 화재 · UKMTO·NAVAREA·군사훈련 라이브 폴링
 * (+ 선박이동·양안 신호·리프워치 페치) — GlobeDashboard에서 추출 (분리 4단계).
 * 동작 변경 없음: 원본 콜백/이펙트를 그대로 옮김.
 */
export function useLiveGeoFeedPolling({
  enabled = true,
  isCameraMovingRef,
  isEconomyViewer,
  globeReady,
  isCameraMoving,
  layerAltitude,
  layerViewState,
  globeLod,
  applyGeneration,
  immediateUntilRef,
  labelLanguage,
  viewerChromePreset,
  shouldFetchGdeltFeed,
  showCyberIncidents,
  showElectionEvents,
  showFirmsFires,
  showUkmtoIncidents,
  showNavareaWarnings,
  showMilitaryWarningZones,
  showLaunchHazards,
  showShipMovesLayer,
  showMilitaryExercises,
  showEastAsiaAdiz,
  showChinaTaiwanIncidents,
  showReefWatch,
  firmsBboxRef,
  firmsFetchBusyRef,
  setCyberEvents,
  setElectionEvents,
  setGdeltEvents,
  setGdeltLoading,
  setGdeltError,
  setGdeltFetchedAt,
  setFirmsFires,
  setFirmsLoading,
  setFirmsError,
  setUkmtoIncidents,
  setUkmtoStatus,
  setNavareaFeatures,
  setNavareaStatus,
  setLaunchHazards,
  setLaunchHazardsStatus,
  setMilitaryExercises,
  setMilitaryExercisesStatus,
  setShipMovesMap,
  setShipMovesTimeline,
  setShipMovesLoading,
  setShipMovesDisclaimer,
  setCrossStraitSignal,
  setCrossStraitSignalStatus,
  setReefWatch,
  setReefWatchStatus,
}: UseLiveGeoFeedPollingOptions) {
  /** 열점의 첫 커밋만 한 프레임 뒤로 — 부팅 직후 다른 레이어와 같은 틱에 겹치지 않게 */
  const firmsCommitRef = useRef(createFirstCommitGate("firms"));
  /** 카메라 이동마다 FIRMS 인터벌이 해제·재등록되지 않게 최신 시점을 ref로 읽는다 */
  const layerViewStateRef = useRef(layerViewState);
  layerViewStateRef.current = layerViewState;
  const layerAltitudeRef = useRef(layerAltitude);
  layerAltitudeRef.current = layerAltitude;
  /** 데이터가 한 번 들어온 뒤에는 폴링 중 loading 왕복을 하지 않는다 */
  const firmsHasDataRef = useRef(false);
  /** 모바일 등에서 꺼 두면 콜백이 close over 없이도 최신 값을 본다 */
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const OFF = () => !enabledRef.current;
  /** 숨은 탭·랜딩 덮개 아래에서는 네트워크 요청을 보내지 않는다 */
  const paused = useGeoFeedPollingPause();
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const PAUSED = () => pausedRef.current;

  const refreshCyberEvents = useCallback(async () => {
    if (OFF() || PAUSED()) return;
    if (isClientApiStubMode()) {
      setCyberEvents([]);
      return;
    }
    try {
      const response = await fetch("/api/gdelt?theme=cyber", { cache: "no-store" });
      const payload = (await response.json()) as {
        events?: ConflictEvent[];
        error?: string;
      };
      if (!response.ok || payload.error) {
        throw new Error(payload.error || `사이버 이벤트 요청 실패: ${response.status}`);
      }
      setCyberEvents(payload.events || []);
    } catch {
      setCyberEvents([]);
    }
  }, [setCyberEvents]);

  const refreshElectionEvents = useCallback(async () => {
    if (OFF() || PAUSED()) return;
    if (isClientApiStubMode()) {
      setElectionEvents([]);
      return;
    }
    try {
      const response = await fetch("/api/gdelt?theme=election", { cache: "no-store" });
      const payload = (await response.json()) as {
        events?: ConflictEvent[];
        error?: string;
      };
      if (!response.ok || payload.error) {
        throw new Error(payload.error || `선거 이벤트 요청 실패: ${response.status}`);
      }
      setElectionEvents(payload.events || []);
    } catch {
      setElectionEvents([]);
    }
  }, [setElectionEvents]);

  const refreshGdeltEvents = useCallback(async () => {
    if (OFF() || PAUSED()) return;
    if (!viewerChromePreset.fetchGdelt || !shouldFetchGdeltFeed) {
      setGdeltLoading(false);
      return;
    }
    if (shouldDeferLiveNetworkRefresh(isCameraMovingRef.current)) return;
    setGdeltLoading(true);
    setGdeltError(null);
    try {
      let response: Response;
      if (isClientApiStubMode()) {
        response = await fetch(dataPath("gdelt-events.json"), { cache: "no-store" });
      } else {
        response = await fetch("/api/gdelt", { cache: "no-store" });
        if (!response.ok) {
          response = await fetch(dataPath("gdelt-events.json"), { cache: "no-store" });
        }
      }
      const payload = (await response.json()) as {
        events?: ConflictEvent[];
        fetchedAt?: string;
        error?: string;
      };
      if (!response.ok || payload.error) {
        throw new Error(payload.error || `GDELT 요청 실패: ${response.status}`);
      }
      const next = payload.events || [];
      // 빈 성공 응답으로 기존 핀을 지우지 않음 — 폴링 공백·캐시 미스를 견딤
      if (next.length > 0) {
        setGdeltEvents(next);
        setGdeltFetchedAt(payload.fetchedAt || new Date().toISOString());
      } else if (payload.fetchedAt) {
        setGdeltFetchedAt(payload.fetchedAt);
      }
    } catch (error) {
      setGdeltError(error instanceof Error ? error.message : "GDELT 로드 실패");
      // 마지막 성공 스냅샷 유지 — 빈 배열로 지우지 않음
    } finally {
      setGdeltLoading(false);
    }
  }, [
    isCameraMovingRef,
    setGdeltError,
    setGdeltEvents,
    setGdeltFetchedAt,
    setGdeltLoading,
    shouldFetchGdeltFeed,
    viewerChromePreset.fetchGdelt,
  ]);

  const refreshFirmsFires = useCallback(async () => {
    if (OFF() || PAUSED()) return;
    if (!showFirmsFires) return;
    if (shouldDeferLiveNetworkRefresh(isCameraMovingRef.current)) return;
    if (firmsFetchBusyRef.current) return;
    firmsFetchBusyRef.current = true;
    const initialLoad = !firmsHasDataRef.current;
    if (initialLoad) setFirmsLoading(true);
    setFirmsError((prev) => (prev === null ? prev : null));

    try {
      const lod = getGlobeLod(layerAltitudeRef.current);
      const radiusDeg = VIEWPORT_RADIUS_BY_TIER[lod.tier];
      // 2026-12-27 「전세계다이」 — 전역 보기(global)에서는 카메라 주변 55°가 아니라 전 지구 bbox로 요청한다
      // (기존: 카메라 중심이 중동이면 대만·한반도 전장 열점이 범위 밖으로 빠졌다).
      const bbox =
        lod.tier === "global"
          ? { west: -180, south: -90, east: 180, north: 90 }
          : viewToBbox(layerViewStateRef.current, radiusDeg);
      const maxParam = firmsLiveFetchMax(lod.tier);
      const params = new URLSearchParams({
        west: String(bbox.west),
        south: String(bbox.south),
        east: String(bbox.east),
        north: String(bbox.north),
        days: lod.tier === "near" || lod.tier === "village" ? "2" : "1",
        max: String(maxParam),
      });
      const response = await fetch(`/api/firms-fires?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        fires?: FirmsFire[];
        error?: string;
      };

      if (!response.ok || payload.error) {
        throw new Error(payload.error || `미 항공우주국(NASA) 위성 열점 요청 실패: ${response.status}`);
      }

      const fires = reuseEmpty(filterFirmsToTheaters(payload.fires || []).slice(0, maxParam));
      recordLivePacket("firms");
      firmsHasDataRef.current = true;
      firmsCommitRef.current(() =>
        startTransition(() => {
          // 내용이 같으면 이전 배열을 그대로 둔다
          setFirmsFires((prev) => (sameContent(prev, fires) ? prev : fires));
        }),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "미 항공우주국(NASA) 위성 열점 로드 실패";
      setFirmsError((prev) => (prev === message ? prev : message));
      // 실패 시 빈 배열로 지우지 않음 — 재시도 루프/깜빡임 방지
    } finally {
      firmsFetchBusyRef.current = false;
      if (initialLoad) setFirmsLoading(false);
    }
  }, [
    firmsFetchBusyRef,
    isCameraMovingRef,
    setFirmsError,
    setFirmsFires,
    setFirmsLoading,
    showFirmsFires,
  ]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused()) return;
    if (isEconomyViewer || !showShipMovesLayer) {
      if (!showShipMovesLayer) {
        setShipMovesMap([]);
        setShipMovesTimeline([]);
        setShipMovesDisclaimer(null);
      }
      return;
    }
    let cancelled = false;
    setShipMovesLoading(true);
    const lang = labelLanguage === "en" ? "en" : "ko";
    void (async () => {
      try {
        const [mapRes, timelineRes] = await Promise.all([
          fetch(`/api/ship-movements?view=map&lang=${lang}`, { cache: "no-store" }),
          fetch(`/api/ship-movements?view=timeline&lang=${lang}`, { cache: "no-store" }),
        ]);
        const mapPayload = (await mapRes.json()) as {
          observations?: PublicShipObservation[];
          disclaimer?: string;
        };
        const timelinePayload = (await timelineRes.json()) as {
          observations?: PublicShipObservation[];
          disclaimer?: string;
        };
        if (cancelled) return;
        setShipMovesMap(mapPayload.observations || []);
        setShipMovesTimeline(timelinePayload.observations || []);
        setShipMovesDisclaimer(
          timelinePayload.disclaimer || mapPayload.disclaimer || null,
        );
      } catch {
        if (!cancelled) {
          setShipMovesMap([]);
          setShipMovesTimeline([]);
        }
      } finally {
        if (!cancelled) setShipMovesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    isEconomyViewer,
    labelLanguage,
    paused,
    setShipMovesDisclaimer,
    setShipMovesLoading,
    setShipMovesMap,
    setShipMovesTimeline,
    showShipMovesLayer,
  ]);

  useEffect(() => {
    const needed =
      showMilitaryExercises ||
      showEastAsiaAdiz ||
      showChinaTaiwanIncidents ||
      showShipMovesLayer;
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || isEconomyViewer || !needed) return;
    let cancelled = false;
    const refresh = async () => {
      setCrossStraitSignalStatus((prev) => (prev === "idle" ? "loading" : prev));
      try {
        const response = await fetch("/api/cross-strait-signal", { cache: "no-store" });
        if (!response.ok) throw new Error(`cross-strait-signal HTTP ${response.status}`);
        const payload = (await response.json()) as CrossStraitSignalPayload;
        if (cancelled) return;
        setCrossStraitSignal(payload);
        // 전 원천·일부 원천이 실패하면 "훈련·ADIZ 0건 정상"이 아니라 미확인(error)으로 둔다
        const degraded =
          payload.ok === false || (Array.isArray(payload.errors) && payload.errors.length > 0);
        setCrossStraitSignalStatus(degraded ? "error" : "ok");
      } catch {
        if (!cancelled) setCrossStraitSignalStatus("error");
      }
    };
    void refresh();
    const stop = visibleInterval(() => void refresh(), 5 * 60_000);
    return () => {
      cancelled = true;
      stop();
    };
  }, [
    enabled,
    isEconomyViewer,
    paused,
    setCrossStraitSignal,
    setCrossStraitSignalStatus,
    showChinaTaiwanIncidents,
    showEastAsiaAdiz,
    showMilitaryExercises,
    showShipMovesLayer,
  ]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || isEconomyViewer || !showReefWatch) return;
    let cancelled = false;
    const refresh = async () => {
      setReefWatchStatus((prev) => (prev === "idle" ? "loading" : prev));
      try {
        const response = await fetch("/api/reefwatch", { cache: "no-store" });
        if (!response.ok) throw new Error(`reefwatch HTTP ${response.status}`);
        const payload = (await response.json()) as ReefWatchPayload;
        if (cancelled) return;
        setReefWatch(payload);
        const health = payload.sourceHealth.opensky.status;
        setReefWatchStatus(
          health === "error" || health === "rate_limited" ? "error" : "ok",
        );
      } catch {
        if (!cancelled) setReefWatchStatus("error");
      }
    };
    void refresh();
    // OpenSky: one combined-bbox request; server caches 90s — client every 3 min
    const stop = visibleInterval(() => void refresh(), 3 * 60_000);
    return () => {
      cancelled = true;
      stop();
    };
  }, [enabled, isEconomyViewer, paused, setReefWatch, setReefWatchStatus, showReefWatch]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || !showCyberIncidents) return;
    void refreshCyberEvents();
  }, [enabled, paused, refreshCyberEvents, showCyberIncidents]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || !showElectionEvents) return;
    void refreshElectionEvents();
  }, [enabled, paused, refreshElectionEvents, showElectionEvents]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || !shouldFetchGdeltFeed || !globeReady) {
      // 레이어가 캡·토글로 잠깐 꺼져도 스냅샷은 유지 (다시 켜면 바로 표시)
      return;
    }
    const cancel = runWhenIdle(() => {
      void refreshGdeltEvents();
    });
    return cancel;
  }, [enabled, globeReady, paused, refreshGdeltEvents, shouldFetchGdeltFeed]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || !shouldFetchGdeltFeed || !globeReady) return;
    return visibleInterval(() => {
      void refreshGdeltEvents();
    }, liveGdeltPollMs());
  }, [enabled, globeReady, paused, refreshGdeltEvents, shouldFetchGdeltFeed]);

  const refreshUkmto = useCallback(async (opts?: { force?: boolean }) => {
    if (OFF() || PAUSED()) return;
    if (
      !opts?.force &&
      shouldDeferLiveNetworkRefresh(isCameraMovingRef.current)
    ) {
      return;
    }
    setUkmtoStatus((prev) => (prev === "idle" ? "loading" : prev));
    try {
      const payload = await fetchClientJson<{ incidents?: UkmtoIncidentPoint[] }>("/api/ukmto", {
        ttlMs: 15_000,
      });
      if (!payload) throw new Error("ukmto 요청 실패");
      // 원천이 좌표를 잘못 적어 육지에 찍히는 경보(#248)는 detail·place로 해상 좌표를 복원한다.
      // 복원할 수 없으면 pinHidden — 목록·원문은 그대로 돌리고 지도 핀만 숨긴다.
      const repaired = Array.isArray(payload.incidents)
        ? payload.incidents.map((incident) => repairMaritimeAlert(incident))
        : payload.incidents;
      const next = reuseEmpty(repaired);
      setUkmtoIncidents((prev) => (sameContent(prev, next) ? prev : next));
      setUkmtoStatus((prev) => (prev === "ok" ? prev : "ok"));
    } catch {
      setUkmtoStatus("error");
    }
  }, [isCameraMovingRef, setUkmtoIncidents, setUkmtoStatus]);

  /**
   * UKMTO — cron이 15분 최소 간격으로 상류를 찌르고 D1에 적재한 걸 클라이언트는 읽기만 함.
   * 클라이언트도 15분마다 읽는다.
   * 지정학 입구 fly 중에는 defer로 첫 페치가 스킵되지 않도록 force + idle 재시도.
   */
  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused()) return;
    if (!showUkmtoIncidents) {
      setUkmtoIncidents((prev) => (prev.length === 0 ? prev : emptyArray<UkmtoIncidentPoint>()));
      setUkmtoStatus((prev) => (prev === "idle" ? prev : "idle"));
      return;
    }
    void refreshUkmto({ force: true });
    const retryMs = Math.max(ENTRY_GATE.zoomOutFlyMs, 1200) + 400;
    const retryTimer = window.setTimeout(() => {
      void refreshUkmto({ force: true });
    }, retryMs);
    const stopInterval = visibleInterval(() => {
      void refreshUkmto();
    }, 5 * 60 * 1000);
    return () => {
      window.clearTimeout(retryTimer);
      stopInterval();
    };
  }, [enabled, paused, refreshUkmto, setUkmtoIncidents, setUkmtoStatus, showUkmtoIncidents]);

  const refreshNavarea = useCallback(async (opts?: { force?: boolean }) => {
    if (OFF() || PAUSED()) return;
    if (
      !opts?.force &&
      shouldDeferLiveNetworkRefresh(isCameraMovingRef.current)
    ) {
      return;
    }
    setNavareaStatus((prev) => (prev === "idle" ? "loading" : prev));
    if (showLaunchHazards) setLaunchHazardsStatus((prev) => (prev === "idle" ? "loading" : prev));
    try {
      // 낙하 위험구역 레이어가 켜져 있으면 같은 응답의 launchHazards 와 FAA TFR/NOTAM 의 launchHazards 도 받는다.
      // 지구본·감시자·상황실 훅이 같은 주소를 동시에 불러도 요청은 한 번만 나가게 공유 캐시를 쓴다
      const [payload, notamPayload] = await Promise.all([
        fetchClientJson<{ launchHazards?: unknown } & Record<string, unknown>>("/api/navarea", {
          ttlMs: 15_000,
        }),
        showLaunchHazards
          ? fetchClientJson<{ launchHazards?: unknown }>("/api/notam", { ttlMs: 30_000 })
          : Promise.resolve(null),
      ]);
      if (!payload) throw new Error("navarea 요청 실패");
      const next = reuseEmpty(parseNavareaApiPayload(payload));
      setNavareaFeatures((prev) => (sameContent(prev, next) ? prev : next));
      setNavareaStatus((prev) => (prev === "ok" ? prev : "ok"));

      if (showLaunchHazards) {
        const notamHazards = notamPayload ? notamPayload.launchHazards : null;
        const merged = [
          ...parseLaunchHazardsApiPayload(payload.launchHazards),
          ...parseLaunchHazardsApiPayload(notamHazards),
        ];
        const nextHazards = reuseEmpty(merged);
        setLaunchHazards((prev) => (sameContent(prev, nextHazards) ? prev : nextHazards));
        setLaunchHazardsStatus((prev) => (prev === "ok" ? prev : "ok"));
      }
    } catch {
      setNavareaStatus("error");
      if (showLaunchHazards) setLaunchHazardsStatus("error");
    }
  }, [
    isCameraMovingRef,
    setLaunchHazards,
    setLaunchHazardsStatus,
    setNavareaFeatures,
    setNavareaStatus,
    showLaunchHazards,
  ]);

  /**
   * NAVAREA — cron 스냅샷을 뉴스 리듬으로 폴링 (liveNavareaPollMs).
   * 최신 in-force 경고 위주 · 상류 TXT는 Worker 30분 스로틀.
   * 낙하 위험구역 레이어만 켜 있어도 같은 스냅샷을 받는다.
   */
  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused()) return;
    if (!showNavareaWarnings && !showMilitaryWarningZones && !showLaunchHazards) {
      setNavareaFeatures((prev) => (prev.length === 0 ? prev : emptyArray<NavareaFeaturePoint>()));
      setNavareaStatus((prev) => (prev === "idle" ? prev : "idle"));
      setLaunchHazards((prev) => (prev.length === 0 ? prev : emptyArray<LaunchHazardPrecursor>()));
      setLaunchHazardsStatus((prev) => (prev === "idle" ? prev : "idle"));
      return;
    }
    void refreshNavarea({ force: true });
    const retryMs = Math.max(ENTRY_GATE.zoomOutFlyMs, 1200) + 400;
    const retryTimer = window.setTimeout(() => {
      void refreshNavarea({ force: true });
    }, retryMs);
    const stop = visibleInterval(() => {
      void refreshNavarea();
    }, liveNavareaPollMs());
    return () => {
      window.clearTimeout(retryTimer);
      stop();
    };
  }, [enabled, paused, refreshNavarea, setLaunchHazards, setLaunchHazardsStatus, setNavareaFeatures, setNavareaStatus, showLaunchHazards, showNavareaWarnings, showMilitaryWarningZones]);

  /** 군사 훈련 — 자동 경보용으로 레이어 OFF여도 폴링 */
  const refreshMilitaryExercises = useCallback(async (opts?: { force?: boolean }) => {
    if (OFF() || PAUSED()) return;
    if (
      !opts?.force &&
      shouldDeferLiveNetworkRefresh(isCameraMovingRef.current)
    ) {
      return;
    }
    setMilitaryExercisesStatus((prev) => (prev === "idle" ? "loading" : prev));
    try {
      const payload = await fetchClientJson<{ exercises?: MilitaryExercise[] }>(
        "/api/military-exercises",
        { ttlMs: 15_000 },
      );
      if (!payload) throw new Error("military-exercises 요청 실패");
      const next = reuseEmpty(Array.isArray(payload.exercises) ? payload.exercises : []);
      setMilitaryExercises((prev) => (sameContent(prev, next) ? prev : next));
      setMilitaryExercisesStatus((prev) => (prev === "ok" ? prev : "ok"));
    } catch {
      setMilitaryExercisesStatus("error");
    }
  }, [isCameraMovingRef, setMilitaryExercises, setMilitaryExercisesStatus]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || isEconomyViewer) return;
    void refreshMilitaryExercises({ force: true });
    /**
     * ⚠️ 여기에는 원래 cleanup이 아예 없었다 — isEconomyViewer/refresh가 바뀔 때마다
     * 인터벌이 하나씩 쌓이는 누수였다. visibleInterval의 반환값을 그대로 돌려주면
     * 정리와 탭 게이트가 동시에 해결된다. (P1-4)
     */
    return visibleInterval(() => {
      void refreshMilitaryExercises();
    }, 90 * 1000); // 엣지 캐시가 30초라 요청이 늘어도 서버 함수는 안 돈다 (시작값, 예전 3분)
  }, [enabled, isEconomyViewer, paused, refreshMilitaryExercises]);

  /**
   * 안보 직결 해상 경보 — useMaritimeAlertBriefs 훅으로 추출 (분리 3단계).
   * 상태·오퍼·양피지 핸들러는 src/components/globe/hooks/useMaritimeAlertBriefs.ts
   */
  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused()) return;
    if (!showFirmsFires) {
      firmsHasDataRef.current = false;
      setFirmsFires((prev) => (prev.length === 0 ? prev : emptyArray<FirmsFire>()));
      firmsBboxRef.current = "";
      return;
    }
    void refreshFirmsFires();
  }, [enabled, firmsBboxRef, paused, refreshFirmsFires, setFirmsFires, showFirmsFires]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || !showFirmsFires || (isCameraMoving && Date.now() >= immediateUntilRef.current)) return;
    const radiusDeg = VIEWPORT_RADIUS_BY_TIER[globeLod.tier];
    const bbox = viewToBbox(layerViewState, radiusDeg);
    const signature = `${bbox.west.toFixed(1)},${bbox.south.toFixed(1)},${bbox.east.toFixed(1)},${bbox.north.toFixed(1)}:${globeLod.tier}`;
    if (signature === firmsBboxRef.current) return;
    firmsBboxRef.current = signature;
    void refreshFirmsFires();
  }, [
    applyGeneration,
    enabled,
    firmsBboxRef,
    globeLod.tier,
    immediateUntilRef,
    isCameraMoving,
    layerViewState,
    paused,
    refreshFirmsFires,
    showFirmsFires,
  ]);

  useEffect(() => {
    if (!enabled || paused || isLiveGeoFeedPollingPaused() || !showFirmsFires) return;
    return visibleInterval(() => {
      void refreshFirmsFires();
    }, liveFirmsPollMs());
  }, [enabled, paused, refreshFirmsFires, showFirmsFires]);

  return {
    refreshCyberEvents,
    refreshElectionEvents,
    refreshGdeltEvents,
    refreshFirmsFires,
    refreshUkmto,
    refreshNavarea,
    refreshMilitaryExercises,
  };
}
