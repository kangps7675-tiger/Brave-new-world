/**
 * 비(非)미국 군사기지 → 3D 지상 시설 목록.
 *
 * 원천은 이미 지구본 기지 레이어가 읽는 `public/data/{profile}/military-bases.json`
 * (OSM·시드 전선 기지 + 주한·주일·대만·필리핀·호주·동부 나토). 여기서는 운용 주체가
 * **미국(us)인 기지를 명시적으로 제외**한다 — 미군기지는 기존 성조기 심볼만 쓴다.
 *
 * 같은 기지가 OSM에 여러 객체(건물·부지·시설명)로 중복 등재된 경우가 있어
 * 이름+대략 좌표로 한 번 더 묶는다.
 */

import type { StaticPoint } from "@/data/geoTypes";
import type { GroundFacility, GroundMilitarySubtype } from "@/data/groundFacilities";
import { expandStaticPoints } from "@/lib/compactData";
import { fetchDataWithFallback } from "@/lib/dataProfile";
import { militaryBaseForceId, type MilitaryBaseForceId } from "@/lib/militaryBaseForces";

const BRANCH_SUBTYPE: Record<string, GroundMilitarySubtype> = {
  airfield: "airbase",
  airbase: "airbase",
  airport: "airbase",
  naval_base: "naval",
  naval: "naval",
  port: "naval",
  harbour: "naval",
  missile: "missile",
  missile_base: "missile",
  hq: "command",
  headquarters: "command",
  command: "command",
};

const FORCE_LABEL: Record<Exclude<MilitaryBaseForceId, "us">, { ko: string; en: string }> = {
  rok: { ko: "주한·한국군 기지", en: "South Korea base" },
  japan: { ko: "일본 기지", en: "Japan base" },
  taiwan: { ko: "대만군 기지", en: "Taiwan base" },
  philippines: { ko: "필리핀군 기지", en: "Philippines base" },
  australia: { ko: "호주군 기지", en: "Australia base" },
  "eastern-nato": { ko: "동부 나토 기지", en: "Eastern NATO base" },
};

function isFiniteLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180;
}

/**
 * `military-bases.json` 원본(컴팩트 또는 확장형 배열) → 비미국 군사기지 GroundFacility[].
 * 미군기지(`militaryBaseForceId === "us"`)와 운용 주체 불명(`null`)은 뺀다.
 */
export function nonUsMilitaryBaseFacilities(raw: readonly unknown[]): GroundFacility[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  let points: StaticPoint[];
  try {
    points = expandStaticPoints(raw as Parameters<typeof expandStaticPoints>[0]);
  } catch {
    return [];
  }
  const out: GroundFacility[] = [];
  const seen = new Set<string>();
  for (const p of points) {
    if (!p || p.kind !== "military-base") continue;
    if (!isFiniteLatLng(p.lat, p.lng)) continue;
    const force = militaryBaseForceId(p);
    if (!force || force === "us") continue; // 미군기지 제외
    const meta = p.meta ?? {};
    const name = String(p.name ?? "").trim();
    if (!name) continue;
    // 이름 정규화 + 약 0.02° 격자로 중복 묶음
    const norm = name.toLowerCase().replace(/[\s_\-]+/g, " ").trim();
    const key = `${norm}|${p.lat.toFixed(1)}|${p.lng.toFixed(1)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const branch = String(meta.branch ?? "").toLowerCase();
    const subtype = BRANCH_SUBTYPE[branch];
    const label = FORCE_LABEL[force as Exclude<MilitaryBaseForceId, "us">];
    const country = String(meta.iso ?? meta.country ?? "").toUpperCase();
    out.push({
      id: `mb:${p.id}`,
      kind: "military",
      subtype,
      nameKo: name,
      nameEn: name,
      lat: p.lat,
      lng: p.lng,
      country: country || null,
      typeLabelKo: label?.ko ?? "군사기지",
      typeLabelEn: label?.en ?? "Military base",
      source: `military-bases.json (${String(meta.source ?? "osm")})`,
    });
  }
  return out;
}

const militaryBaseCache = new Map<string, GroundFacility[]>();

/** 한 번만 받아 캐시한다. 실패하면 빈 목록(조용한 폴백). */
export async function loadNonUsMilitaryBaseFacilities(): Promise<GroundFacility[]> {
  const cached = militaryBaseCache.get("bases");
  if (cached) return cached;
  try {
    let res = await fetchDataWithFallback("military-bases.json", { cache: "force-cache" });
    if (!res.ok) {
      res = await fetchDataWithFallback("military-bases.json.gz", { cache: "force-cache" });
      if (res.ok && res.body) {
        const stream = res.body.pipeThrough(new DecompressionStream("gzip"));
        const json = JSON.parse(await new Response(stream).text());
        const facilities = nonUsMilitaryBaseFacilities(json as unknown[]);
        militaryBaseCache.set("bases", facilities);
        return facilities;
      }
      militaryBaseCache.set("bases", []);
      return [];
    }
    const json = (await res.json()) as unknown;
    const facilities = nonUsMilitaryBaseFacilities(Array.isArray(json) ? json : []);
    if (facilities.length > 0) militaryBaseCache.set("bases", facilities);
    return facilities;
  } catch {
    return [];
  }
}

/** 테스트 전용 캐시 초기화 */
export function __resetMilitaryBaseCacheForTests() {
  militaryBaseCache.clear();
}
