import { searchPorts } from "@/lib/portCatalog";
import { distanceNm, gatewayForPoint, isOnSeaNetwork, seaNode } from "@/lib/seaRoutes";
import { searchPortDirectory, type PortChoice } from "@/lib/portDirectory";

/**
 * 항구 검색 — 손수 고른 164개 항구와 WPI 전 세계 항구를 먼저 찾고, 거기에 없는
 * 지명만 Nominatim 지오코딩으로 보완한다.
 * 지오코딩 결과는 바다 길목과의 거리를 재서 항로를 이을 수 있는지 표시한다(내륙이면 불가).
 */

export type PortSearchResult = {
  id: string;
  ko: string;
  en: string;
  countryKo: string;
  countryEn: string;
  lat: number;
  lng: number;
  /** seaRoutes 길목 노드 — 항로 계산에 쓴다 */
  gateway: string | null;
  source: "builtin" | "world" | "geocode";
  /** 가장 가까운 바다 길목이 너무 멀면 false (내륙 지명) */
  routeable: boolean;
};

/** Nominatim 결과를 항로 계산이 가능한 항구 모양으로 바꾼다 */
export type NominatimHit = {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  class?: string;
  type?: string;
  importance?: number;
  address?: Record<string, string>;
};

const MAX_GATEWAY_NM = 300;

function titleCase(text: string): string {
  return text.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function nominatimHitToResult(hit: NominatimHit, index: number): PortSearchResult | null {
  const lat = Number(hit.lat);
  const lng = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const label = (hit.name || hit.display_name?.split(",")[0] || "").trim();
  if (!label) return null;
  const country = hit.address?.country?.trim() ?? "";
  const gateway = gatewayForPoint({ lat, lng });
  let routeable = false;
  if (gateway) {
    const node = seaNode(gateway);
    if (node) routeable = distanceNm([lat, lng], [node.lat, node.lng]) <= MAX_GATEWAY_NM;
  }
  return {
    id: `geo-${lat.toFixed(3)}-${lng.toFixed(3)}-${index}`,
    ko: label,
    en: titleCase(label),
    countryKo: country,
    countryEn: country,
    lat,
    lng,
    gateway,
    source: "geocode",
    routeable,
  };
}

/** 지오코딩 결과에서 이미 찾은 항구와 같은 곳(25해리 안)은 빼고, 내륙 지명은 뒤로 보낸다 */
export function mergeGeocodeResults(
  builtin: readonly PortSearchResult[],
  geocoded: readonly PortSearchResult[],
  limit = 8,
): PortSearchResult[] {
  const out: PortSearchResult[] = [...builtin];
  for (const g of geocoded) {
    if (out.some((b) => distanceNm([b.lat, b.lng], [g.lat, g.lng]) <= 25)) continue;
    out.push(g);
  }
  const rank = (r: PortSearchResult) => {
    if (r.source !== "geocode") return r.source === "builtin" ? 0 : 1;
    return r.routeable ? 2 : 3;
  };
  return out
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.r);
}

/** 손수 고른 항구만 (동기) — 색인을 아직 못 받은 화면·테스트용 */
export function builtinResults(query: string, limit = 8): PortSearchResult[] {
  return searchPorts(query, limit).map((p) => ({
    id: p.id,
    ko: p.ko,
    en: p.en,
    countryKo: p.countryKo,
    countryEn: p.countryEn,
    lat: p.lat,
    lng: p.lng,
    gateway: p.gateway,
    source: "builtin" as const,
    routeable: true,
  }));
}

export function portChoiceToResult(p: PortChoice): PortSearchResult {
  return {
    id: p.id,
    ko: p.ko,
    en: p.en,
    countryKo: p.countryKo,
    countryEn: p.countryEn,
    lat: p.lat,
    lng: p.lng,
    gateway: p.gateway ?? null,
    source: p.source === "curated" ? "builtin" : "world",
    routeable: p.routeable,
  };
}

/** 전 세계 항구 색인(손수 고른 항구 포함)에서 찾는다 — 색인이 없으면 손수 고른 항구만 */
export function directoryResults(query: string, limit = 8): PortSearchResult[] {
  return searchPortDirectory(query, limit).map(portChoiceToResult);
}

/** 빠른 판단용 — WPI 좌표가 항로망에 닿는지 (A* 없이) */
export function isRouteablePoint(lat: number, lng: number): boolean {
  return isOnSeaNetwork(lat, lng);
}

/** Nominatim이 항구·해안 지명을 위로 올리도록 정렬 */
export function sortGeocodeHits(hits: readonly NominatimHit[]): NominatimHit[] {
  const score = (h: NominatimHit) => {
    const name = `${h.name ?? ""} ${h.display_name ?? ""}`.toLowerCase();
    let s = 0;
    if (h.class === "landuse" && h.type === "industrial") s += 2;
    if (h.class === "amenity" && h.type === "ferry_terminal") s += 3;
    if (name.includes("port") || name.includes("harbour") || name.includes("harbor")) s += 5;
    if (name.includes("terminal")) s += 2;
    return s + (h.importance ?? 0);
  };
  return [...hits].sort((a, b) => score(b) - score(a));
}
