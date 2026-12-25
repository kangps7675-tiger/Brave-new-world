"use client";

/**
 * 비군사 전략 인프라 별 레이어 (라임 별).
 * 초경량·일반 모드 모두 같은 심볼 레이어다. 데이터는 정적 시드라 요청이 없다.
 * 별을 누르면 이름·역할·출처·확인일·좌표 상태를 작은 카드로 보인다.
 */

import { GLOBAL_CHROME_MAX_ZOOM } from "@/lib/globeGlobalChrome";
import { memo, useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import { Layer, Popup, Source, useMap } from "react-map-gl/maplibre";
import {
  STRATEGIC_INFRA_KIND_EN,
  STRATEGIC_INFRA_KIND_KO,
  STRATEGIC_INFRA_SEA_KO,
  STRATEGIC_INFRA_SITES,
  type StrategicInfraSite,
} from "@/data/strategicInfraSites";
import {
  buildInfraStarFc,
  drawInfraStar,
  INFRA_STAR_ICON_ID,
  INFRA_STAR_LAYER_ID,
  INFRA_STAR_SOURCE_ID,
} from "@/lib/strategicInfraStar";

const LooseLayer = Layer as unknown as ComponentType<Record<string, unknown>>;

export type StrategicInfraLayerProps = {
  active: boolean;
  lang?: "ko" | "en";
};

export const StrategicInfraLayer = memo(function StrategicInfraLayer({
  active,
  lang = "ko",
}: StrategicInfraLayerProps) {
  const { current: ref } = useMap();
  const fc = useMemo(() => buildInfraStarFc(), []);
  const [iconReady, setIconReady] = useState(false);
  const [picked, setPicked] = useState<StrategicInfraSite | null>(null);

  const registerIcon = useCallback(() => {
    const map = ref?.getMap();
    if (!map) return;
    if (map.hasImage(INFRA_STAR_ICON_ID)) {
      setIconReady(true);
      return;
    }
    const img = drawInfraStar();
    if (!img) return;
    map.addImage(INFRA_STAR_ICON_ID, img, { pixelRatio: 2 });
    setIconReady(true);
  }, [ref]);

  useEffect(() => {
    if (!active) return;
    const map = ref?.getMap();
    if (!map) return;
    registerIcon();
    // 스타일을 다시 읽으면 등록한 이미지가 사라진다.
    map.on("styledata", registerIcon);
    const onClick = (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      const id = String(e.features?.[0]?.properties?.id ?? "");
      setPicked(STRATEGIC_INFRA_SITES.find((s) => s.id === id) ?? null);
    };
    const onEnter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const onLeave = () => {
      map.getCanvas().style.cursor = "";
    };
    map.on("click", INFRA_STAR_LAYER_ID, onClick as never);
    map.on("mouseenter", INFRA_STAR_LAYER_ID, onEnter);
    map.on("mouseleave", INFRA_STAR_LAYER_ID, onLeave);
    return () => {
      map.off("styledata", registerIcon);
      map.off("click", INFRA_STAR_LAYER_ID, onClick as never);
      map.off("mouseenter", INFRA_STAR_LAYER_ID, onEnter);
      map.off("mouseleave", INFRA_STAR_LAYER_ID, onLeave);
    };
  }, [active, ref, registerIcon]);

  useEffect(() => {
    if (!active) setPicked(null);
  }, [active]);

  if (!active) return null;
  const en = lang === "en";

  return (
    <>
      {iconReady ? (
        <Source id={INFRA_STAR_SOURCE_ID} type="geojson" data={fc}>
          <LooseLayer
            id={INFRA_STAR_LAYER_ID}
            type="symbol"
            minzoom={GLOBAL_CHROME_MAX_ZOOM}
            layout={{
              "icon-image": INFRA_STAR_ICON_ID,
              "icon-size": ["interpolate", ["linear"], ["zoom"], 1, 0.6, 5, 0.85, 9, 1],
              "icon-allow-overlap": true,
              "icon-ignore-placement": true,
              "icon-pitch-alignment": "viewport",
            }}
          />
        </Source>
      ) : null}
      {picked ? (
        <Popup
          longitude={picked.lng}
          latitude={picked.lat}
          anchor="bottom"
          offset={14}
          closeOnClick={false}
          maxWidth="280px"
          onClose={() => setPicked(null)}
        >
          <div className="text-[12px] leading-snug text-slate-900">
            <div className="font-semibold">{en ? picked.nameEn : picked.nameKo}</div>
            <div className="mt-0.5 text-slate-600">
              {en ? STRATEGIC_INFRA_KIND_EN[picked.kind] : STRATEGIC_INFRA_KIND_KO[picked.kind]}
              {" · "}
              {STRATEGIC_INFRA_SEA_KO[picked.seaRegion]}
            </div>
            <p className="mt-1">{en ? picked.roleEn : picked.roleKo}</p>
            <p className="mt-1 text-slate-600">
              {picked.coordStatus === "likely"
                ? en
                  ? "Coordinates: likely (from the source page)"
                  : "좌표: 유력 (출처 문서의 좌표)"
                : en
                  ? "Coordinates: unverified (approximate, not on the source page)"
                  : "좌표: 미확인 (근사값, 출처 문서에 좌표 없음)"}
            </p>
            <a
              className="mt-1 inline-block underline"
              href={picked.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {en ? "Source" : "출처"} · {picked.asOf}
            </a>
          </div>
        </Popup>
      ) : null}
    </>
  );
});
