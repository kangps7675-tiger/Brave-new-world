"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { AisVessel, MilitaryAircraft, UsCarrier } from "@/data/geoTypes";
import type { ForeignCarrier } from "@/data/foreignCarriers";
import {
  gfwEventsToAisVessels,
  type GfwDarkFleetEvent,
} from "@/lib/globalFishingWatch";
import { isClientApiStubMode } from "@/lib/apiStubMode";
import { pickFairByCell, pickFairVesselsByCell } from "@/lib/aisGlobalSample";
import { decideCivFleet } from "@/lib/civFleetKeep";
import { dataPath } from "@/lib/dataProfile";
import { getGlobeLod } from "@/lib/globeLod";
import { filterCoreOperationalAircraft } from "@/lib/milAircraftRole";
import { recordLivePacket } from "@/lib/liveTelemetry";
import { createFirstCommitGate } from "@/lib/liveLayerStagger";
import { sameAircraftList, sameAisVesselList } from "@/lib/liveSnapshotDedupe";
import {
  detectTankerVipSurges,
  sameTankerVipSurgeList,
  type TankerVipSurge,
  type TankerVipTrailPoint,
} from "@/lib/tankerVipSurge";
import { mergeObservedSurgeTrails } from "@/lib/tankerSurgeTrails";
import {
  airTrafficDistNm,
  liveAirTrafficFetchMax,
  liveAirTrafficPollMs,
  liveAisFetchMax,
  liveAisPollMs,
  liveMilFetchMax,
  liveMilPollMs,
  liveUsCarriersPollMs,
  shouldDeferLiveNetworkRefresh,
} from "@/lib/liveRenderGuard";
import { visibleInterval } from "@/lib/visibleInterval";
import type { FeedFreshness } from "@/lib/feedFreshness";

/** 카메라가 움직여 건너뛴 새로고침을 다시 시도하는 간격(ms) */
const DEFER_RETRY_MS = 1_500;

/**
 * 카메라가 "움직이는 중"으로 이만큼 계속 잡히면 미루지 않고 받는다.
 * 움직임 플래그가 안 풀리거나(자동 순회·연속 fly) 매 프레임 다시 켜지면 선박·항공기가 영영 안 뜬다.
 */
const DEFER_MAX_MS = 8_000;

type LivePollKey = "ais" | "disguised" | "mil" | "civ";

/** 화면이 받은 피드의 기준 시각·스테일 여부 — 레이어 패널이 그대로 보여 준다 */
export type VesselAirFeedMeta = FeedFreshness & { demo?: boolean };

type UseLiveVesselAirPollingOptions = {
  isCameraMovingRef: MutableRefObject<boolean>;
  layerAltitudeRef: MutableRefObject<number>;
  layerCenterRef: MutableRefObject<{ lat: number; lng: number }>;
  isEconomyViewer: boolean;
  isConflictViewer: boolean;
  isLiveViewer: boolean;
  showAis: boolean;
  showDisguisedVessels: boolean;
  showMilitaryActivity: boolean;
  /** 군용기를 정찰·급유·수송·전투만 볼지 (기본 켜짐) */
  showMilitaryAirCoreOnly: boolean;
  showAirTraffic: boolean;
  showUsCarriers: boolean;
  setAisVessels: Dispatch<SetStateAction<AisVessel[]>>;
  setAisLoading: Dispatch<SetStateAction<boolean>>;
  setAisError: Dispatch<SetStateAction<string | null>>;
  setDisguisedVessels: Dispatch<SetStateAction<AisVessel[]>>;
  setDisguisedLoading: Dispatch<SetStateAction<boolean>>;
  setDisguisedError: Dispatch<SetStateAction<string | null>>;
  /** GFW 다크 선단 이벤트(위장선 마커 모양) — 토큰이 없으면 빈 배열 */
  setGfwDarkFleetVessels?: Dispatch<SetStateAction<AisVessel[]>>;
  setGfwDarkFleetAvailable?: Dispatch<SetStateAction<boolean>>;
  setMilAircraft: Dispatch<SetStateAction<MilitaryAircraft[]>>;
  setMilLoading: Dispatch<SetStateAction<boolean>>;
  setMilError: Dispatch<SetStateAction<string | null>>;
  /** 급유기·VIP 정부기 이상 집결 — 군용기 응답에서 계산한 것 */
  setTankerVipSurges: Dispatch<SetStateAction<TankerVipSurge[]>>;
  setCivAircraft: Dispatch<SetStateAction<MilitaryAircraft[]>>;
  setCivLoading: Dispatch<SetStateAction<boolean>>;
  setCivError: Dispatch<SetStateAction<string | null>>;
  setUsCarriers: Dispatch<SetStateAction<UsCarrier[]>>;
  setUsCarriersLoading: Dispatch<SetStateAction<boolean>>;
  /** `/api/us-carriers`가 함께 내려 주는 외국 항모·키로프급(시드 + D1 오버라이드 병합) */
  setForeignCarriers?: Dispatch<SetStateAction<ForeignCarrier[]>>;
  /** 응답의 실제 기준 시각·스테일 여부를 알린다 (레이어 패널 표시용) */
  onFeedStatus?: (key: "ais" | "mil" | "civ", meta: VesselAirFeedMeta) => void;
};

/**
 * AIS 선박(정상/위장) · ADS-B(군용/민간 항적) · 미 항모 라이브 폴링 — GlobeDashboard에서 추출 (분리 2단계).
 * 관측(Cesium) class=all·max=1000, 근접 densify(lat/lng/dist) 포함 — Dashboard 인라인과 동일.
 */
export function useLiveVesselAirPolling({
  isCameraMovingRef,
  layerAltitudeRef,
  layerCenterRef,
  isEconomyViewer,
  isConflictViewer,
  showAis,
  showDisguisedVessels,
  showMilitaryActivity,
  showMilitaryAirCoreOnly,
  showAirTraffic,
  showUsCarriers,
  setAisVessels,
  setAisLoading,
  setAisError,
  setDisguisedVessels,
  setDisguisedLoading,
  setDisguisedError,
  setGfwDarkFleetVessels,
  setGfwDarkFleetAvailable,
  setMilAircraft,
  setMilLoading,
  setMilError,
  setTankerVipSurges,
  setCivAircraft,
  setCivLoading,
  setCivError,
  setUsCarriers,
  setUsCarriersLoading,
  setForeignCarriers,
  onFeedStatus,
}: UseLiveVesselAirPollingOptions) {
  const retryTimersRef = useRef(new Map<LivePollKey, number>());
  const runnersRef = useRef<Partial<Record<LivePollKey, () => void | Promise<void>>>>({});

  /**
   * 부팅 직후에는 응답이 거의 같은 순간에 도착한다 — 레이어마다 첫 커밋만
   * 조금씩 늦춰 서로 다른 프레임에 앉힌다(두 번째 폴링부터는 즉시 반영).
   */
  const aisCommitRef = useRef(createFirstCommitGate("ais"));
  const milCommitRef = useRef(createFirstCommitGate("mil"));
  const civCommitRef = useRef(createFirstCommitGate("civ"));
  const carriersCommitRef = useRef(createFirstCommitGate("carriers"));
  const disguisedCommitRef = useRef(createFirstCommitGate("disguised"));

  /** 군용기 원본(전체) — 필터를 꺼도 다시 받지 않고 바로 펼칠 수 있게 들고 있는다. */
  const milAllRef = useRef<MilitaryAircraft[]>([]);
  /**
   * 집결 기체만의 세션 관측 궤적 — 폴링으로 실제로 받은 좌표만 기체별로 쌓는다.
   * D1 이력(adsb_track_history)이 없거나 늦을 때 궤적을 이어 주는 보완이며,
   * 여기에 좌표를 지어내 넣지는 않는다.
   */
  const tankerTrailBufferRef = useRef<Map<string, TankerVipTrailPoint[]>>(new Map());
  /** 전 세계 민간 항적을 마지막으로 꽉 채워 받은 시각과 대수 — 얇은 응답이 덮지 않게 비교한다 */
  const civFleetRef = useRef<{ at: number; count: number } | null>(null);
  const milCoreOnlyRef = useRef(showMilitaryAirCoreOnly);
  milCoreOnlyRef.current = showMilitaryAirCoreOnly;

  /**
   * 이미 한 번이라도 데이터를 받았는지 — 첫 로딩에만 loading 표시를 토글한다.
   * 매 폴링마다 set*Loading(true/false)을 왕복하면 대시보드가 폴링마다 두 번씩 다시 그려진다.
   */
  const aisLoadedRef = useRef(false);
  const milLoadedRef = useRef(false);
  const civLoadedRef = useRef(false);
  /** 응답을 기다리는 사이 레이어가 꺼졌는지 확인용 — 꺼졌으면 늦게 온 응답을 버린다 */
  const showAisRef = useRef(showAis);
  showAisRef.current = showAis;
  const showMilRef = useRef(showMilitaryActivity);
  showMilRef.current = showMilitaryActivity;
  const showCivRef = useRef(showAirTraffic);
  showCivRef.current = showAirTraffic;
  const showDisguisedRef = useRef(showDisguisedVessels);
  showDisguisedRef.current = showDisguisedVessels;
  const economyRef = useRef(isEconomyViewer);
  economyRef.current = isEconomyViewer;

  /**
   * 카메라 조작·백그라운드 탭이면 이번 새로고침을 미룬다.
   * 예전엔 그냥 버려서, 첫 로드·드래그 직후엔 다음 폴링(최대 ~1분)까지 항적이 비어 보였다.
   * 카메라 때문에 미룬 건 짧게 다시 시도하고, 숨겨진 탭은 복귀 시 되살린다(아래 effect).
   */
  const deferSinceRef = useRef(new Map<LivePollKey, number>());
  const deferOrRetry = useCallback(
    (key: LivePollKey): boolean => {
      if (!shouldDeferLiveNetworkRefresh(isCameraMovingRef.current)) {
        deferSinceRef.current.delete(key);
        return false;
      }
      if (typeof document !== "undefined" && document.hidden) return true;
      const since = deferSinceRef.current.get(key) ?? Date.now();
      deferSinceRef.current.set(key, since);
      if (Date.now() - since >= DEFER_MAX_MS) {
        deferSinceRef.current.delete(key);
        return false;
      }
      if (!retryTimersRef.current.has(key)) {
        const timer = window.setTimeout(() => {
          retryTimersRef.current.delete(key);
          void runnersRef.current[key]?.();
        }, DEFER_RETRY_MS);
        retryTimersRef.current.set(key, timer);
      }
      return true;
    },
    [isCameraMovingRef],
  );

  /** 마지막 AIS 요청의 카메라 — 이동하면 다시 받아 보는 해역이 비지 않게 한다 */
  const aisLastFetchRef = useRef<{
    lat: number;
    lng: number;
    tier: string;
    distNm: number;
    at: number;
  } | null>(null);

  const refreshAis = useCallback(async () => {
    if (!showAis) return;
    if (deferOrRetry("ais")) return;
    const firstLoad = !aisLoadedRef.current;
    if (firstLoad) setAisLoading(true);
    setAisError((prev) => (prev === null ? prev : null));

    try {
      const max = liveAisFetchMax();
      // 모드가 지정학 하나라 군함·상선 모두 받는다 (군/민은 레이어 토글로 거른다)
      const aisClass = "all";
      const alt = layerAltitudeRef.current;
      const lod = getGlobeLod(alt).tier;
      // 전 지구 말고는 카메라 주변을 따로 받는다 — 세계 표본만으로는 보고 있는 해역(호르무즈 등)이 비기 쉽다
      const nearDetail = lod !== "global";
      const center = layerCenterRef.current;
      const qs = new URLSearchParams({
        seconds: "8",
        max: String(max),
        class: aisClass,
        provider: "auto",
      });
      if (nearDetail && Number.isFinite(center.lat) && Number.isFinite(center.lng)) {
        qs.set("lat", String(center.lat));
        qs.set("lng", String(center.lng));
        qs.set("dist", String(airTrafficDistNm(alt)));
      }
      aisLastFetchRef.current = {
        lat: center.lat,
        lng: center.lng,
        tier: lod,
        distNm: nearDetail ? airTrafficDistNm(alt) : 0,
        at: Date.now(),
      };
      const response = await fetch(`/api/ais?${qs.toString()}`, { cache: "no-store" });
      const payload = (await response.json()) as {
        vessels?: AisVessel[];
        error?: string;
        waiting?: boolean;
        demo?: boolean;
        stale?: boolean;
        asOf?: string | null;
        receivedAt?: string;
      };

      if (!response.ok && !(payload.vessels && payload.vessels.length > 0)) {
        throw new Error(payload.error || `AIS 요청 실패: ${response.status}`);
      }

      // 전역뷰는 한 해역이 상한을 먹지 않도록 위경도 셀 균등 표본으로 고른다
      const shapeVessels = (list: AisVessel[]) =>
        lod === "global" ? pickFairVesselsByCell(list, max) : list.slice(0, max);
      let vessels = shapeVessels(payload.vessels || []);
      // military만 비면 all로 한 번 더 (체크 ON 보장)
      if (isConflictViewer && vessels.length === 0) {
        const retryQs = new URLSearchParams(qs);
        retryQs.set("class", "all");
        const retry = await fetch(`/api/ais?${retryQs.toString()}`, { cache: "no-store" });
        const retryPayload = (await retry.json()) as { vessels?: AisVessel[] };
        vessels = shapeVessels(retryPayload.vessels || []);
      }
      // 응답을 기다리는 사이 레이어가 꺼졌으면 버린다
      if (!showAisRef.current) return;
      aisCommitRef.current(() => {
        if (!showAisRef.current) return;
        aisLoadedRef.current = true;
        // 위치·식별자·상태가 직전과 같으면 setState를 건너뛴다 (같은 배열을 돌려주면 React가 리렌더를 건너뛴다)
        setAisVessels((prev) => (sameAisVesselList(prev, vessels) ? prev : vessels));
      });
      // 스테일·데모 응답은 "지금 받은 실시간"이 아니다 — 수신 점을 터뜨리지 않는다
      const stale = payload.stale === true || payload.demo === true;
      onFeedStatus?.("ais", {
        receivedAt: payload.receivedAt ?? null,
        asOf: payload.asOf ?? null,
        stale,
        demo: Boolean(payload.demo),
      });
      if (!stale) recordLivePacket("ais");
    } catch (error) {
      if (!showAisRef.current) return;
      const message = error instanceof Error ? error.message : "AIS 로드 실패";
      setAisError((prev) => (prev === message ? prev : message));
    } finally {
      if (firstLoad) setAisLoading(false);
    }
  }, [
    deferOrRetry,
    isConflictViewer,
    layerAltitudeRef,
    layerCenterRef,
    onFeedStatus,
    setAisError,
    setAisLoading,
    setAisVessels,
    showAis,
  ]);

  const refreshDisguisedVessels = useCallback(async () => {
    if (deferOrRetry("disguised")) return;
    setDisguisedLoading(true);
    setDisguisedError(null);
    try {
      const response = await fetch("/api/ais-disguised", { cache: "no-store" });
      const payload = (await response.json()) as {
        vessels?: AisVessel[];
        error?: string;
      };
      if (!response.ok || payload.error) {
        throw new Error(payload.error || `위장선박 요청 실패: ${response.status}`);
      }
      if (!showDisguisedRef.current) return;
      disguisedCommitRef.current(() => setDisguisedVessels(payload.vessels || []));
      // Global Fishing Watch 다크 선단 이벤트 — 토큰이 꺼져 있으면 available:false 로 조용히 빈 목록.
      // 서버 캐시(10분)가 1차 방어라 레이어를 켤 때만 한 번 부른다.
      try {
        const gfwRes = await fetch("/api/dark-fleet", { cache: "no-store" });
        const gfw = gfwRes.ok
          ? ((await gfwRes.json()) as {
              available?: boolean;
              events?: GfwDarkFleetEvent[];
            })
          : null;
        if (!showDisguisedRef.current) return;
        if (gfw?.available === true && Array.isArray(gfw.events)) {
          setGfwDarkFleetVessels?.(gfwEventsToAisVessels(gfw.events));
          setGfwDarkFleetAvailable?.(true);
        } else {
          setGfwDarkFleetVessels?.([]);
          setGfwDarkFleetAvailable?.(false);
        }
      } catch {
        // GFW 실패는 위장선 시드 표시를 막지 않는다 — 조용히 비활성
        setGfwDarkFleetVessels?.([]);
        setGfwDarkFleetAvailable?.(false);
      }
    } catch (error) {
      setDisguisedError(error instanceof Error ? error.message : "위장선박 로드 실패");
    } finally {
      setDisguisedLoading(false);
    }
  }, [deferOrRetry, setDisguisedError, setDisguisedLoading, setDisguisedVessels, setGfwDarkFleetAvailable, setGfwDarkFleetVessels]);

  const refreshMilAircraft = useCallback(async () => {
    if (isEconomyViewer || !showMilitaryActivity) return;
    if (deferOrRetry("mil")) return;
    const firstLoad = !milLoadedRef.current;
    if (firstLoad) setMilLoading(true);
    setMilError((prev) => (prev === null ? prev : null));

    try {
      const max = liveMilFetchMax();
      const response = await fetch(`/api/adsb-mil?max=${max}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        aircraft?: MilitaryAircraft[];
        error?: string;
        demo?: boolean;
        stub?: boolean;
        stale?: boolean;
        asOf?: string | null;
        receivedAt?: string;
        tankerVipSurges?: TankerVipSurge[];
      };

      if (!response.ok && !(payload.aircraft && payload.aircraft.length > 0)) {
        throw new Error(payload.error || `ADS-B mil 요청 실패: ${response.status}`);
      }

      if (economyRef.current || !showMilRef.current) return;
      const all = (payload.aircraft || []).slice(0, max);
      const nextList = milCoreOnlyRef.current ? filterCoreOperationalAircraft(all) : all;
      const stale = payload.stale === true || payload.demo === true;
      const nextSurges: TankerVipSurge[] =
        payload.demo || payload.stub || stale
          ? []
          : Array.isArray(payload.tankerVipSurges)
            ? payload.tankerVipSurges
            : detectTankerVipSurges(all);
      // 집결 기체의 궤적: D1 이력(서버) + 이 탭이 실제로 받은 좌표(세션 링버퍼)를 합친다
      let nextSurgesWithTrails = nextSurges;
      if (nextSurges.length > 0) {
        const observedAt = payload.asOf ?? payload.receivedAt ?? new Date().toISOString();
        nextSurgesWithTrails = mergeObservedSurgeTrails(
          nextSurges,
          tankerTrailBufferRef.current,
          observedAt,
        );
      } else if (tankerTrailBufferRef.current.size > 0) {
        tankerTrailBufferRef.current.clear();
      }
      milAllRef.current = all;
      milCommitRef.current(() => {
        if (economyRef.current || !showMilRef.current) return;
        milLoadedRef.current = true;
        setMilAircraft((prev) => (sameAircraftList(prev, nextList) ? prev : nextList));
        setTankerVipSurges((prev) =>
          sameTankerVipSurgeList(prev, nextSurgesWithTrails) ? prev : nextSurgesWithTrails,
        );
      });
      onFeedStatus?.("mil", {
        receivedAt: payload.receivedAt ?? null,
        asOf: payload.asOf ?? null,
        stale,
        demo: Boolean(payload.demo),
      });
      if (!stale) recordLivePacket("adsb");
    } catch (error) {
      if (economyRef.current || !showMilRef.current) return;
      const message = error instanceof Error ? error.message : "ADS-B mil 로드 실패";
      setMilError((prev) => (prev === message ? prev : message));
    } finally {
      if (firstLoad) setMilLoading(false);
    }
  }, [
    deferOrRetry,
    isEconomyViewer,
    onFeedStatus,
    setMilAircraft,
    setMilError,
    setMilLoading,
    setTankerVipSurges,
    showMilitaryActivity,
  ]);

  /** 필터를 바꾸면 받아 둔 목록에서 바로 다시 고른다 (새로 요청하지 않는다). */
  useEffect(() => {
    const all = milAllRef.current;
    if (all.length === 0) return;
    const nextList = showMilitaryAirCoreOnly ? filterCoreOperationalAircraft(all) : all;
    setMilAircraft((prev) => (sameAircraftList(prev, nextList) ? prev : nextList));
  }, [showMilitaryAirCoreOnly, setMilAircraft]);

  const refreshCivAircraft = useCallback(async () => {
    if (!showAirTraffic) return;
    if (deferOrRetry("civ")) return;
    const firstLoad = !civLoadedRef.current;
    if (firstLoad) setCivLoading(true);
    setCivError((prev) => (prev === null ? prev : null));

    try {
      const max = liveAirTrafficFetchMax();
      const alt = layerAltitudeRef.current;
      const lod = getGlobeLod(alt).tier;
      // 관측(Cesium): 전 지구 외에는 카메라 주변 OpenSky bbox densify.
      // MapLibre: 기존처럼 near/village만.
      const densify =
        (lod === "near" || lod === "village") &&
        Number.isFinite(layerCenterRef.current.lat) &&
        Number.isFinite(layerCenterRef.current.lng);
      const center = layerCenterRef.current;
      const qs = new URLSearchParams({ max: String(max) });
      if (densify) {
        qs.set("lat", String(center.lat));
        qs.set("lng", String(center.lng));
        qs.set("dist", String(airTrafficDistNm(alt)));
      }
      const response = await fetch(`/api/adsb-traffic?${qs.toString()}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        aircraft?: MilitaryAircraft[];
        error?: string;
        demo?: boolean;
        stale?: boolean;
        asOf?: string | null;
        receivedAt?: string;
      };

      if (!response.ok && !(payload.aircraft && payload.aircraft.length > 0)) {
        throw new Error(payload.error || `ADS-B traffic 요청 실패: ${response.status}`);
      }

      if (!showCivRef.current) return;
      const next =
        lod === "global"
          ? pickFairByCell(payload.aircraft || [], max)
          : (payload.aircraft || []).slice(0, max);
      const stale = payload.stale === true || payload.demo === true;
      onFeedStatus?.("civ", {
        receivedAt: payload.receivedAt ?? null,
        asOf: payload.asOf ?? null,
        stale,
        demo: Boolean(payload.demo),
      });
      if (!stale) recordLivePacket("adsb");
      if (!densify) {
        const prev = civFleetRef.current;
        const now = Date.now();
        const verdict = decideCivFleet({
          prevCount: prev?.count ?? 0,
          prevAt: prev?.at ?? null,
          nextCount: next.length,
          nextIsDemo: Boolean(payload.demo),
          now,
        });
        if (verdict === "take") {
          civCommitRef.current(() => {
            if (!showCivRef.current) return;
            civLoadedRef.current = true;
            setCivAircraft((prevList) =>
              sameAircraftList(prevList, next) ? prevList : next,
            );
          });
          civFleetRef.current = payload.demo ? null : { at: now, count: next.length };
        }
      } else {
        // 근접 densify: 로컬 응답을 앞에 두어 slice가 새 기체를 자르지 않게 한다.
        civCommitRef.current(() => {
          if (!showCivRef.current) return;
          civLoadedRef.current = true;
          setCivAircraft((prevList) => {
            const localHex = new Set(next.map((ac) => ac.hex.toLowerCase()));
            const fillers = prevList.filter((ac) => !localHex.has(ac.hex.toLowerCase()));
            const merged = [...next, ...fillers].slice(0, Math.max(max, next.length));
            return sameAircraftList(prevList, merged) ? prevList : merged;
          });
        });
      }
    } catch (error) {
      if (!showCivRef.current) return;
      const message = error instanceof Error ? error.message : "민간 항적 로드 실패";
      setCivError((prev) => (prev === message ? prev : message));
    } finally {
      if (firstLoad) setCivLoading(false);
    }
  }, [
    deferOrRetry,
    layerAltitudeRef,
    layerCenterRef,
    onFeedStatus,
    setCivAircraft,
    setCivError,
    setCivLoading,
    showAirTraffic,
  ]);

  const refreshUsCarriers = useCallback(async () => {
    if (shouldDeferLiveNetworkRefresh(isCameraMovingRef.current)) return;
    setUsCarriersLoading(true);
    try {
      let response: Response;
      if (isClientApiStubMode()) {
        response = await fetch(dataPath("us-carriers.json"), { cache: "no-store" });
      } else {
        response = await fetch("/api/us-carriers", { cache: "no-store" });
        if (!response.ok) {
          response = await fetch(dataPath("us-carriers.json"), { cache: "no-store" });
        }
      }
      const payload = (await response.json()) as {
        carriers?: UsCarrier[];
        foreignCarriers?: ForeignCarrier[];
        updatedAt?: string;
        error?: string;
      };
      if (!response.ok || payload.error) {
        throw new Error(payload.error || "항모 데이터 로드 실패");
      }
      carriersCommitRef.current(() => {
        setUsCarriers(payload.carriers || []);
        if (
          setForeignCarriers &&
          Array.isArray(payload.foreignCarriers) &&
          payload.foreignCarriers.length > 0
        ) {
          setForeignCarriers(payload.foreignCarriers);
        }
      });
    } catch {
      // 마지막 성공 스냅샷 유지
    } finally {
      setUsCarriersLoading(false);
    }
  }, [isCameraMovingRef, setForeignCarriers, setUsCarriers, setUsCarriersLoading]);

  runnersRef.current = {
    ais: refreshAis,
    disguised: refreshDisguisedVessels,
    mil: refreshMilAircraft,
    civ: refreshCivAircraft,
  };

  useEffect(() => {
    const timers = retryTimersRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  /** 숨겨졌던 탭이 돌아오면 다음 폴링을 기다리지 말고 바로 갱신 */
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden) return;
      if (showAis) void refreshAis();
      if (!isEconomyViewer && showMilitaryActivity) void refreshMilAircraft();
      if (showAirTraffic) void refreshCivAircraft();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [
    isEconomyViewer,
    refreshAis,
    refreshCivAircraft,
    refreshMilAircraft,
    showAirTraffic,
    showAis,
    showMilitaryActivity,
  ]);

  useEffect(() => {
    if (!showAis) return;
    void refreshAis();
    // 배경 탭에서는 인터벌을 통째로 멈춘다 — 돌아오면 위 visibilitychange 가 한 번 바로 갱신한다
    const stopPoll = visibleInterval(
      () => {
        void refreshAis();
      },
      liveAisPollMs(),
      { immediateOnResume: false },
    );
    // 카메라가 멈춘 지 한참 뒤에만, 받아 둔 범위를 벗어났을 때 그 해역을 다시 받는다.
    // 줌인은 이미 받은 범위 안이라 다시 받지 않는다(줌 도중 3,000척을 반복해 받으면 화면이 버벅인다).
    let lastMovingAt = Date.now();
    const stopFollow = visibleInterval(
      () => {
        if (isCameraMovingRef.current) {
          lastMovingAt = Date.now();
          return;
        }
        if (Date.now() - lastMovingAt < 1_500) return;
        const last = aisLastFetchRef.current;
        if (last && Date.now() - last.at < 12_000) return;
        const alt = layerAltitudeRef.current;
        const tier = getGlobeLod(alt).tier;
        const center = layerCenterRef.current;
        if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng)) return;
        const needNm = tier === "global" ? Infinity : airTrafficDistNm(alt);
        let refetch = !last;
        if (last && !refetch) {
          const haveNm = last.distNm > 0 ? last.distNm : Infinity;
          if (needNm > haveNm) {
            refetch = true; // 줌아웃 — 받아 둔 범위보다 넓게 보고 있다
          } else if (haveNm !== Infinity) {
            const dLat = (center.lat - last.lat) * 60;
            const dLng = (center.lng - last.lng) * 60 * Math.cos((center.lat * Math.PI) / 180);
            refetch = Math.hypot(dLat, dLng) > haveNm * 0.4; // 다른 해역으로 이동
          }
        }
        if (refetch) void refreshAis();
      },
      2_500,
      { immediateOnResume: false },
    );
    return () => {
      stopPoll();
      stopFollow();
    };
  }, [isCameraMovingRef, layerAltitudeRef, layerCenterRef, refreshAis, showAis]);

  useEffect(() => {
    if (isEconomyViewer || !showDisguisedVessels) {
      setDisguisedVessels([]);
      setGfwDarkFleetVessels?.([]);
      setGfwDarkFleetAvailable?.(false);
      return;
    }
    void refreshDisguisedVessels();
  }, [
    isEconomyViewer,
    refreshDisguisedVessels,
    setDisguisedVessels,
    setGfwDarkFleetAvailable,
    setGfwDarkFleetVessels,
    showDisguisedVessels,
  ]);

  useEffect(() => {
    if (isEconomyViewer || !showMilitaryActivity) {
      milAllRef.current = [];
      tankerTrailBufferRef.current.clear();
      setMilAircraft((prev) => (prev.length === 0 ? prev : []));
      // 레이어를 끄면 낡은 집결 배지가 남지 않게 같이 비운다
      setTankerVipSurges((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    void refreshMilAircraft();
    return visibleInterval(
      () => {
        void refreshMilAircraft();
      },
      liveMilPollMs(),
      { immediateOnResume: false },
    );
  }, [
    isEconomyViewer,
    refreshMilAircraft,
    setMilAircraft,
    setTankerVipSurges,
    showMilitaryActivity,
  ]);

  useEffect(() => {
    if (!showAirTraffic) {
      civFleetRef.current = null;
      setCivAircraft((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    void refreshCivAircraft();
    return visibleInterval(
      () => {
        void refreshCivAircraft();
      },
      liveAirTrafficPollMs(),
      { immediateOnResume: false },
    );
  }, [refreshCivAircraft, setCivAircraft, showAirTraffic]);

  useEffect(() => {
    // 지경학에서는 항모·항구 위치 레이어/폴링 비활성
    if (isEconomyViewer || !showUsCarriers) return;
    void refreshUsCarriers();
    return visibleInterval(
      () => {
        void refreshUsCarriers();
      },
      liveUsCarriersPollMs(),
      { immediateOnResume: false },
    );
  }, [isEconomyViewer, refreshUsCarriers, showUsCarriers]);

  return {
    refreshAis,
    refreshDisguisedVessels,
    refreshMilAircraft,
    refreshCivAircraft,
    refreshUsCarriers,
  };
}
