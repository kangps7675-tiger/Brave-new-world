"use client";

import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { BasemapMode } from "@/lib/basemapMode";

type MapAttributionBarProps = {
  lang: LabelLanguage;
  /** 우크라이나 전선(VIINA·Liveuamap) 표시 중일 때만 ODbL 표기를 덧붙인다 */
  layerPrefs: LayerPrefs | null;
  /** 지형 모드일 때만 위성 사진(Esri)·건물(Cesium) 출처를 추가로 노출 */
  basemapMode?: BasemapMode;
  /** Global Fishing Watch 이벤트를 표시 중일 때만 필수 출처 표기(GFW 이용약관) */
  gfwDarkFleet?: boolean;
  /** 클릭 시 전체 출처 목록·데이터 신뢰·출처 가이드로 가는 패널 열기 */
  onOpenSources: () => void;
  className?: string;
};

/**
 * 지도 좌하단 상시 노출 법적 필수 표기 (데스크톱·태블릿 = 지구본 뷰 전용).
 *
 * 라이선스상 반드시 화면에 남겨야 하는 것만 작게 둔다:
 * - 베이스맵: © OpenFreeMap · OSM (지형 모드에서는 Esri · Cesium OSM Buildings 추가)
 * - 우크라이나 전선 레이어가 켜져 있을 때: Liveuamap · VIINA (ODbL)
 *
 * 1차 원천 API 나열은 여기서 뺐다.
 * 전체 출처 목록·데이터 신뢰·출처 가이드는 「출처 ▸」로 여는 모달 안에 그대로 있다.
 */
export function MapAttributionBar({
  lang,
  layerPrefs,
  basemapMode,
  gfwDarkFleet = false,
  onOpenSources,
  className = "",
}: MapAttributionBarProps) {
  const en = lang === "en";
  const showUkraineCredit = layerPrefs?.showUkraineControl === true;

  return (
    <div
      className={`map-attribution-bar pointer-events-auto fixed bottom-2 left-2 z-30 flex max-w-[min(calc(50vw_-_4rem),42rem)] flex-wrap items-center gap-1 overflow-hidden rounded-[2px] border border-cv-line/40 bg-cv-bg/90 px-1.5 py-0.5 text-micro leading-none text-cv-text3 ${className}`}
    >
      {/* 베이스맵 — 라이선스상 상시 노출 */}
      <span aria-hidden className="text-cv-text3/70">
        ©
      </span>
      <a
        href="https://openfreemap.org/"
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 transition hover:text-cv-text"
      >
        OpenFreeMap
      </a>
      <span aria-hidden className="text-cv-text3/50">
        ·
      </span>
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 transition hover:text-cv-text"
      >
        OSM
      </a>
      {basemapMode === "terrain" ? (
        <>
          <span aria-hidden className="text-cv-text3/50">
            ·
          </span>
          <a
            href="https://www.esri.com/en-us/legal/terms/data-attributions"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 transition hover:text-cv-text"
          >
            Esri
          </a>
          <span aria-hidden className="text-cv-text3/50">
            ·
          </span>
          <a
            href="https://cesium.com/platform/cesium-ion/content/cesium-osm-buildings/"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 transition hover:text-cv-text"
          >
            Cesium OSM Buildings
          </a>
        </>
      ) : null}
      {showUkraineCredit ? (
        <>
          <span aria-hidden className="text-cv-text3/50">
            ·
          </span>
          <a
            href="https://liveuamap.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 whitespace-nowrap transition hover:text-cv-text"
          >
            Liveuamap · VIINA (ODbL)
          </a>
        </>
      ) : null}

      {gfwDarkFleet ? (
        <>
          <span aria-hidden className="text-cv-text3/50">
            ·
          </span>
          <a
            href="https://globalfishingwatch.org"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 whitespace-nowrap transition hover:text-cv-text"
          >
            Powered by Global Fishing Watch.
          </a>
        </>
      ) : null}

      <span aria-hidden className="mx-0.5 shrink-0 text-cv-text3/50">
        |
      </span>
      <button
        type="button"
        onClick={onOpenSources}
        aria-label={en ? "Open data sources and licenses" : "데이터 출처 및 라이선스 열기"}
        className="shrink-0 font-medium text-cv-focus transition hover:text-cv-text"
      >
        {en ? "Data sources ▸" : "출처 ▸"}
      </button>
    </div>
  );
}
