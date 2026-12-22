/**
 * AIS 선박 마커의 **symbol 레이어 경로** — 항공기(milAircraftSymbols.ts)와 동일 패턴.
 *
 * ── 왜 이제야 만들었나 ──────────────────────────────────────────────
 * milAircraftSymbols.ts 주석에 "선박은 8방위 실루엣·위장선 등 상태 조합이
 * 많아 별도 설계가 필요하다"고 적어둔 후속 과제다. 실제로 뜯어보면:
 *
 *  - 일반 상선/어선/여객선/탱커 등은 색만 다른 화살표 아이콘 하나 —
 *    `aisCommercialPointColor()`가 반환하는 색이 유형별로 유한(7종)하므로
 *    항공기처럼 그냥 구워서 `icon-rotate`로 회전시키면 된다.
 *  - 군함(구축·호위·초계·순양·상륙·순찰·지원·미분류)은 2026-12-22 승인된
 *    B안 전술 화살촉 표지(탑다운 64×64, 크림슨 링 + 스틸 화살촉 + 침로선) 하나를
 *    실제 침로만큼 `icon-rotate`로 연속 회전한다. 예전에는 옆모습(E/W) 실루엣
 *    2장을 화면 방위에 따라 골라 쓰고 회전은 하지 않았다.
 *  - 항모·잠수함·위장·다크플리트 선박도 탑다운 헐 하나를 침로만큼 돌린다.
 *    모든 함종이 화면이 아니라 배의 침로를 기준으로 돈다 — 카메라 방위에 따라
 *    그림이 바뀌는 AIS 표지는 이제 없다.
 *
 * 그래서 레이어를 두 개로 나눈다:
 *   1. `AIS_HEADING_SYMBOL_LAYER_ID` — 일반 상선 + 수상전투함 + 항모 + 잠수함 + 위장선.
 *      `icon-rotation-alignment: map`, `icon-rotate: heading` (항공기와 동일 방식).
 *   2. `AIS_ASPECT_SYMBOL_LAYER_ID` — 위장선 느낌표 배지 전용. 회전하지 않는 `rotate 0`,
 *      viewport 정렬. (수상전투함이 빠지면서 옆모습 레이어가 아니라 '회전 불가 배지' 레이어가 됐다.)
 *
 * 두 레이어 모두 `properties.index`는 **같은 items 배열**을 가리킨다 —
 * 항공기(military+civil 결합) 패턴과 동일하게, 사본을 만들 이유가 없다.
 *
 * ── 침로 미상 ──────────────────────────────────────────────────────
 * 침로를 모르는 배는 방향을 지어내지 않는다. 수상전투함은 침로선을 뺀 같은
 * 아이콘(`AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID`)을 -20° 기울여 반투명하게
 * 그린다(잠수함·위장선의 침로 미상 규칙과 같다).
 */

import type { AisVessel } from "@/data/geoTypes";
import { SUBMARINE_MARKER_SIZE, type SubmarineIconSize } from "@/data/submarineSilhouette";
import {
  SURFACE_COMBATANT_TACTICAL_SIZE,
  type SurfaceCombatantIconSize,
} from "@/data/surfaceCombatantSilhouette";
import { CARRIER_MARKER_ICON_SIZE, type CarrierDeckIconSize } from "@/data/usCarrierDeckSilhouette";
import {
  aisCommercialPointColor,
  AIS_SURFACE_COMBATANT_FILL,
  usesSurfaceCombatantDeckIcon,
} from "@/lib/aisVesselClass";
import { aisShipIconSvg, aisVesselHeadingDeg } from "@/lib/aisVesselMarkers";
import {
  DISGUISED_ICON_SIZE,
  disguisedVesselHullSvg,
  disguisedVesselMarkSvg,
} from "@/lib/disguisedVesselIcon";
import { submarineTopDownIconSvg } from "@/lib/submarineDeckIcon";
import { surfaceCombatantTacticalIconSvg } from "@/lib/surfaceCombatantDeckIcon";
import { carrierDeckIconSvg } from "@/lib/usCarrierDeckIcon";

export const AIS_HEADING_SYMBOL_SOURCE_ID = "ais-heading-symbols-source";
export const AIS_HEADING_SYMBOL_LAYER_ID = "ais-heading-symbols";
export const AIS_ASPECT_SYMBOL_SOURCE_ID = "ais-aspect-symbols-source";
export const AIS_ASPECT_SYMBOL_LAYER_ID = "ais-aspect-symbols";

/** 일반 상선 아이콘 색 버킷 — aisCommercialPointColor()의 유한 분기와 1:1 대응 */
type GenericBucket =
  | "default"
  | "tanker"
  | "cargo"
  | "passenger"
  | "fishing"
  | "hsc"
  | "special"
  | "pleasure";
const GENERIC_BUCKETS: GenericBucket[] = [
  "default",
  "tanker",
  "cargo",
  "passenger",
  "fishing",
  "hsc",
  "special",
  "pleasure",
];
/** 버킷당 대표 shipType — aisCommercialPointColor 분기(g값)만 맞으면 되므로 아무 값이나 대표값 사용 */
const GENERIC_BUCKET_SAMPLE_SHIP_TYPE: Record<GenericBucket, number> = {
  default: 0,
  tanker: 80,
  cargo: 70,
  passenger: 60,
  fishing: 20,
  hsc: 40,
  special: 30,
  pleasure: 37,
};

/** 군함(35/55)·other 분기는 실제로는 도달하지 않는다 — 군함은 전부 aspect-hull 경로로 빠진다. */
function genericBucket(shipType: number | null | undefined): GenericBucket {
  if (shipType == null || !Number.isFinite(shipType)) return "default";
  if (shipType === 36 || shipType === 37) return "pleasure";
  const g = Math.floor(shipType / 10);
  switch (g) {
    case 8:
      return "tanker";
    case 7:
      return "cargo";
    case 6:
      return "passenger";
    case 2:
      return "fishing";
    case 4:
      return "hsc";
    case 3:
      return "special";
    default:
      return "default";
  }
}

/** 기존 shipColor()의 알파 보정(0.98)까지 동일하게 재현 */
function genericBucketColor(bucket: GenericBucket): string {
  const raw = aisCommercialPointColor(GENERIC_BUCKET_SAMPLE_SHIP_TYPE[bucket]);
  return raw.replace(/[\d.]+\)$/, "0.98)") || raw;
}

const GENERIC_ICON_SIZE_PX = 22;
export const AIS_CARRIER_ICON_ID = "ais-carrier-ink3";

export function aisGenericIconId(bucket: GenericBucket, stopped = false): string {
  return stopped ? `ais-generic-${bucket}-stop-ink4` : `ais-generic-${bucket}-ink4`;
}

/** 정박·정지(대지속력 0.4kn 미만) — 마린트래픽식으로 화살 대신 원 */
function isStopped(vessel: { speedOverGround?: number | null }): boolean {
  const sog = vessel.speedOverGround;
  return sog != null && Number.isFinite(sog) && sog < 0.4;
}
/** 수상전투함 — B안 전술 화살표형. 침로가 있으면 침로만큼 `icon-rotate`로 돈다 */
export const AIS_SURFACE_COMBATANT_ICON_ID = "ais-surface-tactical-ink3";
/** 침로 미상 수상전투함 — 침로선만 뺀 같은 표지 */
export const AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID = "ais-surface-tactical-nohdg-ink3";
/** 잠수함 — 탑다운 헐 하나를 침로만큼 회전 (항모·위장선과 동일 방식) */
export const AIS_SUBMARINE_ICON_ID = "ais-submarine-topdown-ink1";
/** 위장·다크플리트 — 俯視 헐 하나를 침로만큼 `icon-rotate`로 돌린다. */
export const AIS_DISGUISED_ICON_ID = "ais-disguised-alert1";
/** 위장선 느낌표 — 회전 없는 레이어에 올려 배가 남쪽으로 가도 뒤집히지 않는다. */
export const AIS_DISGUISED_MARK_ICON_ID = "ais-disguised-mark1";

function loadSvgImage(svg: string, width: number, height: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(width, height);
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load AIS vessel silhouette SVG"));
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
 * AIS 표지 이미지 22종(일반 16 = 색 버킷 8×정박 여부 2 + 수상전투함 2(침로 유무) +
 * 잠수함 1 + 위장선 2(헐·느낌표) + 항모 1)을 스타일에 등록.
 * 이미 있으면 건너뛴다. 스타일 교체(베이스맵 전환) 시 다시 불러야 한다 — 항공기와 동일.
 */
export async function ensureAisSymbolImages(map: MapLike): Promise<void> {
  const jobs: Promise<void>[] = [];
  const add = (id: string, svg: string, width: number, height: number) => {
    if (map.hasImage(id)) return;
    jobs.push(
      loadSvgImage(svg, width * 2, height * 2).then((img) => {
        if (map.hasImage(id)) return;
        map.addImage(id, img, { pixelRatio: 2 });
      }),
    );
  };

  for (const bucket of GENERIC_BUCKETS) {
    for (const stopped of [false, true]) {
      add(
        aisGenericIconId(bucket, stopped),
        aisShipIconSvg(genericBucketColor(bucket), GENERIC_ICON_SIZE_PX * 2, false, stopped),
        GENERIC_ICON_SIZE_PX,
        GENERIC_ICON_SIZE_PX,
      );
    }
  }

  // B안 전술 화살표형 — 승인 시안 그대로 36×36 박스, 2배(72×72)로 구워 pixelRatio 2로 올린다.
  const surfaceSize: SurfaceCombatantIconSize = SURFACE_COMBATANT_TACTICAL_SIZE;
  add(
    AIS_SURFACE_COMBATANT_ICON_ID,
    surfaceCombatantTacticalIconSvg(surfaceSize),
    surfaceSize.width,
    surfaceSize.height,
  );
  add(
    AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID,
    surfaceCombatantTacticalIconSvg(surfaceSize, { headingLine: false }),
    surfaceSize.width,
    surfaceSize.height,
  );

  const subSize: SubmarineIconSize = SUBMARINE_MARKER_SIZE;
  add(
    AIS_SUBMARINE_ICON_ID,
    submarineTopDownIconSvg(subSize, subSize.width),
    subSize.width,
    subSize.height,
  );

  add(
    AIS_DISGUISED_ICON_ID,
    disguisedVesselHullSvg(DISGUISED_ICON_SIZE.width),
    DISGUISED_ICON_SIZE.width,
    DISGUISED_ICON_SIZE.height,
  );
  add(
    AIS_DISGUISED_MARK_ICON_ID,
    disguisedVesselMarkSvg(DISGUISED_ICON_SIZE.width),
    DISGUISED_ICON_SIZE.width,
    DISGUISED_ICON_SIZE.height,
  );

  const carrierSize: CarrierDeckIconSize = CARRIER_MARKER_ICON_SIZE;
  add(
    AIS_CARRIER_ICON_ID,
    carrierDeckIconSvg(carrierSize, AIS_SURFACE_COMBATANT_FILL),
    carrierSize.width,
    carrierSize.height,
  );

  await Promise.all(jobs);
}

export type AisSymbolInput = AisVessel & {
  markerId?: string;
  displayKind?: string;
  /** 사건에 걸린 배: 1=확인·유력, 2=후보 */
  incident?: 1 | 2;
};

export type AisSymbolModel = {
  /** 일반 상선 + 수상전투함 + 항모 + 잠수함 + 위장선 — icon-rotate(heading), rotation-alignment: map */
  headingGeojson: GeoJSON.FeatureCollection;
  /** 위장선 느낌표 배지 전용 — rotate 고정 0, rotation-alignment: viewport */
  aspectGeojson: GeoJSON.FeatureCollection;
  /** properties.index → 원본 선박. 두 레이어가 같은 배열을 공유한다. */
  items: AisSymbolInput[];
};

export const EMPTY_AIS_SYMBOL_MODEL: AisSymbolModel = {
  headingGeojson: { type: "FeatureCollection", features: [] },
  aspectGeojson: { type: "FeatureCollection", features: [] },
  items: [],
};

/** 카메라 방위를 5° 단위로 양자화 — 기존 코드베이스 관례(옛 옆모습 E/W 판정용) */
export function aisSymbolBearingBucket(mapBearingDeg: number): number {
  const norm = ((mapBearingDeg % 360) + 360) % 360;
  return Math.round(norm / 5) * 5;
}

/**
 * 모델을 다시 구울 때 쓸 방위 의존 값. 수상전투함이 B안 탑다운 표지로 바뀐 뒤에는
 * 카메라 방위에 따라 그림이 바뀌는 AIS 표지가 없어 항상 0이다 — 지도를 5° 돌려도
 * useMemo deps가 변하지 않아 1,500척 GeoJSON을 헛되게 다시 굽지 않는다.
 */
export function aisSymbolBearingFor(
  vessels: readonly AisSymbolInput[],
  mapBearingDeg: number,
): number {
  // 호출부 호환을 위해 인자는 남겨 둔다 — 그림에 쓰지 않는다는 걸 타입·린터에 명시
  void vessels;
  void mapBearingDeg;
  return 0;
}

export type AisSymbolBuildOptions = {
  selectedMmsi?: string | null;
};

function aisTag(vessel: AisSymbolInput): string {
  const name = vessel.shipName?.trim();
  if (name) return name.length > 12 ? `${name.slice(0, 11)}…` : name;
  const mmsi = vessel.mmsi || "";
  return mmsi.length > 4 ? mmsi.slice(-4) : mmsi;
}

/**
 * `buildAircraftSymbolModel`과 동일한 역할. 두 레이어로 나눠 담는다.
 * `mapBearingDeg`는 호출부 호환을 위해 남겨 둔 인자로, 이제 그림에 쓰지 않는다
 * (모든 AIS 표지가 카메라 방위가 아니라 배의 침로만큼 돈다).
 */
export function buildAisSymbolModel(
  vessels: readonly AisSymbolInput[],
  mapBearingDeg: number,
  options?: AisSymbolBuildOptions,
): AisSymbolModel {
  void mapBearingDeg;
  if (vessels.length === 0) return EMPTY_AIS_SYMBOL_MODEL;

  const selectedMmsi = (options?.selectedMmsi || "").trim();
  const hasIncident = vessels.some((v) => v.incident === 1 || v.incident === 2);
  const headingFeatures: GeoJSON.Feature[] = [];
  const aspectFeatures: GeoJSON.Feature[] = [];
  const items: AisSymbolInput[] = [];

  for (const vessel of vessels) {
    const lat = Number(vessel.lat);
    const lng = Number(vessel.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const disguised = Boolean(vessel.disguised);
    const military = vessel.category === "military";
    const surface = !disguised && military && usesSurfaceCombatantDeckIcon(vessel.militaryKind);
    const submarine = !disguised && military && vessel.militaryKind === "submarine";
    const carrier = !disguised && military && vessel.militaryKind === "carrier";

    const index = items.length;
    items.push(vessel);
    const selected = selectedMmsi !== "" && vessel.mmsi === selectedMmsi ? 1 : 0;
    const tag = aisTag(vessel);
    const incident = vessel.incident === 1 || vessel.incident === 2 ? vessel.incident : 0;
    const scale = incident === 1 ? 1.9 : incident === 2 ? 1.5 : selected ? 1.2 : 1;
    // 사건 배가 있으면 나머지는 배경으로 물러난다
    const dim = hasIncident && !incident && !selected ? 0.5 : 1;

    if (disguised) {
      // 위장선은 군함이 아니라 俯視 상선 헐 — 상선처럼 침로만큼 회전한다.
      // 저속에서도 침로는 유지한다(정박 중에도 위장선의 방향은 경보다).
      const heading = aisVesselHeadingDeg(vessel, { allowStationaryHeading: true });
      headingFeatures.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: {
          index,
          icon: AIS_DISGUISED_ICON_ID,
          // 침로 미상 — 기존 배지 규칙대로 -20° 기울이고 반투명
          rotate: heading ?? -20,
          opacity: incident || selected ? 1 : (heading == null ? 0.78 : 1) * dim,
          selected,
          incident,
          tag,
          scale,
        },
      });
      aspectFeatures.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: {
          index,
          icon: AIS_DISGUISED_MARK_ICON_ID,
          rotate: 0,
          opacity: incident || selected ? 1 : (heading == null ? 0.78 : 1) * dim,
          // 사건 링·선택 표시는 헐 쪽이 이미 그린다. 여기서 또 그리면 겹쳐 두 번 칠해진다.
          selected: 0,
          incident: 0,
          tag: "",
          scale,
        },
      });
      continue;
    }

    if (surface) {
      // B안 전술 화살표형 — 탑다운 표지 하나를 실제 침로만큼 돌린다.
      // 저속에서도 침로 유지(allowStationaryHeading) — 기존 규칙 그대로.
      const heading = aisVesselHeadingDeg(vessel, { allowStationaryHeading: true });
      const hasHeading = heading != null;
      headingFeatures.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: {
          index,
          icon: hasHeading
            ? AIS_SURFACE_COMBATANT_ICON_ID
            : AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID,
          // 침로 미상 — 침로선 없이 -20° 기울여 "방향 모름"을 드러낸다(잠수함·위장선과 같은 규칙)
          rotate: heading ?? -20,
          // 침로 미상 — 기존 DOM 배지의 opacity 규칙 그대로(위장 0.78 / 군함·잠수함 0.72)
          opacity: incident || selected ? 1 : (hasHeading ? 1 : 0.72) * dim,
          selected,
          incident,
          tag,
          scale,
        },
      });
      continue;
    }

    // 일반 상선 + 항모 + 잠수함 — useGlobeMapGlobeProps.htmlRotation과 동일하게
    // allowStationaryHeading 옵션 없이 계산한다 (항모와 같은 배선).
    // 잠수함은 저속·정지 중에도 침로를 유지한다(탑다운 헐이 진행 방향을 담는다).
    const heading = aisVesselHeadingDeg(vessel, submarine ? { allowStationaryHeading: true } : undefined);
    const stopped = !carrier && !submarine && isStopped(vessel);
    const icon = carrier
      ? AIS_CARRIER_ICON_ID
      : submarine
        ? AIS_SUBMARINE_ICON_ID
        : aisGenericIconId(genericBucket(vessel.shipType), stopped);
    headingFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: {
        index,
        icon,
        // 정박 중이면 원(회전 없음). 움직이는데 침로를 모르면 -20° 기울여 "미상" 표시
        rotate: stopped ? 0 : (heading ?? -20),
        opacity: incident || selected ? 1 : (heading == null && !stopped ? 0.72 : 1) * dim,
        selected,
        incident,
        tag,
        scale,
      },
    });
  }

  return {
    headingGeojson: { type: "FeatureCollection", features: headingFeatures },
    aspectGeojson: { type: "FeatureCollection", features: aspectFeatures },
    items,
  };
}
