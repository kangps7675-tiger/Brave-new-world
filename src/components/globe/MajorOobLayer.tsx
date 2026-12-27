"use client";

/**
 * 주요국 10개국 전군 편제 지도 레이어 (군종별 다이아몬드 마커).
 *
 * - 데이터는 정적 시드라 요청이 없다. 초경량·일반 모드 모두 같은 심볼 레이어다.
 * - 같은 본부를 공유하는 지휘부는 사이트 한 점으로 묶이고, 겹치는 마커는
 *   MapLibre 심볼 배치(icon-allow-overlap: false)가 줌에 맞춰 자연스럽게 솎아 낸다.
 * - **호버**는 가벼운 미리보기 카드(본부·소속 지휘부 수). **클릭**해야 드로어가 열리고
 *   지구본이 연결 함정(없으면 본부)으로 날아간다 — 호버로는 flyTo 하지 않는다.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Layer, Popup, Source, useMap } from "react-map-gl/maplibre";
import {
  MAJOR_OOB_BRANCH_LABEL,
  MAJOR_OOB_COUNTRY_LABEL,
  MAJOR_OOB_SITES,
  majorOobSiteById,
  type MajorOobBranch,
} from "@/data/majorMilitaryOob";
import {
  MAJOR_OOB_BRANCHES,
  MAJOR_OOB_LAYER_ID,
  MAJOR_OOB_SOURCE_ID,
  buildMajorOobFc,
  drawMajorOobDiamond,
  majorOobIconId,
} from "@/lib/majorOobIcon";

const LooseLayer = Layer as unknown as ComponentType<Record<string, unknown>>;

export type MajorOobLayerProps = {
  active: boolean;
  lang?: "ko" | "en";
  /** 마커 클릭 — 사이트 id를 넘긴다. 드로어·flyTo는 대시보드가 맡는다 */
  onSelectSite?: (siteId: string) => void;
};

export const MajorOobLayer = memo(function MajorOobLayer({
  active,
  lang = "ko",
  onSelectSite,
}: MajorOobLayerProps) {
  const { current: ref } = useMap();
  const en = lang === "en";
  const fc = useMemo(() => buildMajorOobFc(MAJOR_OOB_SITES, lang), [lang]);
  const [iconsReady, setIconsReady] = useState(false);
  const [hoveredSiteId, setHoveredSiteId] = useState<string | null>(null);
  const hoveredRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelectSite);
  onSelectRef.current = onSelectSite;

  const registerIcons = useCallback(() => {
    const map = ref?.getMap();
    if (!map) return;
    let all = true;
    for (const branch of MAJOR_OOB_BRANCHES) {
      const id = majorOobIconId(branch);
      if (map.hasImage(id)) continue;
      const img = drawMajorOobDiamond(branch as MajorOobBranch);
      if (!img) {
        all = false;
        continue;
      }
      map.addImage(id, img, { pixelRatio: 2 });
    }
    if (all) setIconsReady(true);
  }, [ref]);

  useEffect(() => {
    if (!active) return;
    const map = ref?.getMap();
    if (!map) return;
    registerIcons();
    // 스타일을 다시 읽으면 등록한 이미지가 사라진다
    map.on("styledata", registerIcons);

    const onClick = (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      const siteId = String(e.features?.[0]?.properties?.siteId ?? "");
      if (siteId) onSelectRef.current?.(siteId);
    };
    const onMove = (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      const siteId = String(e.features?.[0]?.properties?.siteId ?? "");
      if (!siteId || siteId === hoveredRef.current) return;
      hoveredRef.current = siteId;
      setHoveredSiteId(siteId);
    };
    const onLeave = () => {
      if (hoveredRef.current == null) return;
      hoveredRef.current = null;
      setHoveredSiteId(null);
    };
    const onEnterCanvas = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const onLeaveCanvas = () => {
      map.getCanvas().style.cursor = "";
    };
    map.on("click", MAJOR_OOB_LAYER_ID, onClick as never);
    map.on("mousemove", MAJOR_OOB_LAYER_ID, onMove as never);
    map.on("mouseleave", MAJOR_OOB_LAYER_ID, onLeave as never);
    map.on("mouseenter", MAJOR_OOB_LAYER_ID, onEnterCanvas);
    map.on("mouseleave", MAJOR_OOB_LAYER_ID, onLeaveCanvas);
    return () => {
      map.off("styledata", registerIcons);
      map.off("click", MAJOR_OOB_LAYER_ID, onClick as never);
      map.off("mousemove", MAJOR_OOB_LAYER_ID, onMove as never);
      map.off("mouseleave", MAJOR_OOB_LAYER_ID, onLeave as never);
      map.off("mouseenter", MAJOR_OOB_LAYER_ID, onEnterCanvas);
      map.off("mouseleave", MAJOR_OOB_LAYER_ID, onLeaveCanvas);
    };
  }, [active, ref, registerIcons]);

  useEffect(() => {
    if (!active) {
      hoveredRef.current = null;
      setHoveredSiteId(null);
    }
  }, [active]);

  if (!active) return null;

  const hovered = hoveredSiteId ? majorOobSiteById(hoveredSiteId) : null;

  return (
    <>
      {iconsReady ? (
        <Source id={MAJOR_OOB_SOURCE_ID} type="geojson" data={fc}>
          <LooseLayer
            id={MAJOR_OOB_LAYER_ID}
            type="symbol"
            layout={{
              "icon-image": [
                "match",
                ["get", "branch"],
                "army",
                majorOobIconId("army"),
                "navy",
                majorOobIconId("navy"),
                "air",
                majorOobIconId("air"),
                "space",
                majorOobIconId("space"),
                "strategic",
                majorOobIconId("strategic"),
                majorOobIconId("joint"),
              ],
              "icon-size": ["interpolate", ["linear"], ["zoom"], 1, 0.6, 5, 0.9, 9, 1.1],
              // 겹치는 마커는 솎아 낸다 — 지구본이 마커 더미가 되지 않게
              "icon-allow-overlap": false,
              "icon-ignore-placement": false,
              "icon-pitch-alignment": "viewport",
              "symbol-sort-key": ["get", "count"],
            }}
          />
        </Source>
      ) : null}
      {hovered ? (
        <Popup
          longitude={hovered.lng}
          latitude={hovered.lat}
          anchor="bottom"
          offset={14}
          closeButton={false}
          closeOnClick={false}
          maxWidth="260px"
          className="major-oob-hover-card"
        >
          <button
            type="button"
            onClick={() => onSelectSite?.(hovered.siteId)}
            className="block w-full text-left text-[12px] leading-snug text-slate-900"
            data-major-oob-hover={hovered.siteId}
          >
            <span className="block font-semibold">{en ? hovered.hqEn : hovered.hqKo}</span>
            <span className="mt-0.5 block text-slate-600">
              {en ? MAJOR_OOB_COUNTRY_LABEL[hovered.country].en : MAJOR_OOB_COUNTRY_LABEL[hovered.country].ko}
              {" · "}
              {en ? MAJOR_OOB_BRANCH_LABEL[hovered.branch].en : MAJOR_OOB_BRANCH_LABEL[hovered.branch].ko}
              {" · "}
              {en ? `${hovered.nodeIds.length} command(s)` : `지휘부 ${hovered.nodeIds.length}곳`}
            </span>
            <span className="mt-1 block text-[11px] text-slate-500">
              {en ? "Click for order of battle and activity" : "클릭 → 전군 편제 · 최근 동향"}
            </span>
          </button>
        </Popup>
      ) : null}
    </>
  );
});
