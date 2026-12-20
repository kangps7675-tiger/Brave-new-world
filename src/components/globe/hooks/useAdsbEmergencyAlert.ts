"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TrackedAircraft } from "@/lib/adsbClient";
import {
  AIR_RAID_FLY_MS,
  AIR_RAID_SIREN_MS,
} from "@/lib/airRaidFocus";
import { normalizeSquawk } from "@/lib/adsbEmergency";
import { visibleInterval } from "@/lib/visibleInterval";
import { createNewIntakeTracker, squawk7700Keys, type NewIntakeTracker } from "@/lib/tacticalIntake";
import { playNewIntakeBeep } from "@/lib/tacticalSounds";

export type AdsbEmergencyOffer = {
  key: string;
  aircraft: TrackedAircraft;
  squawk: string;
  activeCount: number;
};

type FlyToFn = (
  lat: number,
  lng: number,
  altitude?: number,
  durationMs?: number,
  camera?: { pitch?: number; bearing?: number },
) => void;

type Options = {
  paused: boolean;
  flyTo: FlyToFn;
  /**
   * 관측(Cesium) 모드일 때만 true — ADS-B 엔티티가 실제로 그려지는 유일한 모드다.
   * 지정학/지경학/항적(MapLibre) 모드에서는 flyTo가 카메라를 움직여도 화면에
   * 아무것도 안 보이므로, 자동 fly·사이렌 없이 배너만 띄우고 "관측 모드로 이동"은
   * GlobeDashboard가 배너의 액션 버튼으로 처리한다.
   */
  /** Optional: open aircraft in analysis panel */
  onSelectAircraft?: (aircraft: TrackedAircraft) => void;
};

const POLL_MS = 45_000;

/**
 * Poll /api/adsb-emergency; on newly seen hex → flyTo + siren + banner.
 * First snapshot only seeds seen-set (no alert on page load).
 */
export function useAdsbEmergencyAlert({
  paused,
  flyTo,
  onSelectAircraft,
}: Options) {
  const [offer, setOffer] = useState<AdsbEmergencyOffer | null>(null);
  const seenRef = useRef<Set<string> | null>(null);
  /** 신규 7700 포착 비프 — 배너의 seen과 따로 굴린다(배너가 바쁠 때도 신규 hex는 한 번 울린다) */
  const squawkIntakeRef = useRef<NewIntakeTracker | null>(null);
  if (squawkIntakeRef.current == null) squawkIntakeRef.current = createNewIntakeTracker();
  const busyRef = useRef(false);
  const busyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flyToRef = useRef(flyTo);
  flyToRef.current = flyTo;
  const onSelectRef = useRef(onSelectAircraft);
  onSelectRef.current = onSelectAircraft;

  const dismissOffer = useCallback(() => setOffer(null), []);

  useEffect(() => {
    return () => {
      if (busyTimerRef.current != null) clearTimeout(busyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (paused) return;

    let cancelled = false;

    const tick = async () => {
      try {
        const res = await fetch("/api/adsb-emergency", { headers: { Accept: "application/json" } });
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as { ok?: boolean; aircraft?: TrackedAircraft[] };
        // 상류 실패(ok:false)는 "비상 없음"이 아니라 미확인이다 — 배너를 내리거나 기준을 잡지 않는다
        if (payload.ok === false) return;
        const list = Array.isArray(payload.aircraft) ? payload.aircraft : [];
        const withPos = list.filter(
          (ac) => Number.isFinite(ac.lat) && Number.isFinite(ac.lng) && ac.hex,
        );

        // 첫 응답은 기준선으로만 쓰고 조용히 지나간다 — 그 뒤 새로 보이는 7700 hex에만 비프
        const fresh7700 = squawkIntakeRef.current!.observe(squawk7700Keys(withPos));
        if (fresh7700.length > 0) playNewIntakeBeep({ kind: "squawk" });

        if (seenRef.current === null) {
          seenRef.current = new Set(withPos.map((ac) => ac.hex));
          return;
        }

        if (busyRef.current) return;

        const fresh = withPos.find((ac) => !seenRef.current!.has(ac.hex));
        if (!fresh) {
          // Drop banner if cleared
          setOffer((prev) => {
            if (!prev) return prev;
            if (withPos.some((ac) => ac.hex === prev.aircraft.hex)) return prev;
            return null;
          });
          return;
        }

        seenRef.current.add(fresh.hex);
        busyRef.current = true;

        const squawk = normalizeSquawk(fresh.squawk) ?? "7700";

        setOffer({
          key: `${fresh.hex}-${Date.now()}`,
          aircraft: fresh,
          squawk,
          activeCount: withPos.length,
        });

        if (busyTimerRef.current != null) clearTimeout(busyTimerRef.current);
        busyTimerRef.current = setTimeout(() => {
          busyRef.current = false;
          busyTimerRef.current = null;
        }, AIR_RAID_FLY_MS + AIR_RAID_SIREN_MS + 400);
      } catch {
        /* ignore poll errors */
      }
    };

    void tick();
    const stop = visibleInterval(() => void tick(), POLL_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, [paused]);

  return { adsbEmergencyOffer: offer, dismissAdsbEmergencyOffer: dismissOffer };
}
