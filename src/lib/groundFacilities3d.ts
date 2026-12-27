/**
 * 지상 전략 시설 3D 입체(블록) 생성기 — 순수 함수만 둔다(네트워크·React 없음).
 *
 * 시설 좌표 하나를 받아 그 유형에 맞는 부지 블록(원자로 돔·냉각탑·저장탱크·클린룸·
 * 격납고·활주로·사일로·변전 블록)을 GeoJSON Polygon 여러 개로 만든다.
 *
 * - 좌표 기준은 시설의 실제 공개 좌표(시설 중심)이고, 블록의 상대 배치는 id 해시로
 *   정해진다(같은 시설은 새로고침해도 같은 모양).
 * - 높이·크기는 **상징 치수**다. 실측 건물 도면이 아니며 카드에도 그렇게 적는다.
 * - 저줌(5.5~11)에서는 높이를 줌에 맞춰 키워 지구본 위에서도 점처럼 보이지 않게 하고,
 *   줌 12 이상에서는 실제 OSM 건물 외곽선(`3d-buildings`)이 올라오므로 이 블록은
 *   서서히 물러난다.
 */

import type { Feature, FeatureCollection, Polygon } from "geojson";
import type {
  GroundFacility,
  GroundFacilityKind,
  GroundMilitarySubtype,
} from "@/data/groundFacilities";
import { GROUND_FACILITY_KIND_LABEL } from "@/data/groundFacilities";

/**
 * 전략 시설 3D 레이어가 무장하는 줌(시설 자료 조회 · 배선 · 강조 블록 포함).
 * 2026-12-27 필성 지시(「전략시설은 기본적으로 3d로 보여야」)로 6.5 → 5.5.
 * 이 아래 세계 지도 줌(2~4)에서는 아무것도 켜지 않는다 — 저줌 GPU 보호.
 */
export const GROUND_FACILITY_MIN_ZOOM = 5.5;
/**
 * 3D `fill-extrusion` 블록이 실제로 그려지기 시작하는 줌.
 * 2026-12-27 필성 지시로 8 → 6 — 중줌(지역 스케일)에서도 입체 블록이 바로 보인다.
 * 5.5~6 미만에서는 전략 핵시설(검은 매스)만 먼저 올라오고, 선택한 시설의 강조 블록도
 * GROUND_FACILITY_MIN_ZOOM부터 즉시 보인다.
 */
export const GROUND_FACILITY_EXTRUSION_MIN_ZOOM = 6;
/** 이 줌부터는 실제 OSM 건물 외곽선에 자리를 넘기고 사라진다. */
export const GROUND_FACILITY_MAX_ZOOM = 14;
/** 실제 건물과 교차하는 구간 — 여기서부터 블록이 옅어진다. */
export const GROUND_FACILITY_FADE_START_ZOOM = 11.5;
export const GROUND_FACILITY_FADE_END_ZOOM = 13.5;

/** 불룸버그 터미널 다크 톤 위에서 서로 구분되는 유형별 시그니처 색. */
export const GROUND_FACILITY_COLORS: Record<GroundFacilityKind, string> = {
  nuclear: "#fbbf24",
  energy: "#fb7185",
  chip: "#a78bfa",
  military: "#34d399",
  power: "#22d3ee",
};

/** 실제 이상·타격 신호가 잡힌 시설에만 바르는 경고색. */
export const GROUND_ALERT_COLORS = {
  critical: "#ff3b30",
  warning: "#ff9a3c",
} as const;

/** 군사 목적 전략 핵시설 3D 매스 — 검은색 계열(마커의 검은 원·검은 별과 같은 정체성). */
export const GROUND_STRATEGIC_NUCLEAR_COLOR = "#0c0f15";
/**
 * 전략 핵시설(검은 매스) 전용 저배율 가시성 하한.
 * 일반 시설의 3D 블록은 6부터 올리지만, 평양~삭간몰이 한 화면에 들어오는
 * 5.5~5.9 구간에서도 전략 핵시설은 검은 블록과 은백 테두리로 읽혀야 한다.
 */
export const GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM = GROUND_FACILITY_MIN_ZOOM;
/** 검은 3D 매스 바닥 외곽선 — 어두운 인텔 모드(#161b23) 위에서 윤곽이 확 읽히게 하는 은백색. */
export const GROUND_STRATEGIC_NUCLEAR_OUTLINE = "rgba(226, 232, 240, 0.95)";

export type GroundFacilityAlertLevel = "critical" | "warning";

export type FacilityBlockPart =
  | "reactor"
  | "cooling"
  | "tank"
  | "process"
  | "cleanroom"
  | "utility"
  | "hangar"
  | "runway"
  | "pier"
  | "drydock"
  | "silo"
  | "bunker"
  | "command"
  | "depot"
  | "substation"
  | "converter";

export type FacilityBlock = {
  part: FacilityBlockPart;
  /** [lng, lat] 닫힌 링 (첫 점 == 끝 점) */
  ring: [number, number][];
  heightM: number;
  baseM: number;
};

const M_PER_DEG_LAT = 111_320;
/** 지구본 위에서 원전 돔 등이 보이도록 상징 높이를 크게 잡는다(실측 치수 아님). */
const HEIGHT_SCALE_HINT = "stylized";

export function facilityHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** id 해시 기반의 결정적 난수열(0~1). 같은 시설이면 언제나 같은 배치. */
function prng(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 시설 중심에서 동쪽 eastM · 북쪽 northM 미터 떨어진 지점의 [lng, lat]. */
export function offsetLngLat(
  lat: number,
  lng: number,
  eastM: number,
  northM: number,
): [number, number] {
  const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
  const dLng = eastM / (M_PER_DEG_LAT * cos);
  const dLat = northM / M_PER_DEG_LAT;
  return [lng + dLng, lat + dLat];
}

function rotate(eastM: number, northM: number, rad: number): [number, number] {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [eastM * c - northM * s, eastM * s + northM * c];
}

/** 닫힌 원형 링(lng/lat). 마지막 점은 첫 점과 정확히 같다. */
export function circleRing(
  lat: number,
  lng: number,
  centerEastM: number,
  centerNorthM: number,
  radiusM: number,
  segments = 10,
  startRad = 0,
): [number, number][] {
  const n = Math.max(6, Math.round(segments));
  const ring: [number, number][] = [];
  for (let i = 0; i < n; i += 1) {
    const a = startRad + (i / n) * Math.PI * 2;
    ring.push(offsetLngLat(lat, lng, centerEastM + Math.cos(a) * radiusM, centerNorthM + Math.sin(a) * radiusM));
  }
  ring.push([ring[0][0], ring[0][1]]);
  return ring;
}

/** 닫힌 직사각형 링(lng/lat), 라디안 회전. 마지막 점은 첫 점과 정확히 같다. */
export function rectRing(
  lat: number,
  lng: number,
  centerEastM: number,
  centerNorthM: number,
  widthM: number,
  depthM: number,
  rotationRad = 0,
): [number, number][] {
  const hw = widthM / 2;
  const hd = depthM / 2;
  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  const ring: [number, number][] = corners.map(([e, n]) => {
    const [re, rn] = rotate(e, n, rotationRad);
    return offsetLngLat(lat, lng, centerEastM + re, centerNorthM + rn);
  });
  ring.push([ring[0][0], ring[0][1]]);
  return ring;
}

/** 링이 유효한지(≥4점, 닫힘, 유한 좌표) 검사한다. 테스트·방어용. */
export function isValidClosedRing(ring: readonly [number, number][]): boolean {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  for (const [lng, lat] of ring) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
    if (Math.abs(lng) > 180 || Math.abs(lat) > 85) return false;
  }
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first[0] === last[0] && first[1] === last[1];
}

function nuclearBlocks(lat: number, lng: number, rnd: () => number, rot: number): FacilityBlock[] {
  const jitter = (rnd() - 0.5) * 160;
  return [
    {
      part: "reactor",
      ring: circleRing(lat, lng, -230, jitter, 170, 12, rot),
      heightM: 150,
      baseM: 0,
    },
    {
      part: "reactor",
      ring: circleRing(lat, lng, 210, jitter + 90, 140, 12, rot),
      heightM: 135,
      baseM: 0,
    },
    {
      part: "cooling",
      ring: circleRing(lat, lng, -20, -470, 150, 12, rot),
      heightM: 195,
      baseM: 0,
    },
    {
      part: "utility",
      ring: rectRing(lat, lng, 40, 400, 430, 190, rot),
      heightM: 52,
      baseM: 0,
    },
  ];
}

function energyBlocks(lat: number, lng: number, rnd: () => number, rot: number): FacilityBlock[] {
  const blocks: FacilityBlock[] = [
    {
      part: "process",
      ring: rectRing(lat, lng, 0, 330, 380, 210, rot),
      heightM: 68 + Math.round(rnd() * 24),
      baseM: 0,
    },
  ];
  const count = 5 + Math.floor(rnd() * 3);
  for (let i = 0; i < count; i += 1) {
    const angle = rot + (i / count) * Math.PI * 2;
    const dist = 330 + rnd() * 180;
    const r = 62 + Math.round(rnd() * 30);
    blocks.push({
      part: "tank",
      ring: circleRing(lat, lng, Math.cos(angle) * dist - 120, Math.sin(angle) * dist - 120, r, 8),
      heightM: 38 + Math.round(rnd() * 22),
      baseM: 0,
    });
  }
  return blocks;
}

function chipBlocks(lat: number, lng: number, rnd: () => number, rot: number): FacilityBlock[] {
  const a = 600 + Math.round(rnd() * 120);
  const b = 400 + Math.round(rnd() * 80);
  return [
    {
      part: "cleanroom",
      ring: rectRing(lat, lng, -40, 80, a, b, rot),
      heightM: 92,
      baseM: 0,
    },
    {
      part: "cleanroom",
      ring: rectRing(lat, lng, 420, -210, 360, 260, rot),
      heightM: 76,
      baseM: 0,
    },
    {
      part: "utility",
      ring: rectRing(lat, lng, -400, -300, 190, 150, rot),
      heightM: 46,
      baseM: 0,
    },
    {
      part: "converter",
      ring: rectRing(lat, lng, 150, 330, 190, 100, rot),
      heightM: 58,
      baseM: 0,
    },
  ];
}

function militaryBlocks(
  lat: number,
  lng: number,
  subtype: GroundMilitarySubtype | undefined,
  rnd: () => number,
  rot: number,
): FacilityBlock[] {
  const variant = subtype ?? "command";
  if (variant === "airbase") {
    return [
      {
        part: "runway",
        ring: rectRing(lat, lng, 0, -40, 1700, 100, rot),
        heightM: 12,
        baseM: 0,
      },
      {
        part: "hangar",
        ring: rectRing(lat, lng, -420, 260, 290, 140, rot),
        heightM: 44,
        baseM: 0,
      },
      {
        part: "hangar",
        ring: rectRing(lat, lng, 40, 270, 260, 130, rot),
        heightM: 40,
        baseM: 0,
      },
      {
        part: "command",
        ring: rectRing(lat, lng, 360, 150, 120, 120, rot),
        heightM: 62,
        baseM: 0,
      },
      {
        part: "tank",
        ring: circleRing(lat, lng, -170, 420, 70, 8),
        heightM: 34,
        baseM: 0,
      },
    ];
  }
  if (variant === "naval") {
    return [
      {
        part: "pier",
        ring: rectRing(lat, lng, 0, -260, 980, 70, rot),
        heightM: 14,
        baseM: 0,
      },
      {
        part: "drydock",
        ring: rectRing(lat, lng, -330, 20, 320, 130, rot),
        heightM: 36,
        baseM: 0,
      },
      {
        part: "command",
        ring: rectRing(lat, lng, 300, 190, 220, 140, rot),
        heightM: 64,
        baseM: 0,
      },
      {
        part: "depot",
        ring: rectRing(lat, lng, -40, 230, 260, 120, rot),
        heightM: 40,
        baseM: 0,
      },
    ];
  }
  if (variant === "missile") {
    const blocks: FacilityBlock[] = [
      {
        part: "command",
        ring: rectRing(lat, lng, 0, 200, 230, 160, rot),
        heightM: 60,
        baseM: 0,
      },
      {
        part: "bunker",
        ring: circleRing(lat, lng, 280, 190, 72, 10),
        heightM: 54,
        baseM: 0,
      },
      {
        part: "depot",
        ring: rectRing(lat, lng, -300, 150, 250, 120, rot),
        heightM: 36,
        baseM: 0,
      },
    ];
    const silos: [number, number][] = [
      [-260, -200],
      [-80, -240],
      [100, -230],
      [270, -190],
    ];
    for (const [e, n] of silos) {
      blocks.push({
        part: "silo",
        ring: circleRing(lat, lng, e, n, 42, 8),
        heightM: 30,
        baseM: 0,
      });
    }
    return blocks;
  }
  // 사령부·방공기지·기본
  return [
    {
      part: "command",
      ring: rectRing(lat, lng, -60, 120, 270, 190, rot),
      heightM: 70 + Math.round(rnd() * 14),
      baseM: 0,
    },
    {
      part: "bunker",
      ring: circleRing(lat, lng, 250, 60, 90, 10),
      heightM: 48,
      baseM: 0,
    },
    {
      part: "hangar",
      ring: rectRing(lat, lng, -110, -230, 260, 120, rot),
      heightM: 42,
      baseM: 0,
    },
    {
      part: "depot",
      ring: rectRing(lat, lng, 240, -230, 190, 110, rot),
      heightM: 34,
      baseM: 0,
    },
  ];
}

function powerBlocks(lat: number, lng: number, rnd: () => number, rot: number): FacilityBlock[] {
  return [
    {
      part: "substation",
      ring: rectRing(lat, lng, 0, 0, 540, 360, rot),
      heightM: 62,
      baseM: 0,
    },
    {
      part: "converter",
      ring: rectRing(lat, lng, -320, 120, 240, 180, rot),
      heightM: 74 + Math.round(rnd() * 12),
      baseM: 0,
    },
    {
      part: "utility",
      ring: rectRing(lat, lng, 340, -120, 200, 140, rot),
      heightM: 40,
      baseM: 0,
    },
  ];
}

/**
 * 군사 목적 전략 핵시설의 대표 3D 매스.
 *  - SSBN 모항·ICBM 기지·전략폭격기 기지는 기존 군사기지 블록(부두·사일로·활주로)을 재사용
 *  - 농축·재처리·탄두 조립·저장·실험장은 역할에 맞는 경화 블록/홀/둔덕으로 구분
 * 높이는 어디까지나 **상징 치수**이며 실측 도면이 아니다.
 */
function strategicNuclearBlocks(
  lat: number,
  lng: number,
  role: string,
  rnd: () => number,
  rot: number,
): FacilityBlock[] {
  if (role === "ssbn-base") return militaryBlocks(lat, lng, "naval", rnd, rot);
  if (role === "icbm-base") return militaryBlocks(lat, lng, "missile", rnd, rot);
  if (role === "bomber-base") return militaryBlocks(lat, lng, "airbase", rnd, rot);
  if (role === "test-site") {
    return [
      {
        part: "bunker",
        ring: rectRing(lat, lng, -220, 0, 420, 180, rot),
        heightM: 26,
        baseM: 0,
      },
      {
        part: "bunker",
        ring: rectRing(lat, lng, 230, 60, 320, 150, rot),
        heightM: 22,
        baseM: 0,
      },
      {
        part: "depot",
        ring: rectRing(lat, lng, 10, -230, 260, 110, rot),
        heightM: 18,
        baseM: 0,
      },
    ];
  }
  if (role === "enrichment" || role === "fuel-cycle") {
    return [
      {
        part: "process",
        ring: rectRing(lat, lng, 0, 120, 560, 230, rot),
        heightM: 48 + Math.round(rnd() * 10),
        baseM: 0,
      },
      {
        part: "process",
        ring: rectRing(lat, lng, 40, -190, 420, 180, rot),
        heightM: 40,
        baseM: 0,
      },
      {
        part: "utility",
        ring: rectRing(lat, lng, -380, -60, 210, 150, rot),
        heightM: 46,
        baseM: 0,
      },
      {
        part: "substation",
        ring: rectRing(lat, lng, 390, -80, 220, 160, rot),
        heightM: 32,
        baseM: 0,
      },
    ];
  }
  if (role === "plutonium" || role === "reprocessing") {
    return [
      {
        part: "reactor",
        ring: circleRing(lat, lng, -220, 40, 165, 12, rot),
        heightM: 130,
        baseM: 0,
      },
      {
        part: "cooling",
        ring: circleRing(lat, lng, -20, -380, 140, 12, rot),
        heightM: 170,
        baseM: 0,
      },
      {
        part: "process",
        ring: rectRing(lat, lng, 220, 180, 460, 220, rot),
        heightM: 64,
        baseM: 0,
      },
      {
        part: "tank",
        ring: circleRing(lat, lng, 360, -330, 70, 8),
        heightM: 34,
        baseM: 0,
      },
    ];
  }
  if (role === "warhead-storage") {
    return [
      {
        part: "bunker",
        ring: rectRing(lat, lng, -260, 60, 520, 200, rot),
        heightM: 34,
        baseM: 0,
      },
      {
        part: "bunker",
        ring: rectRing(lat, lng, 180, -210, 460, 180, rot),
        heightM: 30,
        baseM: 0,
      },
      {
        part: "depot",
        ring: rectRing(lat, lng, 220, 240, 300, 130, rot),
        heightM: 28,
        baseM: 0,
      },
    ];
  }
  if (role === "design" || role === "warhead-components") {
    return [
      {
        part: "cleanroom",
        ring: rectRing(lat, lng, -60, 120, 480, 240, rot),
        heightM: 58,
        baseM: 0,
      },
      {
        part: "cleanroom",
        ring: rectRing(lat, lng, 300, -190, 320, 190, rot),
        heightM: 46,
        baseM: 0,
      },
      {
        part: "utility",
        ring: rectRing(lat, lng, -330, -200, 200, 150, rot),
        heightM: 40,
        baseM: 0,
      },
    ];
  }
  // warhead-assembly 등 기본: 경화 조립·해체 홀 + 저장 벙커
  return [
    {
      part: "cleanroom",
      ring: rectRing(lat, lng, -40, 110, 540, 250, rot),
      heightM: 62,
      baseM: 0,
    },
    {
      part: "bunker",
      ring: rectRing(lat, lng, 260, -220, 360, 170, rot),
      heightM: 34,
      baseM: 0,
    },
    {
      part: "depot",
      ring: rectRing(lat, lng, -300, -200, 240, 130, rot),
      heightM: 32,
      baseM: 0,
    },
  ];
}

/**
 * 시설 하나의 3D 부지 블록 목록.
 * 유형별로 모양이 다르고, 같은 유형 안에서도 id 해시로 회전·배치가 조금씩 다르다.
 */
export function facilityBlocks(facility: {
  id: string;
  kind: GroundFacilityKind;
  subtype?: GroundMilitarySubtype;
  lat: number;
  lng: number;
  /** 군사 목적 전략 핵시설이면 역할별 대표 매스를 쓴다 */
  strategicNuclear?: { roles: readonly string[] };
}): FacilityBlock[] {
  if (
    !Number.isFinite(facility.lat) ||
    !Number.isFinite(facility.lng) ||
    Math.abs(facility.lat) > 85
  ) {
    return [];
  }
  const hash = facilityHash(facility.id);
  const rnd = prng(hash);
  const rot = (hash % 360) * (Math.PI / 180);
  let blocks: FacilityBlock[];
  if (facility.strategicNuclear?.roles?.length) {
    blocks = strategicNuclearBlocks(
      facility.lat,
      facility.lng,
      facility.strategicNuclear.roles[0],
      rnd,
      rot,
    );
  } else {
    switch (facility.kind) {
      case "nuclear":
        blocks = nuclearBlocks(facility.lat, facility.lng, rnd, rot);
        break;
      case "energy":
        blocks = energyBlocks(facility.lat, facility.lng, rnd, rot);
        break;
      case "chip":
        blocks = chipBlocks(facility.lat, facility.lng, rnd, rot);
        break;
      case "military":
        blocks = militaryBlocks(facility.lat, facility.lng, facility.subtype, rnd, rot);
        break;
      case "power":
      default:
        blocks = powerBlocks(facility.lat, facility.lng, rnd, rot);
        break;
    }
  }
  return blocks.filter(
    (b) => b.heightM > 0 && b.heightM < 2000 && isValidClosedRing(b.ring),
  );
}

export type GroundFacilityFeatureProps = {
  facilityId: string;
  kind: GroundFacilityKind;
  subtype: string;
  part: FacilityBlockPart;
  nameKo: string;
  nameEn: string;
  typeLabelKo: string;
  typeLabelEn: string;
  heightM: number;
  baseM: number;
  /** "" | "warning" | "critical" — 실제 감지된 신호가 있을 때만 채운다 */
  alert: "" | GroundFacilityAlertLevel;
  /** 1이면 군사 목적 전략 핵시설 — 검은 3D 매스 + 은색 외곽선 */
  strategic: 0 | 1;
  /** 주 역할 코드(전략 핵시설만) */
  role: string;
};

/**
 * 시설 목록 + 경고 수준 → fill-extrusion GeoJSON.
 * `alertById`에 없는 시설은 평시 색 그대로다(임의 경고 금지).
 */
export function buildGroundFacilityFeatureCollection(
  facilities: readonly GroundFacility[],
  alertById?: ReadonlyMap<string, GroundFacilityAlertLevel>,
): FeatureCollection<Polygon> {
  const features: Feature<Polygon>[] = [];
  for (const f of facilities) {
    const blocks = facilityBlocks(f);
    if (blocks.length === 0) continue;
    const alert = alertById?.get(f.id) ?? "";
    const kindLabel = GROUND_FACILITY_KIND_LABEL[f.kind];
    const strategic: 0 | 1 = f.strategicNuclear ? 1 : 0;
    const role = f.strategicNuclear?.roles[0] ?? "";
    for (const b of blocks) {
      features.push({
        type: "Feature",
        properties: {
          facilityId: f.id,
          kind: f.kind,
          subtype: f.subtype ?? "",
          part: b.part,
          nameKo: f.nameKo,
          nameEn: f.nameEn,
          typeLabelKo: f.typeLabelKo ?? kindLabel.ko,
          typeLabelEn: f.typeLabelEn ?? kindLabel.en,
          heightM: b.heightM,
          baseM: b.baseM,
          alert,
          strategic,
          role,
        },
        geometry: { type: "Polygon", coordinates: [b.ring] },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

/**
 * fill-extrusion-height 식.
 * `["zoom"]`은 최상위 interpolate 입력으로만 쓴다(scripts/check-maplibre-expr.mjs).
 * 저줌에서는 상징 높이를 키워 지구본 위에서도 보이게 하고, 줌 12.5부터 실측 비례(1배)로 돌아간다.
 * 2026-12-27 — 3D 시작 줌을 6(전략 핵시설 5.5)으로 낮추며 5.5 스톱(×56)을 앞에 붙였다.
 * 5.5~6.5에서도 화면 위 높이가 3px 안팎으로 유지된다(상징 치수, 실측 도면 아님).
 */
export function groundFacilityHeightExpression(): unknown[] {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    5.5,
    ["*", ["get", "heightM"], 56],
    6.5,
    ["*", ["get", "heightM"], 26],
    8,
    ["*", ["get", "heightM"], 12],
    10,
    ["*", ["get", "heightM"], 4],
    11,
    ["*", ["get", "heightM"], 2.2],
    12.5,
    ["get", "heightM"],
  ];
}

/** 줌인할수록 옅어져 실제 OSM 건물에 자리를 넘긴다. */
export function groundFacilityOpacityExpression(): unknown[] {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    GROUND_FACILITY_MIN_ZOOM,
    0.9,
    GROUND_FACILITY_FADE_START_ZOOM,
    0.9,
    GROUND_FACILITY_FADE_END_ZOOM,
    0.12,
  ];
}

/** 유형별 색 + 실제 이상·타격이 잡힌 시설만 경고색으로 바꾸는 식. */
export function groundFacilityColorExpression(): unknown[] {
  return [
    "match",
    ["get", "alert"],
    "critical",
    GROUND_ALERT_COLORS.critical,
    "warning",
    GROUND_ALERT_COLORS.warning,
    [
      "case",
      ["==", ["get", "strategic"], 1],
      GROUND_STRATEGIC_NUCLEAR_COLOR,
      [
        "match",
        ["get", "kind"],
        "nuclear",
        GROUND_FACILITY_COLORS.nuclear,
        "energy",
        GROUND_FACILITY_COLORS.energy,
        "chip",
        GROUND_FACILITY_COLORS.chip,
        "military",
        GROUND_FACILITY_COLORS.military,
        "power",
        GROUND_FACILITY_COLORS.power,
        GROUND_FACILITY_COLORS.energy,
      ],
    ],
  ];
}

/** 선택된 시설 하나의 블록만 밝게 덮는 보조 레이어 필터. */
export function groundFacilitySelectedFilter(selectedFacilityId: string | null): unknown[] {
  return ["==", ["get", "facilityId"], selectedFacilityId ?? "\u0000"];
}

export { HEIGHT_SCALE_HINT };
