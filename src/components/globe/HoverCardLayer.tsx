"use client";

import { memo, useMemo, useRef } from "react";
import { CursorHoverCard } from "@/components/CursorHoverCard";
import { LogisticsStressCard } from "@/components/LogisticsStressCard";
import { MilitaryZoneHoverCard } from "@/components/globe/MilitaryZoneHoverCard";
import { CarrierHoverCard } from "@/components/globe/CarrierHoverCard";
import { buildHoverCard, type HoverCardParams } from "@/components/globe/hooks/useHoverCard";
import { useHoverGlobeCoords, useHoverPointer } from "@/lib/hoverPointerStore";
import { buildUsCarrierHoverCard } from "@/lib/foreignCarrierCard";
import { formatGlobeCoord } from "@/lib/globeCoordFormat";
import { TIP_META, TIP_SURFACE } from "@/components/tooltipSurface";
import { openCarrierDossier } from "@/lib/carrierDossierStore";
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
  /** 호버 카드에서 포인터가 떠나면 호버 상태를 비운다 */
  onCarrierHoverEnd?: () => void;
};

/**
 * 마우스를 따라다니는 호버 카드.
 * 마우스 위치는 `hoverPointerStore`에서 직접 읽는다. 위치가 바뀌어도 이 컴포넌트만 다시 그려지고
 * 대시보드 본문은 돌지 않는다.
 */
export const HoverCardLayer = memo(function HoverCardLayer(props: HoverCardLayerProps) {
  const {
    blocked,
    showLayerHoverInfo,
    hoveredChokepointStress,
    showLogisticsStress,
    regionNavSelectionActive,
    onCarrierHoverEnd,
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
    gpsJamSpaceWeather,
    ukmtoIncidents,
    navareaFeatures,
    launchHazards,
    displayMilitaryExercises,
    disputeFromPath,
    disputeOverviews,
  } = cardParams;

  /*
   * 함선 호버 카드는 뜨는 순간의 자리에 고정한다 — 커서를 따라다니면
   * 카드 안의 [심층 OSINT 보고서 ↗] 버튼으로 포인터를 옮길 수 없다.
   * 카드는 이 자리에 멈춰 있고(pointer-events auto), 마커를 벗어나 카드 위로 들어가면
   * marker 쪽 지연 숨김 로직(`createUsCarrierBadge`)이 :hover 를 보고 살려 둔다.
   */
  const carrierAnchorRef = useRef<{ id: string; x: number; y: number } | null>(null);
  if (hoveredCarrier && pointer) {
    if (!carrierAnchorRef.current || carrierAnchorRef.current.id !== hoveredCarrier.id) {
      carrierAnchorRef.current = { id: hoveredCarrier.id, x: pointer.x, y: pointer.y };
    }
  } else if (!hoveredCarrier && carrierAnchorRef.current) {
    carrierAnchorRef.current = null;
  }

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
        gpsJamSpaceWeather,
        ukmtoIncidents,
        navareaFeatures,
        launchHazards,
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
      gpsJamSpaceWeather,
      ukmtoIncidents,
      navareaFeatures,
      launchHazards,
      displayMilitaryExercises,
      disputeFromPath,
      disputeOverviews,
    ],
  );

  if (blocked || !showLayerHoverInfo || !pointer) return null;
  // 커서를 따라오는 고정폭 좌표(실제 지도 투영값만) — 카드가 없을 때는 이 칩만 커서 옆에 뜬다
  const coordLabel = formatGlobeCoord(coords) ?? undefined;
  const coordChip = coordLabel ? (
    <CursorHoverCard
      visible
      x={pointer.x}
      y={pointer.y}
      className={`pointer-events-none absolute z-[200] ${TIP_SURFACE} px-1.5 py-0.5`}
    >
      <span data-cursor-coord className={`font-mono text-micro tabular-nums ${TIP_META}`}>
        {coordLabel}
      </span>
    </CursorHoverCard>
  ) : null;
  // 아무것도 없는 바다·땅 위의 기본 지역명 카드는 화면만 가려서 띄우지 않는다 — 대신 좌표 칩만 남긴다
  if (hoverCard.kind === "ocean" && !hoveredChokepointStress) return coordChip;
  if (regionNavSelectionActive && hoveredPath?.kind !== "axis-link") return coordChip;

  /*
   * 함선 호버 카드 — 외국 항모·키로프급(kind carrier)과 미 항모(static) 모두
   * 같은 카드 모양에 [심층 OSINT 보고서 ↗] CTA를 달고, 뜬 자리에 고정한다.
   */
  if (hoveredCarrier) {
    const anchor = carrierAnchorRef.current ?? pointer;
    const card = hoverCard.kind === "carrier" ? hoverCard : buildUsCarrierHoverCard(hoveredCarrier, labelLanguage);
    if (card) {
      return (
        <CursorHoverCard
          visible
          x={anchor.x}
          y={anchor.y}
          coord={coordLabel}
          className="pointer-events-auto absolute z-[200]"
        >
          <div
            data-carrier-hover-card={hoveredCarrier.id}
            onMouseLeave={() => onCarrierHoverEnd?.()}
          >
            <CarrierHoverCard
              title={card.title}
              badge={card.badge}
              rows={card.rows}
              meta={card.meta}
              hint={card.hint}
              body={card.body}
              sourceUrl={card.sourceUrl}
              sourceLabel={labelLanguage === "en" ? "Source" : "출처"}
              accent={card.accent}
              evidenceBadge={card.evidenceBadge}
              staleNote={card.staleNote}
              ctaLabel={labelLanguage === "en" ? "In-depth OSINT dossier ↗" : "심층 OSINT 보고서 ↗"}
              onOpenDossier={() => {
                openCarrierDossier(hoveredCarrier);
                onCarrierHoverEnd?.();
              }}
            />
          </div>
        </CursorHoverCard>
      );
    }
  }

  if (hoveredChokepointStress && showLogisticsStress) {
    return (
      <CursorHoverCard visible x={pointer.x} y={pointer.y} coord={coordLabel}>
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
      <CursorHoverCard visible x={pointer.x} y={pointer.y} coord={coordLabel}>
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
      <CursorHoverCard visible x={pointer.x} y={pointer.y} coord={coordLabel}>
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
          evidenceBadge={hoverCard.evidenceBadge}
          staleNote={hoverCard.staleNote}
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
      coord={coordLabel}
    />
  );
});
