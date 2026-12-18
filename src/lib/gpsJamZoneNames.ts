/**
 * 급증 권역에 사람이 읽을 이름을 붙인다(서버 전용).
 *
 * 육지면 지구본이 쓰는 Natural Earth 나라 폴리곤으로 나라 이름을 찾고,
 * 바다면 주요 해역 상자(`oceanNames.ts`)로 해역 이름을 쓴다. 둘 다 없으면 좌표를 적는다.
 * 이름을 못 찾았다고 나라를 지어내지 않는다.
 */

import { zoneCoordLabel, type SurgeZone } from "@/lib/gpsJamRealtime";
import { lookupOceanName } from "@/lib/oceanNames";

/** 좌표 → 바다 이름(해역 상자에 안 들면 좌표). 육지 판정은 부르는 쪽에서 한다 */
export function zoneFallbackName(lat: number, lng: number, lang: "ko" | "en"): string {
  const sea = lookupOceanName(lat, lng, lang);
  if (sea.title && sea.title !== "대양" && sea.title !== "Ocean") return sea.title;
  return zoneCoordLabel(lat, lng);
}

export async function nameSurgeZones(zones: readonly SurgeZone[]): Promise<SurgeZone[]> {
  if (zones.length === 0) return [];
  let locate: ((lat: number, lng: number) => { ko: string; en: string } | null) | null = null;
  try {
    const mod = await import("@/lib/land/landActivityGeo");
    const locator = await mod.buildLandCountryLocator();
    locate = (lat, lng) => locator.locate(lat, lng).name;
  } catch {
    locate = null;
  }
  return zones.map((z) => {
    const hit = locate?.(z.lat, z.lng) ?? null;
    if (hit) return { ...z, name: hit.ko, nameEn: hit.en };
    return {
      ...z,
      name: zoneFallbackName(z.lat, z.lng, "ko"),
      nameEn: zoneFallbackName(z.lat, z.lng, "en"),
    };
  });
}
