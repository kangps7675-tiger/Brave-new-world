"use client";

import { useEffect, useRef } from "react";
import { pushFlashAlert } from "@/lib/flashAlert";
import type { EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import {
  createGridFlashTracker,
  ingestBgpFlash,
  ingestPowerGridFlash,
  type GridFlashTracker,
} from "@/lib/gridBgpFlash";
import type { PowerGridPayload } from "@/lib/powerGrid";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 전력 도매가 급등·BGP 프리픽스 급락 감시자.
 *
 * [MarketSurgeWatcher]처럼 지구본 화면에서 늘 돌면서 두 라우트를 주기적으로 읽는다.
 * 첫 스냅샷은 시장·국가별 기준선으로만 남기고, 다음 스냅샷부터 «전에는 없던 경보»가
 * 새로 생겼을 때만 `pushFlashAlert`로 넘긴다.
 * - 전력 도매가: 보라색 `market_surge` 톤. 다만 단순 가격 급등은 Flash로 튀지 않는다 — `news`로
 *   넘어온 최근 속보 가운데 트리거 키워드 + 신뢰 출처를 갖춘 «동반 속보»가 있을 때만 통과한다.
 * - BGP 라우팅: 주황색 `breaking` 톤
 * 응답을 못 받으면 이번 차례는 건너뛴다 — 없는 경보를 만들지 않는다.
 */

const POWER_REFRESH_MS = 2 * 60_000;
const BGP_REFRESH_MS = 5 * 60_000;

export function GridBgpFlashWatcher({
  enabled = true,
  news,
}: {
  enabled?: boolean;
  /** 최근 속보 목록 — 전력 도매가 Flash의 «동반 트리거 속보» 후보 */
  news?: readonly EnergyFlashNewsItem[] | null;
}) {
  const trackerRef = useRef<GridFlashTracker>(createGridFlashTracker());
  const newsRef = useRef<readonly EnergyFlashNewsItem[] | null>(news ?? null);
  newsRef.current = news ?? null;

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;

    const pullPower = async () => {
      try {
        const payload = await fetchClientJson<PowerGridPayload>("/api/power-grid", { ttlMs: 60_000 });
        if (!payload || !alive) return;
        const result = ingestPowerGridFlash(trackerRef.current, payload, Date.now(), {
          evidenceNews: newsRef.current,
        });
        trackerRef.current = result.tracker;
        for (const input of result.inputs) pushFlashAlert(input, Date.now());
      } catch {
        // 전력 가격을 못 받으면 기준선을 건드리지 않고 넘어간다
      }
    };

    const pullBgp = async () => {
      try {
        const payload = await fetchClientJson<BgpRoutingPayload>("/api/bgp-routing", { ttlMs: 60_000 });
        if (!payload || !alive) return;
        const result = ingestBgpFlash(trackerRef.current, payload, Date.now());
        trackerRef.current = result.tracker;
        for (const input of result.inputs) pushFlashAlert(input, Date.now());
      } catch {
        // BGP 집계를 못 받으면 기준선을 건드리지 않고 넘어간다
      }
    };

    void pullPower();
    void pullBgp();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stopPower = visibleInterval(() => void pullPower(), POWER_REFRESH_MS);
    const stopBgp = visibleInterval(() => void pullBgp(), BGP_REFRESH_MS);
    return () => {
      alive = false;
      stopPower();
      stopBgp();
    };
  }, [enabled]);

  return null;
}
