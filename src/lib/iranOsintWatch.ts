/**
 * 대이란 특화 물리·통신·해상·사이버 교차감시 — 사건 교차검증(dossierCrossVerify)과 브리핑에 붙는 맥락.
 *
 * 하는 일
 *  - 사건 좌표·제목이 대이란 OSINT 거점(`iranOsintPlaces`)의 감시 반경에 들면, 그 거점이 속한
 *    축(핵·원유/해상·IRGC 미사일/우주·저항의 축·방공·공습 회랑·그림자 유조선단)의 맥락 문구를 만든다.
 *  - 같은 자리·같은 때에 잡힌 센서(위성 열점·천층 지진·AIS·UKMTO·정찰기/급유기·인터넷 장애)를 확인된 것만 축으로 적는다.
 *  - 하르그·반다르아바스·호르무즈 주변 AIS 유조선·다크플리트·저속 선박과 UKMTO 경보,
 *    나탄즈·포르도·이스파한·파르친 등 핵시설 반경의 얕은 지진, 이란 전역 인터넷·BGP 장애,
 *    걸프·이라크·요르단·홍해 정찰기·공중급유기 집결과 NOTAM·민항기 우회 문구를 교차한다.
 *  - 하르그 → 말레이시아 동부 해상 STS → 중국 산둥 티폿 정유소 경로의 그림자 유조선단과
 *    OFAC 유조선 제재 문구를 함께 본다.
 *  - IRGC·MOIS 사이버 부대(APT33·APT34·CyberAv3ngers)의 인프라 해킹 권고(CISA·FBI),
 *    리알화 폭락·전력난·가스 부족·반정부 시위, 해외 공작(MI5·FBI·유럽) 적발,
 *    샤헤드 드론·미사일 부품 밀수 문구를 축으로 적는다.
 *
 * 지키는 것
 *  - 센서가 말하는 것은 "같은 자리·같은 때에 그런 관측이 있었다"까지다. 원인도 판정도 아니다.
 *    그래서 모든 맥락 문구에 "직접 인과는 미확인"을 붙인다.
 *  - 받지 못한 자료는 0이 아니라 "미확인"으로 남긴다. 확인한 것만 hit로 적는다.
 *  - 좌표·시각이 없으면 거리 계산을 하지 않는다.
 *  - FAA NOTAM 피드는 미국 영공만 담는다. 이란·이라크·시리아·요르단 공역 원문은 미확인이라고 적는다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */

import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { AirspaceAlert } from "@/lib/notam";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import {
  IRAN_NUCLEAR_PLACE_IDS,
  IRAN_OSINT_CONTEXT,
  IRAN_OSINT_GROUP_LABEL,
  IRAN_OSINT_PLACES,
  haversineKm,
  inIranOsintBbox,
  iranOsintPlaceById,
  iranOsintPlacesAt,
  resolveIranOsintPlaceText,
  type IranOsintGroup,
  type IranOsintPlace,
} from "@/data/iranOsintPlaces";

export type IranWatchLang = "ko" | "en";

export const IRAN_WATCH_DISCLAIMER = {
  ko: "직접 인과는 미확인",
  en: "direct causal link unconfirmed",
} as const;

/** 핵시설 반경 — 얕은 지진을 핵·지하폭발 맥락으로 놓는 거리 */
export const IRAN_NUCLEAR_QUAKE_RADIUS_KM = 120;
/** 천층으로 보는 깊이(km) — 이보다 얕으면 지하 폭발·천발 지진 맥락을 함께 본다 */
export const IRAN_SHALLOW_DEPTH_KM = 5;
/** 원유 터미널·호르무즈 주변 AIS 감시 반경 */
export const IRAN_OIL_AIS_RADIUS_KM = 60;
/** 그림자 유조선단 STS·산둥 정유 항만 주변 AIS 반경 */
export const IRAN_SHADOW_AIS_RADIUS_KM = 80;
/** 저속(정박·선회)으로 보는 대지속도(kn) */
export const IRAN_LOITERING_SPEED_KN = 3;
/** UKMTO 경보는 해역 한 칸으로 본다. */
export const IRAN_UKMTO_RADIUS_KM = 200;
export const IRAN_UKMTO_WINDOW_DAYS = 7;
/** 정찰기·급유기 반경 — 걸프·홍해 거점 기준 */
export const IRAN_RECON_AIRCRAFT_RADIUS_KM = 350;
/** NOTAM·공역 통제 문구를 볼 때 쓰는 주변 거점 반경 */
export const IRAN_NOTAM_RADIUS_KM = 300;

const DAY_MS = 86_400_000;

/** 정찰기·급유기 호출부호 패턴 — RC-135·P-8A·MQ-4C·U-2·RQ-4·E-3·EP-3E·KC-135·KC-46 등 */
const RECON_CALLSIGN =
  /\b(RC135\w*|RC-135\w*|R135|P8A?|P-8A?|MQ4C|MQ-4C|RQ4|RQ-4|U2|U-2|E3\w*|E-3\w*|E6\w*|E-6\w*|RC12\w*|RC-12\w*|EP3E?|EP-3E?|B52|B-52|B1B|B-1B|KC135\w*|KC-135\w*|KC46|KC-46|KC10|KC-10|KC130\w*|KC-130\w*|KC30|MRTT|RIVET|COBRA|RONIN|JAKE|MAGMA|VIVI|PELICAN)\b/i;

const RECON_TYPE =
  /^(RC135|RC-135|P8|P-8|MQ4C|MQ-4C|RQ4|RQ-4|U2|U-2|E3|E-3|E6|E-6|RC12|RC-12|EP3|EP-3|B52|B-52|B1B|B-1B|KC135|KC-135|KC46|KC-46|KC10|KC-10|KC130|KC-130|KC30|MRTT|A332|A333|A339|A400)/i;

const TANKER_TYPE = /^(KC135|KC-135|KC46|KC-46|KC10|KC-10|KC130|KC-130|KC30|MRTT|A332|A333|A339)/i;

/** 이란 항공·해상 사건 문맥에서만 보는 공역 통제·민항기 우회 문구 */
const NOTAM_TEXT =
  /(\bnotam\b|airspace\s+(?:closed|closure|restriction|restricted|ban|shut)|flight\s+ban|no[- ]fly|czib|conflict\s+zone|diversion|diverted|reroute[ds]?|민항기|우회|회항|공역\s?(?:폐쇄|통제|금지))/i;

/** 그림자 유조선단·STS·산둥 티폿 경로 문구 */
const SHADOW_FLEET_TEXT =
  /(shadow\s+fleet|dark\s+fleet|ghost\s+fleet|ship[- ]to[- ]ship|\bsts\b|malaysia|malacca|kuantan|terengganu|shandong|teapot|kharg|그림자\s?유조선|환적|말레이시아|말라카|산둥|티폿|하르그)/i;

/** OFAC·유조선 제재 공시 문구 */
const SANCTIONS_TEXT =
  /(ofac|sdn\s+list|sanction(?:s|ed)?|designat(?:e|ed|es|ion)|제재|지정).{0,90}(tanker|vessel|ship|shipping|shadow\s+fleet|dark\s+fleet|crude|oil|irgc|iran|유조선|선박)|(tanker|vessel|shadow\s+fleet|dark\s+fleet|ship[- ]to[- ]ship|\bsts\b|유조선|그림자\s?유조선|환적).{0,90}(sanction|ofac|designat|제재|지정)/i;

/** 샤헤드 드론·미사일 부품 밀수·서방 전자부품 우회 조달 문구 */
const SMUGGLING_TEXT =
  /(shahed|شاهد|shahed[- ]?13[16]|iranian\s+drone|이란\s?드론|무인기).{0,90}(component|parts?|electronics|smuggl|procure|export\s+control|sanction|부품|밀수|조달|제재)|(export\s+control|smuggl|procurement\s+network|dual[- ]use|western\s+electronics|electronic\s+component|전자부품|부품\s?밀수|우회\s?조달).{0,90}(iran|irgc|shahed|drone|missile|이란|드론|미사일)/i;

/** 해외 암살·공작 적발 (MI5·FBI·유럽 수사 공시) 문구 */
const COVERT_TEXT =
  /(mi5|mi6|fbi|europol|met\s+police|scotland\s+yard|\bcps\b|\bbnd\b|dgse|aivd|pst|s[äa]po|britain|british|united\s+kingdom|europe|영국|유럽|미국).{0,140}(iran|iranian|irgc|이란).{0,140}(plot|assassinat|kidnap|hostage|espionage|spy|covert|agent|terror|암살|납치|간첩|공작|테러)|(iran|iranian|irgc|이란).{0,90}(plot|assassinat|kidnap|hostage|espionage|covert\s+operation|agent|terror\s+plot|암살|공작|간첩).{0,140}(mi5|mi6|fbi|europol|arrest|charged|prosecut|convict|sentenc|적발|체포|기소|유죄)/i;

/** IRGC·MOIS 사이버 부대(APT33·APT34·CyberAv3ngers) 인프라 해킹·CISA/FBI 권고 문구 */
const CYBER_TEXT =
  /(apt33|apt34|apt39|cyberav3ngers|irgc[- ]?(?:cyber|cec)|mois|muddywater|oilrig|charming\s+kitten|phosphorus|mint\s+sandstorm|hazel\s+sandstorm|cisa|fbi|ncsc|cyber\s?(?:security\s+)?advisory|보안\s?권고|사이버).{0,140}(iran|iranian|irgc|mois|이란|전력망|전력|에너지|수도|water\s+system|power\s+grid|electric\s+grid|energy\s+infrastructure|plc|scada|\bics\b|\bot\b|hack|compromise|intrusion|침해|해킹)/i;

/** 리알화 폭락 문구 */
const RIAL_TEXT =
  /(iran|tehran|이란|تهران).{0,90}(rial|currency|exchange\s+rate|dollar|inflation|리얼|환율|달러|인플레이션).{0,90}(collapse|slump|plunge|record\s+low|fall|drop|tumble|폭락|급락|최저)|(rial|리얼).{0,50}(collapse|slump|plunge|record\s+low|폭락|급락|최저)/i;

/** 전력난·가스 부족 문구 */
const ENERGY_SHORTAGE_TEXT =
  /(iran|tehran|이란|تهران).{0,90}(power\s+outage|blackout|power\s+shortage|electricity\s+shortage|gas\s+shortage|gas\s+cut|energy\s+crisis|정전|전력난|가스\s?부족|에너지\s?위기)/i;

/** 반정부 시위 문구 — 군사 타격(strike)과 구분한다 */
const PROTEST_TEXT =
  /(iran|tehran|이란|تهران).{0,90}(anti[- ]government|protest(?:s|ers)?|unrest|demonstrat(?:ion|ions|ors)?|general\s+strike|worker[s']?\s+strike|반정부|시위|파업|소요)/i;

/** 방공·요격 문구 */
const AIR_DEFENSE_TEXT = /(air\s+defen[cs]e|intercept(?:ed|ion|s)?|방공|요격)/i;

export type IranWatchAxisId =
  | "firms"
  | "usgs"
  | "ioda"
  | "ais"
  | "ukmto"
  | "adsb"
  | "notam"
  | "cyber"
  | "internal"
  | "covert"
  | "sanctions";

export type IranWatchAxisState = "hit" | "clear" | "unknown";

export type IranWatchAxis = {
  id: IranWatchAxisId;
  state: IranWatchAxisState;
  detail: { ko: string; en: string };
  raw: string | null;
  at: number | null;
};

export type IranWatchContext = {
  place: IranOsintPlace;
  km: number;
  group: IranOsintGroup;
  /** 매칭 근거: "coord" | "text" */
  via: "coord" | "text";
  line: { ko: string; en: string };
};

export type IranWatchBlock = {
  id: "iran";
  label: { ko: string; en: string };
  headline: { ko: string; en: string };
  detail: { ko: string; en: string };
  tone: "alert" | "steady" | "muted" | "plain";
  axes: IranWatchAxis[];
  readout: string;
  contexts: IranWatchContext[];
  group: IranOsintGroup;
};

function kmText(km: number, lang: IranWatchLang): string {
  const r = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return lang === "en" ? `${r} km` : `${r}km`;
}

/** 한 거점의 맥락 한 줄 (언어별) */
export function iranContextLine(
  place: IranOsintPlace,
  km: number,
  lang: IranWatchLang,
  via: "coord" | "text" = "coord",
): string {
  const ctx = IRAN_OSINT_CONTEXT[place.group][lang];
  const dis = IRAN_WATCH_DISCLAIMER[lang];
  if (lang === "en") {
    const where = via === "coord" ? `within ${kmText(km, "en")}` : "named in report";
    return `${place.nameEn} (${where}): ${ctx} (${dis})`;
  }
  const where = via === "coord" ? `${kmText(km, "ko")} 안` : "보고서에 지명";
  return `${place.nameKo}(${where}): ${ctx} (${dis})`;
}

export type IranWatchLookup = {
  lat?: number | null;
  lng?: number | null;
  text?: string | null;
};

/**
 * 사건 좌표·제목으로 걸리는 대이란 거점 맥락. 가까운 것 먼저, 최대 3곳.
 * 정찰기 감시 거점(watch-anchor)은 일반 맥락에서 뺀다.
 */
export function iranWatchContexts(lookup: IranWatchLookup, limit = 3): IranWatchContext[] {
  const out: IranWatchContext[] = [];
  const seen = new Set<string>();
  const lat = lookup.lat;
  const lng = lookup.lng;
  if (typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng)) {
    for (const hit of iranOsintPlacesAt(lat, lng)) {
      if (hit.place.group === "watch-anchor") continue;
      if (seen.has(hit.place.id)) continue;
      seen.add(hit.place.id);
      out.push({
        place: hit.place,
        km: hit.km,
        group: hit.place.group,
        via: "coord",
        line: {
          ko: iranContextLine(hit.place, hit.km, "ko", "coord"),
          en: iranContextLine(hit.place, hit.km, "en", "coord"),
        },
      });
    }
  }
  if (lookup.text) {
    const byText = resolveIranOsintPlaceText(lookup.text);
    if (byText && byText.group !== "watch-anchor" && !seen.has(byText.id)) {
      seen.add(byText.id);
      const km =
        typeof lat === "number" && typeof lng === "number"
          ? haversineKm(lat, lng, byText.lat, byText.lng)
          : NaN;
      out.push({
        place: byText,
        km: Number.isFinite(km) ? km : 0,
        group: byText.group,
        via: "text",
        line: {
          ko: iranContextLine(byText, Number.isFinite(km) ? km : 0, "ko", "text"),
          en: iranContextLine(byText, Number.isFinite(km) ? km : 0, "en", "text"),
        },
      });
    }
  }
  return out.slice(0, limit);
}

/* ── 특화 감시 ──────────────────────────────────────────────── */

export type IranShallowQuakeRow = {
  id: string;
  mag: number | null;
  depthKm: number | null;
  at: number;
  lat: number;
  lng: number;
  place?: string | null;
  url?: string | null;
  type?: string | null;
};

export type IranNuclearQuakeHit = {
  quake: IranShallowQuakeRow;
  place: IranOsintPlace;
  km: number;
  line: { ko: string; en: string };
  raw: string;
};

/**
 * 나탄즈·포르도·이스파한·아라크·부셰르·파르친·테헤란 연구로 반경의 얕은 지진(0~5km).
 * 핵·지하폭발을 의심하는 맥락으로만 쓰고, 지진 자체는 USGS가 보고한 사실 그대로 적는다.
 */
export function iranNuclearShallowQuake(
  quakes: readonly IranShallowQuakeRow[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null; text?: string | null } = {},
): IranNuclearQuakeHit | null {
  const nuclear = IRAN_OSINT_PLACES.filter((p) => IRAN_NUCLEAR_PLACE_IDS.includes(p.id));
  const textBlob = (opts.text ?? "").toLowerCase();
  const textTarget = textBlob
    ? nuclear.find((p) => p.aliases.some((a) => textBlob.includes(a.toLowerCase())))
    : undefined;
  const nearCoord =
    typeof opts.lat === "number" &&
    typeof opts.lng === "number" &&
    Number.isFinite(opts.lat) &&
    Number.isFinite(opts.lng)
      ? nuclear.some((p) => haversineKm(opts.lat!, opts.lng!, p.lat, p.lng) <= IRAN_NUCLEAR_QUAKE_RADIUS_KM)
      : false;
  if (!textTarget && !nearCoord) return null;
  if (!Array.isArray(quakes) || quakes.length === 0) return null;

  let best: IranNuclearQuakeHit | null = null;
  for (const q of quakes) {
    if (!Number.isFinite(q.lat) || !Number.isFinite(q.lng)) continue;
    if (typeof q.depthKm !== "number" || !Number.isFinite(q.depthKm)) continue;
    if (q.depthKm > IRAN_SHALLOW_DEPTH_KM) continue;
    for (const place of nuclear) {
      const km = haversineKm(q.lat, q.lng, place.lat, place.lng);
      if (km > IRAN_NUCLEAR_QUAKE_RADIUS_KM) continue;
      if (!best || km < best.km) {
        const magText = typeof q.mag === "number" ? `M${q.mag}` : "M?";
        best = {
          quake: q,
          place,
          km,
          raw: `${magText} · depth ${q.depthKm}km · ${q.lat.toFixed(2)}, ${q.lng.toFixed(2)}${q.place ? ` · ${q.place}` : ""}`,
          line: {
            ko: `${place.nameKo} ${kmText(km, "ko")} 안에서 USGS ${magText}·깊이 ${q.depthKm}km 지진. 핵·지하폭발 의심 맥락(${IRAN_WATCH_DISCLAIMER.ko})`,
            en: `USGS ${magText}, depth ${q.depthKm} km quake within ${kmText(km, "en")} of ${place.nameEn}. Possible nuclear or underground-explosion context (${IRAN_WATCH_DISCLAIMER.en})`,
          },
        };
      }
    }
  }
  return best;
}

export type IranAisRow = Pick<
  AisVessel,
  "lat" | "lng" | "speedOverGround" | "shipName" | "mmsi" | "shipType" | "shipTypeLabel"
> & {
  disguised?: boolean;
  disguisedKind?: "arsenal-ship" | "dark-fleet" | null;
  sanctionsMatch?: AisVessel["sanctionsMatch"];
};

export type IranAisZoneHit = {
  placeId: string;
  placeNameKo: string;
  placeNameEn: string;
  total: number;
  tankers: number;
  slow: number;
  dark: number;
  sanctioned: number;
  nearestKm: number;
  line: { ko: string; en: string };
  raw: string;
};

function isTankerVessel(v: IranAisRow): boolean {
  if (typeof v.shipType === "number" && Number.isFinite(v.shipType)) {
    if (Math.floor(v.shipType / 10) === 8) return true;
  }
  const label = (v.shipTypeLabel ?? "").toLowerCase();
  return /tanker|crude|product|chemical|lng|lpg/.test(label);
}

function isDarkVessel(v: IranAisRow): boolean {
  if (v.disguised === true) return true;
  if (v.disguisedKind === "dark-fleet" || v.disguisedKind === "arsenal-ship") return true;
  const name = (v.shipName ?? "").trim();
  const mmsi = (v.mmsi ?? "").trim();
  return name.length === 0 || mmsi.length === 0;
}

function vesselInPlace(v: IranAisRow, place: IranOsintPlace): { inside: boolean; km: number } {
  if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) return { inside: false, km: Infinity };
  const km = haversineKm(v.lat, v.lng, place.lat, place.lng);
  if (place.precision === "region") {
    return { inside: inIranOsintBbox(place, v.lat, v.lng), km };
  }
  const radius = place.group === "shadow-fleet" ? IRAN_SHADOW_AIS_RADIUS_KM : Math.max(place.watchKm, IRAN_OIL_AIS_RADIUS_KM);
  return { inside: km <= radius, km };
}

function aisZoneHit(
  place: IranOsintPlace,
  ais: readonly IranAisRow[],
  contextKo: string,
  contextEn: string,
): IranAisZoneHit | null {
  let total = 0;
  let tankers = 0;
  let slow = 0;
  let dark = 0;
  let sanctioned = 0;
  let nearest = Infinity;
  for (const v of ais) {
    const pos = vesselInPlace(v, place);
    if (!pos.inside) continue;
    total += 1;
    nearest = Math.min(nearest, pos.km);
    if (isTankerVessel(v)) tankers += 1;
    if (isDarkVessel(v)) dark += 1;
    if (v.sanctionsMatch) sanctioned += 1;
    if (typeof v.speedOverGround === "number" && v.speedOverGround <= IRAN_LOITERING_SPEED_KN) slow += 1;
  }
  if (total === 0) return null;
  return {
    placeId: place.id,
    placeNameKo: place.nameKo,
    placeNameEn: place.nameEn,
    total,
    tankers,
    slow,
    dark,
    sanctioned,
    nearestKm: nearest,
    raw: `AIS ${total} · tanker ${tankers} · dark ${dark} · slow ${slow} · sanctioned ${sanctioned} · nearest ${kmText(nearest, "ko")}`,
    line: {
      ko: `${place.nameKo} 반경 AIS ${total}척(유조선 ${tankers}, 다크 ${dark}, 저속 ${slow}, 제재 일치 ${sanctioned}, 가장 가까운 ${kmText(nearest, "ko")}). ${contextKo}(${IRAN_WATCH_DISCLAIMER.ko})`,
      en: `${total} AIS vessel${total === 1 ? "" : "s"} near ${place.nameEn} (${tankers} tanker${tankers === 1 ? "" : "s"}, ${dark} dark, ${slow} slow, ${sanctioned} sanctioned, nearest ${kmText(nearest, "en")}). ${contextEn} (${IRAN_WATCH_DISCLAIMER.en})`,
    },
  };
}

const IRAN_OIL_AIS_TARGETS = ["ir-kharg", "ir-bandar-abbas", "ir-jask", "ir-lavan", "ir-kish", "ir-hormuz"] as const;

/** 하르그섬·반다르아바스·자스크·호르무즈 주변 AIS — 유조선·다크플리트·저속 선박을 센다 */
export function iranOilAisWatch(
  ais: readonly IranAisRow[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null; text?: string | null } = {},
): IranAisZoneHit[] {
  if (!Array.isArray(ais) || ais.length === 0) return [];
  const textBlob = (opts.text ?? "").toLowerCase();
  const hits: IranAisZoneHit[] = [];
  for (const id of IRAN_OIL_AIS_TARGETS) {
    const place = iranOsintPlaceById(id);
    if (!place) continue;
    const textHit = place.aliases.some((a) => textBlob.includes(a.toLowerCase()));
    const nearCoord =
      typeof opts.lat === "number" &&
      typeof opts.lng === "number" &&
      Number.isFinite(opts.lat) &&
      Number.isFinite(opts.lng) &&
      haversineKm(opts.lat, opts.lng, place.lat, place.lng) <= Math.max(place.watchKm, IRAN_OIL_AIS_RADIUS_KM);
    if (!textHit && !nearCoord) continue;
    const hit = aisZoneHit(
      place,
      ais,
      "원유 수출·호르무즈 해상 충돌·봉쇄 가능성",
      "possible crude-export disruption, Hormuz clash or closure",
    );
    if (hit) hits.push(hit);
  }
  return hits;
}

const IRAN_SHADOW_TARGETS = ["ir-kharg", "ir-my-sts-east", "ir-cn-dongying", "ir-cn-yantai", "ir-cn-qingdao", "ir-cn-rizhao"] as const;

/** 하르그 → 말레이시아 동부 STS → 중국 산둥 티폿 정유소 경로의 그림자 유조선단 AIS */
export function iranShadowFleetWatch(
  ais: readonly IranAisRow[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null; text?: string | null } = {},
): IranAisZoneHit[] {
  if (!Array.isArray(ais) || ais.length === 0) return [];
  const textBlob = opts.text ?? "";
  const textHit = SHADOW_FLEET_TEXT.test(textBlob);
  if (!textHit) return [];
  const hits: IranAisZoneHit[] = [];
  for (const id of IRAN_SHADOW_TARGETS) {
    const place = iranOsintPlaceById(id);
    if (!place) continue;
    const hit = aisZoneHit(
      place,
      ais,
      "그림자 유조선단 STS 환적·제재 회피·산둥 티폿行 원유 흐름 변화 가능성",
      "possible shadow-fleet STS transfer, sanctions evasion or crude flow toward Shandong teapot refineries",
    );
    if (hit) hits.push(hit);
  }
  return hits;
}

export type IranUkmtoHit = {
  count: number;
  nearest: UkmtoIncidentPoint;
  km: number;
  anchor: IranOsintPlace;
  types: string[];
  at: number | null;
  line: { ko: string; en: string };
  raw: string;
};

/** 호르무즈·하르그·반다르아바스·자스크·홍해 주변 UKMTO 경보 */
export function iranUkmtoWatch(
  ukmto: readonly UkmtoIncidentPoint[] | null | undefined,
  opts: { at?: number | null; lat?: number | null; lng?: number | null; text?: string | null } = {},
): IranUkmtoHit | null {
  if (!Array.isArray(ukmto) || ukmto.length === 0) return null;
  const anchors = IRAN_OSINT_PLACES.filter(
    (p) => p.id === "ir-hormuz" || p.id === "ir-bandar-abbas" || p.id === "ir-kharg" || p.id === "ir-jask" || p.id === "ir-redsea",
  );
  const rows: Array<{ row: UkmtoIncidentPoint; anchor: IranOsintPlace; km: number; at: number }> = [];
  for (const row of ukmto) {
    if (!Number.isFinite(row.lat) || !Number.isFinite(row.lng)) continue;
    let bestAnchor: IranOsintPlace | null = null;
    let bestKm = Infinity;
    for (const anchor of anchors) {
      const inside = anchor.precision === "region" && inIranOsintBbox(anchor, row.lat, row.lng);
      const km = inside ? 0 : haversineKm(row.lat, row.lng, anchor.lat, anchor.lng);
      const limit = anchor.precision === "region" ? (inside ? Infinity : 0) : IRAN_UKMTO_RADIUS_KM;
      if (km <= limit && km < bestKm) {
        bestKm = km;
        bestAnchor = anchor;
      }
    }
    if (!bestAnchor) continue;
    const at = row.utcDateOfIncident ? Date.parse(row.utcDateOfIncident) : NaN;
    if (typeof opts.at === "number" && Number.isFinite(opts.at)) {
      if (!Number.isFinite(at)) continue;
      if (Math.abs(at - opts.at) > IRAN_UKMTO_WINDOW_DAYS * DAY_MS) continue;
    }
    rows.push({ row, anchor: bestAnchor, km: bestKm, at });
  }
  if (rows.length === 0) return null;
  rows.sort((a, b) => a.km - b.km);
  const first = rows[0]!;
  const types = Array.from(new Set(rows.map((r) => r.row.incidentTypeName).filter(Boolean))).slice(0, 4);
  return {
    count: rows.length,
    nearest: first.row,
    km: first.km,
    anchor: first.anchor,
    types,
    at: Number.isFinite(first.at) ? first.at : null,
    raw: [
      first.row.incidentNumber != null ? `#${first.row.incidentNumber}` : "",
      first.row.incidentTypeName,
      first.row.vesselName ?? "",
      first.row.utcDateOfIncident ?? "",
      `${first.row.lat.toFixed(3)}, ${first.row.lng.toFixed(3)}`,
      kmText(first.km, "ko"),
    ]
      .filter(Boolean)
      .join(" · "),
    line: {
      ko: `${first.anchor.nameKo} 반경 ${IRAN_UKMTO_RADIUS_KM}km 안 UKMTO 경보 ${rows.length}건(유형: ${types.join(", ") || "미상"}, 가장 가까운 ${kmText(first.km, "ko")}). 해상 위험·확전 가능성(${IRAN_WATCH_DISCLAIMER.ko})`,
      en: `${rows.length} UKMTO warning${rows.length === 1 ? "" : "s"} within ${IRAN_UKMTO_RADIUS_KM} km of ${first.anchor.nameEn} (types: ${types.join(", ") || "unknown"}, nearest ${kmText(first.km, "en")}). Maritime risk or escalation context (${IRAN_WATCH_DISCLAIMER.en})`,
    },
  };
}

export type IranReconAircraftHit = {
  place: IranOsintPlace;
  count: number;
  recon: number;
  tankers: number;
  callsigns: string[];
  nearestKm: number;
  line: { ko: string; en: string };
  raw: string;
};

export type IranAircraftRow = Pick<MilitaryAircraft, "lat" | "lng" | "callsign"> & {
  type?: string | null;
  role?: MilitaryAircraft["role"];
};

function isIranReconOrTanker(a: IranAircraftRow): boolean {
  if (a.callsign && RECON_CALLSIGN.test(a.callsign.trim())) return true;
  if (a.type && RECON_TYPE.test(a.type.trim())) return true;
  return a.role === "recon" || a.role === "tanker";
}

function isIranTankerAircraft(a: IranAircraftRow): boolean {
  if (a.role === "tanker") return true;
  if (a.callsign && /\b(KC135\w*|KC-135\w*|KC46|KC-46|KC10|KC-10|KC130\w*|KC-130\w*|KC30|MRTT)\b/i.test(a.callsign)) return true;
  if (a.type && TANKER_TYPE.test(a.type.trim())) return true;
  return false;
}

/** 걸프(알우데이드·알다프라·이사)·홍해 거점 반경의 정찰기·공중급유기 집결 */
export function iranReconAircraftWatch(
  aircraft: readonly IranAircraftRow[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null; text?: string | null } = {},
  radiusKm = IRAN_RECON_AIRCRAFT_RADIUS_KM,
): IranReconAircraftHit[] {
  if (!Array.isArray(aircraft) || aircraft.length === 0) return [];
  const anchors = IRAN_OSINT_PLACES.filter((p) => p.group === "watch-anchor");
  const textBlob = (opts.text ?? "").toLowerCase();
  const textWanted = /(persian\s+gulf|arabian\s+gulf|gulf|iraq|jordan|red\s+sea|hormuz|al\s+udeid|dhafra|isr|recon|tanker|refuel|페르시아만|걸프|이라크|요르단|홍해|호르무즈|정찰기|급유기)/i.test(textBlob);
  const out: IranReconAircraftHit[] = [];
  for (const place of anchors) {
    const nearEvent =
      typeof opts.lat === "number" &&
      typeof opts.lng === "number" &&
      Number.isFinite(opts.lat) &&
      Number.isFinite(opts.lng) &&
      (place.precision === "region"
        ? inIranOsintBbox(place, opts.lat, opts.lng)
        : haversineKm(opts.lat, opts.lng, place.lat, place.lng) <= radiusKm);
    if (!nearEvent && !textWanted) continue;
    let count = 0;
    let recon = 0;
    let tankers = 0;
    let nearest = Infinity;
    const names: string[] = [];
    for (const a of aircraft) {
      if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) continue;
      if (!isIranReconOrTanker(a)) continue;
      const km = haversineKm(a.lat, a.lng, place.lat, place.lng);
      const inside = place.precision === "region" ? inIranOsintBbox(place, a.lat, a.lng) : km <= radiusKm;
      if (!inside) continue;
      count += 1;
      if (isIranTankerAircraft(a)) tankers += 1;
      else recon += 1;
      nearest = Math.min(nearest, km);
      const cs = (a.callsign ?? "").trim();
      if (cs && names.length < 4 && !names.includes(cs)) names.push(cs);
    }
    if (count === 0) continue;
    out.push({
      place,
      count,
      recon,
      tankers,
      callsigns: names,
      nearestKm: nearest,
      raw: `aircraft ${count} (recon ${recon}, tanker ${tankers}) · ${names.join(", ") || "callsign unknown"} · nearest ${kmText(nearest, "ko")}`,
      line: {
        ko: `${place.nameKo} 반경 ${radiusKm}km 안 정찰·급유기 ${count}대(정찰 ${recon}, 급유 ${tankers}; ${names.join(", ") || "호출부호 미상"}, 가장 가까운 ${kmText(nearest, "ko")}). 집결·전력 투사 가능성(${IRAN_WATCH_DISCLAIMER.ko})`,
        en: `${count} ISR/tanker aircraft within ${radiusKm} km of ${place.nameEn} (${recon} recon, ${tankers} tanker; ${names.join(", ") || "callsign unknown"}, nearest ${kmText(nearest, "en")}). Concentration or power-projection context (${IRAN_WATCH_DISCLAIMER.en})`,
      },
    });
  }
  return out.sort((a, b) => a.nearestKm - b.nearestKm).slice(0, 4);
}

export type IranNotamSignal = {
  line: { ko: string; en: string };
  raw: string | null;
  at: number | null;
};

/** 보고서 문구의 NOTAM·공역 통제·민항기 우회, 또는 주변 공역 경보 */
export function iranNotamSignal(
  text: string,
  alerts: readonly AirspaceAlert[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null } = {},
): IranNotamSignal | null {
  const match = NOTAM_TEXT.exec(text);
  const nearby: AirspaceAlert[] = [];
  if (Array.isArray(alerts) && alerts.length > 0) {
    const anchors = IRAN_OSINT_PLACES.filter(
      (p) => p.group === "air-defense" || p.group === "strike-corridor" || p.id === "ir-tehran-research-reactor",
    );
    for (const alert of alerts) {
      const aLat = alert.area.lat;
      const aLng = alert.area.lng;
      if (typeof aLat !== "number" || typeof aLng !== "number") continue;
      const nearAlert = anchors.some((p) => haversineKm(aLat, aLng, p.lat, p.lng) <= IRAN_NOTAM_RADIUS_KM);
      const nearEvent =
        typeof opts.lat === "number" &&
        typeof opts.lng === "number" &&
        Number.isFinite(opts.lat) &&
        Number.isFinite(opts.lng) &&
        haversineKm(aLat, aLng, opts.lat, opts.lng) <= IRAN_NOTAM_RADIUS_KM;
      if (nearAlert || nearEvent) nearby.push(alert);
    }
  }
  if (!match && nearby.length === 0) return null;
  const first = nearby[0];
  const phrase = match ? match[0] : null;
  return {
    line: {
      ko: `${phrase ? `보고서에 공역 통제·민항기 우회 문구("${phrase}")가 있습니다. ` : ""}${nearby.length > 0 ? `주변 공역 경보 ${nearby.length}건(${first!.categoryLabel}). ` : ""}FAA NOTAM 피드는 미국 영공만 담아 이란·이라크·시리아·요르단 공역 원문은 미확인입니다. 공습 회랑·민항기 우회 가능성(${IRAN_WATCH_DISCLAIMER.ko})`,
      en: `${phrase ? `Report mentions airspace restriction or flight diversion ("${phrase}"). ` : ""}${nearby.length > 0 ? `${nearby.length} nearby airspace alert${nearby.length === 1 ? "" : "s"} (${first!.categoryLabel}). ` : ""}The FAA NOTAM feed covers US airspace only, so Iran, Iraq, Syria and Jordan NOTAM text is unconfirmed. Possible strike corridor or civilian diversion (${IRAN_WATCH_DISCLAIMER.en})`,
    },
    raw: [phrase, first ? `${first.categoryLabel} · ${first.title.slice(0, 140)}` : ""].filter(Boolean).join(" | ") || null,
    at: first?.updatedAt ? Date.parse(first.updatedAt) : null,
  };
}

export type IranOutageRow = {
  id: string;
  countryCode: string;
  countryLabel?: string;
  severity: "critical" | "warning";
  startTime: string;
  lastSeenTime: string;
  sources: string[];
  condition?: string | null;
  url?: string | null;
};

export type IranInternetDropHit = {
  count: number;
  critical: number;
  sources: string[];
  latest: string | null;
  url: string | null;
  line: { ko: string; en: string };
  raw: string;
};

/** 이란 전역 인터넷·BGP 장애 신호 (IODA — bgp 등 데이터소스 포함) */
export function iranInternetDrop(
  outages: readonly IranOutageRow[] | null | undefined,
): IranInternetDropHit | null {
  if (!Array.isArray(outages) || outages.length === 0) return null;
  const rows = outages.filter((row) => (row.countryCode ?? "").toUpperCase() === "IR");
  if (rows.length === 0) return null;
  const critical = rows.filter((row) => row.severity === "critical").length;
  const sources = Array.from(new Set(rows.flatMap((row) => row.sources ?? []))).filter(Boolean);
  const latest = rows.map((row) => row.lastSeenTime).filter(Boolean).sort().at(-1) ?? null;
  const first = rows[0]!;
  const hasBgp = sources.some((s) => /bgp/i.test(s));
  return {
    count: rows.length,
    critical,
    sources,
    latest,
    url: first.url ?? null,
    raw: `IODA IR · signals ${rows.length} · critical ${critical} · sources ${sources.join(", ") || "unknown"} · last ${latest ?? "unknown"}`,
    line: {
      ko: `이란 전역 인터넷·${hasBgp ? "BGP " : ""}장애 신호 ${rows.length}건(치명 ${critical}, 감지: ${sources.join(", ") || "미상"}, 마지막 ${latest ?? "미상"}). 통신·전력 차단 가능성(${IRAN_WATCH_DISCLAIMER.ko})`,
      en: `${rows.length} Iran countrywide internet/${hasBgp ? "BGP " : ""}outage signal${rows.length === 1 ? "" : "s"} (critical ${critical}, sources: ${sources.join(", ") || "unknown"}, last ${latest ?? "unknown"}). Possible network or power disruption (${IRAN_WATCH_DISCLAIMER.en})`,
    },
  };
}

/* ── 문구 신호 ──────────────────────────────────────────────── */

export function isIranCyberText(text: string): boolean {
  return CYBER_TEXT.test(text);
}

export function isIranRialText(text: string): boolean {
  return RIAL_TEXT.test(text);
}

export function isIranEnergyShortageText(text: string): boolean {
  return ENERGY_SHORTAGE_TEXT.test(text);
}

export function isIranProtestText(text: string): boolean {
  return PROTEST_TEXT.test(text);
}

/** 리알화 폭락·전력난·가스 부족·반정부 시위 중 하나라도 걸리는지 */
export function isIranInternalText(text: string): boolean {
  return RIAL_TEXT.test(text) || ENERGY_SHORTAGE_TEXT.test(text) || PROTEST_TEXT.test(text);
}

export function isIranCovertText(text: string): boolean {
  return COVERT_TEXT.test(text);
}

export function isIranSmugglingText(text: string): boolean {
  return SMUGGLING_TEXT.test(text);
}

export function isIranSanctionsText(text: string): boolean {
  return SANCTIONS_TEXT.test(text);
}

export function isIranNotamText(text: string): boolean {
  return NOTAM_TEXT.test(text);
}

export function isIranAirDefenseText(text: string): boolean {
  return AIR_DEFENSE_TEXT.test(text);
}

/* ── 블록 만들기 ─────────────────────────────────────────────── */

export type IranWatchSignals = {
  /** 위성 열점 요약 (dossierSignals의 heat) */
  heat?: { count: number; nearestKm: number; radiusKm: number; maxFrp?: number | null } | null;
  loadedFires?: boolean;
};

export type BuildIranWatchArgs = {
  lat?: number | null;
  lng?: number | null;
  at?: number | null;
  text?: string | null;
  signals?: IranWatchSignals | null;
  outages?: readonly IranOutageRow[] | null;
  ais?: readonly IranAisRow[] | null;
  aircraft?: readonly IranAircraftRow[] | null;
  quakes?: readonly IranShallowQuakeRow[] | null;
  ukmto?: readonly UkmtoIncidentPoint[] | null;
  notam?: readonly AirspaceAlert[] | null;
  lang: IranWatchLang;
};

export function buildIranWatch(args: BuildIranWatchArgs): IranWatchBlock | null {
  const text = args.text ?? "";
  const lang = args.lang;
  const dis = IRAN_WATCH_DISCLAIMER[lang];
  const contexts = iranWatchContexts({ lat: args.lat, lng: args.lng, text }, 3);
  const axes: IranWatchAxis[] = [];
  const extraLines: { ko: string; en: string }[] = [];

  // 1) 핵시설 반경 얕은 지진
  const quake = iranNuclearShallowQuake(args.quakes, { lat: args.lat, lng: args.lng, text });
  if (quake) {
    axes.push({
      id: "usgs",
      state: "hit",
      detail: quake.line,
      raw: quake.raw,
      at: quake.quake.at ?? null,
    });
  }

  // 2) 원유·해상 AIS / 그림자 유조선단 AIS
  const oilAis = iranOilAisWatch(args.ais, { lat: args.lat, lng: args.lng, text });
  const shadowAis = iranShadowFleetWatch(args.ais, { lat: args.lat, lng: args.lng, text });
  if (oilAis.length > 0) {
    const first = oilAis[0]!;
    axes.push({
      id: "ais",
      state: "hit",
      detail: first.line,
      raw: oilAis.map((h) => `${h.placeNameKo}: ${h.raw}`).join(" | "),
      at: null,
    });
    for (const h of oilAis.slice(1, 3)) extraLines.push(h.line);
  }
  if (shadowAis.length > 0) {
    const first = shadowAis[0]!;
    const line = {
      ko: `그림자 유조선단 경로(하르그 → 말레이시아 동부 STS → 중국 산둥 티폿): ${first.line.ko}`,
      en: `Shadow-fleet route (Kharg → east Malaysia STS → Shandong teapot): ${first.line.en}`,
    };
    extraLines.push(line);
    if (oilAis.length === 0) {
      axes.push({
        id: "ais",
        state: "hit",
        detail: line,
        raw: shadowAis.map((h) => `${h.placeNameKo}: ${h.raw}`).join(" | "),
        at: null,
      });
    }
  }

  // 3) UKMTO 경보
  const ukmtoHit = iranUkmtoWatch(args.ukmto, { at: args.at, lat: args.lat, lng: args.lng, text });
  if (ukmtoHit) {
    axes.push({
      id: "ukmto",
      state: "hit",
      detail: ukmtoHit.line,
      raw: ukmtoHit.raw,
      at: ukmtoHit.at,
    });
  }

  // 4) 정찰기·공중급유기 집결
  const recon = iranReconAircraftWatch(args.aircraft, { lat: args.lat, lng: args.lng, text });
  if (recon.length > 0) {
    const first = recon[0]!;
    axes.push({
      id: "adsb",
      state: "hit",
      detail: first.line,
      raw: recon.map((r) => `${r.place.nameKo}: ${r.raw}`).join(" | "),
      at: null,
    });
  }

  // 5) 위성 열점
  const heat = args.signals?.heat;
  if (heat && heat.count > 0) {
    const ko = `반경 ${heat.radiusKm}km 안 위성 열점 ${heat.count}건(가장 가까운 ${kmText(heat.nearestKm, "ko")}). 연소·폭발 열원 가능성(${dis})`;
    const en = `${heat.count} heat detection${heat.count === 1 ? "" : "s"} within ${heat.radiusKm} km (nearest ${kmText(heat.nearestKm, "en")}). Possible burn or explosion heat source (${dis})`;
    axes.push({
      id: "firms",
      state: "hit",
      detail: { ko, en },
      raw: heat.maxFrp != null ? `max FRP ${Math.round(heat.maxFrp)}MW` : null,
      at: null,
    });
  }

  // 6) 이란 전역 인터넷·BGP 장애
  const outage = iranInternetDrop(args.outages);
  if (outage) {
    axes.push({
      id: "ioda",
      state: "hit",
      detail: outage.line,
      raw: outage.raw,
      at: outage.latest ? Date.parse(outage.latest) : null,
    });
  }

  // 7) NOTAM·공역 통제·민항기 우회
  const notamHit = iranNotamSignal(text, args.notam, { lat: args.lat, lng: args.lng });
  if (notamHit) {
    axes.push({
      id: "notam",
      state: "hit",
      detail: notamHit.line,
      raw: notamHit.raw,
      at: notamHit.at,
    });
  }

  // 8) 사이버전·인프라 해킹 (APT33·APT34·CyberAv3ngers / CISA·FBI)
  const cyberHit = isIranCyberText(text);
  if (cyberHit) {
    axes.push({
      id: "cyber",
      state: "hit",
      detail: {
        ko: `보고서에 이란 사이버 부대(APT33·APT34·CyberAv3ngers·IRGC/MOIS) 또는 CISA·FBI 인프라 해킹 권고 문구가 있습니다. 수도·전력·에너지 시설 침해 가능성(${dis})`,
        en: `Report mentions Iranian cyber units (APT33, APT34, CyberAv3ngers, IRGC/MOIS) or a CISA/FBI infrastructure-hacking advisory. Possible compromise of water, power or energy systems (${dis})`,
      },
      raw: text.match(CYBER_TEXT)?.[0]?.slice(0, 160) ?? null,
      at: null,
    });
  }

  // 9) 내부 균열 — 리알화 폭락·전력난·가스 부족·반정부 시위
  const rialHit = isIranRialText(text);
  const energyHit = isIranEnergyShortageText(text);
  const protestHit = isIranProtestText(text);
  if (rialHit || energyHit || protestHit) {
    const partsKo: string[] = [];
    const partsEn: string[] = [];
    if (rialHit) {
      partsKo.push("리알화 폭락·환율 급등 보도");
      partsEn.push("rial collapse or exchange-rate spike");
    }
    if (energyHit) {
      partsKo.push("전력난·가스 부족 보도");
      partsEn.push("power outage or gas shortage");
    }
    if (protestHit) {
      partsKo.push("반정부 시위 확산 보도");
      partsEn.push("spread of anti-government protests");
    }
    axes.push({
      id: "internal",
      state: "hit",
      detail: {
        ko: `이란 내부 균열 신호: ${partsKo.join(" · ")}. 정권 안정·에너지 공급 리스크 가능성(${dis})`,
        en: `Iran internal strain signals: ${partsEn.join(" · ")}. Possible regime-stability or energy-supply risk (${dis})`,
      },
      raw: [RialMatch(text), EnergyMatch(text), ProtestMatch(text)].filter(Boolean).join(" | ") || null,
      at: null,
    });
  }

  // 10) 해외 공작·암살 적발, 드론·미사일 부품 밀수, OFAC 유조선 제재
  const covertHit = isIranCovertText(text);
  const smugglingHit = isIranSmugglingText(text);
  const sanctionsHit = isIranSanctionsText(text);
  if (covertHit) {
    axes.push({
      id: "covert",
      state: "hit",
      detail: {
        ko: `MI5·FBI·유럽 수사 공시와 이란 해외 공작(암살·납치·간첩) 문구가 함께 잡힙니다. 해외 적발·확전 리스크 가능성(${dis})`,
        en: `MI5, FBI or European investigation wording together with an Iranian overseas plot (assassination, kidnapping, espionage). Possible overseas disruption or escalation risk (${dis})`,
      },
      raw: text.match(COVERT_TEXT)?.[0]?.slice(0, 160) ?? null,
      at: null,
    });
  }
  if (smugglingHit || sanctionsHit) {
    const bitsKo: string[] = [];
    const bitsEn: string[] = [];
    if (smugglingHit) {
      bitsKo.push("샤헤드 드론·미사일 서방 전자부품 우회 조달·밀수 문구");
      bitsEn.push("Shahed drone or missile Western electronics procurement and smuggling wording");
    }
    if (sanctionsHit) {
      bitsKo.push("OFAC 유조선·그림자 유조선단 제재 공시 문구");
      bitsEn.push("OFAC tanker or shadow-fleet sanctions designation wording");
    }
    axes.push({
      id: "sanctions",
      state: "hit",
      detail: {
        ko: `${bitsKo.join(" · ")}. 제재·공급망 차단·선박 운항 리스크 가능성(${dis})`,
        en: `${bitsEn.join(" · ")}. Possible sanctions, supply-chain disruption or shipping risk (${dis})`,
      },
      raw: [text.match(SMUGGLING_TEXT)?.[0], text.match(SANCTIONS_TEXT)?.[0]].filter(Boolean).join(" | ")?.slice(0, 180) || null,
      at: null,
    });
  }

  // 11) 방공·요격 문구 (거점 맥락 보강)
  if (isIranAirDefenseText(text) && contexts.length === 0) {
    extraLines.push({
      ko: `보고서에 방공·요격 문구가 있습니다. 테헤란·이스파한·부셰르 방공 거점과 걸프 정찰기 동향을 함께 볼 수 있습니다(${dis})`,
      en: `Report mentions air defense or interception. Check against the Tehran, Isfahan and Bushehr air-defense districts and Gulf ISR activity (${dis})`,
    });
  }

  if (contexts.length === 0 && axes.length === 0 && extraLines.length === 0) return null;

  const primary = contexts[0];
  const fallbackGroup: IranOsintGroup = quake
    ? "nuclear"
    : shadowAis.length > 0
      ? "shadow-fleet"
      : oilAis.length > 0 || ukmtoHit
        ? "oil-maritime"
        : recon.length > 0
          ? "watch-anchor"
          : cyberHit
            ? "cyber"
            : rialHit || energyHit || protestHit
              ? "internal"
              : covertHit || smugglingHit
                ? "covert"
                : sanctionsHit
                  ? "shadow-fleet"
                  : notamHit
                    ? "strike-corridor"
                    : "nuclear";
  const primaryGroup: IranOsintGroup = primary?.group ?? fallbackGroup;

  const headline =
    contexts.length > 0
      ? lang === "en"
        ? `Iran context · ${contexts.map((c) => c.place.nameEn).join(" / ")}`
        : `이란 맥락 · ${contexts.map((c) => c.place.nameKo).join(" / ")}`
      : lang === "en"
        ? `Iran context · ${IRAN_OSINT_GROUP_LABEL[primaryGroup].en}`
        : `이란 맥락 · ${IRAN_OSINT_GROUP_LABEL[primaryGroup].ko}`;

  const pieces: string[] = [];
  for (const c of contexts) pieces.push(lang === "en" ? c.line.en : c.line.ko);
  for (const l of extraLines) pieces.push(lang === "en" ? l.en : l.ko);
  const detail =
    pieces.join(" · ") ||
    (lang === "en" ? `Iran context: ${dis}` : `이란 맥락: ${dis}`);

  const tone: IranWatchBlock["tone"] = axes.length > 0 ? "steady" : "plain";
  const readout = [
    primary ? (lang === "en" ? primary.place.nameEn : primary.place.nameKo) : "",
    ...axes.map((a) => `${a.id}:${a.state}`),
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: "iran",
    label: { ko: "이란\n맥락", en: "iran\ncontext" },
    headline: { ko: headline, en: headline },
    detail: { ko: detail, en: detail },
    tone,
    axes,
    readout,
    contexts,
    group: primaryGroup,
  };
}

function RialMatch(text: string): string | null {
  return text.match(RIAL_TEXT)?.[0]?.slice(0, 120) ?? null;
}
function EnergyMatch(text: string): string | null {
  return text.match(ENERGY_SHORTAGE_TEXT)?.[0]?.slice(0, 120) ?? null;
}
function ProtestMatch(text: string): string | null {
  return text.match(PROTEST_TEXT)?.[0]?.slice(0, 120) ?? null;
}

/** 브리핑용 한 줄 — 사건 좌표·제목에 걸리는 대이란 맥락이 있을 때만 돌려준다 */
export function iranBriefingLine(args: {
  lat?: number | null;
  lng?: number | null;
  text?: string | null;
  lang: IranWatchLang;
}): string | null {
  const contexts = iranWatchContexts(args, 2);
  if (contexts.length === 0) return null;
  return contexts.map((c) => (args.lang === "en" ? c.line.en : c.line.ko)).join(" · ");
}

/** 테스트·디버그용 — 보유 거점 수 */
export function iranOsintPlaceCount(): number {
  return IRAN_OSINT_PLACES.length;
}

