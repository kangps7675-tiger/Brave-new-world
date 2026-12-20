"use client";

import Map, { Marker, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import { INTEL_VECTOR_STYLE_URL } from "@/lib/basemapMode";
import type { NearbyPlace } from "@/lib/nearbyContext";

if (typeof window !== "undefined")
  setWorkerUrl(`/maplibre-gl/${process.env.NEXT_PUBLIC_MAPLIBRE_VERSION}/maplibre-gl-worker.mjs`);

export type FrontMapDot = {
  id: string;
  lat: number;
  lng: number;
  /** 6시간 안에 들어온 사건 — 은은하게 깜빡인다 */
  fresh?: boolean;
};

export type MobileFrontMapProps = {
  lat: number;
  lng: number;
  /** 해역 단위로 보이는 기본 줌 */
  zoom?: number;
  ariaLabel: string;
  /** 가운데 사건 위에 붙는 말풍선 */
  callout?: { title: string; subtitle?: string };
  /** 같은 지도에 찍는 다른 최근 사건 */
  dots?: readonly FrontMapDot[];
  /** 점을 눌렀을 때 — 그 사건의 사건 파일을 연다 */
  onDotClick?: (id: string) => void;
  /** 근처 해협·감시 시설 라벨 */
  places?: readonly NearbyPlace[];
  /** 지도 안에서 휠 줌을 쓸 때 */
  interactive?: boolean;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * 폰 사건 지도 — 전선 칩을 누르면 그 해역으로 **미끄러져** 간다.
 *
 * 사건 카드 안의 작은 지도(IncidentFlatMap)와 달리 여기는 화면을 채우는 지도라
 * 좌표가 바뀌었다고 지도를 다시 만들지 않는다. 이미 그려 둔 지도를 flyTo로 옮기므로
 * 앞뒤 맥락(다른 사건 점, 해협 이름)이 그대로 남는다.
 * 6시간 안에 들어온 점은 옅은 파동을 띄워 상황판 느낌을 낸다.
 */
export default function MobileFrontMap({
  lat,
  lng,
  zoom = 5.2,
  ariaLabel,
  callout,
  dots = [],
  onDotClick,
  places = [],
  interactive = true,
}: MobileFrontMapProps) {
  const mapRef = useRef<MapRef | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (first.current) {
      first.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: [lng, lat],
      zoom,
      duration: prefersReducedMotion() ? 0 : 900,
      essential: true,
    });
  }, [lat, lng, zoom]);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const safeDots = dots.filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng));
  const safePlaces = places.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

  // 법적 표기는 ⓘ 단추로 접어 둔다 — 지도 위 사건 카드를 가리지 않게(2026-12-20)
  return (
    <Map
      ref={mapRef}
      initialViewState={{ latitude: lat, longitude: lng, zoom }}
      mapStyle={INTEL_VECTOR_STYLE_URL}
      minZoom={2}
      maxZoom={10}
      scrollZoom={interactive}
      dragRotate={false}
      touchZoomRotate={{ around: "center" }}
      attributionControl={{ compact: true }}
      onLoad={(event) => {
        // MapLibre는 좁은 지도에서도 속성 고지를 펼친 채로 시작한다. ⓘ 단추만 남기고 접는다.
        const attrib = event.target.getContainer().querySelector<HTMLDetailsElement>(".maplibregl-ctrl-attrib");
        if (!attrib) return;
        attrib.classList.remove("maplibregl-compact-show");
        attrib.removeAttribute("open");
      }}
      style={{ width: "100%", height: "100%" }}
      aria-label={ariaLabel}
    >
      {safeDots.map((d) => (
        <Marker key={d.id} latitude={d.lat} longitude={d.lng} anchor="center">
          {onDotClick ? (
            <button
              type="button"
              onClick={() => onDotClick(d.id)}
              aria-label={`${ariaLabel}: ${d.id}`}
              data-incident-dot={d.id}
              data-fresh={d.fresh ? "1" : undefined}
              className="relative flex h-11 w-11 items-center justify-center rounded-full"
            >
              {d.fresh ? (
                <span
                  aria-hidden
                  className="absolute inset-0 animate-ping rounded-full bg-amber-300/35 motion-reduce:animate-none"
                />
              ) : null}
              <span
                className={
                  d.fresh
                    ? "relative block h-2.5 w-2.5 rounded-full bg-amber-300/90 ring-1 ring-white/50"
                    : "relative block h-2.5 w-2.5 rounded-full bg-red-400/70 ring-1 ring-white/40"
                }
              />
            </button>
          ) : (
            <span
              className={
                d.fresh
                  ? "block h-2.5 w-2.5 animate-pulse rounded-full bg-amber-300/80 ring-1 ring-white/40 motion-reduce:animate-none"
                  : "block h-2 w-2 rounded-full bg-red-400/45 ring-1 ring-white/30"
              }
              aria-hidden
            />
          )}
        </Marker>
      ))}
      {safePlaces.map((p) => (
        <Marker key={p.id} latitude={p.lat} longitude={p.lng} anchor="top">
          <span
            className={`pointer-events-none block max-w-[9rem] truncate rounded-sm bg-black/55 px-1 text-micro leading-4 ${
              p.kind === "choke" ? "text-cyan-200" : "text-amber-200"
            }`}
          >
            {p.kind === "choke" ? "길목 " : "▪ "}
            {p.name}
          </span>
        </Marker>
      ))}
      <Marker latitude={lat} longitude={lng} anchor="center">
        <span className="relative block h-5 w-5" aria-hidden>
          <span className="absolute inset-0 animate-ping rounded-full bg-red-500/45 motion-reduce:animate-none" />
          <span className="absolute inset-[5px] rounded-full border-2 border-white bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.9)]" />
        </span>
      </Marker>
      {callout ? (
        <Marker latitude={lat} longitude={lng} anchor="bottom" offset={[0, -14]}>
          <span className="pointer-events-none block max-w-[12rem] rounded-md border border-red-300/50 bg-[#1a0c0c]/92 px-2 py-1 text-micro leading-snug text-red-50 shadow-lg">
            <span className="block font-semibold">{callout.title}</span>
            {callout.subtitle ? (
              <span className="block text-micro text-red-200/80">{callout.subtitle}</span>
            ) : null}
          </span>
        </Marker>
      ) : null}
    </Map>
  );
}
