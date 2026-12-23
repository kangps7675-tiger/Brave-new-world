"use client";

/**
 * 지상 전략 시설 3D · 배선 · OSM 온디맨드 4축 배선망(전력·배관·통신·철도) 레이어 정의.
 * MapGlobeView의 `<Map>` 안에 들어가며, 데이터(GeoJSON)는 부모가 useMemo로 만든다.
 *
 * OSM 4축 색·선 구분
 *  - 전력   power    #f59e0b (앰버)   실선
 *  - 배관   pipeline #22d3ee (시안)   실선
 *  - 통신   telecom  #a78bfa (바이올렛) 실선
 *  - 철도   rail     #94a3b8 (슬레이트) 점선
 */

import { memo, type ComponentType } from "react";
import type { FeatureCollection, LineString, Point, Polygon } from "geojson";
import { Layer, Source } from "react-map-gl/maplibre";
import {
  groundFacilityColorExpression,
  groundFacilityHeightExpression,
  groundFacilityOpacityExpression,
  groundFacilitySelectedFilter,
  GROUND_FACILITY_EXTRUSION_MIN_ZOOM,
  GROUND_FACILITY_MAX_ZOOM,
  GROUND_FACILITY_MIN_ZOOM,
  GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM,
  GROUND_STRATEGIC_NUCLEAR_OUTLINE,
} from "@/lib/groundFacilities3d";
import {
  GROUND_WIRING_AXIS_COLOR,
} from "@/lib/groundWiring";

const LooseLayer = Layer as unknown as ComponentType<Record<string, unknown>>;

export const GROUND_FACILITY_SOURCE_ID = "ground-facility-source";
export const GROUND_FACILITY_LAYER_ID = "ground-facility-extrusion";
export const GROUND_STRATEGIC_NUCLEAR_LAYER_ID = "ground-facility-strategic-extrusion";
export const GROUND_FACILITY_SELECTED_LAYER_ID = "ground-facility-selected";

export const GROUND_WIRING_SOURCE_ID = "ground-wiring-source";
export const GROUND_WIRING_HIGHLIGHT_SOURCE_ID = "ground-wiring-highlight-source";
export const GROUND_OSM_LINES_SOURCE_ID = "ground-osm-lines-source";
export const GROUND_OSM_SUBSTATION_SOURCE_ID = "ground-osm-substation-source";
export const GROUND_OSM_TELECOM_SOURCE_ID = "ground-osm-telecom-source";

/** 4축 색 — 전력 앰버 · 배관 시안 · 통신 바이올렛 · 철도 슬레이트 */
export const GROUND_OSM_AXIS_COLOR_EXPRESSION: unknown[] = [
  "match",
  ["get", "axis"],
  "power",
  GROUND_WIRING_AXIS_COLOR.power,
  "pipeline",
  GROUND_WIRING_AXIS_COLOR.pipeline,
  "telecom",
  GROUND_WIRING_AXIS_COLOR.telecom,
  "rail",
  GROUND_WIRING_AXIS_COLOR.rail,
  GROUND_WIRING_AXIS_COLOR.power,
];

export type GroundInfraLayersProps = {
  facilityFc: FeatureCollection<Polygon>;
  ambientWiringFc: FeatureCollection<LineString>;
  highlightWiringFc: FeatureCollection<LineString>;
  osmLinesFc: FeatureCollection<LineString>;
  osmSubstationsFc: FeatureCollection<Point>;
  osmTelecomSitesFc: FeatureCollection<Point>;
  selectedFacilityId: string | null;
  /** 줌 6.5+ && 일반 모드 — 3D 시설·배선 표시 */
  armed: boolean;
  /** 줌 9+ 또는 선택 시설 즉시조회 && 일반 모드 — OSM 4축 배선 표시 */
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
  osmTelecomSitesFc,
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
            minzoom={GROUND_FACILITY_EXTRUSION_MIN_ZOOM}
            maxzoom={GROUND_FACILITY_MAX_ZOOM}
            filter={["!=", ["get", "strategic"], 1]}
            paint={{
              "fill-extrusion-color": groundFacilityColorExpression(),
              "fill-extrusion-height": groundFacilityHeightExpression(),
              "fill-extrusion-base": ["get", "baseM"],
              "fill-extrusion-opacity": groundFacilityOpacityExpression(),
              "fill-extrusion-vertical-gradient": true,
            }}
          />
          {/* 군사 목적 전략 핵시설 — 검은 3D 매스. 일반 시설(8+)보다 먼저 6.5부터 그려
              평양~삭간몰을 한 화면에 담는 저배율에서도 위치가 바로 읽히게 한다 */}
          <LooseLayer
            id={GROUND_STRATEGIC_NUCLEAR_LAYER_ID}
            type="fill-extrusion"
            minzoom={GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM}
            maxzoom={GROUND_FACILITY_MAX_ZOOM}
            filter={["==", ["get", "strategic"], 1]}
            paint={{
              "fill-extrusion-color": groundFacilityColorExpression(),
              "fill-extrusion-height": groundFacilityHeightExpression(),
              "fill-extrusion-base": ["get", "baseM"],
              "fill-extrusion-opacity": groundFacilityOpacityExpression(),
              "fill-extrusion-vertical-gradient": true,
            }}
          />
          {/* 선택한 시설은 저배율에서도 즉시 3D 블록으로 되짚어 준다 */}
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
          {/* 군사 목적 전략 핵시설 — 검은 3D 매스의 바닥 윤곽 (어두운 인텔 모드 위 가독성) */}
          <LooseLayer
            id="ground-facility-strategic-outline"
            type="line"
            minzoom={GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM}
            maxzoom={GROUND_FACILITY_MAX_ZOOM}
            filter={["==", ["get", "strategic"], 1]}
            paint={{
              "line-color": GROUND_STRATEGIC_NUCLEAR_OUTLINE,
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 1.4, 12, 2.4],
              "line-opacity": 0.95,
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
              // line-blur는 매 프레임 GPU 블러 패스를 하나 더 쓴다 — 넓은 반투명 선으로 발광을 대신한다
            }}
          />
          <LooseLayer
            id="ground-wiring-core"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            filter={["!=", ["get", "kind"], "rail"]}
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
          <LooseLayer
            id="ground-wiring-core-rail"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            filter={["==", ["get", "kind"], "rail"]}
            layout={{ "line-cap": "butt", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 0.6, 10, 1.2, 16, 2.3],
              "line-opacity": [
                "case",
                ["!=", ["get", "alert"], ""],
                0.95,
                hasSelection ? 0.18 : 0.72,
              ],
              "line-dasharray": [1.4, 0.9],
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
            }}
          />
          <LooseLayer
            id="ground-wiring-highlight-core"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            filter={["all", ["==", ["get", "alert"], ""], ["!=", ["get", "kind"], "rail"]]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 1.2, 12, 2.4, 16, 4],
              "line-opacity": 0.98,
            }}
          />
          <LooseLayer
            id="ground-wiring-highlight-rail-core"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            filter={["all", ["==", ["get", "alert"], ""], ["==", ["get", "kind"], "rail"]]}
            layout={{ "line-cap": "butt", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 1.1, 12, 2.1, 16, 3.4],
              "line-opacity": 0.95,
              "line-dasharray": [1.4, 0.9],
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

      {/* ── OSM Overpass 4축 실제 배선 — 전력·배관·통신·철도 인입선 ── */}
      {osmVisible && osmLinesFc.features.length > 0 ? (
        <Source id={GROUND_OSM_LINES_SOURCE_ID} type="geojson" data={osmLinesFc}>
          {/* 발광(4축 공통 색) */}
          <LooseLayer
            id="ground-osm-line-glow"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": GROUND_OSM_AXIS_COLOR_EXPRESSION,
              "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 2.2, 10, 3.6, 14, 5.6, 18, 8.5],
              "line-opacity": 0.24,
            }}
          />
          {/* 실선 코어 — 전력·배관·통신 */}
          <LooseLayer
            id="ground-osm-line-core"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            filter={["!=", ["get", "axis"], "rail"]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": GROUND_OSM_AXIS_COLOR_EXPRESSION,
              "line-width": [
                "interpolate",
                ["linear"],
                ["zoom"],
                6.5,
                0.9,
                10,
                1.3,
                14,
                2.0,
                18,
                3.0,
              ],
              "line-opacity": 0.88,
            }}
          />
          {/* 철도 인입선 코어 — 슬레이트 점선 */}
          <LooseLayer
            id="ground-osm-rail-core"
            type="line"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            filter={["==", ["get", "axis"], "rail"]}
            layout={{ "line-cap": "butt", "line-join": "round" }}
            paint={{
              "line-color": GROUND_WIRING_AXIS_COLOR.rail,
              "line-width": [
                "interpolate",
                ["linear"],
                ["zoom"],
                6.5,
                0.9,
                10,
                1.3,
                14,
                1.9,
                18,
                2.7,
              ],
              "line-opacity": 0.9,
              "line-dasharray": [1.4, 0.9],
            }}
          />
        </Source>
      ) : null}

      {/* ── OSM 변전소 (전력) ── */}
      {osmVisible && osmSubstationsFc.features.length > 0 ? (
        <Source id={GROUND_OSM_SUBSTATION_SOURCE_ID} type="geojson" data={osmSubstationsFc}>
          <LooseLayer
            id="ground-osm-substation"
            type="circle"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            paint={{
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 2.2, 12, 3.6, 14, 5.5, 17, 8.5],
              "circle-color": GROUND_WIRING_AXIS_COLOR.power,
              "circle-opacity": 0.9,
              "circle-stroke-color": "rgba(2, 6, 14, 0.85)",
              "circle-stroke-width": 1.1,
            }}
          />
        </Source>
      ) : null}

      {/* ── 통신·데이터 거점(교환국·데이터센터·해저케이블 육양지) ── */}
      {osmVisible && osmTelecomSitesFc.features.length > 0 ? (
        <Source id={GROUND_OSM_TELECOM_SOURCE_ID} type="geojson" data={osmTelecomSitesFc}>
          <LooseLayer
            id="ground-osm-telecom-site"
            type="circle"
            minzoom={GROUND_FACILITY_MIN_ZOOM}
            paint={{
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 2.0, 12, 3.2, 14, 5.0, 17, 7.8],
              "circle-color": GROUND_WIRING_AXIS_COLOR.telecom,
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
