"use client";

import { useEffect, useRef } from "react";
import type { AisVessel, FirmsFire, MilitaryAircraft, TransportPath } from "@/data/geoTypes";
import type { EnergyAnomaliesState } from "@/components/globe/hooks/useEnergyAnomalies";
import {
  createWaveTracker,
  observeSourceWaves,
  pushFxWaves,
} from "@/lib/globeFx/sourceWaves";
import { computeStraitFlows, setGlobeFxStraitFlows } from "@/lib/globeFx/straitFlow";
import { collectTrafficTails, setGlobeFxTrafficTails } from "@/lib/globeFx/trafficTails";
import { setGlobeFxFlowPaths } from "@/lib/globeFx/flowPaths";

/**
 * 지구본 연출에 쓰는 «실제 피드»를 컴포넌트 밖 저장소로 넘기는 얇은 동기화 장치. 화면은 그리지 않는다.
 *
 *  - 지진(USGS majorQuakes)·열점(FIRMS) → 소스별 새 건 기준선을 세고 새 건만 물결로 보낸다.
 *    숨은 탭에서는 기준선만 갱신하고 물결을 터뜨리지 않는다(돌아왔을 때 몰아서 터지지 않게).
 *  - AIS → 해협 상자 안 실제 배들의 침로·속도로 해협 흐름 계산, 항공기·선박 현재 침로로 꼬리.
 *  - 해저케이블·해상 항로 경로 → 빛 알갱이 흐름.
 *
 * 이 컴포넌트의 상태 변경은 GlobeFxLayer의 리렌더를 만들지 않는다(저장소 구독으로만 반영).
 * 초경량(ultraLite)이면 모두 비운다.
 */
export function GlobeFxFeedSync({
  enabled,
  energy,
  fires,
  firesReady,
  vessels,
  aircraft,
  shipping,
  cables,
}: {
  enabled: boolean;
  energy: EnergyAnomaliesState;
  fires: readonly FirmsFire[];
  /** FIRMS 목록이 실제로 도착했을 때만 true — 로딩 중 빈 목록을 기준선으로 삼지 않는다 */
  firesReady: boolean;
  vessels: readonly AisVessel[];
  aircraft: readonly MilitaryAircraft[];
  shipping: readonly TransportPath[];
  cables: readonly TransportPath[];
}) {
  const trackerRef = useRef(createWaveTracker());

  // 지진·열점: 소스별 새 건 기준선 → 물결
  useEffect(() => {
    if (!enabled) return;
    const quakesOk = energy.kind === "ok";
    const quakes = quakesOk ? energy.majorQuakes.map((q) => ({ id: q.id, lat: q.lat, lng: q.lng, magnitude: q.magnitude })) : [];
    const now = Date.now();
    const { state, waves } = observeSourceWaves(
      trackerRef.current,
      {
        quakes: { available: quakesOk, items: quakes },
        fires: { available: firesReady, items: fires },
      },
      now,
    );
    trackerRef.current = state;
    if (waves.length > 0 && !document.hidden) pushFxWaves(waves, now);
  }, [enabled, energy, fires, firesReady]);

  // AIS 해협 흐름 — 실제 배 침로·속도 벡터에서만
  useEffect(() => {
    if (!enabled) {
      setGlobeFxStraitFlows([]);
      return;
    }
    setGlobeFxStraitFlows(computeStraitFlows(vessels));
  }, [enabled, vessels]);

  // 항공기·선박 꼬리 — 현재 침로·속도에서만(과거 이력 지어내지 않음)
  useEffect(() => {
    if (!enabled) {
      setGlobeFxTrafficTails([]);
      return;
    }
    setGlobeFxTrafficTails(collectTrafficTails(aircraft, vessels));
  }, [enabled, aircraft, vessels]);

  // 해저케이블·항로 빛 알갱이 — 화면이 켠 선 지오메트리만
  useEffect(() => {
    if (!enabled) {
      setGlobeFxFlowPaths([], []);
      return;
    }
    setGlobeFxFlowPaths(shipping, cables);
  }, [enabled, shipping, cables]);

  return null;
}
