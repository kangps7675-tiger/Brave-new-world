"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import type { AisVessel } from "@/data/geoTypes";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { MaritimeAlertOffer } from "@/components/MaritimeAlertOfferBanner";
import {
  buildLaunchHazardBriefingContent,
  buildNavareaBriefingContent,
  buildMilitaryZoneBriefingContent,
  isSecurityCriticalNavarea,
  isUkmtoOfferWorthy,
  localizeNavareaDisplayText,
  type NavareaBriefingContent,
} from "@/lib/navareaSecurity";
import type { LaunchHazardZone } from "@/lib/launchHazardZones";
import type { MilitaryWarningZone } from "@/lib/militaryZonePolygons";
import {
  buildUkmtoBriefingContent,
  localizeUkmtoIncidentType,
  localizeUkmtoPlaceText,
  type UkmtoBriefingContent,
  type UkmtoIncidentPoint,
} from "@/lib/ukmtoHatch";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import {
  EMPTY_AUTO_ALERT_BASELINE,
  resolveAutoAlertKeys,
  type AutoAlertBaseline,
} from "@/lib/autoAlertBaseline";
import {
  createNewIntakeTracker,
  ukmtoAlertKeys,
  type NewIntakeTracker,
} from "@/lib/tacticalIntake";
import { playNewIntakeBeep } from "@/lib/tacticalSounds";
import { isValidUkmtoAlertCoords, planUkmtoAlertOpen } from "@/lib/ukmtoAlertFocus";
import { isUkmtoFresh } from "@/lib/liveDesk/ukmtoDesk";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";

type FlyToFn = (
  lat: number,
  lng: number,
  altitude?: number,
  durationMs?: number,
  camera?: { pitch?: number; bearing?: number },
) => void;

type MaritimeOfferPayload = {
  source: "navarea" | "ukmto";
  navarea?: NavareaFeaturePoint;
  ukmto?: UkmtoIncidentPoint;
};

type UseMaritimeAlertBriefsOptions = {
  /** 오퍼 자동 점화 정지 (지경학·게이트·등불·공습 UI 등 외부 조건) */
  paused: boolean;
  labelLanguage: LabelLanguage;
  showNavareaWarnings: boolean;
  /** 군사훈련 통제구역 브리프도 같은 패널을 쓰므로 둘 중 하나가 켜져 있으면 남긴다 */
  showMilitaryWarningZones: boolean;
  /** 미사일·발사체 낙하 위험구역 브리프 — 같은 양피지 패널을 쓴다 */
  showLaunchHazards: boolean;
  showUkmtoIncidents: boolean;
  /** UKMTO 스냅샷을 한 번이라도 받았는가 — 로딩 전 빈 배열을 기준선으로 오인하지 않게 */
  ukmtoLoaded?: boolean;
  navareaFeatures: NavareaFeaturePoint[];
  ukmtoIncidents: UkmtoIncidentPoint[];
  /** 현재 수신 AIS — UKMTO 브리핑에 선박 교차 대조를 붙인다 */
  aisVessels?: AisVessel[];
  flyTo: FlyToFn;
  /**
   * 「먼저 날아간 뒤 → 창」 시퀀스(hooks/useFlyThenOpen). 주면 UKMTO·NAVAREA·군사훈련 통제구역
   * 브리프도 지도가 그 좌표로 날아가 착지하고 타겟 펄스를 두른 뒤 열린다.
   * 없으면 예전처럼 900ms 비행 + 780ms 타이머로 연다.
   */
  flyThenOpen?: (req: {
    coords?: { lat?: number | null; lng?: number | null } | null;
    open: () => void;
    altitude?: number;
    pitch?: number;
    bearing?: number;
    /** 지금 고도를 유지하지 않고 altitude 로 줌인 */
    zoomIn?: boolean;
  }) => void;
  /** 초경량 모드 — UKMTO 알림 비행을 긴 애니메이션 없이 즉시 이동으로 */
  liteMode?: boolean;
  patchLayerPrefsSoft: (patch: Partial<LayerPrefs>) => void;
  layerPrefsLiveRef: MutableRefObject<LayerPrefs>;
  skipNextGlobeClickRef: MutableRefObject<boolean>;
  /**
   * 위성(Cesium) — 동의 배너 대신 신속속보형 양피지 자동 타전.
   * 첫 스냅샷은 seen만 채움.
   */
};

/**
 * 해상 경보(UKMTO 피습 · NAVAREA 훈련·미사일) — GlobeDashboard에서 추출 (분리 3단계).
 *
 * - 클릭/수락 → fly → 전보음 양피지 (공습·허브 브리프와 동일 리듬)
 * - 신규 안보 직결 경보 등장 시 동의 창(offer). 첫 스냅샷은 seen만 채우고 팝업 안 띄움.
 */
export function useMaritimeAlertBriefs({
  paused,
  labelLanguage,
  showNavareaWarnings,
  showMilitaryWarningZones,
  showLaunchHazards,
  showUkmtoIncidents,
  ukmtoLoaded = false,
  navareaFeatures,
  ukmtoIncidents,
  aisVessels,
  flyTo,
  flyThenOpen,
  liteMode = false,
  patchLayerPrefsSoft,
  layerPrefsLiveRef,
  skipNextGlobeClickRef,
}: UseMaritimeAlertBriefsOptions) {
  const aisVesselsRef = useRef<AisVessel[] | undefined>(aisVessels);
  aisVesselsRef.current = aisVessels;
  const [ukmtoBriefing, setUkmtoBriefing] = useState<UkmtoBriefingContent | null>(null);
  const ukmtoBriefTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * UKMTO 피격 알림 「예」 → 비행·줌인 뒤 여는 전용 공식 공문 A4.
   * 기존 양피지 브리프(ukmtoBriefing — 해칭 클릭)와 나란히 둔다.
   */
  const [ukmtoA4Incident, setUkmtoA4Incident] = useState<UkmtoIncidentPoint | null>(null);
  const ukmtoA4TimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [navareaBriefing, setNavareaBriefing] = useState<NavareaBriefingContent | null>(null);
  const navareaBriefTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [maritimeOffer, setMaritimeOffer] = useState<MaritimeAlertOffer | null>(null);
  const maritimeOfferPayloadRef = useRef<MaritimeOfferPayload | null>(null);
  const maritimeOfferBusyRef = useRef(false);
  const seenMaritimeAlertKeysRef = useRef<AutoAlertBaseline>(EMPTY_AUTO_ALERT_BASELINE);
  /** 신규 UKMTO 최초 포착 비프 — 첫 스냅샷은 기준선으로만 쓰고 조용히 지나간다 */
  const ukmtoIntakeRef = useRef<NewIntakeTracker | null>(null);
  if (ukmtoIntakeRef.current == null) ukmtoIntakeRef.current = createNewIntakeTracker();

  /** UKMTO 빗금 클릭 — fly → 전보음 양피지 */
  const openUkmtoBrief = useCallback(
    (incident: UkmtoIncidentPoint) => {
      skipNextGlobeClickRef.current = true;
      if (ukmtoBriefTimerRef.current != null) {
        clearTimeout(ukmtoBriefTimerRef.current);
        ukmtoBriefTimerRef.current = null;
      }
      setUkmtoBriefing(null);
      setNavareaBriefing(null);
      setMaritimeOffer(null);
      const show = () => {
        setUkmtoBriefing(
          buildUkmtoBriefingContent(incident, labelLanguage, aisVesselsRef.current),
        );
      };
      // 좌표가 없거나 (0,0)이면 엉뚱한 곳으로 날리지 않고 양피지만 연다
      if (!isValidUkmtoAlertCoords(incident.lat, incident.lng)) {
        show();
        return;
      }
      // 지도가 먼저 그 자리로 날아가 착지하고 타겟 펄스를 두른 뒤 전보 양피지가 열린다
      if (flyThenOpen) {
        flyThenOpen({
          coords: { lat: incident.lat, lng: incident.lng },
          altitude: 0.52,
          pitch: 48,
          bearing: -12,
          open: show,
        });
        return;
      }
      flyTo(incident.lat, incident.lng, 0.52, 900, { pitch: 48, bearing: -12 });
      ukmtoBriefTimerRef.current = setTimeout(() => {
        ukmtoBriefTimerRef.current = null;
        show();
      }, 780);
    },
    [flyThenOpen, flyTo, labelLanguage, skipNextGlobeClickRef],
  );

  /**
   * UKMTO 피격 알림 「예 · 보러가기」 — 그 해역으로 비행·줌인한 뒤 UKMTO 공식 공문 A4 를 연다.
   *  - 일반: flyThenOpen(zoomIn) — 착지 펄스를 두른 뒤 A4
   *  - reduced-motion / 초경량: 애니메이션 없이 flyTo(duration 0) 즉시 이동 + 바로 A4
   *  - 좌표 없음(NaN·(0,0)): 날리지 않고 A4 만
   */
  const openUkmtoAlertA4 = useCallback(
    (incident: UkmtoIncidentPoint) => {
      skipNextGlobeClickRef.current = true;
      if (ukmtoBriefTimerRef.current != null) {
        clearTimeout(ukmtoBriefTimerRef.current);
        ukmtoBriefTimerRef.current = null;
      }
      if (ukmtoA4TimerRef.current != null) {
        clearTimeout(ukmtoA4TimerRef.current);
        ukmtoA4TimerRef.current = null;
      }
      setUkmtoBriefing(null);
      setNavareaBriefing(null);
      setMaritimeOffer(null);
      const show = () => setUkmtoA4Incident(incident);
      const plan = planUkmtoAlertOpen(
        { lat: incident.lat, lng: incident.lng, pinHidden: incident.pinHidden === true },
        { reducedMotion: prefersReducedMotion(), liteMode },
      );
      if (plan.kind === "open-only") {
        show();
        return;
      }
      if (plan.kind === "jump") {
        flyTo(plan.lat, plan.lng, plan.altitude, plan.durationMs, {
          pitch: plan.pitch,
          bearing: plan.bearing,
        });
        show();
        return;
      }
      if (flyThenOpen) {
        flyThenOpen({
          coords: { lat: plan.lat, lng: plan.lng },
          altitude: plan.altitude,
          pitch: plan.pitch,
          bearing: plan.bearing,
          zoomIn: plan.zoomIn,
          open: show,
        });
        return;
      }
      flyTo(plan.lat, plan.lng, plan.altitude, 900, { pitch: plan.pitch, bearing: plan.bearing });
      ukmtoA4TimerRef.current = setTimeout(() => {
        ukmtoA4TimerRef.current = null;
        show();
      }, 780);
    },
    [flyThenOpen, flyTo, liteMode, skipNextGlobeClickRef],
  );

  /** NAVAREA 구역 클릭 또는 동의 수락 — fly → 전보음 양피지 */
  const openNavareaBrief = useCallback(
    (feature: NavareaFeaturePoint) => {
      const brief = buildNavareaBriefingContent(feature, labelLanguage);
      if (!brief) return;
      skipNextGlobeClickRef.current = true;
      if (navareaBriefTimerRef.current != null) {
        clearTimeout(navareaBriefTimerRef.current);
        navareaBriefTimerRef.current = null;
      }
      setNavareaBriefing(null);
      setUkmtoBriefing(null);
      setMaritimeOffer(null);
      if (flyThenOpen) {
        flyThenOpen({
          coords: { lat: brief.lat, lng: brief.lng },
          altitude: 0.55,
          pitch: 48,
          bearing: -10,
          open: () => setNavareaBriefing(brief),
        });
        return;
      }
      flyTo(brief.lat, brief.lng, 0.55, 900, { pitch: 48, bearing: -10 });
      navareaBriefTimerRef.current = setTimeout(() => {
        navareaBriefTimerRef.current = null;
        setNavareaBriefing(brief);
      }, 780);
    },
    [flyThenOpen, flyTo, labelLanguage, skipNextGlobeClickRef],
  );

  /** 군사훈련 통제구역 클릭 또는 동의 수락 — 같은 양피지에 국가·경보·발효를 담아 띄운다 */
  const openMilitaryZoneBrief = useCallback(
    (zone: MilitaryWarningZone) => {
      const brief = buildMilitaryZoneBriefingContent(zone, labelLanguage);
      if (!brief) return;
      skipNextGlobeClickRef.current = true;
      if (navareaBriefTimerRef.current != null) {
        clearTimeout(navareaBriefTimerRef.current);
        navareaBriefTimerRef.current = null;
      }
      setNavareaBriefing(null);
      setUkmtoBriefing(null);
      setMaritimeOffer(null);
      if (flyThenOpen) {
        flyThenOpen({
          coords: { lat: brief.lat, lng: brief.lng },
          altitude: 0.55,
          pitch: 48,
          bearing: -10,
          open: () => setNavareaBriefing(brief),
        });
        return;
      }
      flyTo(brief.lat, brief.lng, 0.55, 900, { pitch: 48, bearing: -10 });
      navareaBriefTimerRef.current = setTimeout(() => {
        navareaBriefTimerRef.current = null;
        setNavareaBriefing(brief);
      }, 780);
    },
    [flyThenOpen, flyTo, labelLanguage, skipNextGlobeClickRef],
  );

  /** 미사일·발사체 낙하 위험구역 클릭 — 같은 양피지에 기관·경보·시각·도형·원문·면책을 담는다 */
  const openLaunchHazardBrief = useCallback(
    (zone: LaunchHazardZone) => {
      const brief = buildLaunchHazardBriefingContent(zone, labelLanguage);
      if (!brief) return;
      skipNextGlobeClickRef.current = true;
      if (navareaBriefTimerRef.current != null) {
        clearTimeout(navareaBriefTimerRef.current);
        navareaBriefTimerRef.current = null;
      }
      setNavareaBriefing(null);
      setUkmtoBriefing(null);
      setMaritimeOffer(null);
      if (flyThenOpen) {
        flyThenOpen({
          coords: { lat: brief.lat, lng: brief.lng },
          altitude: 0.55,
          pitch: 48,
          bearing: -10,
          open: () => setNavareaBriefing(brief),
        });
        return;
      }
      flyTo(brief.lat, brief.lng, 0.55, 900, { pitch: 48, bearing: -10 });
      navareaBriefTimerRef.current = setTimeout(() => {
        navareaBriefTimerRef.current = null;
        setNavareaBriefing(brief);
      }, 780);
    },
    [flyThenOpen, flyTo, labelLanguage, skipNextGlobeClickRef],
  );

  const dismissMaritimeOffer = useCallback(() => {
    maritimeOfferBusyRef.current = false;
    maritimeOfferPayloadRef.current = null;
    setMaritimeOffer(null);
  }, []);

  const acceptMaritimeOffer = useCallback(() => {
    const payload = maritimeOfferPayloadRef.current;
    setMaritimeOffer(null);
    maritimeOfferBusyRef.current = false;
    if (!payload) return;
    if (payload.source === "navarea" && payload.navarea) {
      if (!layerPrefsLiveRef.current.showNavareaWarnings) {
        patchLayerPrefsSoft({ showNavareaWarnings: true });
      }
      openNavareaBrief(payload.navarea);
      return;
    }
    if (payload.source === "ukmto" && payload.ukmto) {
      if (!layerPrefsLiveRef.current.showUkmtoIncidents) {
        patchLayerPrefsSoft({ showUkmtoIncidents: true });
      }
      // 「예」는 기존 양피지 편지가 아니라 UKMTO 공식 공문 A4 — 비행·줌인 뒤 열린다
      openUkmtoAlertA4(payload.ukmto);
    }
  }, [layerPrefsLiveRef, openNavareaBrief, openUkmtoAlertA4, patchLayerPrefsSoft]);

  const closeUkmtoBriefing = useCallback(() => setUkmtoBriefing(null), []);
  const closeUkmtoA4 = useCallback(() => setUkmtoA4Incident(null), []);
  const closeNavareaBriefing = useCallback(() => setNavareaBriefing(null), []);

  /** 레이어 OFF 시 해당 양피지·A4·타이머 정리 */
  useEffect(() => {
    if (showUkmtoIncidents) return;
    setUkmtoBriefing(null);
    setUkmtoA4Incident(null);
    if (ukmtoBriefTimerRef.current != null) {
      clearTimeout(ukmtoBriefTimerRef.current);
      ukmtoBriefTimerRef.current = null;
    }
    if (ukmtoA4TimerRef.current != null) {
      clearTimeout(ukmtoA4TimerRef.current);
      ukmtoA4TimerRef.current = null;
    }
  }, [showUkmtoIncidents]);

  useEffect(() => {
    if (showNavareaWarnings || showMilitaryWarningZones || showLaunchHazards) return;
    setNavareaBriefing(null);
    if (navareaBriefTimerRef.current != null) {
      clearTimeout(navareaBriefTimerRef.current);
      navareaBriefTimerRef.current = null;
    }
  }, [showLaunchHazards, showNavareaWarnings, showMilitaryWarningZones]);

  /** 언마운트 시 타이머 정리 */
  useEffect(() => {
    return () => {
      if (ukmtoBriefTimerRef.current != null) clearTimeout(ukmtoBriefTimerRef.current);
      if (ukmtoA4TimerRef.current != null) clearTimeout(ukmtoA4TimerRef.current);
      if (navareaBriefTimerRef.current != null) clearTimeout(navareaBriefTimerRef.current);
    };
  }, []);

  /**
   * 새 UKMTO 경보 id가 들어오면 최초 포착 비프를 한 번 울린다.
   * 받은 스냅샷(ukmtoLoaded)일 때만 본다 — 로딩 전 빈 배열이 기준선이 되면 첫 목록이 전부 «새 경보»로 울린다.
   */
  useEffect(() => {
    if (!ukmtoLoaded) return;
    const fresh = ukmtoIntakeRef.current!.observe(ukmtoAlertKeys(ukmtoIncidents));
    if (fresh.length > 0) playNewIntakeBeep({ kind: "ukmto" });
  }, [ukmtoIncidents, ukmtoLoaded]);

  /**
   * 신규 안보 직결 경보 → 동의 창(맵) 또는 위성 신속속보 양피지.
   * 첫 스냅샷·레이어 OFF→ON 직후·방금 체크박스를 만진 직후는 기준선만 채운다.
   * UKMTO·NAVAREA는 레이어가 꺼져 있으면 폴링을 멈추므로, 체크박스를 켜면 첫 스냅샷
   * 전체가 '새 경보'로 보였다 — 체크 한 번에 경보 창이 튀어나오던 원인(2026-12-13).
   */
  useEffect(() => {
    if (paused) return;

    const lang = labelLanguage === "en" ? "en" : "ko";
    type Candidate = {
      key: string;
      offer: MaritimeAlertOffer;
      payload: MaritimeOfferPayload;
    };
    const candidates: Candidate[] = [];

    if (showNavareaWarnings) {
      for (const f of navareaFeatures) {
        if (!isSecurityCriticalNavarea(f)) continue;
        const brief = buildNavareaBriefingContent(f, labelLanguage);
        if (!brief) continue;
        const kindKo = brief.kind === "missile" ? "미사일·발사 위험" : "군사 훈련·사격";
        const kindEn = brief.kind === "missile" ? "Missile / launch hazard" : "Military exercise";
        candidates.push({
          key: `navarea:${f.id}`,
          offer: {
            key: `navarea:${f.id}`,
            source: "navarea",
            title:
              lang === "en"
                ? `${kindEn} · NAVAREA ${f.region}`
                : `${kindKo} · NAVAREA ${f.region}`,
            subtitle: lang === "en" ? "Maritime security · NAVAREA" : "해상 안보 · NAVAREA",
            body:
              localizeNavareaDisplayText(f.areaHint, labelLanguage) ||
              (lang === "en"
                ? "A new in-force navigational warning may affect nearby waters."
                : "새로 유효해진 항행경보가 인근 해역에 영향을 줄 수 있습니다."),
            lat: brief.lat,
            lng: brief.lng,
            navareaKind: brief.kind,
          },
          payload: { source: "navarea", navarea: f },
        });
      }
    }

    if (showUkmtoIncidents) {
      for (const inc of ukmtoIncidents) {
        if (!isUkmtoOfferWorthy(inc.incidentTypeName)) continue;
        // 최신 사건만 Flash — 묵은 사건이 늦게 올라와도 울리지 않는다
        if (!isUkmtoFresh(inc)) continue;
        if (!Number.isFinite(inc.lat) || !Number.isFinite(inc.lng)) continue;
        candidates.push({
          key: `ukmto:${inc.id}`,
          offer: {
            key: `ukmto:${inc.id}`,
            source: "ukmto",
            title: `UKMTO · ${localizeUkmtoIncidentType(inc.incidentTypeName, lang)}`,
            subtitle: lang === "en" ? "Merchant vessel threat" : "상선 피습·나포 경보",
            body:
              localizeUkmtoPlaceText(inc.place, lang) ||
              localizeUkmtoPlaceText(inc.detail, lang) ||
              (lang === "en"
                ? "A new high-severity UKMTO maritime alert was reported."
                : "고위협 UKMTO 해상 경보가 새로 보고되었습니다."),
            lat: inc.lat,
            lng: inc.lng,
          },
          payload: { source: "ukmto", ukmto: inc },
        });
      }
    }

    const keys = candidates.map((c) => c.key);
    const busy = Boolean(
      ukmtoBriefing ||
        ukmtoA4Incident ||
        navareaBriefing ||
        maritimeOffer ||
        maritimeOfferBusyRef.current,
    );
    const resolved = resolveAutoAlertKeys(seenMaritimeAlertKeysRef.current, keys, {
      commit: !busy,
    });
    seenMaritimeAlertKeysRef.current = { seen: resolved.seen, count: resolved.count };
    if (resolved.seeded || busy || resolved.fresh.length === 0) return;

    const fresh = candidates.find((c) => resolved.fresh.includes(c.key));
    if (!fresh) return;

    maritimeOfferBusyRef.current = true;
    maritimeOfferPayloadRef.current = fresh.payload;
    setMaritimeOffer(fresh.offer);
  }, [
    labelLanguage,
    maritimeOffer,
    navareaBriefing,
    navareaFeatures,
    paused,
    showNavareaWarnings,
    showUkmtoIncidents,
    ukmtoA4Incident,
    ukmtoBriefing,
    ukmtoIncidents,
  ]);

  return {
    ukmtoBriefing,
    ukmtoA4Incident,
    navareaBriefing,
    maritimeOffer,
    openUkmtoBrief,
    openUkmtoAlertA4,
    openNavareaBrief,
    openMilitaryZoneBrief,
    openLaunchHazardBrief,
    acceptMaritimeOffer,
    dismissMaritimeOffer,
    closeUkmtoBriefing,
    closeUkmtoA4,
    closeNavareaBriefing,
  };
}
