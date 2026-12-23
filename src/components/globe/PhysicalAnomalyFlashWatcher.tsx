"use client";

import { useEffect, useRef } from "react";
import { pushFlashAlert } from "@/lib/flashAlert";
import type { EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import {
  buildAdsbEmergencyFlashInputs,
  buildEnergyAnomalyFlashInputs,
  buildGpsJamFlashInputs,
} from "@/lib/physicalAnomalyFlash";

/**
 * 물리 신호 속보 감시자 — 무료 공개 자료만 주기적으로 읽는다(추가 유료 API 0원).
 *  - `/api/gps-jam` 5분: 실시간 급증 권역(어제 기준선 대비 +20%p 이상, 표본 5대 이상)
 *  - `/api/layers/energy-anomalies` 5분: 위성 열점(FRP 100MW 이상)·시설 반경 지진·0~5km 천층 지진
 *  - `/api/adsb-emergency` 2분: 항공기 7700/7600/7500 비상 스쿽
 *
 * 같은 지역·사건·센서 이상은 `physicalFlashMemory`의 영속 키로 한 번만 울린다(폴링마다 반복 없음).
 * 응답을 못 받으면 이번 차례는 건너뛴다 — 없는 신호를 만들지 않는다.
 *
 * 에너지 시설 이상(열점·시설 반경 지진)은 `news`로 넘어온 최근 속보 가운데 트리거 키워드 + 신뢰 출처를
 * 갖춘 것만 «동반 속보»로 붙인다. 동반 속보 없이 혼자 Flash로 튀지 않는다(에너지 Flash 게이트).
 *
 * 전력 도매가·BGP는 `GridBgpFlashWatcher`가 같은 `physicalAnomaly` 정보를 붙여 보낸다.
 */

const GPS_REFRESH_MS = 5 * 60_000;
const ENERGY_REFRESH_MS = 5 * 60_000;
const ADSB_REFRESH_MS = 2 * 60_000;

export function PhysicalAnomalyFlashWatcher({
  enabled = true,
  news,
}: {
  enabled?: boolean;
  /** 최근 속보 목록 — 에너지 시설 이상 Flash의 «동반 트리거 속보» 후보 */
  news?: readonly EnergyFlashNewsItem[] | null;
}) {
  const newsRef = useRef<readonly EnergyFlashNewsItem[] | null>(news ?? null);
  newsRef.current = news ?? null;
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;

    const pullGps = async () => {
      try {
        const res = await fetch("/api/gps-jam", { cache: "no-store" });
        if (!res.ok) return;
        const payload = await res.json();
        if (!alive) return;
        const now = Date.now();
        for (const input of buildGpsJamFlashInputs(payload, now)) pushFlashAlert(input, now);
      } catch {
        // GPS 재밍 집계를 못 받으면 이번 차례는 건너뛴다
      }
    };

    const pullEnergy = async () => {
      try {
        const res = await fetch("/api/layers/energy-anomalies", { cache: "no-store" });
        if (!res.ok) return;
        const payload = await res.json();
        if (!alive) return;
        const now = Date.now();
        for (const input of buildEnergyAnomalyFlashInputs(payload, now, { evidenceNews: newsRef.current })) {
          pushFlashAlert(input, now);
        }
      } catch {
        // 위성 열점·지진 자료를 못 받으면 이번 차례는 건너뛴다
      }
    };

    const pullAdsb = async () => {
      try {
        const res = await fetch("/api/adsb-emergency", { cache: "no-store" });
        if (!res.ok) return;
        const payload = await res.json();
        if (!alive) return;
        const now = Date.now();
        for (const input of buildAdsbEmergencyFlashInputs(payload, now)) pushFlashAlert(input, now);
      } catch {
        // 비상 스쿽 자료를 못 받으면 이번 차례는 건너뛴다
      }
    };

    void pullGps();
    void pullEnergy();
    void pullAdsb();
    const gpsTimer = window.setInterval(() => void pullGps(), GPS_REFRESH_MS);
    const energyTimer = window.setInterval(() => void pullEnergy(), ENERGY_REFRESH_MS);
    const adsbTimer = window.setInterval(() => void pullAdsb(), ADSB_REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(gpsTimer);
      window.clearInterval(energyTimer);
      window.clearInterval(adsbTimer);
    };
  }, [enabled]);

  return null;
}
