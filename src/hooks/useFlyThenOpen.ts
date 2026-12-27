"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { CameraPadding, MapGlobeMethods } from "@/lib/mapGlobeRef";
import {
  createFlyThenOpenSequencer,
  type FlyThenOpenSequencer,
  type SequenceRequest,
} from "@/lib/flyThenOpenSequence";
import { isMapSurfaceTarget } from "@/lib/flyThenOpen";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { emitFlyWindSound } from "@/components/SoundEffectsBridge";
import { playLockOnTick } from "@/lib/tacticalSounds";

/**
 * 「먼저 날아간 뒤 → 창이 촥」 시퀀스.
 *
 * 카드(속보·사건 파일·단신·도크 항목)를 누르면 창을 바로 띄우지 않는다. 지도가 그 좌표로
 * 짧게 날아가 착지하고(2단 아크 — 계산은 lib/flyArc), 착지한 자리에 타겟 펄스를 한 번 두른 뒤
 * 창을 연다. 창이 먼저 화면을 덮고 지도가 뒤에서 뒤늦게 도착하던 순서를 뒤집는 것이 목적이다.
 *
 * 순서는 lib/flyThenOpenSequence가 안다. 이 훅은 그 실행기에 지도·DOM을 이어 준다:
 *  - 착지 신호: 카메라 change(목표 자세 도달)와 MapLibre moveend 둘 다 받는다
 *  - 연기 건너뛰기: 지도를 한 번 더 누르기·ESC
 *  - 비행 시작 소리: 바람 한 번(emitFlyWindSound)
 *
 * 펄스는 두르고 바로 창을 열지 않는다 — FLY_OPEN.pulseHoldMs(0.7초) 동안 기다린다.
 * 같은 틱에 창을 열면 고리가 퍼지기 전에 종이가 화면을 덮어, 착지했다는 표시를 만든 의미가 없다.
 *
 * 사용자가 연기를 인질로 잡히지 않게:
 *  - 지도를 한 번 더 누르거나 ESC → 바로 연다(펄스 감상 중에도 기다리지 않는다)
 *  - 상한 타이머(FLY_OPEN.capMs)가 있어 착지 신호를 못 받아도 900ms 안에 연다
 *  - 같은 카드를 빠르게 두 번, 또는 다른 카드를 누르면 앞 시퀀스는 버린다(펄스 대기 타이머도 걷는다)
 *
 * 좌표가 없는 카드, 지구본이 없는 화면(폰 목록 등), 모션 줄이기 설정에서는 지금처럼 즉시 연다.
 *
 * `openWithFlight`를 주면 착지를 기다리지 않고 비행과 같이 창을 연다(하단 속보창의 「옆으로 열기」,
 * lib/dossierSideMotion). 그때는 `padding`으로 창이 덮는 쪽만큼 지도 중심을 비켜 두고,
 * `onLanded`로 착지를 알려 무거운 본문을 착지 뒤에 그리게 한다.
 */

type FlyToFn = (
  lat: number,
  lng: number,
  altitude?: number,
  durationMs?: number,
  camera?: { pitch?: number; bearing?: number; padding?: CameraPadding },
) => void;

export type FlyThenOpenRequest = SequenceRequest;

export type UseFlyThenOpenOptions = {
  globeRef: RefObject<MapGlobeMethods | null>;
  globeReady: boolean;
  flyTo: FlyToFn;
};

export function useFlyThenOpen({ globeRef, globeReady, flyTo }: UseFlyThenOpenOptions) {
  /** 늦게 들어온 최신 값 — 실행기는 한 번만 만들어 두고 여기서 읽는다 */
  const globeRefLatest = useRef(globeRef);
  globeRefLatest.current = globeRef;
  const flyToLatest = useRef(flyTo);
  flyToLatest.current = flyTo;
  const globeReadyLatest = useRef(globeReady);
  globeReadyLatest.current = globeReady;

  const sequencerRef = useRef<FlyThenOpenSequencer | null>(null);
  if (sequencerRef.current == null) {
    sequencerRef.current = createFlyThenOpenSequencer({
      readCamera: () => globeRefLatest.current.current?.pointOfView() ?? null,
      flyTo: (lat, lng, altitude, durationMs, camera) =>
        flyToLatest.current(lat, lng, altitude, durationMs, camera),
      isGlobeReady: () => globeReadyLatest.current,
      isReducedMotion: () => prefersReducedMotion(),
      pulse: (lat, lng) => {
        try {
          globeRefLatest.current.current?.pulseTargetAt?.(lat, lng);
        } catch {
          /* 펄스는 연출 — 실패해도 창은 연다 */
        }
      },
      // 착지해 타겟 펄스를 두르는 순간 — 35ms 레이더 록온 틱. 음소거·자동재생 잠금이면 조용히 지나간다
      onLand: () => {
        playLockOnTick();
      },
      // 착지 감시 ① — 비행 중 매 프레임 오는 카메라 change에서 목표 자세를 확인한다
      onChange: (listener) => {
        const globe = globeRefLatest.current.current;
        if (!globe) return () => {};
        globe.controls().addEventListener("change", listener);
        return () => globe.controls().removeEventListener("change", listener);
      },
      // 착지 감시 ② — 지도가 멈췄다는 MapLibre moveend. 두 다리 아크의 첫 다리는 목표가 아니라 거른다
      onMoveEnd: (listener) => {
        const map = globeRefLatest.current.current?.getMapLibreMap?.();
        if (!map) return () => {};
        map.on("moveend", listener);
        return () => {
          map.off("moveend", listener);
        };
      },
      // 한 번 더 누르거나 ESC — 연기를 끝낸다. 카드·닫기 단추 클릭은 가로채지 않는다
      onSkip: (listener) => {
        if (typeof document === "undefined") return () => {};
        const onPointerUp = (event: PointerEvent) => {
          if (isMapSurfaceTarget(event.target)) listener();
        };
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || event.defaultPrevented) return;
          listener();
        };
        document.addEventListener("pointerup", onPointerUp, true);
        document.addEventListener("keydown", onKeyDown, true);
        return () => {
          document.removeEventListener("pointerup", onPointerUp, true);
          document.removeEventListener("keydown", onKeyDown, true);
        };
      },
      onFlightStart: (distanceKm) => emitFlyWindSound(distanceKm),
    });
  }

  const flyThenOpen = useCallback((req: FlyThenOpenRequest) => {
    sequencerRef.current?.run(req);
  }, []);

  /** 진행 중인 시퀀스를 버린다 — 창은 열지 않는다 */
  const cancelFlyThenOpen = useCallback(() => {
    sequencerRef.current?.cancel();
  }, []);

  useEffect(
    () => () => {
      sequencerRef.current?.cancel();
    },
    [],
  );

  return { flyThenOpen, cancelFlyThenOpen };
}
