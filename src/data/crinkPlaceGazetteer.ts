/**
 * CRINK 전략 장소 가제트 — 제목·요약 별칭 → 좌표.
 * Safecast / ReefWatch / 핵시설 시드를 한곳에서 매칭한다.
 */

import type { AxisHubId } from "@/data/axisNetwork";
import rawReef from "@/data/reefWatchTargetFeatures.raw.json";
import { DPRK_STRATEGIC_SITES, type DprkSite } from "@/data/dprkStrategicSites";
import { CHINA_OSINT_PLACES } from "@/data/chinaOsintPlaces";
import { IRAN_CRINK_DEDUPE_IDS, IRAN_OSINT_PLACES } from "@/data/iranOsintPlaces";
import { RUSSIA_OSINT_PLACES } from "@/data/russiaOsintPlaces";

export type CrinkPlace = {
  id: string;
  hub: AxisHubId;
  label: string;
  labelKo: string;
  lat: number;
  lng: number;
  /** 제목·요약 매칭용 (소문자) */
  aliases: string[];
  /** globe bake 시 켤 레이어 힌트 */
  layers?: ("nuclear" | "military" | "reef" | "missile")[];
};

/**
 * 북한 전략 거점 25곳 — `dprkStrategicSites.ts`가 SSOT다.
 * 영변·풍계리·동창리(서해위성발사장)도 여기서 함께 만들어진다.
 */
function dprkPlaces(): CrinkPlace[] {
  const layersOf = (site: DprkSite): CrinkPlace["layers"] => {
    if (site.kind === "nuclear" || site.kind === "enrichment") return ["nuclear"];
    if (site.kind === "launch" || site.kind === "missile") return ["missile"];
    if (site.kind === "submarine") return ["military", "missile"];
    if (site.kind === "airbase" || site.kind === "munitions") return ["military"];
    if (site.kind === "port") return ["military"];
    return undefined;
  };
  return DPRK_STRATEGIC_SITES.map((site) => ({
    id: site.id,
    hub: "PRK" as const,
    label: site.labelEn,
    labelKo: site.labelKo,
    lat: site.lat,
    lng: site.lng,
    aliases: [...site.aliases],
    ...(layersOf(site) ? { layers: layersOf(site) } : {}),
  }));
}

function reefPlaces(): CrinkPlace[] {
  const tier1 = new Set([
    "fiery_cross_reef",
    "subi_reef",
    "mischief_reef",
    "woody_island",
    "thitu_island",
  ]);
  const features = rawReef as Array<{
    key: string;
    name: string;
    lat: number;
    lon: number;
  }>;
  return features
    .filter((f) => tier1.has(f.key))
    .map((f) => ({
      id: f.key,
      hub: "CHN" as const,
      label: f.name,
      labelKo: f.name,
      lat: f.lat,
      lng: f.lon,
      aliases: [
        f.key.replace(/_/g, " "),
        f.name.toLowerCase(),
        ...(f.key === "fiery_cross_reef" ? ["fiery cross", "영서초", "화성초"] : []),
        ...(f.key === "subi_reef" ? ["subi", "주비", "subi reef"] : []),
        ...(f.key === "mischief_reef" ? ["mischief", "미스키프"] : []),
        ...(f.key === "woody_island" ? ["woody island", "영흥도", "woody"] : []),
      ],
      layers: ["reef" as const],
    }));
}

/**
 * 대중국 OSINT 거점(위성 열점·로켓군·대만해협·남중국해·해외기지)을 CRINK 장소 사전에 합친다.
 * 환초 5곳은 아래 reefPlaces()가 이미 같은 좌표로 갖고 있어 뺀다.
 */
const CHINA_OSINT_IN_REEF = new Set([
  "cn-fiery-cross",
  "cn-woody-island",
  "cn-mischief-reef",
  "cn-subi-reef",
  "cn-scarborough",
  "cn-second-thomas",
]);

function chinaOsintPlaces(): CrinkPlace[] {
  return CHINA_OSINT_PLACES.filter(
    (p) => p.precision !== "region" && !CHINA_OSINT_IN_REEF.has(p.id),
  ).map((p) => ({
    id: p.id,
    hub: "CHN" as const,
    label: p.nameEn,
    labelKo: p.nameKo,
    lat: p.lat,
    lng: p.lng,

    aliases: p.aliases.filter((a) => a.length >= 3),
    layers: p.group === "rocket" ? ["missile" as const] : ["military" as const],
  }));
}

/**
 * 대러시아 전략 거점 — `russiaOsintPlaces.ts`가 SSOT다.
 * 아프리카·시리아 거점은 유럽·중동 뉴스 매칭에 섞이지 않게 제외한다.
 */
function russiaCrinkPlaces(): CrinkPlace[] {
  const layersOf = (group: string): CrinkPlace["layers"] => {
    if (group === "nuclear-strategic") return ["nuclear", "missile"];
    if (group === "defense-industry" || group === "pacific-far-east" || group === "arctic-nsr") return ["military"];
    return undefined;
  };
  return RUSSIA_OSINT_PLACES.filter((p) => p.group !== "africa-syria").map((p) => ({
    id: p.id,
    hub: "RUS" as const,
    label: p.nameEn,
    labelKo: p.nameKo,
    lat: p.lat,
    lng: p.lng,

    aliases: [...p.aliases],
    ...(layersOf(p.group) ? { layers: layersOf(p.group) } : {}),
  }));
}

export const CRINK_PLACES: CrinkPlace[] = [
  ...dprkPlaces(),
  {
    id: "natanz",
    hub: "IRN",
    label: "Natanz",
    labelKo: "나탄즈",
    lat: 33.72,
    lng: 51.73,
    aliases: ["natanz", "나탄즈"],
    layers: ["nuclear"],
  },
  {
    id: "fordow",
    hub: "IRN",
    label: "Fordow",
    labelKo: "포르도",
    lat: 34.88,
    lng: 50.99,
    aliases: ["fordow", "fordu", "포르도", "포르도우"],
    layers: ["nuclear"],
  },
  {
    id: "isfahan",
    hub: "IRN",
    label: "Isfahan",
    labelKo: "이스파한",
    lat: 32.65,
    lng: 51.67,
    aliases: ["isfahan", "esfahan", "이스파한", "esfahān"],
    layers: ["nuclear"],
  },
  {
    id: "bushehr",
    hub: "IRN",
    label: "Bushehr",
    labelKo: "부셰르",
    lat: 28.83,
    lng: 50.89,
    aliases: ["bushehr", "부셰르", "bushehr nuclear"],
    layers: ["nuclear"],
  },
  {
    id: "bakhmut",
    hub: "RUS",
    label: "Bakhmut",
    labelKo: "바흐무트",
    lat: 48.59,
    lng: 38.0,
    aliases: ["bakhmut", "артемівськ", "바흐무트", "artemivsk"],
    layers: ["military"],
  },
  {
    id: "avdiivka",
    hub: "RUS",
    label: "Avdiivka",
    labelKo: "아브디이우카",
    lat: 48.14,
    lng: 37.74,
    aliases: ["avdiivka", "avdeevka", "아브디이우카"],
    layers: ["military"],
  },
  {
    id: "pokrovsk",
    hub: "RUS",
    label: "Pokrovsk",
    labelKo: "포크로우스크",
    lat: 48.28,
    lng: 37.18,
    aliases: ["pokrovsk", "포크로우스크", "krasnoarmiisk"],
    layers: ["military"],
  },
  ...reefPlaces(),
  ...chinaOsintPlaces(),
  ...iranOsintPlaces(),
  ...russiaCrinkPlaces(),
];

/**
 * 대이란 OSINT 거점(핵·원유/해상·미사일/우주·저항의 축·방공·공습 회랑·그림자 유조선단)을
 * CRINK 장소 사전에 합친다. 나탄즈·포르도·이스파한·부셰르 4곳은 위에 이미 같은 시설이 있어 뺀다.
 */
function iranOsintPlaces(): CrinkPlace[] {
  return IRAN_OSINT_PLACES.filter(
    (p) => p.precision !== "region" && !IRAN_CRINK_DEDUPE_IDS.has(p.id),
  ).map((p) => ({
    id: p.id,
    hub: "IRN" as const,
    label: p.nameEn,
    labelKo: p.nameKo,
    lat: p.lat,
    lng: p.lng,
    aliases: p.aliases.filter((a) => a.length >= 3),
    layers:
      p.group === "nuclear"
        ? (["nuclear"] as const)
        : p.group === "missile-space"
          ? (["missile"] as const)
          : (["military"] as const),
  }));
}

export type CrinkPlaceHit = {
  placeId: string;
  label: string;
  labelKo: string;
  lat: number;
  lng: number;
  hub: AxisHubId;
};

/**
 * 제목·요약에서 가장 구체적인(별칭 길이 긴) 장소 1건.
 * hub 힌트가 있으면 그 허브 장소만 본다.
 */
export function resolveCrinkPlace(
  text: string,
  hubHint?: AxisHubId | null,
): CrinkPlaceHit | null {
  const blob = text.toLowerCase();
  if (!blob.trim()) return null;

  let best: { place: CrinkPlace; aliasLen: number } | null = null;
  for (const place of CRINK_PLACES) {
    if (hubHint && place.hub !== hubHint) continue;
    for (const alias of place.aliases) {
      const a = alias.toLowerCase();
      if (a.length < 3) continue;
      if (!blob.includes(a)) continue;
      if (!best || a.length > best.aliasLen) {
        best = { place, aliasLen: a.length };
      }
    }
  }
  if (!best) return null;
  const p = best.place;
  return {
    placeId: p.id,
    label: p.label,
    labelKo: p.labelKo,
    lat: p.lat,
    lng: p.lng,
    hub: p.hub,
  };
}

export function crinkPlaceById(id: string): CrinkPlace | undefined {
  return CRINK_PLACES.find((p) => p.id === id);
}

/** Playwright bake 대상 — 전 placeId */
export function crinkBakePlaceIds(): string[] {
  return CRINK_PLACES.map((p) => p.id);
}
