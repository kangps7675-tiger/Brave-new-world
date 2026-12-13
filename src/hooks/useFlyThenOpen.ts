"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import {
  FLY_OPEN,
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
 * 펄스는 두르고 바로 창을 열지 않는다 — FLY_OPEN.pulseHoldMs(0.7초) 동안 기다린다.
 * 같은 틱에 창을 열면 고리가 퍼지기 전에 종이가 화면을 덮어, 착지했다는 표시를 만든 의미가 없다.
 *
 * 사용자가 연기를 인질로 잡히지 않게:
 *  - 지도를 한 번 더 누르거나 ESC → 바로 연다(펄스 감상 중에도 기다리지 않는다)
 *  - 상한 타이머(FLY_OPEN.capMs)가 있어 착지 신호를 못 받아도 900ms 안에 연다
 *  - 같은 카드를 빠르게 두 번, 또는 다른 카드를 누르면 앞 시퀀스는 버린다(펄스 대기 타이머도 걷는다)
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

/**
 * 진행 중인 시퀀스.
 *  - flying  : 지도가 목표로 날아가는 중 — 착지 감시·상한 타이머가 살아 있다
 *  - holding : 착지해 펄스를 두르고, 창 열기만 FLY_OPEN.pulseHoldMs만큼 미룬 상태
 *  - done    : 끝(창을 열었거나 버렸다) — 이 상태에서는 아무 일도 다시 하지 않는다
 */
type ActiveSequence = {
  id: number;
  lat: number;
  lng: number;
  open: () => void;
  phase: "flying" | "holding" | "done";
  /** 착지 신호를 못 받아도 여는 상한 타이머 */
  capTimer: number | null;
  /** 펄스를 보여 주는 동안 창 열기를 미루는 타이머 */
  holdTimer: number | null;
  /** 착지 감시(카메라 change) 해제 */
  stopWatchingCamera: (() => void) | null;
  /** 지도 한 번 더 누르기·ESC 감시 해제 */
  stopUserEscapes: (() => void) | null;
};

type ActiveRef = { current: ActiveSequence | null };

/** 시퀀스가 걸어 둔 타이머를 모두 걷는다 */
function clearSequenceTimers(active: ActiveSequence) {
  if (active.capTimer != null) {
    window.clearTimeout(active.capTimer);
    active.capTimer = null;
  }
  if (active.holdTimer != null) {
    window.clearTimeout(active.holdTimer);
    active.holdTimer = null;
  }
}

/** 시퀀스가 단 감시를 모두 걷는다 */
function detachSequence(active: ActiveSequence) {
  active.stopWatchingCamera?.();
  active.stopUserEscapes?.();
  active.stopWatchingCamera = null;
  active.stopUserEscapes = null;
}

/**
 * 시퀀스를 끝낸다 — 타이머·감시를 걷고, 열기로 했으면 창을 연다.
 * 착지 신호·상한 타이머·지도 클릭·ESC가 겹쳐 불려도 창은 한 번만 열린다(phase로 잠근다).
 */
function endSequence(activeRef: ActiveRef, active: ActiveSequence, open: boolean) {
  if (active.phase === "done") return;
  active.phase = "done";
  clearSequenceTimers(active);
  detachSequence(active);
  if (activeRef.current === active) activeRef.current = null;
  if (open) active.open();
}

export function useFlyThenOpen({ globeRef, globeReady, flyTo }: UseFlyThenOpenOptions) {
  const activeRef = useRef<ActiveSequence | null>(null);
  const nextIdRef = useRef(0);

  /** 진행 중인 시퀀스를 버린다 — 창은 열지 않는다 */
  const dropSequence = useCallback(() => {
    const active = activeRef.current;
    if (!active) return;
    endSequence(activeRef, active, false);
  }, []);

  /** 앞 시퀀스를 버리고 창도 열지 않는다 — 다른 카드를 눌렀을 때 */
  const cancelFlyThenOpen = useCallback(() => {
    dropSequence();
  }, [dropSequence]);

  /**
   * 착지(또는 사용자가 연기를 끝냄) — 펄스를 한 번 두르고, 그걸 볼 수 있게 잠깐 기다렸다가 창을 연다.
   *
   *  - 펄스가 없는 경로(pulse=false)는 바로 연다
   *  - 펄스를 두른 뒤 FLY_OPEN.pulseHoldMs 동안 미룬다
   *  - 기다리는 중에 다시 불리면(지도 클릭·ESC) 기다리지 않고 바로 연다
   */
  const settle = useCallback(
    (id: number, pulse: boolean) => {
      const active = activeRef.current;
      if (!active || active.id !== id) return;
      if (active.phase === "done") return;

      // 이미 펄스를 두르고 창만 미루는 중 — 기다릴 이유가 사라졌으니 바로 연다
      if (active.phase === "holding" || !pulse) {
        endSequence(activeRef, active, true);
        return;
      }

      active.phase = "holding";
      // 착지 감시·상한 타이머는 할 일을 마쳤다. 기다리는 동안에도 손가락·ESC 감시는 살려 둔다
      clearSequenceTimers(active);
      active.stopWatchingCamera?.();
      active.stopWatchingCamera = null;
      try {
        globeRef.current?.pulseTargetAt?.(active.lat, active.lng);
      } catch {
        /* 펄스는 연출 — 실패해도 창은 연다 */
      }
      active.holdTimer = window.setTimeout(
        () => endSequence(activeRef, active, true),
        FLY_OPEN.pulseHoldMs,
      );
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
        phase: "flying",
        capTimer: null,
        holdTimer: null,
        stopWatchingCamera: null,
        stopUserEscapes: null,
      };
      activeRef.current = active;

      // 착지 감시 — MapLibre change는 비행 중 매 프레임 온다. 목표에 닿는 순간이 착지다
      const globe = globeRef.current;
      const onCameraChange = () => {
        if (isAtTargetPose(globeRef.current?.pointOfView(), decision)) settle(id, true);
      };
      globe?.controls().addEventListener("change", onCameraChange);
      active.stopWatchingCamera = () =>
        globe?.controls().removeEventListener("change", onCameraChange);

      // 한 번 더 누르거나 ESC — 연기를 끝내고 바로 연다(펄스 감상 중에도 마찬가지)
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
        active.stopUserEscapes = () => {
          document.removeEventListener("pointerup", onPointerUp, true);
          document.removeEventListener("keydown", onKeyDown, true);
        };
      }

      // 상한 타이머 — 착지 신호를 못 받아도 창은 뜬다
      active.capTimer = window.setTimeout(() => settle(id, true), decision.openAfterMs);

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
