"use client";

import { useMemo } from "react";
import { CursorHoverCard } from "@/components/CursorHoverCard";
import { LogisticsStressCard } from "@/components/LogisticsStressCard";
import { MilitaryZoneHoverCard } from "@/components/globe/MilitaryZoneHoverCard";
import { CarrierHoverCard } from "@/components/globe/CarrierHoverCard";
import { buildHoverCard, type HoverCardParams } from "@/components/globe/hooks/useHoverCard";
import { useHoverGlobeCoords, useHoverPointer } from "@/lib/hoverPointerStore";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { TransportPath } from "@/data/geoTypes";

type ChokepointStress = { title: string; stress: React.ComponentProps<typeof LogisticsStressCard>["stress"] };

export type HoverCardLayerProps = Omit<HoverCardParams, "hoverGlobeCoords"> & {
  /** 왼쪽 패널·선택 카드·컴팩트 화면이면 카드를 띄우지 않는다 */
  blocked: boolean;
  showLayerHoverInfo: boolean;
  hoveredChokepointStress: ChokepointStress | null;
  showLogisticsStress: boolean;
  regionNavSelectionActive: boolean;
  labelLanguage: LabelLanguage;
  hoveredPath: TransportPath | null;
};

/**
 * 마우스를 따라다니는 호버 카드.
 * 마우스 위치는 `hoverPointerStore`에서 직접 읽는다. 위치가 바뀌어도 이 컴포넌트만 다시 그려지고
 * 대시보드 본문은 돌지 않는다.
 */
export function HoverCardLayer(props: HoverCardLayerProps) {
  const {
    blocked,
    showLayerHoverInfo,
    hoveredChokepointStress,
    showLogisticsStress,
    regionNavSelectionActive,
    ...cardParams
  } = props;
  const pointer = useHoverPointer();
  const coords = useHoverGlobeCoords();
  const {
    hoveredCarrier,
    hoveredMilAircraft,
    civAircraft,
    hoveredNeptunThreat,
    hoveredPoint,
    hoveredPolygon,
    hoveredPath,
    labelLanguage,
    gpsJamDate,
    ukmtoIncidents,
    navareaFeatures,
    displayMilitaryExercises,
    disputeFromPath,
    disputeOverviews,
  } = cardParams;

  const hoverCard = useMemo(
    () =>
      buildHoverCard({
        hoveredCarrier,
        hoveredMilAircraft,
        civAircraft,
        hoveredNeptunThreat,
        hoveredPoint,
        hoveredPolygon,
        hoveredPath,
        hoverGlobeCoords: coords,
        labelLanguage,
        gpsJamDate,
        ukmtoIncidents,
        navareaFeatures,
        displayMilitaryExercises,
        disputeFromPath,
        disputeOverviews,
      }),
    [
      hoveredCarrier,
      hoveredMilAircraft,
      civAircraft,
      hoveredNeptunThreat,
      hoveredPoint,
      hoveredPolygon,
      hoveredPath,
      coords,
      labelLanguage,
      gpsJamDate,
      ukmtoIncidents,
      navareaFeatures,
      displayMilitaryExercises,
      disputeFromPath,
      disputeOverviews,
    ],
  );

  if (blocked || !showLayerHoverInfo || !pointer) return null;
  // 아무것도 없는 바다·땅 위의 기본 지역명 카드는 화면만 가려서 띄우지 않는다
  if (hoverCard.kind === "ocean" && !hoveredChokepointStress) return null;
  if (regionNavSelectionActive && hoveredPath?.kind !== "axis-link") return null;

  if (hoveredChokepointStress && showLogisticsStress) {
    return (
      <CursorHoverCard visible x={pointer.x} y={pointer.y}>
        <LogisticsStressCard
          title={hoveredChokepointStress.title}
          stress={hoveredChokepointStress.stress}
          lang={labelLanguage}
        />
      </CursorHoverCard>
    );
  }
  if (hoverCard.kind === "military-zone") {
    return (
      <CursorHoverCard visible x={pointer.x} y={pointer.y}>
        <MilitaryZoneHoverCard
          title={hoverCard.title}
          badge={hoverCard.badge}
          rows={hoverCard.rows}
          meta={hoverCard.meta}
          hint={hoverCard.hint}
          tone={hoverCard.tone}
        />
      </CursorHoverCard>
    );
  }
  if (hoverCard.kind === "carrier") {
    return (
      <CursorHoverCard visible x={pointer.x} y={pointer.y}>
        <CarrierHoverCard
          title={hoverCard.title}
          badge={hoverCard.badge}
          rows={hoverCard.rows}
          meta={hoverCard.meta}
          hint={hoverCard.hint}
          body={hoverCard.body}
          sourceUrl={hoverCard.sourceUrl}
          sourceLabel={labelLanguage === "en" ? "Source" : "출처"}
          accent={hoverCard.accent}
        />
      </CursorHoverCard>
    );
  }
  return (
    <CursorHoverCard
      visible
      x={pointer.x}
      y={pointer.y}
      title={hoverCard.title}
      detail={hoverCard.detail}
      badge={"badge" in hoverCard ? hoverCard.badge : undefined}
      meta={hoverCard.meta}
      body={hoverCard.body}
      hint={hoverCard.hint}
    />
  );
}
