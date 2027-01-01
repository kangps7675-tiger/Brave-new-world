"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import type { AisVessel, MilitaryAircraft, TransportPath } from "@/data/geoTypes";
import type { Selection } from "@/components/globe/types";
import type { ObserveLiveTrackKind, ObserveLiveTrackSpec } from "@/lib/cesiumTrackedEntity";
import type { NeptunLiveThreat } from "@/lib/neptun";
import {
  GEV_AIR_TRAIL_COLOR,
  GEV_AIS_TRAIL_COLOR,
  GEV_MIL_ACCENT,
  GEV_NEPTUN_TRAIL_COLOR,
  appendTrailPoint,
  deadReckonLatLng,
  findNearbyContacts,
  formatAircraftHud,
  formatAisHud,
  formatNeptunHud,
  kmhToKnots,
  neptunTrackHeightM,
  syncAircraftSelection,
  syncAisSelection,
  syncNeptunSelection,
  trailToTransportPath,
  type GevContactRow,
  type GevHudLines,
  type GevTrailPoint,
} from "@/lib/gevLiveTrack";
import { visibleInterval } from "@/lib/visibleInterval";

type FlyToFn = (
  lat: number,
  lng: number,
  altitude?: number,
  durationMs?: number,
  camera?: { pitch?: number; bearing?: number },
) => void;

type TrackFix = {
  lat: number;
  lng: number;
  speedKn: number | null;
  courseDeg: number | null;
  at: number;
  kind: ObserveLiveTrackKind;
  id: string;
  entityId: string;
  /** globe.gl altitude 단위 — MapLibre flyTo 폴백용 */
  altitude: number;
  /** Cesium 엔티티 높이(m) */
  heightM: number;
};

type Options = {
  selected: Selection | null;
  setSelected: (next: Selection | null) => void;
  aisVessels: AisVessel[];
  milAircraft: MilitaryAircraft[];
  civAircraft: MilitaryAircraft[];
  neptunThreats?: NeptunLiveThreat[];
  flyTo: FlyToFn;
  /**
   * 관측(Cesium) 모드 전용. 있으면 2Hz flyTo chase 대신 trackedEntity follow.
   * MapLibre 모드에서는 생략.
   */
  setLiveTrackFollow?: (spec: ObserveLiveTrackSpec | null) => void;
  /** Cesium viewer ready — 부팅 전에 선택한 추적을 ready 후 재push */
  cesiumTrackReady?: boolean;
  /** 사용자 드래그 중이면 추적 카메라 일시 정지 */
  isCameraMovingRef: MutableRefObject<boolean>;
  labelLanguage: "ko" | "en";
};

function aircraftHeightM(ac: MilitaryAircraft): number {
  const ft = ac.altitudeGeom ?? ac.altitude ?? 10_000;
  return Math.max(200, ft * 0.3048);
}

function aircraftEntityId(
  ac: MilitaryAircraft,
  traffic: "military" | "civil" | undefined,
): string {
  const hex = ac.hex || ac.id;
  return traffic === "civil" ? `civ:${hex}` : `mil:${hex}`;
}

function neptunLatLng(threat: NeptunLiveThreat): { lat: number; lng: number } {
  return {
    lat: threat.predictedLat ?? threat.lat,
    lng: threat.predictedLon ?? threat.lon,
  };
}

function neptunCourseDeg(threat: NeptunLiveThreat): number | null {
  const raw =
    threat.predictedHeading ?? threat.velocity?.bearingDeg ?? threat.heading;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

/**
 * GEV식 클릭-투-트랙: AIS · OpenSky/ADS-B · NEPTUN.
 * Cesium에서는 trackedEntity 줌인+팔로우, MapLibre에서는 flyTo DR.
 */
export function useGevLiveTrack({
  selected,
  setSelected,
  aisVessels,
  milAircraft,
  civAircraft,
  neptunThreats = [],
  flyTo,
  setLiveTrackFollow,
  cesiumTrackReady = false,
  isCameraMovingRef,
  labelLanguage,
}: Options) {
  const [tracking, setTracking] = useState(false);
  const [trail, setTrail] = useState<GevTrailPoint[]>([]);
  const [stale, setStale] = useState(false);
  const [followCamera, setFollowCamera] = useState(true);
  const fixRef = useRef<TrackFix | null>(null);
  const setLiveTrackFollowRef = useRef(setLiveTrackFollow);
  setLiveTrackFollowRef.current = setLiveTrackFollow;

  const trackId =
    selected?.kind === "ais"
      ? `ais:${selected.item.mmsi}`
      : selected?.kind === "mil"
        ? `mil:${selected.item.hex}:${selected.traffic ?? "military"}`
        : selected?.kind === "neptun-threat"
          ? `neptun:${selected.item.id}`
          : null;

  // 선택 시 추적 시작 · 해제 시 리셋
  useEffect(() => {
    if (
      !trackId ||
      !selected ||
      (selected.kind !== "ais" &&
        selected.kind !== "mil" &&
        selected.kind !== "neptun-threat")
    ) {
      setTracking(false);
      setTrail([]);
      setStale(false);
      fixRef.current = null;
      setLiveTrackFollowRef.current?.(null);
      return;
    }
    setTracking(true);
    setFollowCamera(true);
    setStale(false);
    if (selected.kind === "ais") {
      const v = selected.item;
      fixRef.current = {
        lat: v.lat,
        lng: v.lng,
        speedKn: v.speedOverGround,
        courseDeg: v.trueHeading ?? v.courseOverGround,
        at: Date.now(),
        kind: "ais",
        id: v.mmsi,
        entityId: `ais:${v.mmsi}`,
        altitude: 0.45,
        heightM: 1_200,
      };
      setTrail([{ lat: v.lat, lng: v.lng, t: Date.now() }]);
    } else if (selected.kind === "mil") {
      const ac = selected.item;
      fixRef.current = {
        lat: ac.lat,
        lng: ac.lng,
        speedKn: ac.groundSpeed,
        courseDeg: ac.track ?? ac.trueHeading,
        at: Date.now(),
        kind: "aircraft",
        id: ac.hex,
        entityId: aircraftEntityId(ac, selected.traffic),
        altitude: 0.55,
        heightM: aircraftHeightM(ac),
      };
      setTrail([{ lat: ac.lat, lng: ac.lng, t: Date.now() }]);
    } else {
      const threat = selected.item;
      const { lat, lng } = neptunLatLng(threat);
      fixRef.current = {
        lat,
        lng,
        speedKn: kmhToKnots(threat.velocity?.speedKmh),
        courseDeg: neptunCourseDeg(threat),
        at: Date.now(),
        kind: "neptun",
        id: threat.id,
        entityId: `neptun:${threat.id}`,
        altitude: 0.5,
        heightM: neptunTrackHeightM(threat.type, threat),
      };
      setTrail([{ lat, lng, t: Date.now() }]);
    }
  }, [trackId]); // eslint-disable-line react-hooks/exhaustive-deps -- identity-only reset

  // 폴링 배열 ↔ 선택 스냅샷 동기화 + 트레일 append
  useEffect(() => {
    if (!tracking || !selected) return;
    if (selected.kind === "ais") {
      const { item, stale: isStale } = syncAisSelection(selected.item, aisVessels);
      setStale(isStale);
      if (isStale) return;
      const prev = selected.item;
      const moved =
        prev.lat !== item.lat ||
        prev.lng !== item.lng ||
        prev.speedOverGround !== item.speedOverGround ||
        prev.trueHeading !== item.trueHeading ||
        prev.shipName !== item.shipName;
      if (moved) {
        setSelected({ kind: "ais", item });
        setTrail((t) => appendTrailPoint(t, item.lat, item.lng));
      }
      fixRef.current = {
        lat: item.lat,
        lng: item.lng,
        speedKn: item.speedOverGround,
        courseDeg: item.trueHeading ?? item.courseOverGround,
        at: Date.now(),
        kind: "ais",
        id: item.mmsi,
        entityId: `ais:${item.mmsi}`,
        altitude: 0.45,
        heightM: 1_200,
      };
      return;
    }
    if (selected.kind === "mil") {
      const synced = syncAircraftSelection(selected.item, milAircraft, civAircraft);
      setStale(synced.stale);
      if (synced.stale) return;
      const prev = selected.item;
      const moved =
        prev.lat !== synced.item.lat ||
        prev.lng !== synced.item.lng ||
        prev.groundSpeed !== synced.item.groundSpeed ||
        prev.track !== synced.item.track ||
        prev.callsign !== synced.item.callsign ||
        prev.altitude !== synced.item.altitude;
      if (moved) {
        setSelected({ kind: "mil", item: synced.item, traffic: synced.traffic });
        setTrail((t) => appendTrailPoint(t, synced.item.lat, synced.item.lng));
      }
      fixRef.current = {
        lat: synced.item.lat,
        lng: synced.item.lng,
        speedKn: synced.item.groundSpeed,
        courseDeg: synced.item.track ?? synced.item.trueHeading,
        at: Date.now(),
        kind: "aircraft",
        id: synced.item.hex,
        entityId: aircraftEntityId(synced.item, synced.traffic),
        altitude: 0.55,
        heightM: aircraftHeightM(synced.item),
      };
      return;
    }
    if (selected.kind === "neptun-threat") {
      const { item, stale: isStale } = syncNeptunSelection(selected.item, neptunThreats);
      setStale(isStale);
      if (isStale) return;
      const prev = selected.item;
      const nextPos = neptunLatLng(item);
      const prevPos = neptunLatLng(prev);
      const moved =
        prevPos.lat !== nextPos.lat ||
        prevPos.lng !== nextPos.lng ||
        prev.velocity?.speedKmh !== item.velocity?.speedKmh ||
        prev.heading !== item.heading ||
        prev.title !== item.title;
      if (moved) {
        setSelected({ kind: "neptun-threat", item });
        setTrail((t) => appendTrailPoint(t, nextPos.lat, nextPos.lng));
      }
      fixRef.current = {
        lat: nextPos.lat,
        lng: nextPos.lng,
        speedKn: kmhToKnots(item.velocity?.speedKmh),
        courseDeg: neptunCourseDeg(item),
        at: Date.now(),
        kind: "neptun",
        id: item.id,
        entityId: `neptun:${item.id}`,
        altitude: 0.5,
        heightM: neptunTrackHeightM(item.type, item),
      };
    }
  }, [aisVessels, milAircraft, civAircraft, neptunThreats, tracking]); // eslint-disable-line react-hooks/exhaustive-deps -- poll sync only

  // Cesium trackedEntity follow — fix/follow 변경 시 스펙 push
  useEffect(() => {
    const push = setLiveTrackFollowRef.current;
    if (!push) return;
    if (!tracking || !fixRef.current) {
      push(null);
      return;
    }
    const fix = fixRef.current;
    push({
      entityId: fix.entityId,
      kind: fix.kind,
      follow: followCamera,
      lat: fix.lat,
      lng: fix.lng,
      heightM: fix.heightM,
      speedKn: fix.speedKn,
      courseDeg: fix.courseDeg,
    });
  }, [
    tracking,
    followCamera,
    selected,
    aisVessels,
    milAircraft,
    civAircraft,
    neptunThreats,
    stale,
    cesiumTrackReady,
  ]);

  // MapLibre 폴백: DR 카메라 추적 (~2 Hz)
  useEffect(() => {
    if (setLiveTrackFollowRef.current) return;
    if (!tracking || !followCamera) return;
    const tick = () => {
      const fix = fixRef.current;
      if (!fix || isCameraMovingRef.current) return;
      const dt = (Date.now() - fix.at) / 1000;
      const pos = deadReckonLatLng(fix.lat, fix.lng, fix.speedKn, fix.courseDeg, Math.min(dt, 90));
      const bearing = fix.courseDeg ?? undefined;
      flyTo(pos.lat, pos.lng, fix.altitude, 450, {
        pitch: fix.kind === "aircraft" || fix.kind === "neptun" ? 52 : 48,
        bearing: bearing != null ? bearing - 90 : undefined,
      });
    };
    tick();
    return visibleInterval(tick, 2000);
  }, [tracking, followCamera, flyTo, isCameraMovingRef]);

  // 언마운트·모드 전환 시 Cesium 추적 해제
  useEffect(() => {
    return () => {
      setLiveTrackFollowRef.current?.(null);
    };
  }, []);

  const hud: GevHudLines | null = useMemo(() => {
    if (!tracking || !selected) return null;
    if (selected.kind === "ais") {
      return formatAisHud(selected.item, { lang: labelLanguage, stale });
    }
    if (selected.kind === "mil") {
      return formatAircraftHud(selected.item, {
        traffic: selected.traffic,
        stale,
      });
    }
    if (selected.kind === "neptun-threat") {
      return formatNeptunHud(selected.item, { lang: labelLanguage, stale });
    }
    return null;
  }, [tracking, selected, labelLanguage, stale]);

  const trackPath: TransportPath | null = useMemo(() => {
    if (!tracking || trail.length < 2 || !selected) return null;
    if (selected.kind === "ais") {
      return trailToTransportPath(trail, {
        id: `gev-trail-ais-${selected.item.mmsi}`,
        name: selected.item.shipName || selected.item.mmsi,
        accentColor: GEV_AIS_TRAIL_COLOR,
      });
    }
    if (selected.kind === "mil") {
      return trailToTransportPath(trail, {
        id: `gev-trail-ac-${selected.item.hex}`,
        name: selected.item.callsign || selected.item.hex,
        accentColor:
          selected.traffic === "civil" ? GEV_AIR_TRAIL_COLOR : GEV_MIL_ACCENT,
      });
    }
    if (selected.kind === "neptun-threat") {
      return trailToTransportPath(trail, {
        id: `gev-trail-neptun-${selected.item.id}`,
        name: selected.item.title || selected.item.id,
        accentColor: GEV_NEPTUN_TRAIL_COLOR,
      });
    }
    return null;
  }, [tracking, trail, selected]);

  const contacts: GevContactRow[] = useMemo(() => {
    if (!tracking || !selected) return [];
    if (selected.kind === "neptun-threat") {
      // NEPTUN은 공중 위협 전용 — AIS/ADS-B 컨택트 로스터는 생략
      return [];
    }
    const center =
      selected.kind === "ais"
        ? selected.item
        : selected.kind === "mil"
          ? selected.item
          : null;
    if (!center) return [];
    const excludeId =
      selected.kind === "ais"
        ? selected.item.mmsi
        : selected.kind === "mil"
          ? selected.item.hex
          : "";
    return findNearbyContacts({
      centerLat: center.lat,
      centerLng: center.lng,
      excludeId,
      ais: aisVessels,
      military: milAircraft,
      civil: civAircraft,
    });
  }, [tracking, selected, aisVessels, milAircraft, civAircraft]);

  const stopTracking = useCallback(() => {
    setTracking(false);
    setTrail([]);
    setFollowCamera(false);
    fixRef.current = null;
    setLiveTrackFollowRef.current?.(null);
  }, []);

  const toggleFollow = useCallback(() => {
    setFollowCamera((v) => !v);
  }, []);

  return {
    tracking,
    followCamera,
    hud,
    trackPath,
    contacts,
    stale,
    stopTracking,
    toggleFollow,
    setFollowCamera,
  };
}
