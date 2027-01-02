"use client";

import { useEffect } from "react";
import { useMap } from "react-map-gl/maplibre";
import { getCountryBadges, getSelectedBadgeCountry, subscribeCountryBadges, toggleBadgeCountry } from "@/lib/globeFx/countryBadges";

/**
 * 나라별 속보 배지 레이어. 화면에는 그리는 것이 없고(상태와 react-map-gl 소스·레이어 컴포넌트 없이) 지도 API만 부른다.
 * props는 불리언 하나라 부모가 렌더마다 새 객체를 넘길 수 없다. 데이터는 저장소 구독으로만 들어온다.
 *
 * 배지는 모두 눌린다: 원(`cb-dot`)과 숫자(`cb-num`)를 같은 클릭 대상으로 잡고, 올리면 손가락 커서가 된다.
 * 누르면 그 나라 이름이 든 속보만 우측 속보창에 걸러 보이고(같은 나라를 다시 누르면 푼다), 고른 배지는 앰버로 바뀐다.
 * 나라 중심점에 찍는 근사 위치라 사건 지점이 아니다 — 속보창의 필터 칩이 그 말을 적는다.
 */
const SRC = "country-badge-src";
const DOT = "country-badge-dot";
const NUM = "country-badge-num";
/** 이 줌 위로 확대하면 나라 배지는 접는다(정확한 핀이 주인공이 된다) */
const BADGE_MAX_ZOOM = 5.5;

type BadgeMap = {
  getSource: (id: string) => { setData?: (data: unknown) => void } | undefined;
  getLayer: (id: string) => unknown;
  addSource: (id: string, spec: Record<string, unknown>) => void;
  addLayer: (spec: Record<string, unknown>) => void;
  on: (event: string, layer: string | (() => void), cb?: (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => void) => void;
  off: (event: string, layer: string | (() => void), cb?: unknown) => void;
  getCanvas: () => HTMLCanvasElement;
};

function buildFc() {
  const sel = getSelectedBadgeCountry();
  return {
    type: "FeatureCollection",
    features: getCountryBadges().map((b) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [b.lng, b.lat] },
      properties: { iso2: b.iso2, count: b.count, label: b.count > 99 ? "99+" : String(b.count), selected: b.iso2 === sel ? 1 : 0, name: b.name },
    })),
  };
}

function ensure(map: BadgeMap) {
  if (!map.getSource(SRC)) map.addSource(SRC, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  if (!map.getLayer(DOT)) {
    map.addLayer({
      id: DOT,
      type: "circle",
      source: SRC,
      maxzoom: BADGE_MAX_ZOOM,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["get", "count"], 1, 10, 10, 14, 50, 19],
        "circle-color": ["case", ["==", ["get", "selected"], 1], "#f59e0b", "#03070f"],
        "circle-stroke-width": 1.5,
        "circle-stroke-color": ["case", ["==", ["get", "selected"], 1], "#fde68a", "#38d6ff"],
        "circle-pitch-alignment": "viewport",
      },
    });
  }
  if (!map.getLayer(NUM)) {
    map.addLayer({
      id: NUM,
      type: "symbol",
      source: SRC,
      maxzoom: BADGE_MAX_ZOOM,
      layout: {
        "text-field": ["get", "label"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-allow-overlap": true,
        "text-ignore-placement": true,
      },
      paint: { "text-color": ["case", ["==", ["get", "selected"], 1], "#03070f", "#ffffff"] },
    });
  }
}

export function CountryBadgeLayer({ enabled = true }: { enabled?: boolean }) {
  const { current: ref } = useMap();

  useEffect(() => {
    const map = ref?.getMap() as unknown as BadgeMap | undefined;
    if (!map || !enabled || typeof window === "undefined") return undefined;

    const push = () => {
      try {
        ensure(map);
        map.getSource(SRC)?.setData?.(buildFc());
      } catch {
        /* 스타일이 다 올라오기 전 — style.load에서 다시 한다 */
      }
    };
    const onClick = (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      const iso2 = e.features?.[0]?.properties?.iso2;
      if (typeof iso2 === "string") toggleBadgeCountry(iso2);
    };
    const enter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const leave = () => {
      map.getCanvas().style.cursor = "";
    };
    const onStyle = () => push();

    const unsub = subscribeCountryBadges(push);
    push();
    try {
      for (const id of [DOT, NUM]) {
        map.on("click", id, onClick);
        map.on("mouseenter", id, enter);
        map.on("mouseleave", id, leave);
      }
      map.on("style.load", onStyle);
    } catch {
      /* 레이어가 아직 없으면 style.load 뒤 다음 마운트에서 붙는다 */
    }
    return () => {
      unsub();
      try {
        for (const id of [DOT, NUM]) {
          map.off("click", id, onClick);
          map.off("mouseenter", id, enter);
          map.off("mouseleave", id, leave);
        }
        map.off("style.load", onStyle);
        map.getSource(SRC)?.setData?.({ type: "FeatureCollection", features: [] });
        map.getCanvas().style.cursor = "";
      } catch {
        /* 스타일 교체 중 */
      }
    };
  }, [ref, enabled]);

  return null;
}
