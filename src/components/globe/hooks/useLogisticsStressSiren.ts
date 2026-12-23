"use client";

import { useEffect, useRef } from "react";
import { LOGISTICS_RISK_POINTS } from "@/data/logisticsRiskPoints";
import {
  AIR_RAID_FLY_MS,
  AIR_RAID_SIREN_MS,
  playAirRaidSirenAfterFly,
} from "@/lib/airRaidFocus";
import {
  stressForChokepoint,
  type ChokepointAisObservation,
} from "@/lib/chokepointStressForUi";
import { shouldSoundLogisticsSiren } from "@/lib/logisticsStress";
import { readSoundEnabled } from "@/lib/soundPrefs";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import {
  EMPTY_AUTO_ALERT_BASELINE,
  resolveAutoAlertKeys,
  type AutoAlertBaseline,
} from "@/lib/autoAlertBaseline";

type FlyToFn = (
  lat: number,
  lng: number,
  altitude?: number,
  durationMs?: number,
  camera?: { pitch?: number; bearing?: number },
) => void;

type UseLogisticsStressSirenOptions = {
  paused: boolean;
  ukmtoIncidents: UkmtoIncidentPoint[];
  aisByChokeId?: Record<string, ChokepointAisObservation>;
  flyTo: FlyToFn;
};

/**
 * Siren + fly when a chokepoint newly reaches elevated (A-grade only).
 */
export function useLogisticsStressSiren({
  paused,
  ukmtoIncidents,
  aisByChokeId = {},
  flyTo,
}: UseLogisticsStressSirenOptions) {
  const seenElevatedRef = useRef<AutoAlertBaseline>(EMPTY_AUTO_ALERT_BASELINE);
  const busyRef = useRef(false);
  const busyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flyToRef = useRef(flyTo);
  flyToRef.current = flyTo;

  useEffect(() => {
    return () => {
      if (busyTimerRef.current != null) {
        clearTimeout(busyTimerRef.current);
        busyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (paused) return;

    const elevatedPoints = LOGISTICS_RISK_POINTS.filter((p) =>
      shouldSoundLogisticsSiren(
        stressForChokepoint(p, ukmtoIncidents, aisByChokeId[p.id] ?? null),
      ),
    );

    /**
     * 첫 스냅샷·레이어 OFF→ON 직후·방금 체크박스를 만진 직후는 기준선만.
     * UKMTO는 레이어가 꺼지면 수집을 멈춰(빈 배열) 비었다가, 체크하는 순간 채워진다.
     * 그것을 '새 위험'으로 읽으면 체크할 때마다 사이렌이 나고 카메라가 끌려갔다.
     */
    const resolved = resolveAutoAlertKeys(
      seenElevatedRef.current,
      elevatedPoints.map((p) => p.id),
    );
    seenElevatedRef.current = { seen: resolved.seen, count: resolved.count };
    if (resolved.seeded) return;

    if (busyRef.current) return;

    const next = elevatedPoints.find((p) => resolved.fresh.includes(p.id));
    if (!next) return;

    busyRef.current = true;

    flyToRef.current(next.lat, next.lng, 0.72, AIR_RAID_FLY_MS, {
      pitch: 38,
      bearing: -12,
    });

    playAirRaidSirenAfterFly("tzeva", AIR_RAID_FLY_MS, () => readSoundEnabled());

    if (busyTimerRef.current != null) clearTimeout(busyTimerRef.current);
    busyTimerRef.current = setTimeout(() => {
      busyRef.current = false;
      busyTimerRef.current = null;
    }, AIR_RAID_FLY_MS + AIR_RAID_SIREN_MS + 400);
  }, [paused, ukmtoIncidents, aisByChokeId]);
}