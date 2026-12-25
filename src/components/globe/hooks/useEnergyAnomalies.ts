"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MajorQuake } from "@/lib/energyAnomaly";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import { visibleInterval } from "@/lib/visibleInterval";
import { fetchClientJson } from "@/lib/clientJsonCache";

/**
 * `/api/layers/energy-anomalies`를 5분마다 받아 지구본과 패널이 같이 쓴다.
 * 응답이 지난번과 같으면 state를 그대로 둔다 — 지도 마커가 필요 없이 다시 만들어지지 않게.
 */

export type EnergyAnomaliesState =
  | { kind: "loading" }
  | { kind: "error" }
  | {
      kind: "ok";
      anomalies: EnergyAnomaly[];
      majorQuakes: MajorQuake[];
      earthquakesCount: number;
      thermalAvailable: boolean;
      /** USGS 2.5 천층 지진 피드를 받았는가 — false면 빈 목록은 「미확인」 */
      shallowAvailable: boolean;
      receivedAt: string | null;
      source: string | null;
    };

type Payload = {
  ok?: boolean;
  receivedAt?: string;
  source?: string;
  earthquakesCount?: number;
  thermalAvailable?: boolean;
  shallowAvailable?: boolean;
  anomalies?: unknown;
  majorQuakes?: unknown;
};

const REFRESH_MS = 5 * 60_000;
export const EMPTY_ENERGY_ANOMALIES: EnergyAnomaly[] = [];
export const EMPTY_MAJOR_QUAKES: MajorQuake[] = [];

function isAnomaly(value: unknown): value is EnergyAnomaly {
  if (!value || typeof value !== "object") return false;
  const o = value as Partial<EnergyAnomaly>;
  return (
    typeof o.id === "string" &&
    (o.kind === "seismic" || o.kind === "thermal") &&
    typeof o.facilityId === "string" &&
    typeof o.facilityName === "string" &&
    typeof o.facilityNameKo === "string" &&
    typeof o.facilityType === "string" &&
    typeof o.countryCode === "string" &&
    (o.severity === "critical" || o.severity === "warning") &&
    typeof o.magnitudeOrFrp === "number" &&
    typeof o.distanceKm === "number" &&
    typeof o.lat === "number" &&
    typeof o.lng === "number" &&
    typeof o.eventLat === "number" &&
    typeof o.eventLng === "number" &&
    typeof o.occurredAt === "string" &&
    typeof o.sourceUrl === "string"
  );
}

function isMajorQuake(value: unknown): value is MajorQuake {
  if (!value || typeof value !== "object") return false;
  const q = value as Partial<MajorQuake>;
  return (
    typeof q.id === "string" &&
    typeof q.magnitude === "number" &&
    typeof q.place === "string" &&
    typeof q.lat === "number" &&
    typeof q.lng === "number" &&
    typeof q.occurredAt === "string" &&
    typeof q.sourceUrl === "string"
  );
}

function sameOkState(a: EnergyAnomaliesState, b: EnergyAnomaliesState): boolean {
  if (a.kind !== "ok" || b.kind !== "ok") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

export function useEnergyAnomalies(enabled: boolean = true): { state: EnergyAnomaliesState; refresh: () => void } {
  const [state, setState] = useState<EnergyAnomaliesState>({ kind: "loading" });
  const aliveRef = useRef(true);

  const pull = useCallback(async () => {
    try {
      const body = await fetchClientJson<Payload>("/api/layers/energy-anomalies", { ttlMs: 60_000 });
      if (!body) throw new Error("http_unavailable");
      if (body.ok !== true) throw new Error("upstream_unavailable");
      const anomalies = Array.isArray(body.anomalies)
        ? body.anomalies.filter(isAnomaly)
        : null;
      const majorQuakes = Array.isArray(body.majorQuakes)
        ? body.majorQuakes.filter(isMajorQuake)
        : null;
      if (anomalies === null || majorQuakes === null) throw new Error("bad_payload");

      const next: EnergyAnomaliesState = {
        kind: "ok",
        anomalies: anomalies.length > 0 ? anomalies : EMPTY_ENERGY_ANOMALIES,
        majorQuakes: majorQuakes.length > 0 ? majorQuakes : EMPTY_MAJOR_QUAKES,
        earthquakesCount:
          typeof body.earthquakesCount === "number" && Number.isFinite(body.earthquakesCount)
            ? body.earthquakesCount
            : 0,
        thermalAvailable: body.thermalAvailable === true,
        shallowAvailable: body.shallowAvailable !== false,
        receivedAt: typeof body.receivedAt === "string" ? body.receivedAt : null,
        source: typeof body.source === "string" ? body.source : null,
      };
      if (!aliveRef.current) return;
      setState((prev) => (sameOkState(prev, next) ? prev : next));
    } catch {
      if (!aliveRef.current) return;
      setState((prev) => (prev.kind === "error" ? prev : { kind: "error" }));
    }
  }, []);

  useEffect(() => {
    // false면 아직 부르지 않는다 — 첫 화면이 그려진 뒤에 켜진다
    if (!enabled) return undefined;
    aliveRef.current = true;
    void pull();
    // 배경 탭에서는 멈추고, 탭으로 돌아오면 바로 한 번 갱신한다
    const stop = visibleInterval(() => void pull(), REFRESH_MS);
    return () => {
      aliveRef.current = false;
      stop();
    };
  }, [pull, enabled]);

  const refresh = useCallback(() => {
    void pull();
  }, [pull]);

  return useMemo(() => ({ state, refresh }), [state, refresh]);
}
