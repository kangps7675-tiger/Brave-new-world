/**
 * AIS 한 척을 D1 `ais_vessels` 행으로 만드는 공통부.
 *
 * aisstream 스트림(ais.ts)과 Open Waters 스냅숏(openwatersAis.ts)이 같은 선종 표기·분류를
 * 쓰도록 여기에 모았다. provider 만 다르고 나머지는 같아야 지도에서 섞여도 어긋나지 않는다.
 */

import type { AisVesselRow } from "./env";

const MILITARY_NAME =
  /\b(USS|HMS|HMAS|HMCS|HNLMS|HDMS|HSWMS|FS\s|FGS|ITS\s|ORP\s|ROKS|INS\s|JS\s|KRI\s|BRP\s|BNS\s|PLAN|PLANS|WARSHIP|NAVAL|DESTROYER|FRIGATE|CORVETTE|SUBMARINE|CARRIER|CVN)\b/i;

/** AIS 선종 코드 → 군/민간/기타. 이름 휴리스틱까지 포함한다. */
export function classifyCategory(shipType: number | null, shipName: string | null): string {
  if (shipType === 35 || shipType === 55) return "military";
  const g = shipType != null && Number.isFinite(shipType) ? Math.floor(shipType / 10) : null;
  // 35차 점검: 이름만으로 군함이라 하는 건 선종이 비었거나 특수선일 때만 (src/lib/aisVesselClass.ts와 같은 규칙)
  // — 「HAGLAND CARRIER」(화물선 70)·「PLAN B」(요트 37)가 군함으로 저장됐다
  const nameCanDecide =
    g === null || g === 0 || g === 1 || g === 5 || g === 9 || (g === 3 && shipType !== 36 && shipType !== 37 && shipType !== 30);
  if (nameCanDecide && shipName && MILITARY_NAME.test(shipName)) return "military";
  if (g === 2 || g === 4 || g === 6 || g === 7 || g === 8) return "commercial";
  // type 미수신이어도 실선명이 있으면 민간 후보로 둔다(군함명 휴리스틱은 위에서 이미 처리).
  if (g === null && shipName && shipName.replace(/\s+/g, "").length >= 3) return "commercial";
  return "other";
}

export function shipTypeLabel(shipType: number | null): string | null {
  if (shipType == null || !Number.isFinite(shipType)) return null;
  const labels: Record<number, string> = {
    35: "Military",
    55: "Law enforcement",
    60: "Passenger",
    70: "Cargo",
    80: "Tanker",
  };
  if (labels[shipType]) return labels[shipType];
  const g = Math.floor(shipType / 10);
  if (g === 6) return "Passenger";
  if (g === 7) return "Cargo";
  if (g === 8) return "Tanker";
  return null;
}

export function rowFromParts(
  mmsi: string,
  lat: number,
  lng: number,
  shipName: string | null,
  shipType: number | null,
  sog: number | null,
  cog: number | null,
  heading: number | null,
  timestamp: string | null,
  provider: string,
  draught: number | null = null,
  destination: string | null = null,
  lengthM: number | null = null,
  beamM: number | null = null,
): AisVesselRow {
  const category = classifyCategory(shipType, shipName);
  return {
    id: mmsi,
    mmsi,
    ship_name: shipName,
    lat,
    lng,
    sog,
    cog,
    true_heading: heading,
    ship_type: shipType,
    ship_type_label: shipTypeLabel(shipType),
    category,
    provider,
    timestamp,
    draught,
    destination,
    length_m: lengthM,
    beam_m: beamM,
  };
}

/**
 * 같은 MMSI 가 여러 경로로 들어올 때 한 행을 고른다. 군함 > 정적 정보가 많은 쪽 >
 * 마지막 위치. aisstream 스트림과 스냅숏 결과를 합칠 때 쓴다.
 */
export function preferVesselRow(
  prev: AisVesselRow | undefined,
  next: AisVesselRow,
): AisVesselRow {
  if (!prev) return next;
  if (next.category === "military" && prev.category !== "military") return next;
  if (prev.category === "military" && next.category !== "military") return prev;
  const prevScore =
    (prev.ship_type != null ? 2 : 0) + (prev.ship_name ? 1 : 0) + (prev.category !== "other" ? 1 : 0);
  const nextScore =
    (next.ship_type != null ? 2 : 0) + (next.ship_name ? 1 : 0) + (next.category !== "other" ? 1 : 0);
  if (nextScore > prevScore) return next;
  return {
    ...next,
    ship_name: next.ship_name || prev.ship_name,
    ship_type: next.ship_type ?? prev.ship_type,
    ship_type_label: next.ship_type_label ?? prev.ship_type_label,
    category:
      next.category !== "other" || prev.category === "other" ? next.category : prev.category,
    draught: next.draught ?? prev.draught,
    destination: next.destination || prev.destination,
    length_m: next.length_m ?? prev.length_m,
    beam_m: next.beam_m ?? prev.beam_m,
  };
}
