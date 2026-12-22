"use client";

/**
 * CRINK 공개 핵심 기지 경량 3D 레이어.
 *
 * - 줌 8 이상(일반 모드): fill-extrusion 단순 블록 + 바닥 윤곽선.
 * - 줌 8 미만: 다크 점(원)만. 누르기 쉬운 투명 hit 원을 함께 둔다.
 * - 라이트 모드(`lite`): 돌출 없이 평면 점만 모든 줌에서 표시.
 *
 * 데이터는 정적 시드(`data/crinkBases`)뿐이라 요청 0건이다.
 */

import { memo, useMemo, type ComponentType } from "react";
import { Layer, Source } from "react-map-gl/maplibre";
import {
  buildCrinkBaseExtrusionFc,
  buildCrinkBasePointFc,
  CRINK_BASE_EXTRUSION_MAX_ZOOM,
  CRINK_BASE_EXTRUSION_MIN_ZOOM,
  crinkBaseColorExpression,
  crinkBaseHeightExpression,
  crinkBaseOpacityExpression,
  crinkBaseOutlineColorExpression,
} from "@/lib/crinkBases3d";

const LooseLayer = Layer as unknown as ComponentType<Record<string, unknown>>;

export const CRINK_BASE_SOURCE_ID = "crink-base-3d-source";
export const CRINK_BASE_POINT_SOURCE_ID = "crink-base-point-source";
export const CRINK_BASE_EXTRUSION_LAYER_ID = "crink-base-extrusion";
export const CRINK_BASE_OUTLINE_LAYER_ID = "crink-base-outline";
export const CRINK_BASE_DOT_LAYER_ID = "crink-base-dot";
export const CRINK_BASE_HIT_LAYER_ID = "crink-base-hit";

export type CrinkBasesLayersProps = {
  active: boolean;
  /** 라이트 모드(저사양) — 돌출 끄고 평면 점만 */
  lite: boolean;
};

export const CrinkBasesLayers = memo(function CrinkBasesLayers({
  active,
  lite,
}: CrinkBasesLayersProps) {
  const extrusionFc = useMemo(() => buildCrinkBaseExtrusionFc(), []);
  const pointFc = useMemo(() => buildCrinkBasePointFc(), []);

  if (!active) return null;

  const dotMaxZoomProps = lite ? {} : { maxzoom: CRINK_BASE_EXTRUSION_MIN_ZOOM };

  return (
    <>
      {!lite ? (
        <Source id={CRINK_BASE_SOURCE_ID} type="geojson" data={extrusionFc}>
          <LooseLayer
            id={CRINK_BASE_EXTRUSION_LAYER_ID}
            type="fill-extrusion"
            minzoom={CRINK_BASE_EXTRUSION_MIN_ZOOM}
            maxzoom={CRINK_BASE_EXTRUSION_MAX_ZOOM}
            paint={{
              "fill-extrusion-color": crinkBaseColorExpression(),
              "fill-extrusion-height": crinkBaseHeightExpression(),
              "fill-extrusion-base": ["get", "baseM"],
              "fill-extrusion-opacity": crinkBaseOpacityExpression(),
              "fill-extrusion-vertical-gradient": false,
            }}
          />
          <LooseLayer
            id={CRINK_BASE_OUTLINE_LAYER_ID}
            type="line"
            minzoom={CRINK_BASE_EXTRUSION_MIN_ZOOM}
            maxzoom={CRINK_BASE_EXTRUSION_MAX_ZOOM}
            paint={{
              "line-color": crinkBaseOutlineColorExpression(),
              "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.5, 12, 1.2, 13.5, 1.8],
              "line-opacity": ["interpolate", ["linear"], ["zoom"], 11.5, 0.85, 13.5, 0.2],
            }}
          />
        </Source>
      ) : null}

      <Source id={CRINK_BASE_POINT_SOURCE_ID} type="geojson" data={pointFc}>
        <LooseLayer
          id={CRINK_BASE_DOT_LAYER_ID}
          type="circle"
          {...dotMaxZoomProps}
          paint={{
            "circle-color": crinkBaseColorExpression(),
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, 3.2, 4, 4.4, 8, 5.6],
            "circle-stroke-color": crinkBaseOutlineColorExpression(),
            "circle-stroke-width": 1.2,
            "circle-opacity": 0.95,
          }}
        />
        <LooseLayer
          id={CRINK_BASE_HIT_LAYER_ID}
          type="circle"
          {...dotMaxZoomProps}
          paint={{
            "circle-color": crinkBaseOutlineColorExpression(),
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, 10, 8, 14],
            "circle-opacity": 0.01,
          }}
        />
      </Source>
    </>
  );
});
