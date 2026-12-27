/**
 * 충격파 연결선(Shockwave Links) — 사건 좌표에서 가장 가까운 관련 초크포인트·물류 거점으로
 * 이어지는 「구조적 연결 경로」를 계산한다. 순수 계산만 둔다(React·네트워크·DOM 없음).
 *
 * 지키는 것
 *  - 좌표와 키워드만으로 계산한다. 관측된 인과관계·가격 영향을 주장하지 않는다.
 *    사건 좌표가 초크포인트 해역 반경 안이면 `observed`(관측됨), 밖이면 `unconfirmed`
 *    (직접 영향 미확인)다.
 *  - 연결 자산은 「공개 자산 카테고리」뿐이다 — 원유·해운·방산·반도체·환율 같은 자산군과
 *    공개 벤치마크 이름만 적는다. 개별 종목 매수·매도 추천은 절대 넣지 않는다.
 *  - 초크포인트 좌표·이름·별칭·관련 티커·EIA 물동량은 저장소에 이미 있는 값만 재사용한다
 *    (`LOGISTICS_RISK_POINTS` · `CHOKEPOINTS`). 없는 수치를 지어내지 않는다.
 *  - 지구본(MapLibre)에 그릴 아크는 `shockwaveArcsGeoJson` 이 만든다 — 대권 호를 샘플링하고
 *    날짜변경선(±180°)에서 선을 끊어 `splitAntimeridianCoordinates` 로 안전하게 나눈다.
 *  - 추가 유료 API·외부 타일 호출은 0건이다.
 */

import type { Feature, FeatureCollection, LineString } from "geojson";
import type { StaticPoint } from "@/data/geoTypes";
import { CHOKEPOINTS, type Chokepoint } from "@/data/chokepoints";
import { CHOKE_RING_RADIUS_DEG, LOGISTICS_RISK_POINTS } from "@/data/logisticsRiskPoints";
import { splitAntimeridianCoordinates, type LngLat } from "@/lib/antimeridianLine";
import { greatCircleArc } from "@/lib/axisNetworkPaths";
import { haversineKm } from "@/lib/conflictEvents/geo";

export type ShockwaveAssetCategoryId =
  | "crude"
  | "gas"
  | "shipping"
  | "gold"
  | "fx"
  | "volatility"
  | "agriculture"
  | "semiconductor"
  | "equities-asia"
  | "equities-us"
  | "defense"
  | "metals";

export type ShockwaveAssetCategory = {
  id: ShockwaveAssetCategoryId;
  ko: string;
  en: string;
  /** 공개 벤치마크·지표 이름 — 개별 종목이 아니다 */
  gaugeKo: string;
  gaugeEn: string;
};

const CATEGORY_ORDER: readonly ShockwaveAssetCategoryId[] = [
  "crude",
  "gas",
  "shipping",
  "semiconductor",
  "defense",
  "fx",
  "gold",
  "agriculture",
  "metals",
  "equities-asia",
  "equities-us",
  "volatility",
];

/** 구조적으로 연결되는 공개 자산 카테고리 — 종목 추천이 아니라 자산군 이름이다 */
export const SHOCKWAVE_ASSET_CATEGORIES: Readonly<Record<ShockwaveAssetCategoryId, ShockwaveAssetCategory>> = {
  crude: {
    id: "crude",
    ko: "원유",
    en: "Crude oil",
    gaugeKo: "브렌트·WTI 원유 선물",
    gaugeEn: "Brent · WTI crude futures",
  },
  gas: {
    id: "gas",
    ko: "천연가스",
    en: "Natural gas",
    gaugeKo: "LNG·천연가스 선물",
    gaugeEn: "LNG · natural gas futures",
  },
  shipping: {
    id: "shipping",
    ko: "해운·운임",
    en: "Shipping & freight",
    gaugeKo: "컨테이너·건화물 운임 지수",
    gaugeEn: "Container & dry-bulk freight indices",
  },
  gold: {
    id: "gold",
    ko: "금·안전자산",
    en: "Gold & safe havens",
    gaugeKo: "금 선물·미 국채 금리",
    gaugeEn: "Gold futures · Treasury yields",
  },
  fx: {
    id: "fx",
    ko: "환율·달러",
    en: "FX & dollar",
    gaugeKo: "달러 인덱스(DXY)",
    gaugeEn: "US dollar index (DXY)",
  },
  volatility: {
    id: "volatility",
    ko: "변동성",
    en: "Volatility",
    gaugeKo: "VIX 지수",
    gaugeEn: "VIX index",
  },
  agriculture: {
    id: "agriculture",
    ko: "곡물·비료",
    en: "Grains & fertilizer",
    gaugeKo: "밀·옥수수 선물",
    gaugeEn: "Wheat · corn futures",
  },
  semiconductor: {
    id: "semiconductor",
    ko: "반도체",
    en: "Semiconductors",
    gaugeKo: "반도체 업종 지수",
    gaugeEn: "Semiconductor sector indices",
  },
  "equities-asia": {
    id: "equities-asia",
    ko: "아시아 증시",
    en: "Asia equities",
    gaugeKo: "항셍·상하이·대만 가권",
    gaugeEn: "Hang Seng · Shanghai · TAIEX",
  },
  "equities-us": {
    id: "equities-us",
    ko: "미국 증시",
    en: "US equities",
    gaugeKo: "S&P 500·나스닥",
    gaugeEn: "S&P 500 · Nasdaq",
  },
  defense: {
    id: "defense",
    ko: "방산",
    en: "Defense",
    gaugeKo: "방산 업종 지수",
    gaugeEn: "Defense sector indices",
  },
  metals: {
    id: "metals",
    ko: "산업금속",
    en: "Industrial metals",
    gaugeKo: "구리 선물",
    gaugeEn: "Copper futures",
  },
};

/** `logisticsRiskPoints.ts` meta.relatedTickers 표시 라벨 → 공개 자산 카테고리 */
const TICKER_LABEL_TO_CATEGORY: Readonly<Record<string, readonly ShockwaveAssetCategoryId[]>> = {
  Brent: ["crude"],
  WTI: ["crude"],
  NatGas: ["gas"],
  Shipping: ["shipping"],
  Gold: ["gold"],
  Silver: ["metals"],
  Copper: ["metals"],
  DXY: ["fx"],
  VIX: ["volatility"],
  Wheat: ["agriculture"],
  Corn: ["agriculture"],
  Fertilizer: ["agriculture"],
  TSMC: ["semiconductor", "equities-asia"],
  Semis: ["semiconductor"],
  Taiwan: ["equities-asia"],
  Shanghai: ["equities-asia"],
  "Hang Seng": ["equities-asia"],
  "S&P 500": ["equities-us"],
  NASDAQ: ["equities-us"],
};

/** 키워드 → 자산 카테고리. 사건 키워드가 가리키는 자산군을 구조적으로 붙인다 */
const KEYWORD_CATEGORY_RULES: readonly { re: RegExp; categories: readonly ShockwaveAssetCategoryId[] }[] = [
  { re: /energy|oil|crude|petro|원유|석유|유가|에너지/i, categories: ["crude", "gas"] },
  { re: /lng|nat\s?gas|천연가스/i, categories: ["gas"] },
  {
    re: /maritime|shipping|freight|strait|choke|tanker|vessel|선박|유조선|해운|해협|운임/i,
    categories: ["shipping"],
  },
  { re: /defen[cs]e|military|arms|weapon|군사|방산|국방|무기/i, categories: ["defense"] },
  { re: /semiconductor|semis|chip|foundry|반도체|파운드리/i, categories: ["semiconductor"] },
  { re: /taiwan|대만/i, categories: ["semiconductor", "shipping", "equities-asia"] },
  { re: /hormuz|호르무즈/i, categories: ["crude", "gas", "shipping"] },
  { re: /suez|red[\s-]?sea|bab[\s-]?el[\s-]?mandeb|홍해|수에즈/i, categories: ["shipping", "crude"] },
  { re: /gold|금값|금\s?선물|안전자산/i, categories: ["gold"] },
  { re: /\bfx\b|dollar|환율|달러/i, categories: ["fx"] },
  { re: /grain|wheat|corn|fertiliz|곡물|밀\b|옥수수|비료/i, categories: ["agriculture"] },
];

/** 자유 텍스트에서 알아보는 해협·분류 어휘 — 없는 단어는 키워드로 만들지 않는다 */
const KEYWORD_VOCABULARY: readonly { id: string; re: RegExp }[] = [
  { id: "hormuz", re: /hormuz|hormoz|호르무즈/i },
  { id: "suez", re: /suez|수에즈/i },
  { id: "bab el mandeb", re: /bab[\s-]?al?[\s-]?el?[\s-]?mandeb|mandeb|바브엘만데브/i },
  { id: "red sea", re: /red\s?sea|홍해/i },
  { id: "malacca", re: /malacca|melaka|말라카|믈라카/i },
  { id: "taiwan", re: /taiwan|formosa|대만|타이완/i },
  { id: "panama", re: /panama|파나마/i },
  { id: "bosporus", re: /bosporus|bosphorus|dardanelles|보스포루스|다르다넬스/i },
  { id: "gibraltar", re: /gibraltar|지브롤터/i },
  { id: "good hope", re: /good\s?hope|희망봉/i },
  { id: "kerch", re: /kerch|케르치/i },
  { id: "crimea", re: /crimea|크림\s?반도|크림대교/i },
  { id: "energy", re: /energy|oil|crude|petroleum|원유|석유|유가|에너지/i },
  { id: "shipping", re: /shipping|maritime|freight|tanker|vessel|유조선|선박|해운|운임/i },
  { id: "semiconductor", re: /semiconductor|semis|\bchip\b|foundry|반도체|파운드리/i },
  { id: "defense", re: /defen[cs]e|military|arms|군사|방산|국방/i },
];

/** `StackSea` 해역 값 → 초크포인트 키워드 힌트 */
const SEA_KEYWORD_HINT: Readonly<Record<string, string>> = {
  hormuz: "hormuz",
  red_sea: "red sea",
  gulf_of_aden: "bab el mandeb",
  black_sea: "bosporus",
};

export const SHOCKWAVE_LINKS_CAVEAT_KO =
  "좌표와 키워드로 계산한 구조적 연결 경로입니다. 관측된 인과관계나 가격 영향이 아니며, 투자 권유·종목 추천이 아닙니다.";
export const SHOCKWAVE_LINKS_CAVEAT_EN =
  "Structural link computed from coordinates and keywords only. Not an observed causal or price effect, and not investment advice or a stock recommendation.";

export const SHOCKWAVE_STATUS_LABEL = {
  observed: { ko: "관측됨", en: "Observed" },
  unconfirmed: { ko: "직접 영향 미확인", en: "Direct impact unconfirmed" },
} as const;

export type ShockwaveLinkStatus = "observed" | "unconfirmed";

export type ShockwaveLink = {
  targetId: string;
  targetKind: StaticPoint["kind"];
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  distanceKm: number;
  /** 사건 좌표가 초크포인트 해역 반경 안이면 observed */
  status: ShockwaveLinkStatus;
  statusLabelKo: string;
  statusLabelEn: string;
  reasonKo: string;
  reasonEn: string;
  /** 구조적으로 연결되는 공개 자산 카테고리 — 개별 종목 추천 아님 */
  categories: ShockwaveAssetCategory[];
  /** EIA 물동량 참고 문구 — 저장소에 있는 값이 있을 때만 */
  referenceKo: string | null;
  referenceEn: string | null;
};

export type ShockwaveLinksResult = {
  event: { lat: number; lng: number };
  links: ShockwaveLink[];
  /** 연결 대상이 없을 때의 솔직한 문구 — 있으면 null */
  noteKo: string | null;
  noteEn: string | null;
  caveatKo: string;
  caveatEn: string;
};

export type ShockwaveOptions = {
  keywords?: readonly string[] | null;
  maxLinks?: number;
  /** 키워드가 없어도 이 거리 안이면 연결 후보로 본다 */
  nearKm?: number;
};

export const SHOCKWAVE_DEFAULT_MAX_LINKS = 2;
export const SHOCKWAVE_DEFAULT_NEAR_KM = 800;
/** 초크포인트 해역 반경의 하한(km) — `CHOKE_RING_RADIUS_DEG` 가 없는 거점에 쓴다 */
export const SHOCKWAVE_MIN_ZONE_KM = 150;

/** 초크포인트 해역 판정 반경(km) — 글로우 링 반경(도)의 4배, 최소 150km */
export function chokepointZoneRadiusKm(pointId: string): number {
  const deg = CHOKE_RING_RADIUS_DEG[pointId];
  if (typeof deg === "number" && Number.isFinite(deg) && deg > 0) {
    return Math.max(SHOCKWAVE_MIN_ZONE_KM, Math.round(deg * 111.32 * 4));
  }
  return SHOCKWAVE_MIN_ZONE_KM;
}

function normalizeToken(text: string): string {
  return text
    .toLowerCase()
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeKeywords(raw: readonly (string | null | undefined)[] | null | undefined): string[] {
  const out: string[] = [];
  for (const item of raw ?? []) {
    if (typeof item !== "string") continue;
    const norm = normalizeToken(item);
    if (!norm) continue;
    if (!out.includes(norm)) out.push(norm);
    if (out.length >= 12) break;
  }
  return out;
}

function chokepointDataFor(point: StaticPoint): Chokepoint | null {
  return (
    CHOKEPOINTS.find(
      (c) => c.scenePlaceId === point.id || c.scenePlaceId.startsWith(`${point.id}-`) || point.id.startsWith(`${c.scenePlaceId}-`),
    ) ?? null
  );
}

function pointNameEn(point: StaticPoint): string {
  const raw = point.meta?.nameEn;
  return typeof raw === "string" && raw.trim() ? raw.trim() : point.name;
}

/** 이 거점 이름·별칭·id — 키워드가 해협을 직접 지목했는지 볼 때 쓴다 */
function pointAliases(point: StaticPoint): string[] {
  const cp = chokepointDataFor(point);
  const raw = [
    point.id,
    point.id.replace(/^(choke|hub)-/, ""),
    point.name,
    pointNameEn(point),
    ...(cp?.aliases ?? []),
    cp?.name.ko ?? "",
    cp?.name.en ?? "",
  ];
  const out: string[] = [];
  for (const item of raw) {
    const norm = normalizeToken(item);
    if (norm.length >= 3 && !out.includes(norm)) out.push(norm);
  }
  return out;
}

function keywordMatchesPoint(keyword: string, point: StaticPoint): boolean {
  if (keyword.length < 3) return false;
  return pointAliases(point).some((alias) => alias.includes(keyword) || keyword.includes(alias));
}

function sortCategories(ids: Iterable<ShockwaveAssetCategoryId>): ShockwaveAssetCategoryId[] {
  const set = new Set(ids);
  const ordered = CATEGORY_ORDER.filter((id) => set.has(id));
  for (const id of set) if (!ordered.includes(id)) ordered.push(id);
  return ordered;
}

function pointCategories(point: StaticPoint): ShockwaveAssetCategoryId[] {
  const raw = point.meta?.relatedTickers;
  if (typeof raw !== "string") return [];
  const ids: ShockwaveAssetCategoryId[] = [];
  for (const label of raw.split("·").map((s) => s.trim()).filter(Boolean)) {
    for (const cat of TICKER_LABEL_TO_CATEGORY[label] ?? []) ids.push(cat);
  }
  return sortCategories(ids);
}

function keywordCategories(keywords: readonly string[]): Set<ShockwaveAssetCategoryId> {
  const out = new Set<ShockwaveAssetCategoryId>();
  for (const kw of keywords) {
    for (const rule of KEYWORD_CATEGORY_RULES) {
      if (rule.re.test(kw)) for (const c of rule.categories) out.add(c);
    }
  }
  return out;
}

function formatKm(km: number): string {
  if (!Number.isFinite(km)) return "—";
  if (km < 10) return km.toFixed(1);
  return Math.round(km).toLocaleString("en-US");
}

/**
 * 자유 텍스트(제목·요약)와 해역·주제 값에서 아는 어휘만 뽑아 키워드로 만든다.
 * 모르는 낱말은 버린다 — 없는 연결을 만들지 않으려는 것이다.
 */
export function extractShockwaveKeywords(
  text: string | null | undefined,
  extras?: { sea?: string | null; topic?: string | null },
): string[] {
  const hay = text ?? "";
  const out: string[] = [];
  for (const entry of KEYWORD_VOCABULARY) {
    if (entry.re.test(hay)) out.push(entry.id);
  }
  if (extras?.sea) {
    const hint = SEA_KEYWORD_HINT[extras.sea];
    if (hint) out.push(hint);
  }
  if (extras?.topic === "defense") out.push("defense");
  return Array.from(new Set(out.map(normalizeToken).filter(Boolean)));
}

type Candidate = {
  point: StaticPoint;
  distanceKm: number;
  zoneKm: number;
  inZone: boolean;
  nameMatch: boolean;
  categoryMatch: boolean;
  score: number;
};

/**
 * 사건 좌표 하나에서 가장 관련 있는 초크포인트·물류 거점으로 연결 경로를 계산한다.
 * 좌표가 이상하면 null. 연결할 거점이 없으면 `links: []` 와 솔직한 note 를 돌려준다.
 */
export function buildShockwaveLinks(
  eventPoint: { lat: number; lng: number },
  options: ShockwaveOptions = {},
): ShockwaveLinksResult | null {
  const lat = eventPoint?.lat;
  const lng = eventPoint?.lng;
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return null;
  }

  const keywords = normalizeKeywords(options.keywords);
  const rawMax = options.maxLinks ?? SHOCKWAVE_DEFAULT_MAX_LINKS;
  const maxLinks = Number.isFinite(rawMax) ? Math.max(1, Math.min(4, Math.round(rawMax))) : SHOCKWAVE_DEFAULT_MAX_LINKS;
  const nearKm =
    typeof options.nearKm === "number" && Number.isFinite(options.nearKm) && options.nearKm > 0
      ? options.nearKm
      : SHOCKWAVE_DEFAULT_NEAR_KM;
  const kwCats = keywordCategories(keywords);

  const candidates: Candidate[] = [];
  for (const point of LOGISTICS_RISK_POINTS) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
    const distanceKm = haversineKm({ lat, lng }, { lat: point.lat, lng: point.lng });
    const zoneKm = chokepointZoneRadiusKm(point.id);
    const inZone = distanceKm <= zoneKm;
    const nameMatch = keywords.some((kw) => keywordMatchesPoint(kw, point));
    const pCats = pointCategories(point);
    const categoryMatch = pCats.some((c) => kwCats.has(c));
    // 해역 반경 안 · 이름을 지목한 키워드 · 반경 nearKm 안 중 하나일 때만 연결 후보다
    if (!inZone && !nameMatch && distanceKm > nearKm) continue;
    const proximity = Math.max(0, 1 - distanceKm / Math.max(nearKm, 1)) * 10;
    const score = (nameMatch ? 100 : 0) + (categoryMatch ? 30 : 0) + (inZone ? 20 : 0) + proximity;
    candidates.push({ point, distanceKm, zoneKm, inZone, nameMatch, categoryMatch, score });
  }
  candidates.sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);

  const links: ShockwaveLink[] = candidates.slice(0, maxLinks).map((c) => {
    const point = c.point;
    const cp = chokepointDataFor(point);
    const categories = sortCategories(new Set<ShockwaveAssetCategoryId>([...pointCategories(point), ...kwCats]));
    const status: ShockwaveLinkStatus = c.inZone ? "observed" : "unconfirmed";
    const km = formatKm(c.distanceKm);
    const zone = formatKm(c.zoneKm);

    const reasonKoParts: string[] = [];
    const reasonEnParts: string[] = [];
    if (c.inZone) {
      reasonKoParts.push(`사건 좌표가 해역 반경 ${zone}km 안 (${km}km)`);
      reasonEnParts.push(`Event point inside the ${zone} km zone (${km} km)`);
    }
    if (c.nameMatch) {
      reasonKoParts.push("사건 키워드가 이 거점 이름을 지목");
      reasonEnParts.push("Event keyword names this chokepoint");
    }
    if (c.categoryMatch && !c.inZone && !c.nameMatch) {
      const namesKo = categories.map((id) => SHOCKWAVE_ASSET_CATEGORIES[id].ko).join("·");
      const namesEn = categories.map((id) => SHOCKWAVE_ASSET_CATEGORIES[id].en).join(" · ");
      reasonKoParts.push(`연결 자산군 일치 (${namesKo})`);
      reasonEnParts.push(`Shared asset category (${namesEn})`);
    }
    if (reasonKoParts.length === 0) {
      reasonKoParts.push(`가장 가까운 물류 거점 ${km}km`);
      reasonEnParts.push(`Nearest logistics point ${km} km`);
    }
    if (!c.inZone && (c.nameMatch || c.categoryMatch)) {
      reasonKoParts.push(`좌표 거리 ${km}km — 해역 반경 밖`);
      reasonEnParts.push(`${km} km away — outside the zone radius`);
    }

    const flow = cp?.flow && typeof cp.flow === "object" ? cp.flow : null;
    const referenceKo = flow ? `EIA ${flow.period} — ${flow.share.ko}` : null;
    const referenceEn = flow
      ? `EIA ${flow.period} — ${flow.share.en}`
      : typeof point.meta?.throughput === "string" && point.meta.throughput.trim()
        ? point.meta.throughput.trim()
        : null;

    return {
      targetId: point.id,
      targetKind: point.kind,
      nameKo: point.name,
      nameEn: pointNameEn(point),
      lat: point.lat,
      lng: point.lng,
      distanceKm: Math.round(c.distanceKm * 10) / 10,
      status,
      statusLabelKo: SHOCKWAVE_STATUS_LABEL[status].ko,
      statusLabelEn: SHOCKWAVE_STATUS_LABEL[status].en,
      reasonKo: reasonKoParts.join(" · "),
      reasonEn: reasonEnParts.join(" · "),
      categories: categories.map((id) => SHOCKWAVE_ASSET_CATEGORIES[id]),
      referenceKo,
      referenceEn,
    };
  });

  const noteKo = links.length === 0 ? `반경 ${formatKm(nearKm)}km 안에 연결할 해협·물류 거점이 없고 키워드 일치도 없습니다 — 연결 미확인` : null;
  const noteEn =
    links.length === 0
      ? `No strait or logistics hub within ${formatKm(nearKm)} km and no keyword match — link unconfirmed`
      : null;

  return {
    event: { lat, lng },
    links,
    noteKo,
    noteEn,
    caveatKo: SHOCKWAVE_LINKS_CAVEAT_KO,
    caveatEn: SHOCKWAVE_LINKS_CAVEAT_EN,
  };
}

/* ── 지구본 아크 GeoJSON ───────────────────────────────────── */

export const SHOCKWAVE_LINK_COLORS: Readonly<Record<ShockwaveLinkStatus, string>> = {
  observed: "#FBBF24",
  unconfirmed: "#38BDF8",
};

/** 지구본 MapLibre 아크 소스·레이어 id — 사건이 선택돼 있을 때만 그린다 */
export const SHOCKWAVE_ARC_SOURCE_ID = "shockwave-arcs-source";
export const SHOCKWAVE_ARC_GLOW_LAYER_ID = "shockwave-arcs-glow";
export const SHOCKWAVE_ARC_LAYER_ID = "shockwave-arcs";

export type ShockwaveArcProperties = {
  role: "shockwave-link";
  targetId: string;
  targetNameKo: string;
  targetNameEn: string;
  status: ShockwaveLinkStatus;
  color: string;
  categoryIds: string;
  distanceKm: number;
};

/**
 * 사건 좌표 → 연결 거점의 대권 호를 MapLibre LineString FeatureCollection 으로 만든다.
 * 날짜변경선을 넘는 호는 `splitAntimeridianCoordinates` 로 조각내 경도가 180° 안쪽에서만 이어지게 한다
 * (그러지 않으면 지도 전체를 가로지르는 긴 선이 그려진다).
 */
export function shockwaveArcsGeoJson(
  event: { lat: number; lng: number },
  links: readonly ShockwaveLink[],
  options: { segments?: number; peakAlt?: number } = {},
): FeatureCollection<LineString, ShockwaveArcProperties> {
  const features: Feature<LineString, ShockwaveArcProperties>[] = [];
  if (
    !event ||
    typeof event.lat !== "number" ||
    typeof event.lng !== "number" ||
    !Number.isFinite(event.lat) ||
    !Number.isFinite(event.lng)
  ) {
    return { type: "FeatureCollection", features };
  }
  const rawSegments = options.segments ?? 32;
  const segments = Number.isFinite(rawSegments) ? Math.max(8, Math.min(96, Math.round(rawSegments))) : 32;
  const peakAlt = typeof options.peakAlt === "number" && Number.isFinite(options.peakAlt) ? options.peakAlt : 0.08;

  for (const link of links ?? []) {
    if (!link || !Number.isFinite(link.lat) || !Number.isFinite(link.lng)) continue;
    const arc = greatCircleArc(event.lat, event.lng, link.lat, link.lng, segments, peakAlt);
    const coords: LngLat[] = arc.map((p) => [p.lng, p.lat]);
    const pieces = splitAntimeridianCoordinates(coords);
    for (const piece of pieces) {
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: piece },
        properties: {
          role: "shockwave-link",
          targetId: link.targetId,
          targetNameKo: link.nameKo,
          targetNameEn: link.nameEn,
          status: link.status,
          color: SHOCKWAVE_LINK_COLORS[link.status],
          categoryIds: link.categories.map((c) => c.id).join(","),
          distanceKm: Math.round(link.distanceKm * 10) / 10,
        },
      });
    }
  }
  return { type: "FeatureCollection", features };
}
