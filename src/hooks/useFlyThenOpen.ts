"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import {
  decideFlyThenOpen,
  isAtTargetPose,
  isMapSurfaceTarget,
  type FlyOpenCoordinates,
} from "@/lib/flyThenOpen";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { emitFlyWindSound } from "@/components/SoundEffectsBridge";

/**
 * 「먼저 날아간 뒤 → 창이 촥」 시퀀스.
 *
 * 카드(속보·사건 파일·단신·도크 항목)를 누르면 창을 바로 띄우지 않는다. 지도가 그 좌표로
 * 짧게 날아가 착지하고(2단 아크 — 계산은 lib/flyArc), 착지한 자리에 타겟 펄스를 한 번 두른 뒤
 * 창을 연다. 창이 먼저 화면을 덮고 지도가 뒤에서 뒤늦게 도착하던 순서를 뒤집는 것이 목적이다.
 *
 * 사용자가 연기를 인질로 잡히지 않게:
 *  - 지도를 한 번 더 누르거나 ESC → 바로 연다(연기를 끝낸다)
 *  - 상한 타이머(FLY_OPEN.capMs)가 있어 착지 신호를 못 받아도 900ms 안에 연다
 *  - 같은 카드를 빠르게 두 번, 또는 다른 카드를 누르면 앞 시퀀스는 버린다
 *
 * 소리는 비행이 실제로 시작될 때 한 번(바람)이다. 창이 열리는 종이 소리는 창이 자기 몫으로
 * 울린다(ParchmentDossier·ParchmentLetter). 즉시 열리는 경우에는 비행이 없으니 바람도 없다.
 *
 * 좌표가 없는 카드, 지구본이 없는 화면(폰 목록 등), 모션 줄이기 설정에서는 지금처럼 즉시 연다.
 */

type FlyToFn = (
  lat: number,
  lng: number,
  altitude?: number,
  durationMs?: number,
  camera?: { pitch?: number; bearing?: number },
) => void;

export type FlyThenOpenRequest = {
  /** 카드의 좌표. 없거나 NaN이면 즉시 연다 */
  coords?: FlyOpenCoordinates | null;
  /** 착지 뒤 실행할 열기 — 창을 띄우는 실제 상태 변경 */
  open: () => void;
  /** 착지 고도. 기본 0.5 */
  altitude?: number;
  pitch?: number;
  bearing?: number;
};

export type UseFlyThenOpenOptions = {
  globeRef: RefObject<MapGlobeMethods | null>;
  globeReady: boolean;
  flyTo: FlyToFn;
};

type ActiveSequence = {
  id: number;
  lat: number;
  lng: number;
  open: () => void;
  cleanups: (() => void)[];
};

export function useFlyThenOpen({ globeRef, globeReady, flyTo }: UseFlyThenOpenOptions) {
  const activeRef = useRef<ActiveSequence | null>(null);
  const nextIdRef = useRef(0);

  const dropSequence = useCallback(() => {
    const active = activeRef.current;
    if (!active) return;
    activeRef.current = null;
    for (const fn of active.cleanups) fn();
    active.cleanups.length = 0;
  }, []);

  /** 앞 시퀀스를 버리고 창도 열지 않는다 — 다른 카드를 눌렀을 때 */
  const cancelFlyThenOpen = useCallback(() => {
    dropSequence();
  }, [dropSequence]);

  /** 착지 — 펄스를 두르고 창을 연다 */
  const settle = useCallback(
    (id: number, pulse: boolean) => {
      const active = activeRef.current;
      if (!active || active.id !== id) return;
      activeRef.current = null;
      const { lat, lng, open } = active;
      for (const fn of active.cleanups) fn();
      active.cleanups.length = 0;
      if (pulse) {
        try {
          globeRef.current?.pulseTargetAt?.(lat, lng);
        } catch {
          /* 펄스는 연출 — 실패해도 창은 연다 */
        }
      }
      open();
    },
    [globeRef],
  );

  const flyThenOpen = useCallback(
    (req: FlyThenOpenRequest) => {
      dropSequence();

      const camera = globeRef.current?.pointOfView() ?? null;
      const decision = decideFlyThenOpen({
        coords: req.coords,
        camera,
        targetAltitude: req.altitude ?? 0.5,
        pitch: req.pitch,
        bearing: req.bearing,
        globeReady,
        reducedMotion: prefersReducedMotion(),
      });
      if (decision.kind === "open-now") {
        req.open();
        return;
      }

      const id = (nextIdRef.current += 1);
      const active: ActiveSequence = {
        id,
        lat: decision.lat,
        lng: decision.lng,
        open: req.open,
        cleanups: [],
      };
      activeRef.current = active;

      // 착지 감시 — MapLibre change는 비행 중 매 프레임 온다. 목표에 닿는 순간이 착지다
      const globe = globeRef.current;
      const onCameraChange = () => {
        if (isAtTargetPose(globeRef.current?.pointOfView(), decision)) settle(id, true);
      };
      globe?.controls().addEventListener("change", onCameraChange);
      active.cleanups.push(() => globe?.controls().removeEventListener("change", onCameraChange));

      // 한 번 더 누르거나 ESC — 연기를 끝내고 바로 연다
      const onPointerUp = (event: PointerEvent) => {
        if (isMapSurfaceTarget(event.target)) settle(id, true);
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        settle(id, true);
      };
      if (typeof document !== "undefined") {
        document.addEventListener("pointerup", onPointerUp, true);
        document.addEventListener("keydown", onKeyDown, true);
        active.cleanups.push(() => document.removeEventListener("pointerup", onPointerUp, true));
        active.cleanups.push(() => document.removeEventListener("keydown", onKeyDown, true));
      }

      // 상한 타이머 — 착지 신호를 못 받아도 창은 뜬다
      const capTimer = window.setTimeout(() => settle(id, true), decision.openAfterMs);
      active.cleanups.push(() => window.clearTimeout(capTimer));

      // ① 비행이 시작되는 순간 — 바람 한 번. 거리가 짧은 홉이나 연속 클릭은 스스로 걸러진다
      emitFlyWindSound(decision.distanceKm);

      flyTo(decision.lat, decision.lng, decision.altitude, decision.durationMs, {
        pitch: decision.pitch,
        bearing: decision.bearing,
      });
    },
    [dropSequence, flyTo, globeReady, globeRef, settle],
  );

  useEffect(() => dropSequence, [dropSequence]);

  return { flyThenOpen, cancelFlyThenOpen };
}
