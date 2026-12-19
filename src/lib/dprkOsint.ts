/**
 * 대북한 특화 OSINT 교차감시 — 순수 함수만 둔다(React·네트워크 없음).
 *
 * 거점 반경의 위성 열점(FIRMS), 서해·NLL GPS 교란(GPSJam), 한반도 주변 미군 정찰기(ADS-B),
 * NAVAREA XI 탄도미사일 경보, 나진·남포 항만 AIS를 "같은 자리·같은 때에 그런 관측이 있었다"까지
 * 엮는다. 원인도 판정도 아니다. 문구는 항상 "가능성"과 "직접 인과는 미확인"을 함께 적는다.
 */
import { cellToLatLng } from "h3-js";
import type { DprkSite, DprkSignalHint } from "@/data/dprkStrategicSites";
import {
  DPRK_STRATEGIC_SITES,
  DPRK_SITE_KIND_LABEL,
  DPRK_WEST_SEA_JAM_BOX,
  KOREA_RECON_BOX,
  dprkSitesInText,
  inBox,
  inDprkRegion,
} from "@/data/dprkStrategicSites";
import type { MilitaryAircraft } from "@/data/geoTypes";
import type { GpsJamCell } from "@/lib/gpsJam";
import { haversineKm } from "@/lib/vesselIncidentMatch";

export const DPRK_DISCLAIMER = {
  ko: "같은 자리·같은 때의 관측일 뿐, 직접 인과는 미확인입니다.",
  en: "Observations at the same place and time only; a direct causal link is unconfirmed.",
} as const;

/** 북한·대북한 사안을 가리키는 말 */
const DPRK_TEXT_RE =
  /\b(north korea|north korean|dprk|pyongyang|kcna|kim jong[ -]?un|kim yo[ -]?jong|workers'? party of korea|wkp|korean people'?s army|kpa)\b|북한|북조선|조선민주주의인민공화국|평양|김정은|김여정|조선로동당|조선중앙통신/i;

export function isDprkText(text: string): boolean {
  return DPRK_TEXT_RE.test(text);
}

/** 사건 좌표가 북한·서해 NLL 권역인가 */
export function isDprkRegionPoint(lat: number, lng: number): boolean {
  return inDprkRegion(lat, lng);
}

/** 가장 가까운 북한 전략 거점. 반경 밖이면 null */
export function nearestDprkSite(
  lat: number,
  lng: number,
  maxKm = 60,
): { site: DprkSite; km: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: { site: DprkSite; km: number } | null = null;
  for (const site of DPRK_STRATEGIC_SITES) {
    const km = haversineKm(lat, lng, site.lat, site.lng);
    const reach = Math.max(maxKm, site.precisionKm + 20);
    if (km <= reach && (!best || km < best.km)) best = { site, km };
  }
  return best;
}

/** 본문에서 거점을 찾고, 없으면 좌표 기준 가장 가까운 거점을 돌려준다 */
export function dprkSitesForEvent(args: {
  text?: string | null;
  lat?: number | null;
  lng?: number | null;
}): DprkSite[] {
  const text = args.text ?? "";
  const fromText = dprkSitesInText(text);
  if (fromText.length > 0) return fromText;
  if (typeof args.lat === "number" && typeof args.lng === "number") {
    const near = nearestDprkSite(args.lat, args.lng, 40);
    if (near) return [near.site];
  }
  return [];
}

/** 이 사건이 북한 특화 교차감시를 붙일 사건인가 */
export function needsDprkContext(args: {
  text?: string | null;
  lat?: number | null;
  lng?: number | null;
}): boolean {
  const text = args.text ?? "";
  if (dprkSitesInText(text).length > 0) return true;
  if (typeof args.lat === "number" && typeof args.lng === "number") {
    if (isDprkRegionPoint(args.lat, args.lng)) return true;
    if (nearestDprkSite(args.lat, args.lng, 30)) return true;
  }
  return isDprkText(text);
}

/** 미군 정찰기(경계·전자·해상 초계) 기종·콜사인 패턴 */
const RECON_RE =
  /\b(RC-?135[A-Z]?|R135|COBRA\s?BALL|COBRA|RQ-?4[A-C]?|GLOBAL\s?HAWK|U-?2[A-Z]?|P-?8[AF]?|EP-?3[A-Z]?|RC-?12[A-Z]?|EO-?5[A-Z]?|WC-?135[A-Z]?|MQ-?4C|RQ-?170)\b/i;

export type DprkReconPlane = {
  plane: MilitaryAircraft;
  label: string;
  kmFromDprk: number;
};

/** 한반도 주변에서 잡힌 정찰기만 추린다. 스냅샷 시각이지 사건 시각이 아니다 */
export function dprkReconAircraftNear(
  aircraft: readonly MilitaryAircraft[] | null | undefined,
): DprkReconPlane[] {
  if (!aircraft || aircraft.length === 0) return [];
  const out: DprkReconPlane[] = [];
  for (const plane of aircraft) {
    if (!Number.isFinite(plane.lat) || !Number.isFinite(plane.lng)) continue;
    const tag = `${plane.type ?? ""} ${plane.callsign ?? ""}`.trim();
    if (!RECON_RE.test(tag)) continue;
    if (!inBox(KOREA_RECON_BOX, plane.lat, plane.lng)) continue;
    const kmFromDprk = haversineKm(plane.lat, plane.lng, 38.8, 126.8);
    out.push({
      plane,
      label: [plane.callsign?.trim(), plane.type?.trim()].filter(Boolean).join(" ") || plane.hex,
      kmFromDprk,
    });
  }
  return out.sort((a, b) => a.kmFromDprk - b.kmFromDprk);
}

export type WestSeaJamHit = {
  count: number;
  worst: GpsJamCell | null;
  worstLatLng: { lat: number; lng: number } | null;
};

/** 서해5도·NLL 권역의 GPS 교란 셀. 자료가 없으면 null */
export function westSeaGpsJamming(
  cells: readonly GpsJamCell[] | null | undefined,
): WestSeaJamHit | null {
  if (!cells) return null;
  let count = 0;
  let worst: GpsJamCell | null = null;
  let worstLatLng: { lat: number; lng: number } | null = null;
  for (const cell of cells) {
    let latLng: { lat: number; lng: number };
    try {
      const [lat, lng] = cellToLatLng(cell.hex);
      latLng = { lat, lng };
    } catch {
      continue;
    }
    if (!inBox(DPRK_WEST_SEA_JAM_BOX, latLng.lat, latLng.lng)) continue;
    if (cell.ratio < 0.02) continue;
    count += 1;
    if (!worst || cell.ratio > worst.ratio) {
      worst = cell;
      worstLatLng = latLng;
    }
  }
  return { count, worst, worstLatLng };
}

/** NAVAREA XI 경보 본문이 탄도미사일·발사체 관련인가 */
const MISSILE_AREA_RE = /\b(MISSILE|ROCKET|BALLISTIC|ICBM|IRBM|SRBM|SPACE\s*LAUNCH|RE[\s-]?ENTRY|FALLING\s*OBJECT)\b/i;

export function isMissileNavareaText(text: string): boolean {
  return MISSILE_AREA_RE.test(text);
}

export type DprkSignalFact = {
  kind: DprkSignalHint;
  ko: string;
  en: string;
  hit: boolean;
};

/* ── 북한 사이버 자금줄 ─────────────────────────────────────── */

/** 정찰총국 연계로 공개 권고에 지목된 해킹 조직과 별칭 */
export const DPRK_CYBER_GROUPS: readonly { id: string; labelKo: string; labelEn: string; aliases: readonly string[] }[] = [
  {
    id: "lazarus",
    labelKo: "라자루스",
    labelEn: "Lazarus",
    aliases: ["lazarus", "hidden cobra", "apt38", "trader traitor", "traderraitor", "lazarus group", "라자루스", "히든 코브라"],
  },
  {
    id: "andariel",
    labelKo: "안다리엘",
    labelEn: "Andariel",
    aliases: ["andariel", "onyx sleigh", "stonefly", "andariel group", "안다리엘"],
  },
  {
    id: "kimsuky",
    labelKo: "김수키",
    labelEn: "Kimsuky",
    aliases: ["kimsuky", "thallium", "velvet chollima", "black bansi", "emerald sleigh", "김수키"],
  },
];

/** 텍스트에 등장한 북한 연계 해킹 조직 */
export function dprkCyberGroupsInText(text: string): typeof DPRK_CYBER_GROUPS[number][] {
  const blob = text.toLowerCase();
  if (!blob.trim()) return [];
  return DPRK_CYBER_GROUPS.filter((group) => group.aliases.some((alias) => blob.includes(alias)));
}

/** 사이버 권고·자금줄 관련 낱말 */
const CYBER_FUNDING_RE = /crypto|exchange|wallet|bitcoin|stablecoin|heist|theft|ransomware|advisory|권고|경보|가상자산|암호화폐|탈취|해킹/i;

/* ── 한미·주일·괌 전략자산 역추적(ADS-B) ───────────────────── */

export type StrategicBase = {
  id: string;
  labelKo: string;
  labelEn: string;
  lat: number;
  lng: number;
};

/** 미군 정찰기·공중급유기·전략자산이 뜨는 주변 기지 5곳 */
export const STRATEGIC_BASES: readonly StrategicBase[] = [
  { id: "osan", labelKo: "오산", labelEn: "Osan AB", lat: 37.09, lng: 127.03 },
  { id: "gunsan", labelKo: "군산", labelEn: "Gunsan AB", lat: 35.9, lng: 126.62 },
  { id: "pyeongtaek", labelKo: "평택", labelEn: "Pyeongtaek (Camp Humphreys)", lat: 36.96, lng: 127.03 },
  { id: "kadena", labelKo: "가데나(오키나와)", labelEn: "Kadena AB (Okinawa)", lat: 26.35, lng: 127.77 },
  { id: "andersen", labelKo: "앤더슨(괌)", labelEn: "Andersen AFB (Guam)", lat: 13.58, lng: 144.92 },
];

export const STRATEGIC_BASE_RADIUS_KM = 200;

/** 공중급유기·전략자산·정찰기 기종·콜사인 */
const STRATEGIC_AIRCRAFT_RE =
  /\b(KC-?135[A-Z]?|K35R|KC-?46[A-Z]?|RC-?135[A-Z]?|R135|COBRA\s?BALL|COBRA|RQ-?4[A-C]?|GLOBAL\s?HAWK|U-?2[A-Z]?|P-?8[AF]?|EP-?3[A-Z]?|RC-?12[A-Z]?|E-?3[A-Z]?|E-?8C?|B-?52[H]?|B-?1B?|B-?2[A]?|WC-?135[A-Z]?)\b/i;

export type StrategicAssetContact = {
  base: StrategicBase;
  plane: MilitaryAircraft;
  label: string;
  km: number;
  /** 정찰기·공중급유기·전략자산 갈래 */
  kind: "recon" | "tanker" | "strategic";
};

function strategicKindOf(tag: string): "recon" | "tanker" | "strategic" | null {
  if (!STRATEGIC_AIRCRAFT_RE.test(tag)) return null;
  if (/KC-?135|K35R|KC-?46/i.test(tag)) return "tanker";
  if (/B-?52|B-?1B?|B-?2|E-?3|E-?8|WC-?135/i.test(tag)) return "strategic";
  return "recon";
}

/**
 * 오산·군산·평택·가데나·앤더슨 주변에서 잡힌 정찰기·공중급유기·전략자산.
 * 지금 화면의 ADS-B 스냅샷이며 출동 시각이나 임무를 말하지 않는다.
 */
export function dprkStrategicAssetActivity(
  aircraft: readonly MilitaryAircraft[] | null | undefined,
): StrategicAssetContact[] {
  if (!aircraft || aircraft.length === 0) return [];
  const out: StrategicAssetContact[] = [];
  for (const plane of aircraft) {
    if (!Number.isFinite(plane.lat) || !Number.isFinite(plane.lng)) continue;
    const tag = `${plane.type ?? ""} ${plane.callsign ?? ""}`.trim();
    const kind = strategicKindOf(tag);
    if (!kind) continue;
    let best: { base: StrategicBase; km: number } | null = null;
    for (const base of STRATEGIC_BASES) {
      const km = haversineKm(plane.lat, plane.lng, base.lat, base.lng);
      if (km <= STRATEGIC_BASE_RADIUS_KM && (!best || km < best.km)) best = { base, km };
    }
    if (!best) continue;
    out.push({
      base: best.base,
      plane,
      km: best.km,
      kind,
      label: [plane.callsign?.trim(), plane.type?.trim()].filter(Boolean).join(" ") || plane.hex,
    });
  }
  return out;
}

/* ── 북중 교역·장마당 물가·현지지도 패턴 ──────────────────── */

/** 김정은 현지지도 분류 — 군사·미사일 vs 민생·경제 */
const GUIDANCE_MILITARY_RE =
  /미사일|핵|군수|군사|포병|방사포|시험발사|시험|열병|훈련|함정|전투기|무기|국방|군부대|발사|무인기|순항미사일|탄도|missile|nuclear|munitions|artillery|military|troop|weapon|launch|drone/i;
const GUIDANCE_ECONOMY_RE =
  /공장|농장|농업|축산|온실|주택|건설|지방공업|경공업|식료|소비재|백화점|상점|병원|학교|어항|양식|전력|발전소|도로|철도|경제|민생|factory|farm|housing|construction|economy|livelihood|consumer|hospital|school|power|railway/i;

export function classifyFieldGuidance(text: string): "military" | "economy" | "both" | null {
  if (!/현지지도|field guidance/i.test(text)) return null;
  const mil = GUIDANCE_MILITARY_RE.test(text);
  const eco = GUIDANCE_ECONOMY_RE.test(text);
  if (mil && eco) return "both";
  if (mil) return "military";
  if (eco) return "economy";
  return null;
}

/** 북중 국경 교역·물류 낱말 */
const BORDER_LOGISTICS_RE =
  /단둥|신의주|훈춘|원정|두만강|압록강|신압록강대교|dandong|sinuiju|hunchun|wonjong|tum(?:e|a)n|yalu/i;
const LOGISTICS_RE = /통관|국경|물류|교역|화물|수출입|밀수|환적|customs|border|trade|logistics|cargo|smuggl|transship/i;
const MARKET_PRICE_RE = /장마당|물가|쌀값|환율|곡물|식료품|market price|rice price|exchange rate|won|inflation|쌀|옥수수/i;

export function isBorderLogisticsText(text: string): boolean {
  return BORDER_LOGISTICS_RE.test(text) && LOGISTICS_RE.test(text);
}

export function isMarketPriceText(text: string): boolean {
  return MARKET_PRICE_RE.test(text) && /북한|north korea|dprk|장마당|market price/i.test(text);
}

export type DprkPatternSummary = {
  total: number;
  guidanceMilitary: number;
  guidanceEconomy: number;
  guidanceShare: { military: number; economy: number } | null;
  borderLogistics: number;
  marketPrice: number;
};

/** 같은 기간 북한 기사 묶음에서 현지지도(군사 vs 민생)·국경 물류·장마당 물가 비중을 센다 */
export function summarizeDprkPatterns(texts: readonly string[]): DprkPatternSummary {
  let guidanceMilitary = 0;
  let guidanceEconomy = 0;
  let borderLogistics = 0;
  let marketPrice = 0;
  for (const text of texts) {
    const guidance = classifyFieldGuidance(text);
    if (guidance === "military") guidanceMilitary += 1;
    else if (guidance === "economy") guidanceEconomy += 1;
    else if (guidance === "both") {
      guidanceMilitary += 1;
      guidanceEconomy += 1;
    }
    if (isBorderLogisticsText(text)) borderLogistics += 1;
    if (isMarketPriceText(text)) marketPrice += 1;
  }
  const guidanceTotal = guidanceMilitary + guidanceEconomy;
  return {
    total: texts.length,
    guidanceMilitary,
    guidanceEconomy,
    guidanceShare:
      guidanceTotal > 0
        ? {
            military: Math.round((guidanceMilitary / guidanceTotal) * 100) / 100,
            economy: Math.round((guidanceEconomy / guidanceTotal) * 100) / 100,
          }
        : null,
    borderLogistics,
    marketPrice,
  };
}

export type DprkOsintContext = {
  sites: DprkSite[];
  nearestSite: { site: DprkSite; km: number } | null;
  siteHints: DprkSignalHint[];
  westSeaJam: WestSeaJamHit | null;
  recon: DprkReconPlane[];
  strategic: StrategicAssetContact[];
  facts: DprkSignalFact[];
  summaryKo: string;
  summaryEn: string;
};

/**
 * 사건 텍스트·좌표·현재 센서 스냅샷으로 북한 특화 컨텍스트를 만든다.
 * 센서가 잡힌 것만 facts에 hit=true로 남기고, 나머지는 "확인된 신호 없음"으로 적는다.
 */
export function buildDprkOsintContext(args: {
  text?: string | null;
  lat?: number | null;
  lng?: number | null;
  gpsJam?: { date: string | null; cells: readonly GpsJamCell[] } | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  /** FIRMS 열점이 사건 반경에서 잡혔는지 */
  heat?: boolean;
}): DprkOsintContext {
  const text = args.text ?? "";
  const lat = typeof args.lat === "number" ? args.lat : NaN;
  const lng = typeof args.lng === "number" ? args.lng : NaN;
  const sites = dprkSitesForEvent({ text, lat, lng });
  const nearestSite = Number.isFinite(lat) && Number.isFinite(lng) ? nearestDprkSite(lat, lng, 60) : null;
  const siteHints = Array.from(new Set(sites.flatMap((site) => site.signals)));
  const westSeaJam = westSeaGpsJamming(args.gpsJam?.cells);
  const recon = dprkReconAircraftNear(args.aircraft);
  const strategic = dprkStrategicAssetActivity(args.aircraft);
  const activeSites = sites.slice(0, 3);
  const siteLabelKo = activeSites.map((s) => `${s.labelKo}(${DPRK_SITE_KIND_LABEL[s.kind].ko})`).join(" · ");
  const siteLabelEn = activeSites.map((s) => `${s.labelEn} (${DPRK_SITE_KIND_LABEL[s.kind].en})`).join(" · ");

  const facts: DprkSignalFact[] = [];
  if (args.heat) {
    facts.push({
      kind: "heat",
      hit: true,
      ko: "사건 반경에 위성 열점(FIRMS)이 잡혔습니다. 연소·화재일 수 있으나 다른 화재일 수도 있습니다.",
      en: "A satellite heat detection (FIRMS) lies within the event radius. It could be combustion or another fire.",
    });
  }
  if (westSeaJam && westSeaJam.count > 0) {
    const pct = westSeaJam.worst ? Math.round(westSeaJam.worst.ratio * 100) : null;
    facts.push({
      kind: "gpsjam",
      hit: true,
      ko: `서해5도·NLL 권역 GPS 교란 셀 ${westSeaJam.count}개${pct != null ? `(최대 이상 보고 ${pct}%)` : ""}${args.gpsJam?.date ? `, ${args.gpsJam.date} 자료` : ""}. 전파교란 가능성은 있으나 이 사건과의 직접 인과는 미확인입니다.`,
      en: `${westSeaJam.count} GPS jamming cell${westSeaJam.count === 1 ? "" : "s"} in the West Sea NLL area${pct != null ? ` (worst ${pct}% abnormal)` : ""}${args.gpsJam?.date ? `, ${args.gpsJam.date} data` : ""}. Interference is possible; a direct link to this event is unconfirmed.`,
    });
  }
  if (recon.length > 0) {
    const names = recon.slice(0, 3).map((r) => r.label).join(" · ");
    facts.push({
      kind: "recon",
      hit: true,
      ko: `한반도 주변에서 정찰기 ${recon.length}대가 잡혔습니다(${names}). 지금 화면의 위치 스냅샷이며 사건 시각과 같다는 뜻이 아닙니다.`,
      en: `${recon.length} recon aircraft tracked around the Korean Peninsula (${names}). This is the current snapshot, not the event time.`,
    });
  }
  if (siteHints.includes("navarea") && isMissileNavareaText(text)) {
    facts.push({
      kind: "navarea",
      hit: true,
      ko: "NAVAREA XI 탄도미사일·발사체 경보와 같은 권역입니다. 발사·낙하 가능성은 있으나 직접 인과는 미확인입니다.",
      en: "Same NAVAREA XI area as a ballistic missile or launch hazard warning. A launch or splash is possible; a direct link is unconfirmed.",
    });
  }
  if (siteHints.includes("ais") && /\b(ais|vessel|ship|tanker|port|transship|환적|선박|유조선)\b/i.test(text)) {
    facts.push({
      kind: "ais",
      hit: true,
      ko: "나진·남포 등 항만 권역의 선박 AIS 이상 신호와 겹칠 수 있는 사안입니다. 환적 가능성은 있으나 직접 인과는 미확인입니다.",
      en: "This may overlap with anomalous AIS tracks near Rajin, Nampo or other port areas. Transshipment is possible; a direct link is unconfirmed.",
    });
  }
  const cyberGroups = dprkCyberGroupsInText(text);
  if (cyberGroups.length > 0) {
    const namesKo = cyberGroups.map((g) => g.labelKo).join(" · ");
    const namesEn = cyberGroups.map((g) => g.labelEn).join(" · ");
    const funding = CYBER_FUNDING_RE.test(text);
    facts.push({
      kind: "cyber",
      hit: true,
      ko: `북한 연계 해킹 조직(${namesKo}) 관련 보도입니다.${funding ? " 가상자산 탈취·방산 해킹은 핵·미사일 자금줄로 지목돼 온 사안입니다." : ""} 직접 인과는 미확인입니다.`,
      en: `Reporting mentions DPRK-linked hacking group${cyberGroups.length === 1 ? "" : "s"} (${namesEn}).${funding ? " Crypto theft and defense hacking have been identified as funding for nuclear and missile programs." : ""} A direct link is unconfirmed.`,
    });
  }
  if (strategic.length > 0) {
    const bases = Array.from(new Set(strategic.map((row) => row.base)));
    const basesKo = bases.map((b) => b.labelKo).join(" · ");
    const basesEn = bases.map((b) => b.labelEn).join(" · ");
    const tankers = strategic.filter((row) => row.kind === "tanker").length;
    const names = strategic.slice(0, 4).map((row) => `${row.label}(${row.base.labelKo})`).join(" · ");
    facts.push({
      kind: "strategic",
      hit: true,
      ko: `한미·주일·괌 기지 ${basesKo} 주변에서 정찰기·공중급유기·전략자산 ${strategic.length}대가 잡혔습니다(${names}${tankers > 0 ? `, 공중급유기 ${tankers}대` : ""}). 대북 도발 대응 신호일 수 있으나 출동 목적은 확인되지 않았습니다.`,
      en: `${strategic.length} recon, tanker or strategic aircraft tracked near US bases in Korea, Japan and Guam (${basesEn}; ${names}${tankers > 0 ? `; ${tankers} tanker${tankers === 1 ? "" : "s"}` : ""}). This could signal a response to a DPRK provocation, but the mission is not confirmed.`,
    });
  }
  if (isBorderLogisticsText(text)) {
    facts.push({
      kind: "logistics",
      hit: true,
      ko: "북중 국경(단둥-신의주·훈춘-원정) 교역·물류 관련 사안입니다. 상업 이용 약관은 별도 확인이 필요합니다.",
      en: "This concerns DPRK-China border trade and logistics (Dandong-Sinuiju, Hunchun-Wonjong). Commercial licensing terms need separate verification.",
    });
  }
  const guidance = classifyFieldGuidance(text);
  if (guidance) {
    const labelKo = guidance === "military" ? "군사·미사일" : guidance === "economy" ? "민생·경제" : "군사와 민생 혼합";
    const labelEn = guidance === "military" ? "military / missile" : guidance === "economy" ? "livelihood / economy" : "mixed military and livelihood";
    facts.push({
      kind: "guidance",
      hit: true,
      ko: `김정은 현지지도 보도입니다(${labelKo}). 현지지도 키워드 비중을 군사·미사일과 민생·경제로 나눠 추적합니다.`,
      en: `Kim Jong Un field guidance report (${labelEn}). Field guidance keyword share is tracked by military/missile versus livelihood/economy.`,
    });
  }
  if (isMarketPriceText(text)) {
    facts.push({
      kind: "market",
      hit: true,
      ko: "북한 장마당 물가·환율 관련 보도입니다. 공개 보도 기준이며 공식 통계가 아닙니다.",
      en: "Reporting on North Korean market prices or exchange rates. Based on public reporting, not official statistics.",
    });
  }

  const subjectKo = siteLabelKo || (nearestSite ? `${nearestSite.site.labelKo} 인근 ${Math.round(nearestSite.km)}km` : "북한 권역");
  const subjectEn = siteLabelEn || (nearestSite ? `near ${nearestSite.site.labelEn} (${Math.round(nearestSite.km)} km)` : "the DPRK area");
  const hitKo = facts.length > 0 ? facts.map((f) => f.ko).join(" ") : "거점 반경에 확인된 열점·교란·정찰기 신호가 없습니다.";
  const hitEn = facts.length > 0 ? facts.map((f) => f.en).join(" ") : "No heat, jamming or recon aircraft signal was confirmed near the site.";
  const summaryKo = `북한 거점: ${subjectKo}. ${hitKo} ${DPRK_DISCLAIMER.ko}`;
  const summaryEn = `DPRK site: ${subjectEn}. ${hitEn} ${DPRK_DISCLAIMER.en}`;

  return { sites, nearestSite, siteHints, westSeaJam, recon, strategic, facts, summaryKo, summaryEn };
}
