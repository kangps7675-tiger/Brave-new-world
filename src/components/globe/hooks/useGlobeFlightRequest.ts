"use client";

import { useEffect, useRef } from "react";
import {
  subscribeGlobeFlight,
  takePendingGlobeFlight,
  type GlobeFlightTarget,
} from "@/lib/globeFlightRequest";

/**
 * 랜딩 막에서 고른 좌표로 지구본 카메라를 옮긴다.
 *
 * 막은 지구본보다 먼저 화면에 서고, 사람은 지구본이 다 뜨기 전에 카드를 누를 수 있다.
 * 그때 요청을 버리면 "눌렀는데 안 움직인다"가 되므로, 준비 전에 온 요청은 `waitedRef`에
 * 들고 있다가 `globeReady`가 참이 되는 순간 쓴다. 준비 뒤에 온 요청은 바로 쓴다.
 *
 * 마운트 시점에 이미 요청이 남아 있으면(모듈 우편함) 한 번 꺼내 쓴다 — 구독과 꺼내기를
 * 한 effect에서 하되, 구독을 먼저 걸어 두 번 실행되지 않게 한다.
 */
export function useGlobeFlightRequest({
  globeReady,
  fly,
}: {
  globeReady: boolean;
  /** 지구본 카메라 이동 — `useGlobeCamera`의 flyTo(lat, lng, altitude) */
  fly: (lat: number, lng: number, altitude: number) => void;
}) {
  const flyRef = useRef(fly);
  flyRef.current = fly;
  const readyRef = useRef(globeReady);
  readyRef.current = globeReady;
  const waitedRef = useRef<GlobeFlightTarget | null>(null);

  useEffect(() => {
    const handle = (target: GlobeFlightTarget) => {
      if (!readyRef.current) {
        waitedRef.current = target;
        return;
      }
      flyRef.current(target.lat, target.lng, target.altitude);
    };
    const unsubscribe = subscribeGlobeFlight(handle);
    const queued = takePendingGlobeFlight();
    if (queued) handle(queued);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!globeReady) return;
    const waited = waitedRef.current;
    waitedRef.current = null;
    if (waited) flyRef.current(waited.lat, waited.lng, waited.altitude);
  }, [globeReady]);
}

/** 타입 재-export — 훅을 쓰는 쪽이 우편함 모듈을 따로 import하지 않게 */
export type { GlobeFlightTarget } from "@/lib/globeFlightRequest";
