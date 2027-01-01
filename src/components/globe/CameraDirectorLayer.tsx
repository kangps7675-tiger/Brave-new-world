"use client";

import { useEffect } from "react";
import { useMap } from "react-map-gl/maplibre";
import { getFlashAlertState, subscribeFlashAlert } from "@/lib/flashAlert";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import {
  buildCameraDirectorCommand,
  gradeFlashAlert,
  type CameraEventGrade,
} from "@/lib/motion/cameraDirector";

/** 이 중 하나가 떠 있으면 자동 카메라를 멈춘다 — GlobeFxLayer와 같은 차단 목록 */
const BLOCKER_SELECTOR =
  '[data-landing-covered="true"], [role="dialog"], [data-globe-pin-card], [data-dossier-side], [data-dossier-shell], [data-trader-situation-board]';

const DIRECTOR_ATTR = "data-camera-director";

type DirectorMapLike = {
  flyTo: (opts: Record<string, unknown>) => void;
  stop?: () => void;
  getZoom: () => number;
  getContainer?: () => HTMLElement;
  isMoving?: () => boolean;
  on?: (event: string, listener: () => void) => void;
  off?: (event: string, listener: () => void) => void;
};

/**
 * 카메라 자동 디렉팅(시네마틱 이징 + 피치) — 머리 없는 레이어.
 *
 * 새 지정학 속보가 실제로 들어왔을 때만 등급(일반 / 교전 / 수렴 FLASH)에 맞춰
 * `flyTo`의 줌·피치·베어링·지속시간·이징을 고른다(`lib/motion/cameraDirector`).
 *  · 사용자가 한동안 가만히 있었을 때만 움직이고(등급별 최소 유휴 시간),
 *    포인터·휠·터치·키 입력이 오면 그 자리에서 `map.stop()` — 조작권을 빼앗지 않는다.
 *  · 모션 줄이기 · 초경량(lite) · 숨은 탭 · 모달/사건창 열림 · 직전 이동 직후에는 움직이지 않는다.
 *  · 상태·리렌더 0회. 진행 중일 때만 지도 컨테이너에 `data-camera-director="<등급>"`을 남긴다.
 */
export function CameraDirectorLayer({ enabled = true, lite = false }: { enabled?: boolean; lite?: boolean }) {
  const { current: ref } = useMap();

  useEffect(() => {
    const map = ref?.getMap() as unknown as DirectorMapLike | undefined;
    if (!map || !enabled || lite || typeof window === "undefined") return undefined;

    let lastUserInputAt = performance.now();
    let lastDirectedAt = -Infinity;
    let lastDirectedGrade: CameraEventGrade | null = null;
    let lastCanceledAt = -Infinity;
    let flying = false;
    let flyTimer: number | null = null;
    let lastAlertId: string | null = getFlashAlertState().banner?.id ?? null;

    const setAttr = (grade: CameraEventGrade | null) => {
      try {
        const el = map.getContainer?.();
        if (!el) return;
        if (grade) el.setAttribute(DIRECTOR_ATTR, grade);
        else el.removeAttribute(DIRECTOR_ATTR);
      } catch {
        /* 컨테이너가 사라졌으면 그만 */
      }
    };

    const stopFlight = (canceled: boolean) => {
      if (flyTimer != null) {
        window.clearTimeout(flyTimer);
        flyTimer = null;
      }
      flying = false;
      setAttr(null);
      if (canceled) {
        lastCanceledAt = performance.now();
        try {
          map.stop?.();
        } catch {
          /* ignore */
        }
      }
    };

    const onUserInput = () => {
      lastUserInputAt = performance.now();
      if (flying) stopFlight(true);
    };

    const windowEvents = ["pointerdown", "wheel", "touchstart", "keydown"] as const;
    for (const name of windowEvents) window.addEventListener(name, onUserInput, { passive: true });
    // 지도 드래그 시작도 확실히 잡는다(지도 밖 창 이벤트가 못 잡는 경우 대비)
    try {
      map.on?.("dragstart", onUserInput);
    } catch {
      /* ignore */
    }

    const handleAlert = () => {
      const banner = getFlashAlertState().banner;
      if (!banner) return;
      if (banner.id === lastAlertId) return;
      lastAlertId = banner.id;

      const grade = gradeFlashAlert(banner);
      if (!grade) return;
      if (typeof banner.lat !== "number" || typeof banner.lng !== "number") return;

      const reduced = prefersReducedMotion();
      const hidden = typeof document !== "undefined" && document.hidden;
      const blocked = typeof document !== "undefined" && document.querySelector(BLOCKER_SELECTOR) != null;
      if (reduced || hidden || blocked) return;

      const nowPerf = performance.now();
      const cmd = buildCameraDirectorCommand({
        grade,
        lat: banner.lat,
        lng: banner.lng,
        currentZoom: map.getZoom(),
        gate: {
          reducedMotion: reduced,
          ultraLite: lite,
          hidden,
          blocked,
          busy: flying || Boolean(map.isMoving?.()),
          idleMs: nowPerf - lastUserInputAt,
          sinceLastDirectedMs: lastDirectedAt === -Infinity ? Number.POSITIVE_INFINITY : nowPerf - lastDirectedAt,
          sinceLastCanceledMs: lastCanceledAt === -Infinity ? Number.POSITIVE_INFINITY : nowPerf - lastCanceledAt,
          lastDirectedGrade,
        },
      });
      if (!cmd) return;

      flying = true;
      lastDirectedAt = nowPerf;
      lastDirectedGrade = grade;
      setAttr(grade);
      try {
        map.flyTo({
          center: cmd.center,
          zoom: cmd.zoom,
          pitch: cmd.pitch,
          bearing: cmd.bearing,
          duration: cmd.durationMs,
          easing: cmd.easing,
          essential: true,
        });
      } catch {
        flying = false;
        setAttr(null);
        return;
      }
      if (flyTimer != null) window.clearTimeout(flyTimer);
      flyTimer = window.setTimeout(() => {
        flyTimer = null;
        flying = false;
        setAttr(null);
      }, cmd.durationMs + 120);
    };

    const unsubscribe = subscribeFlashAlert(handleAlert);

    return () => {
      unsubscribe();
      for (const name of windowEvents) window.removeEventListener(name, onUserInput);
      try {
        map.off?.("dragstart", onUserInput);
      } catch {
        /* ignore */
      }
      if (flyTimer != null) window.clearTimeout(flyTimer);
      if (flying) {
        try {
          map.stop?.();
        } catch {
          /* ignore */
        }
      }
      setAttr(null);
    };
  }, [ref, enabled, lite]);

  return null;
}
