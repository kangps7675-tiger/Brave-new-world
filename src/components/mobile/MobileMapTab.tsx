"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import { mobileFeedPlace } from "@/lib/mobileFeed/feedModel";
import { nearbyPlaces } from "@/lib/nearbyContext";
import { mobileAppEmptyText } from "@/lib/mobileApp/tabs";

const IncidentFlatMap = dynamic(() => import("@/components/globe/IncidentFlatMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#0b1724]" />,
});

const PAPER = "#F5EFE4";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

/** 지도에 한 번에 올릴 점 수 — 폰에서 마커가 서로 겹치지 않을 만큼만 */
const MAX_POINTS = 120;

function utcStamp(at: number): string {
  if (!Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(5, 16).replace("T", " ")}Z`;
}

function hasCoord(item: StackItem): boolean {
  return (
    Number.isFinite(item.lat) &&
    Number.isFinite(item.lng) &&
    !(item.lat === 0 && item.lng === 0)
  );
}

export type MobileMapTabProps = {
  items: readonly StackItem[];
  /** 지도 가운데에 놓을 사건 — 사건 파일의 「지도에서 보기」가 정한다 */
  focusId?: string | null;
  /** 점을 눌렀을 때 — 그 사건의 양피지 사건 파일을 연다 */
  onOpen: (id: string) => void;
  en: boolean;
};

/**
 * 폰 사건 지도 — 최근 사건 점을 지도에 찍고, 점을 누르면 그 사건 파일이 열린다.
 * 3D 지구본은 폰에서 열지 않는다. 여기는 MapLibre 2D 한 장이다.
 */
export function MobileMapTab({ items, focusId = null, onOpen, en }: MobileMapTabProps) {
  const points = useMemo(
    () =>
      items
        .filter(hasCoord)
        .slice()
        .sort((a, b) => (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0))
        .slice(0, MAX_POINTS),
    [items],
  );

  const focus = useMemo(
    () => points.find((p) => p.id === focusId) ?? points[0] ?? null,
    [points, focusId],
  );

  const dots = useMemo(
    () => points.filter((p) => p.id !== focus?.id).map((p) => ({ id: p.id, lat: p.lat, lng: p.lng })),
    [points, focus?.id],
  );

  const places = useMemo(
    () => (focus ? nearbyPlaces(focus.lat, focus.lng, en ? "en" : "ko", 600, 3) : []),
    [focus, en],
  );

  const empty = mobileAppEmptyText("map", en);

  if (!focus) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 px-6 text-center">
        <p className="text-caption font-semibold" style={{ color: INK }}>
          {empty.title}
        </p>
        <p className="text-micro leading-relaxed" style={{ color: MUTED }}>
          {empty.note}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-mobile-map-tab>
      <div className="shrink-0 border-b px-3 py-1.5" style={{ borderColor: RULE }}>
        <p className="text-micro" style={{ color: MUTED }}>
          {en
            ? `${points.length} events on this map. Tap a dot to open its case file.`
            : `이 지도에 사건 ${points.length}건. 점을 누르면 그 사건 파일이 열립니다.`}
        </p>
      </div>
      <div className="relative min-h-0 flex-1">
        <IncidentFlatMap
          lat={focus.lat}
          lng={focus.lng}
          zoom={focusId ? 4.2 : 2.4}
          interactive
          ariaLabel={en ? "Event map" : "사건 지도"}
          callout={{
            title: `${en ? "Event" : "사건"} · ${utcStamp(focus.at)}`,
            subtitle: mobileFeedPlace(focus.place, focus.lat, focus.lng, en),
          }}
          dots={dots}
          places={places}
          onDotClick={onOpen}
        />
        <button
          type="button"
          onClick={() => onOpen(focus.id)}
          className="absolute inset-x-3 bottom-3 rounded-sm border px-3 py-2 text-left shadow-lg"
          style={{ borderColor: INK, background: "rgba(245,239,228,0.96)", color: INK }}
          data-mobile-map-focus
        >
          <span className="block text-micro font-semibold" style={{ color: MUTED }}>
            {en ? "In the middle" : "가운데 사건"}
          </span>
          <span className="mt-0.5 block line-clamp-2 text-meta font-semibold leading-snug">
            {focus.title}
          </span>
          <span className="mt-0.5 block text-micro" style={{ color: MUTED }}>
            {en ? "Open case file →" : "사건 파일 열기 →"}
          </span>
        </button>
      </div>
      <p className="shrink-0 px-3 py-1.5 text-micro" style={{ color: MUTED, background: PAPER }}>
        {en
          ? "Dots mark reported events. Their positions are approximate."
          : "점은 보도된 사건의 대략 위치입니다."}
      </p>
    </div>
  );
}

export default MobileMapTab;
