"use client";

/**
 * 지상 전략 시설 3D · 배선 · OSM 온디맨드 인프라 레이어 정의.
 * MapGlobeView의 `<Map>` 안에 들어가며, 데이터(GeoJSON)는 부모가 useMemo로 만든다.
 */

import { memo, type ComponentType } from "react";
import type { FeatureCollection, LineString, Point, Polygon } from "geojson";
import { Layer, Source } from "react-map-gl/maplibre";
import {
  groundFacilityColorExpression,
  groundFacilityHeightExpression,
  groundFacilityOpacityExpression,
  groundFacilitySelectedFilter,
  GROUND_FACILITY_MAX_ZOOM,
  GROUND_FACILITY_MIN_ZOOM,
} from "@/lib/groundFacilities3d";

const LooseLayer = Layer as unknown as ComponentType<Record<string, unknown>>;

export const GROUND_FACILITY_SOURCE_ID = "ground-facility-source";
export const GROUND_FACILITY_LAYER_ID = "ground-facility-extrusion";
export const GROUND_FACILITY_SELECTED_LAYER_ID = "ground-facility-selected";

export const GROUND_WIRING_SOURCE_ID = "ground-wiring-source";
export const GROUND_WIRING_HIGHLIGHT_SOURCE_ID = "ground-wiring-highlight-source";
export const GROUND_OSM_LINES_SOURCE_ID = "ground-osm-lines-source";
export const GROUND_OSM_SUBSTATION_SOURCE_ID = "ground-osm-substation-source";

export type GroundInfraLayersProps = {
  facilityFc: FeatureCollection<Polygon>;
  ambientWiringFc: FeatureCollection<LineString>;
  highlightWiringFc: FeatureCollection<LineString>;
  osmLinesFc: FeatureCollection<LineString>;
  osmSubstationsFc: FeatureCollection<Point>;
  selectedFacilityId: string | null;
  /** 줌 6.5+ && 일반 모드 — 3D 시설·배선 표시 */
  armed: boolean;
  /** 줌 11+ && 일반 모드 — OSM 온디맨드 인프라 표시 */
  osmArmed: boolean;
  ultraLite: boolean;
};

const EMPTY_LINE_FC: FeatureCollection<LineString> = { type: "FeatureCollection", features: [] };
const EMPTY_POINT_FC: FeatureCollection<Point> = { type: "FeatureCollection", features: [] };

/**
 * 부모(MapGlobeView)는 줌 유휴 때마다 다시 렌더된다. 이 컴포넌트는 줌 값 자체가 아니라
 * 임계 불리언(`armed`·`osmArmed`)과 useMemo로 만든 GeoJSON 참조만 받으므로,
 * 단순 줌 변경에서는 React.memo로 레이어 재생성을 건너뛴다(GeoJSON 재계산 없음).
 */
export const GroundInfraLayers = memo(function GroundInfraLayers({
  facilityFc,
  ambientWiringFc,
  highlightWiringFc,
  osmLinesFc,
  osmSubstationsFc,
  selectedFacilityId,
  armed,
  osmArmed,
  ultraLite,
}: GroundInfraLayersProps) {
  const facilityVisible = armed && !ultraLite && facilityFc.features.length > 0;
  const wiringVisible = armed && !ultraLite && ambientWiringFc.features.length > 0;
  const highlightVisible =
    armed && !ultraLite && selectedFacilityId != null && highlightWiringFc.features.length > 0;
  const osmVisible = osmArmed && !ultraLite;
  const hasSelection = selectedFacilityId != null;

  return (
    <>
      {/* ── 지상 전략 시설 3D 블록 ── */}
      {facilityVisible ? (
        <Source id={GROUND_FACILITY_SOURCE_ID} type="geojson" data={facilityFc}>
          <LooseLayer
            id={GROUND_FACILITY_LAYER_ID}
            type="fill-extrusion"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            maxzoom={GROUND_FACILITY_MAX_ZOOM}
            paint={{
              "fill-extrusion-color": groundFacilityColorExpression(),
              "fill-extrusion-height": groundFacilityHeightExpression(),
              "fill-extrusion-base": ["get", "baseM"],
              "fill-extrusion-opacity": groundFacilityOpacityExpression(),
              "fill-extrusion-vertical-gradient": true,
            }}
          />
          <LooseLayer
            id={GROUND_FACILITY_SELECTED_LAYER_ID}
            type="fill-extrusion"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            maxzoom={GROUND_FACILITY_MAX_ZOOM}
            filter={groundFacilitySelectedFilter(selectedFacilityId)}
            paint={{
              "fill-extrusion-color": "#fff7cc",
              "fill-extrusion-height": groundFacilityHeightExpression(),
              "fill-extrusion-base": ["get", "baseM"],
              "fill-extrusion-opacity": 0.5,
            }}
          />
        </Source>
      ) : null}

      {/* ── 시설에 물린 배선(상시 은은한 2중 발광) ── */}
      {wiringVisible ? (
        <Source id={GROUND_WIRING_SOURCE_ID} type="geojson" data={ambientWiringFc}>
          <LooseLayer
            id="ground-wiring-glow"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 1.4, 10, 3.4, 16, 7],
              "line-opacity": [
                "case",
                ["!=", ["get", "alert"], ""],
                hasSelection ? 0.42 : 0.5,
                hasSelection ? 0.08 : 0.24,
              ],
              "line-blur": ["interpolate", ["linear"], ["zoom"], 6.5, 0.8, 16, 1.8],
            }}
          />
          <LooseLayer
            id="ground-wiring-core"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 0.6, 10, 1.3, 16, 2.6],
              "line-opacity": [
                "case",
                ["!=", ["get", "alert"], ""],
                0.95,
                hasSelection ? 0.18 : 0.72,
              ],
            }}
          />
        </Source>
      ) : null}

      {/* ── 선택한 시설에 물린 배선만 강하게(경고 시설이면 점선 경고 코어) ── */}
      {highlightVisible ? (
        <Source id={GROUND_WIRING_HIGHLIGHT_SOURCE_ID} type="geojson" data={highlightWiringFc}>
          <LooseLayer
            id="ground-wiring-highlight-glow"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 3, 12, 7, 16, 12],
              "line-opacity": 0.55,
              "line-blur": 1.6,
            }}
          />
          <LooseLayer
            id="ground-wiring-highlight-core"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            filter={["==", ["get", "alert"], ""]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 1.2, 12, 2.4, 16, 4],
              "line-opacity": 0.98,
            }}
          />
          <LooseLayer
            id="ground-wiring-highlight-alert-core"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            filter={["!=", ["get", "alert"], ""]}
            layout={{ "line-cap": "butt", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 1.6, 12, 3.2, 16, 5],
              "line-opacity": 0.98,
              "line-dasharray": [1.4, 0.9],
            }}
          />
        </Source>
      ) : null}

      {/* ── 줌 11+ OSM Overpass 실제 송전선·배관 ── */}
      {osmVisible && osmLinesFc.features.length > 0 ? (
        <Source id={GROUND_OSM_LINES_SOURCE_ID} type="geojson" data={osmLinesFc}>
          <LooseLayer
            id="ground-osm-power-glow"
            type="line"
            minzoom={11}
            filter={["!=", ["get", "kind"], "pipeline"]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": "#67e8f9",
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2.2, 14, 4.4, 18, 8],
              "line-opacity": 0.26,
              "line-blur": 1.4,
            }}
          />
          <LooseLayer
            id="ground-osm-power-core"
            type="line"
            minzoom={11}
            filter={["!=", ["get", "kind"], "pipeline"]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": ["match", ["get", "kind"], "power-cable", "#a5f3fc", "#e0f7ff"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.9, 14, 1.6, 18, 2.8],
              "line-opacity": 0.86,
            }}
          />
          <LooseLayer
            id="ground-osm-pipe-glow"
            type="line"
            minzoom={11}
            filter={["==", ["get", "kind"], "pipeline"]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": "#fdba74",
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2.2, 14, 4.2, 18, 7],
              "line-opacity": 0.24,
              "line-blur": 1.4,
            }}
          />
          <LooseLayer
            id="ground-osm-pipe-core"
            type="line"
            minzoom={11}
            filter={["==", ["get", "kind"], "pipeline"]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": "#fdba74",
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.9, 14, 1.5, 18, 2.4],
              "line-opacity": 0.85,
              "line-dasharray": [1.2, 0.8],
            }}
          />
        </Source>
      ) : null}

      {/* ── 줌 11+ OSM 변전소 ── */}
      {osmVisible && osmSubstationsFc.features.length > 0 ? (
        <Source id={GROUND_OSM_SUBSTATION_SOURCE_ID} type="geojson" data={osmSubstationsFc}>
          <LooseLayer
            id="ground-osm-substation"
            type="circle"
            minzoom={11}
            paint={{
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.4, 14, 5.5, 17, 8.5],
              "circle-color": "#fde68a",
              "circle-opacity": 0.9,
              "circle-stroke-color": "rgba(2, 6, 14, 0.85)",
              "circle-stroke-width": 1.1,
            }}
          />
        </Source>
      ) : null}
    </>
  );
});

export { EMPTY_LINE_FC, EMPTY_POINT_FC };
