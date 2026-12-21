/**
 * GDELT 위치 핀(뉴스 태그·티어 핀)을 MapLibre symbol 레이어로 그린다.
 *
 * 전에는 이 핀들이 HTML `<Marker>`였다. 티어별 상한을 합치면 최대 164개 DOM 노드가
 * 마커마다 SVG·transform·오클루전 판정을 달고 지도 회전·이동에 따라 다시 그려졌다
 * (`gdeltLocationTags.ts`의 상한 주석이 그 부담을 적어 두고 있다). 같은 모양
 * (`locationPinSvg`)을 아이콘 이미지로 한 번 구워 symbol 레이어에 올리면 GPU가 한 번에 배치한다.
 * 호버·클릭은 지도 위 픽킹(`queryRenderedFeatures`)이 그 자리의 핀을 찾아 기존 핸들러로 넘긴다.
 *
 * 아이콘 조합: 티어 4 × 최신(fresh) 2 × 링 2 = 16개. 이미지가 없으면 한 번만 굽는다.
 */

import { CYBER_WAR_ROOM_THEME } from "@/lib/cyberWarRoomTheme";
import { isFreshEvent, type ScoredEvent } from "@/data/eventTiers";
import { isMarkedGdeltImportance } from "@/lib/gdeltImportance";
import { TIER_PIN_HEX, locationPinSvg } from "@/lib/locationPinMarker";
import { altitudeToMapLibreZoom } from "@/lib/mapLibreBasemap";
import type { EventTier } from "@/data/geoTypes";

export const GDELT_PIN_SOURCE_ID = "gdelt-pins-source";
export const GDELT_PIN_LAYER_ID = "gdelt-pins";

const PIN_TIERS: readonly EventTier[] = ["war", "diplomatic", "alliance", "protest"];
/** 화면에 놓일 기준 크기(CSS px) — `createGdeltLocationTagBadge`의 기본 22를 따른다 */
const PIN_ICON_SIZE_PX = 22;
const PIN_ICON_HEIGHT_PX = Math.round(PIN_ICON_SIZE_PX * (32 / 22));

export type GdeltPinSymbolInput = ScoredEvent & {
  markerId?: string;
  displayKind?: string;
};

export type GdeltPinSymbolModel = {
  geojson: GeoJSON.FeatureCollection;
  /** properties.index → 원본 핀. 호버·클릭 핸들러에 그대로 넘긴다. */
  items: GdeltPinSymbolInput[];
};

export const EMPTY_GDELT_PIN_SYMBOL_MODEL: GdeltPinSymbolModel = {
  geojson: { type: "FeatureCollection", features: [] },
  items: [],
};

function normalizedTier(eventTier: EventTier | undefined): EventTier {
  return eventTier === "war" ||
    eventTier === "diplomatic" ||
    eventTier === "alliance" ||
    eventTier === "protest"
    ? eventTier
    : "war";
}

export function gdeltPinIconId(tier: EventTier, fresh: boolean, ring: boolean): string {
  return `gdelt-pin-${tier}-${fresh ? "f" : "n"}-${ring ? "r" : "n"}`;
}

function pinFill(tier: EventTier, fresh: boolean): string {
  // 최신 사건은 텔레그램 강조색, 아니면 티어 색 (예전 배지와 같은 규칙)
  return fresh ? CYBER_WAR_ROOM_THEME.intel.telegramMarker : TIER_PIN_HEX[tier] ?? TIER_PIN_HEX.war;
}

function pinStroke(tier: EventTier): string {
  return tier === "protest" ? "rgba(56, 189, 248, 0.82)" : "rgba(8, 18, 36, 0.55)";
}

function loadSvgImage(svg: string, width: number, height: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(width, height);
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load GDELT pin SVG"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

type MapLike = {
  hasImage: (id: string) => boolean;
  addImage: (
    id: string,
    image: HTMLImageElement | ImageBitmap | ImageData,
    options?: { pixelRatio?: number },
  ) => void;
};

/**
 * 16종 핀 아이콘을 스타일에 등록한다. 이미 있으면 건너뛴다.
 * 스타일이 새로 로드(베이스맵 전환)되면 다시 불러야 한다 — 항공기·AIS와 동일.
 */
export async function ensureGdeltPinSymbolImages(map: MapLike): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const tier of PIN_TIERS) {
    for (const fresh of [false, true]) {
      for (const ring of [false, true]) {
        const id = gdeltPinIconId(tier, fresh, ring);
        if (map.hasImage(id)) continue;
        // 2배로 굽고 pixelRatio 2 — 화면에는 22×32 크기 그대로
        const svg = locationPinSvg({
          fill: pinFill(tier, fresh),
          size: PIN_ICON_SIZE_PX * 2,
          stroke: pinStroke(tier),
          freshRing: ring,
        });
        jobs.push(
          loadSvgImage(svg, PIN_ICON_SIZE_PX * 2, PIN_ICON_HEIGHT_PX * 2).then((img) => {
            if (map.hasImage(id)) return;
            map.addImage(id, img, { pixelRatio: 2 });
          }),
        );
      }
    }
  }
  await Promise.all(jobs);
}

export function gdeltPinIconFor(event: {
  eventTier: EventTier;
  importanceGrade: ScoredEvent["importanceGrade"];
  createdAt?: string | null;
  eventDate?: string | null;
}): string {
  const tier = normalizedTier(event.eventTier);
  const fresh = isFreshEvent(event as unknown as ScoredEvent);
  const ring = fresh || isMarkedGdeltImportance(event.importanceGrade);
  return gdeltPinIconId(tier, fresh, ring);
}

/**
 * 핀 목록 → symbol 레이어 GeoJSON.
 * 좌표가 NaN·∞인 핀은 뺀다(지도 오류로 지구본 전체가 리마운트되는 것을 막는다).
 */
export function buildGdeltPinSymbolModel(
  pins: readonly GdeltPinSymbolInput[],
): GdeltPinSymbolModel {
  if (pins.length === 0) return EMPTY_GDELT_PIN_SYMBOL_MODEL;
  const features: GeoJSON.Feature[] = [];
  const items: GdeltPinSymbolInput[] = [];
  for (const item of pins) {
    const lat = Number(item.lat);
    const lng = Number(item.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const index = items.length;
    items.push(item);
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: { index, icon: gdeltPinIconFor(item) },
    });
  }
  if (items.length === 0) return EMPTY_GDELT_PIN_SYMBOL_MODEL;
  return { geojson: { type: "FeatureCollection", features }, items };
}

/**
 * 예전 HTML 배지는 `getZoomOutScale(altitude)`(고도 0.2 이상 1, 가까워질수록 축소)로
 * 핀 크기를 줄였다. 같은 곡선을 MapLibre 줌 정지점으로 옮긴다. 너무 작아지지 않게 0.45 하한.
 */
export function gdeltPinIconSizeExpression(): unknown[] {
  const scale = (min: number, value: number) => Math.max(min, value);
  const stop = (altitude: number) => Math.round(altitudeToMapLibreZoom(altitude) * 100) / 100;
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    stop(0.2),
    1,
    stop(0.12),
    scale(0.45, 0.72),
    stop(0.08),
    scale(0.45, 0.56),
    stop(0.04),
    scale(0.45, 0.45),
  ];
}
