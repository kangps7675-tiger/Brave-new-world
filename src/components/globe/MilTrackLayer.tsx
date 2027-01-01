"use client";

/**
 * 군용기·해군 함정 페이드아웃 항적 레이어.
 *
 * - 꼬리선: `milTrackTrails.ts`가 구운 선분 GeoJSON(피처마다 opacity)을 그대로 그린다.
 *   선폭 1.2px 고정 · line-cap/line-join round · 오래된 점일수록 옅고 창(24h)을 지나면 사라진다.
 * - 대치·근접 관측 지점: 서로 다른 진영으로 식별된 개체가 가까운 거리(항공 80 km · 함정 40 km)에서
 *   같은 시각 창(±45분) 안에 포착된 곳에만 얇은 스틸블루/앰버 링. 링에 마우스를 올리면 관측 요약 팝업.
 *
 * 데이터는 상위(GlobeDashboard)가 만든다 — 이 컴포넌트는 그리기와 호버만 맡는다.
 */

import { memo, useEffect, useMemo, useState, type ComponentType } from "react";
import { Layer, Popup, Source, useMap } from "react-map-gl/maplibre";
import {
  MIL_STANDOFF_RING_LAYER_ID,
  MIL_STANDOFF_SOURCE_ID,
  MIL_TRAIL_AIRCRAFT_COLOR,
  MIL_TRAIL_AIRCRAFT_LAYER_ID,
  MIL_TRAIL_SHIP_COLOR,
  MIL_TRAIL_SHIP_LAYER_ID,
  MIL_TRAIL_SOURCE_ID,
  buildMilStandoffGeoJson,
  type MilStandoff,
} from "@/lib/milTrackTrails";
import type { LabelLanguage } from "@/lib/layerPrefs";

const LooseLayer = Layer as unknown as ComponentType<Record<string, unknown>>;

export type MilTrackLayerProps = {
  active: boolean;
  trails: GeoJSON.FeatureCollection;
  standoffs: readonly MilStandoff[];
  lang?: LabelLanguage;
};

const EMPTY_STANDOFFS: readonly MilStandoff[] = [];

/** ISO 시각 → "MM-DD HH:MM UTC" */
export function standoffUtcStamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

export const MilTrackLayer = memo(function MilTrackLayer({
  active,
  trails,
  standoffs = EMPTY_STANDOFFS,
  lang = "ko",
}: MilTrackLayerProps) {
  const { current: mapRef } = useMap();
  const en = lang === "en";
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const standoffFc = useMemo(() => buildMilStandoffGeoJson(standoffs), [standoffs]);
  const hasTrails = trails?.features?.length > 0;
  const hasStandoffs = standoffs.length > 0;

  useEffect(() => {
    if (!active) {
      setHoveredIdx((prev) => (prev == null ? prev : null));
      return;
    }
    const map = mapRef?.getMap();
    if (!map) return;
    const onMove = (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      const raw = e.features?.[0]?.properties?.index;
      const idx = Number(raw);
      if (!Number.isFinite(idx)) return;
      setHoveredIdx((prev) => (prev === idx ? prev : idx));
    };
    const onLeave = () => {
      setHoveredIdx((prev) => (prev == null ? prev : null));
      const canvas = map.getCanvas();
      if (canvas) canvas.style.cursor = "";
    };
    const onEnter = () => {
      const canvas = map.getCanvas();
      if (canvas) canvas.style.cursor = "pointer";
    };
    map.on("mousemove", MIL_STANDOFF_RING_LAYER_ID, onMove as never);
    map.on("mouseleave", MIL_STANDOFF_RING_LAYER_ID, onLeave as never);
    map.on("mouseenter", MIL_STANDOFF_RING_LAYER_ID, onEnter as never);
    return () => {
      map.off("mousemove", MIL_STANDOFF_RING_LAYER_ID, onMove as never);
      map.off("mouseleave", MIL_STANDOFF_RING_LAYER_ID, onLeave as never);
      map.off("mouseenter", MIL_STANDOFF_RING_LAYER_ID, onEnter as never);
    };
  }, [active, mapRef]);

  if (!active || (!hasTrails && !hasStandoffs)) return null;

  const hovered = hoveredIdx != null ? standoffs[hoveredIdx] ?? null : null;
  const kindLabel = (kind: "aircraft" | "ship") =>
    kind === "aircraft" ? (en ? "Aircraft" : "항공기") : en ? "Ship" : "함정";

  return (
    <>
      {hasTrails ? (
        <Source id={MIL_TRAIL_SOURCE_ID} type="geojson" data={trails}>
          <LooseLayer
            id={MIL_TRAIL_AIRCRAFT_LAYER_ID}
            type="line"
            filter={["==", ["get", "trackKind"], "aircraft"]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": MIL_TRAIL_AIRCRAFT_COLOR,
              "line-width": 1.2,
              "line-opacity": ["get", "opacity"],
            }}
          />
          <LooseLayer
            id={MIL_TRAIL_SHIP_LAYER_ID}
            type="line"
            filter={["==", ["get", "trackKind"], "ship"]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": MIL_TRAIL_SHIP_COLOR,
              "line-width": 1.2,
              "line-opacity": ["get", "opacity"],
            }}
          />
        </Source>
      ) : null}

      {hasStandoffs ? (
        <Source id={MIL_STANDOFF_SOURCE_ID} type="geojson" data={standoffFc}>
          <LooseLayer
            id={MIL_STANDOFF_RING_LAYER_ID}
            type="circle"
            paint={{
              "circle-radius": [
                "interpolate",
                ["linear"],
                ["zoom"],
                1.5,
                9,
                5,
                15,
                10,
                21,
              ],
              "circle-color": "rgba(0,0,0,0)",
              "circle-stroke-color": ["get", "color"],
              "circle-stroke-width": 1.2,
              "circle-stroke-opacity": 0.9,
            }}
          />
        </Source>
      ) : null}

      {hovered ? (
        <Popup
          longitude={hovered.lng}
          latitude={hovered.lat}
          anchor="top"
          offset={14}
          closeButton={false}
          closeOnClick={false}
          maxWidth="300px"
        >
          <div
            data-standoff-hover={hovered.id}
            className="min-w-[200px] text-caption leading-snug text-slate-900"
          >
            <div className="font-semibold">
              {en
                ? `${hovered.a.countryNameEn} × ${hovered.b.countryNameEn} proximity`
                : `${hovered.a.countryNameKo} × ${hovered.b.countryNameKo} 근접 관측`}
            </div>
            <div className="mt-1 text-micro text-slate-600">
              <div>{`${hovered.a.label} · ${kindLabel(hovered.a.kind)}`}</div>
              <div>{`${hovered.b.label} · ${kindLabel(hovered.b.kind)}`}</div>
            </div>
            <div className="mt-1 font-mono text-micro text-slate-700">
              {`${Math.round(hovered.distanceKm)} km · ${standoffUtcStamp(hovered.at)}`}
            </div>
            <div className="mt-1 text-micro text-slate-500">
              {en
                ? "Same ±45 min window · engagement not verified"
                : "같은 시각 창 ±45분 · 교전 여부 미확인"}
            </div>
          </div>
        </Popup>
      ) : null}
    </>
  );
});
