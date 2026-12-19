/**
 * 대중국 특화 물리·인프라 교차감시 — 사건 교차검증(dossierCrossVerify)과 브리핑에 붙는 맥락.
 *
 * 하는 일
 *  - 사건 좌표·제목이 대중국 OSINT 거점(`chinaOsintPlaces`)의 감시 반경에 들면, 그 거점이 속한
 *    축(대만해협 상륙·로켓군·남중국해·LAC·반도체·에너지·해외기지·핵실험장·케이블)의 맥락 문구를 만든다.
 *  - 같은 자리·같은 때에 잡힌 센서(위성 열점·천층 지진·AIS·정찰기)를 확인된 것만 축으로 적는다.
 *  - 에너지 봉쇄 전조(타이중·융안 LNG 터미널 주변 AIS), 케이블 구간 저속 선회 선박(마쭈·진먼),
 *    로프누르 반경 얕은 지진(0~5km), 푸젠·광둥·신장 통신·전력 장애 + 정찰기·ADIZ, 수출통제 공시.
 *
 * 지키는 것
 *  - 센서가 말하는 것은 "같은 자리·같은 때에 그런 관측이 있었다"까지다. 원인도 판정도 아니다.
 *    그래서 모든 맥락 문구에 "직접 인과는 미확인"을 붙인다.
 *  - 받지 못한 자료는 0이 아니라 "미확인"으로 남긴다. 확인한 것만 hit로 적는다.
 *  - 좌표·시각이 없으면 거리 계산을 하지 않는다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */

import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import {
  CHINA_OSINT_CONTEXT,
  CHINA_OSINT_GROUP_LABEL,
  CHINA_OSINT_PLACES,
  chinaOsintPlaceById,
  chinaOsintPlacesAt,
  haversineKm,
  resolveChinaOsintPlaceText,
  type ChinaOsintGroup,
  type ChinaOsintPlace,
} from "@/data/chinaOsintPlaces";

export type ChinaWatchLang = "ko" | "en";

export const CHINA_WATCH_DISCLAIMER = {
  ko: "직접 인과는 미확인",
  en: "direct causal link unconfirmed",
} as const;

/** 로프누르 반경 — 얕은 지진을 핵·지하폭발 맥락으로 놓는 거리 */
export const LOP_NUR_QUAKE_RADIUS_KM = 120;
/** 천층으로 보는 깊이(km) — 이보다 얕으면 지하 폭발·천발 지진 맥락을 함께 본다 */
export const LOP_NUR_SHALLOW_DEPTH_KM = 5;
/** LNG 터미널·케이블 구간 주변 AIS 감시 반경 */
export const LNG_TERMINAL_AIS_RADIUS_KM = 45;
export const CABLE_ZONE_AIS_RADIUS_KM = 50;
/** 저속(정박·선회)으로 보는 대지속도(kn) */
export const LOITERING_SPEED_KN = 3;
/** 정찰기 반경 — 중국 연안 거점 기준 */
export const RECON_AIRCRAFT_RADIUS_KM = 350;

/** 정찰기 호출부호 패턴 — RC-135·P-8A·MQ-4C·EP-3E·U-2·RQ-4·RC-12 등 */
const RECON_CALLSIGN =
  /\b(RC-?135[A-Z]?\d*|R135\d*|P-?8A?\d*|MQ-?4C\d*|EP-?3E?\d*|U-?2S?\d*|RQ-?4[A-Z]?\d*|RC-?12[A-Z]?\d*|GLEX\d*|GLF\d+|B-?52[A-Z]?\d*|B-?1B\d*|E-?3TF?\d*|COBRA\d*|RIVET\d*|RONIN\d*|JAKE\d*|MAGMA\d*|VIVI\d*|PELICAN\d*)\b/i;

/** 수출통제·핵심광물 공시 신호 (상무부 MOFCOM·희토류·갈륨·게르마늄·반도체) */
const EXPORT_CONTROL_TEXT =
  /(mofcom|상무부|商务部|export\s?control|수출\s?통제|export\s?restriction|rare\s?earth|희토류|稀土|gallium|갈륨|锗|germanium|게르마늄|antimony|안티모니|graphite|흑연|semiconductor\s?export|반도체\s?수출|entity\s?list|unsanctioned|dual[-\s]?use|dual-use|수출허가)/i;

export type ChinaWatchAxisId = "firms" | "gpsjam" | "notam" | "adsb" | "ais" | "usgs" | "ioda" | "market";
export type ChinaWatchAxisState = "hit" | "clear" | "unknown";

export type ChinaWatchAxis = {
  id: ChinaWatchAxisId;
  state: ChinaWatchAxisState;
  detail: { ko: string; en: string };
  raw: string | null;
  at: number | null;
};

export type ChinaWatchContext = {
  place: ChinaOsintPlace;
  km: number;
  group: ChinaOsintGroup;
  /** 매칭 근거: "좌표" | "제목" */
  via: "coord" | "text";
  line: { ko: string; en: string };
};

export type ChinaWatchBlock = {
  id: "china";
  label: { ko: string; en: string };
  headline: { ko: string; en: string };
  detail: { ko: string; en: string };
  tone: "alert" | "steady" | "muted" | "plain";
  axes: ChinaWatchAxis[];
  readout: string;
  contexts: ChinaWatchContext[];
  group: ChinaOsintGroup;
};

function kmText(km: number, lang: ChinaWatchLang): string {
  const r = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return lang === "en" ? `${r} km` : `${r}km`;
}

/** 한 거점의 맥락 한 줄 (언어별) */
export function chinaContextLine(
  place: ChinaOsintPlace,
  km: number,
  lang: ChinaWatchLang,
  via: "coord" | "text" = "coord",
): string {
  const ctx = CHINA_OSINT_CONTEXT[place.group][lang];
  const dis = CHINA_WATCH_DISCLAIMER[lang];
  if (lang === "en") {
    const where = via === "coord" ? `within ${kmText(km, "en")}` : "named in report";
    return `${place.nameEn} (${where}) — ${ctx} — ${dis}`;
  }
  const where = via === "coord" ? `${kmText(km, "ko")} 안` : "보고서에 지명";
  return `${place.nameKo}(${where}) — ${ctx} — ${dis}`;
}

export type ChinaWatchLookup = {
  lat?: number | null;
  lng?: number | null;
  text?: string | null;
};

/**
 * 사건 좌표·제목으로 걸리는 대중국 거점 맥락. 가까운 것 먼저, 최대 3곳.
 * 좌표가 반경 안이면 좌표 매칭을, 아니면 제목 매칭을 쓴다.
 */
export function chinaWatchContexts(lookup: ChinaWatchLookup, limit = 3): ChinaWatchContext[] {
  const out: ChinaWatchContext[] = [];
  const seen = new Set<string>();
  const lat = lookup.lat;
  const lng = lookup.lng;
  if (typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng)) {
    for (const hit of chinaOsintPlacesAt(lat, lng)) {
      if (seen.has(hit.place.id)) continue;
      seen.add(hit.place.id);
      out.push({
        place: hit.place,
        km: hit.km,
        group: hit.place.group,
        via: "coord",
        line: {
          ko: chinaContextLine(hit.place, hit.km, "ko", "coord"),
          en: chinaContextLine(hit.place, hit.km, "en", "coord"),
        },
      });
    }
  }
  if (lookup.text) {
    const byText = resolveChinaOsintPlaceText(lookup.text);
    if (byText && !seen.has(byText.id)) {
      seen.add(byText.id);
      const km = typeof lat === "number" && typeof lng === "number" ? haversineKm(lat, lng, byText.lat, byText.lng) : NaN;
      out.push({
        place: byText,
        km: Number.isFinite(km) ? km : 0,
        group: byText.group,
        via: "text",
        line: {
          ko: chinaContextLine(byText, Number.isFinite(km) ? km : 0, "ko", "text"),
          en: chinaContextLine(byText, Number.isFinite(km) ? km : 0, "en", "text"),
        },
      });
    }
  }
  return out.slice(0, limit);
}

/* ── 특화 감시 ──────────────────────────────────────────────── */

export type ShallowQuakeRow = {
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

export type LopNurQuakeHit = {
  quake: ShallowQuakeRow;
  km: number;
  line: { ko: string; en: string };
  raw: string;
};

/**
 * 로프누르 반경 안의 얕은 지진(0~5km). 핵·지하폭발을 의심하는 맥락으로만 쓰고,
 * "지진 자체"는 USGS가 보고한 사실 그대로 적는다.
 */
export function lopNurShallowQuake(
  quakes: readonly ShallowQuakeRow[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null; text?: string | null } = {},
): LopNurQuakeHit | null {
  const lop = chinaOsintPlaceById("cn-lop-nur");
  if (!lop) return null;
  const textHit = opts.text ? /lop\s?nur|로프누르|罗布泊/i.test(opts.text) : false;
  const nearCoord =
    typeof opts.lat === "number" &&
    typeof opts.lng === "number" &&
    Number.isFinite(opts.lat) &&
    Number.isFinite(opts.lng) &&
    haversineKm(opts.lat, opts.lng, lop.lat, lop.lng) <= LOP_NUR_QUAKE_RADIUS_KM;
  if (!textHit && !nearCoord) return null;
  if (!Array.isArray(quakes) || quakes.length === 0) return null;
  let best: LopNurQuakeHit | null = null;
  for (const q of quakes) {
    if (!Number.isFinite(q.lat) || !Number.isFinite(q.lng)) continue;
    if (q.depthKm == null || !Number.isFinite(q.depthKm)) continue;
    if (q.depthKm > LOP_NUR_SHALLOW_DEPTH_KM) continue;
    const km = haversineKm(q.lat, q.lng, lop.lat, lop.lng);
    if (km > LOP_NUR_QUAKE_RADIUS_KM) continue;
    if (!best || km < best.km) {
      best = {
        quake: q,
        km,
        raw: `M${q.mag ?? "?"} · depth ${q.depthKm}km · ${q.lat.toFixed(2)}, ${q.lng.toFixed(2)}${q.place ? ` · ${q.place}` : ""}`,
        line: {
          ko: `로프누르 ${kmText(km, "ko")} 안에서 USGS M${q.mag ?? "?"}·깊이 ${q.depthKm}km 지진 — 핵·지하폭발 의심 맥락(${CHINA_WATCH_DISCLAIMER.ko})`,
          en: `USGS M${q.mag ?? "?"}, depth ${q.depthKm} km quake within ${kmText(km, "en")} of Lop Nur — possible nuclear or underground-explosion context (${CHINA_WATCH_DISCLAIMER.en})`,
        },
      };
    }
  }
  return best;
}

export type AisZoneWatchHit = {
  placeId: string;
  placeNameKo: string;
  placeNameEn: string;
  total: number;
  slow: number;
  nearestKm: number;
  line: { ko: string; en: string };
  raw: string;
};

/** LNG 터미널 주변 AIS — 선박 존재와 저속(정박·선회) 수를 센다 */
export function lngTerminalAisWatch(
  ais: readonly (Pick<AisVessel, "lat" | "lng" | "speedOverGround" | "shipName" | "mmsi"> & { shipType?: number | null })[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null; text?: string | null } = {},
): AisZoneWatchHit[] {
  const targets = CHINA_OSINT_PLACES.filter((p) => p.id === "tw-taichung-lng" || p.id === "tw-yongan-lng");
  const textBlob = (opts.text ?? "").toLowerCase();
  const hits: AisZoneWatchHit[] = [];
  for (const t of targets) {
    const textHit = t.aliases.some((a) => textBlob.includes(a.toLowerCase()));
    const nearCoord =
      typeof opts.lat === "number" &&
      typeof opts.lng === "number" &&
      haversineKm(opts.lat, opts.lng, t.lat, t.lng) <= LNG_TERMINAL_AIS_RADIUS_KM;
    if (!textHit && !nearCoord) continue;
    if (!Array.isArray(ais) || ais.length === 0) continue;
    let total = 0;
    let slow = 0;
    let nearest = Infinity;
    for (const v of ais) {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) continue;
      const km = haversineKm(v.lat, v.lng, t.lat, t.lng);
      if (km > LNG_TERMINAL_AIS_RADIUS_KM) continue;
      total += 1;
      nearest = Math.min(nearest, km);
      if (typeof v.speedOverGround === "number" && v.speedOverGround <= LOITERING_SPEED_KN) slow += 1;
    }
    if (total === 0) continue;
    hits.push({
      placeId: t.id,
      placeNameKo: t.nameKo,
      placeNameEn: t.nameEn,
      total,
      slow,
      nearestKm: nearest,
      raw: `AIS ${total} vessels · slow ${slow} · nearest ${kmText(nearest, "ko")}`,
      line: {
        ko: `${t.nameKo} 반경 ${LNG_TERMINAL_AIS_RADIUS_KM}km AIS ${total}척(저속 ${slow}척, 가장 가까운 ${kmText(nearest, "ko")}) — 대만 에너지 봉쇄 전조 맥락(${CHINA_WATCH_DISCLAIMER.ko})`,
        en: `${total} AIS vessel${total === 1 ? "" : "s"} within ${LNG_TERMINAL_AIS_RADIUS_KM} km of ${t.nameEn} (${slow} slow, nearest ${kmText(nearest, "en")}) — energy-blockade precursor context (${CHINA_WATCH_DISCLAIMER.en})`,
      },
    });
  }
  return hits;
}

/** 마쭈·진먼 해저 케이블 구간 주변 AIS — 저속 선회(정박) 선박을 센다 */
export function cableZoneAisWatch(
  ais: readonly (Pick<AisVessel, "lat" | "lng" | "speedOverGround" | "shipName" | "mmsi"> & { shipType?: number | null })[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null; text?: string | null } = {},
): AisZoneWatchHit[] {
  const targets = CHINA_OSINT_PLACES.filter((p) => p.id === "tw-matsu-cable" || p.id === "tw-kinmen-cable");
  const textBlob = (opts.text ?? "").toLowerCase();
  const cableText = /(subsea\s?cable|undersea\s?cable|해저\s?케이블|케이블|海缆|cable\s?cut|케이블\s?단절)/i.test(textBlob);
  const hits: AisZoneWatchHit[] = [];
  for (const t of targets) {
    const textHit = cableText || t.aliases.some((a) => textBlob.includes(a.toLowerCase()));
    const nearCoord =
      typeof opts.lat === "number" &&
      typeof opts.lng === "number" &&
      haversineKm(opts.lat, opts.lng, t.lat, t.lng) <= CABLE_ZONE_AIS_RADIUS_KM;
    if (!textHit && !nearCoord) continue;
    if (!Array.isArray(ais) || ais.length === 0) continue;
    let total = 0;
    let slow = 0;
    let nearest = Infinity;
    for (const v of ais) {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) continue;
      const km = haversineKm(v.lat, v.lng, t.lat, t.lng);
      if (km > CABLE_ZONE_AIS_RADIUS_KM) continue;
      total += 1;
      nearest = Math.min(nearest, km);
      if (typeof v.speedOverGround === "number" && v.speedOverGround <= LOITERING_SPEED_KN) slow += 1;
    }
    if (total === 0) continue;
    hits.push({
      placeId: t.id,
      placeNameKo: t.nameKo,
      placeNameEn: t.nameEn,
      total,
      slow,
      nearestKm: nearest,
      raw: `AIS ${total} vessels · slow ${slow} · nearest ${kmText(nearest, "ko")}`,
      line: {
        ko: `${t.nameKo} 구간 AIS ${total}척(저속 ${slow}척, 가장 가까운 ${kmText(nearest, "ko")}) — 케이블 절단·회색지대 사보타주 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
        en: `${total} AIS vessel${total === 1 ? "" : "s"} in the ${t.nameEn} zone (${slow} slow, nearest ${kmText(nearest, "en")}) — possible cable cut or grey-zone sabotage (${CHINA_WATCH_DISCLAIMER.en})`,
      },
    });
  }
  return hits;
}

export type ReconAircraftHit = {
  count: number;
  callsigns: string[];
  nearestKm: number;
  place: ChinaOsintPlace;
  raw: string;
};

/** 호출부호가 정찰기 패턴인 항공기 */
export function isChinaReconCallsign(callsign: string | null | undefined): boolean {
  if (!callsign) return false;
  return RECON_CALLSIGN.test(callsign.trim());
}

/** 중국 연안 거점 반경 안의 정찰기 집결 */
export function reconAircraftNearChina(
  aircraft: readonly Pick<MilitaryAircraft, "lat" | "lng" | "callsign">[] | null | undefined,
  opts: { lat?: number | null; lng?: number | null } = {},
  radiusKm = RECON_AIRCRAFT_RADIUS_KM,
): ReconAircraftHit[] {
  if (!Array.isArray(aircraft) || aircraft.length === 0) return [];
  const anchors: ChinaOsintPlace[] = [];
  if (typeof opts.lat === "number" && typeof opts.lng === "number") {
    for (const hit of chinaOsintPlacesAt(opts.lat, opts.lng)) anchors.push(hit.place);
  }
  const candidates = anchors.length > 0 ? anchors : CHINA_OSINT_PLACES.filter((p) => p.precision !== "region");
  const seen = new Set<string>();
  const out: ReconAircraftHit[] = [];
  for (const place of candidates) {
    if (seen.has(place.id)) continue;
    seen.add(place.id);
    const names: string[] = [];
    let count = 0;
    let nearest = Infinity;
    for (const a of aircraft) {
      if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) continue;
      if (!isChinaReconCallsign(a.callsign)) continue;
      const km = haversineKm(a.lat, a.lng, place.lat, place.lng);
      if (km > radiusKm) continue;
      count += 1;
      nearest = Math.min(nearest, km);
      if (a.callsign && names.length < 4 && !names.includes(a.callsign.trim())) names.push(a.callsign.trim());
    }
    if (count === 0) continue;
    out.push({
      count,
      callsigns: names,
      nearestKm: nearest,
      place,
      raw: `recon ${count} · ${names.join(", ")} · nearest ${kmText(nearest, "ko")}`,
    });
  }
  return out.sort((a, b) => a.nearestKm - b.nearestKm).slice(0, 4);
}

/** 수출통제·핵심광물 공시 문구가 제목에 있는지 */
export function isChinaExportControlText(text: string): boolean {
  return EXPORT_CONTROL_TEXT.test(text);
}

/* ── 추가 4축: 사이버·해경/해상민병·내부 균열·우주/ASAT ──────── */

const CYBER_ACTOR = /\b(Volt\s*Typhoon|Salt\s*Typhoon|Flax\s*Typhoon|APT\s*40|APT40|APT\s*41|APT41|UNC3886|Jewelbug|Mustang Panda|Kimsuky)\b|볼트\s*타이푼|솔트\s*타이푼|볼트타이푼|솔트타이푼/i;
const CYBER_ADVISORY = /(CISA|FBI|NSA|NCSC|advisory|guidance|warning|alert|권고|경보|해킹|침투|침해|보안\s*권고|critical infrastructure|핵심\s*인프라|통신\s*기업|전력망|항만|water\s*(utility|system)|telecom)/i;

export type ChinaCyberHit = { actors: string[]; line: { ko: string; en: string } };

/** 사이버·인프라 침투 피드(V olt Typhoon·Salt Typhoon·APT40, CISA/FBI/NSA 권고) */
export function chinaCyberAdvisoryText(text: string | null | undefined): ChinaCyberHit | null {
  const t = text ?? "";
  const actors = [...new Set((t.match(CYBER_ACTOR) ?? []).map((m) => m.replace(/\s+/g, " ").toUpperCase()))];
  if (actors.length === 0) return null;
  if (!CYBER_ADVISORY.test(t)) return null;
  return {
    actors,
    line: {
      ko: `사이버·인프라 침투 경보(${actors.join(", ")}) — 통신·전력·항만 인프라 침투 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
      en: `Cyber and infrastructure intrusion advisory (${actors.join(", ")}) — possible penetration of telecom, power or port infrastructure (${CHINA_WATCH_DISCLAIMER.en})`,
    },
  };
}

const CCG_TEXT = /(China Coast Guard|CCG|中國海警|中国海警|해경|Coast Guard|海警局)/i;
const PAFMM_TEXT = /(maritime militia|PAFMM|海上民兵|해상민병|해상\s*민병|fishing militia|어선\s*민병|海上民兵)/i;
const RORO_TEXT = /(Ro-?Ro|roll[-\s]?on|카페리|ferry|客滚|상륙\s*예비\s*선단|sealift|civilian\s*ferry|여객선)/i;
const PAFMM_ZONE = /(Senkaku|센카쿠|댜오위|钓鱼岛|尖阁|Second\s*Thomas|세컨드\s*토마스|아융인|Scarborough|스카버러|황옌다오|Taiwan|대만|金门|진먼|Matsu|마쭈|Kinmen|澎湖|펑후|Bohai|보하이|발해|渤海|Fujian|푸젠|福建)/i;

export type ChinaGrayZoneHit = {
  tags: ("ccg" | "pafmm" | "roro")[];
  line: { ko: string; en: string };
};

/** 해경(CCG)·해상민병(PAFMM)·민간 카페리/Ro-Ro선 집결 문구 */
export function chinaGrayZoneText(text: string | null | undefined): ChinaGrayZoneHit | null {
  const t = text ?? "";
  if (!PAFMM_ZONE.test(t)) return null;
  const tags: ("ccg" | "pafmm" | "roro")[] = [];
  if (CCG_TEXT.test(t)) tags.push("ccg");
  if (PAFMM_TEXT.test(t)) tags.push("pafmm");
  if (RORO_TEXT.test(t)) tags.push("roro");
  if (tags.length === 0) return null;
  const ko: string[] = [];
  const en: string[] = [];
  if (tags.includes("ccg")) {
    ko.push("중국 해경(CCG) 대형함 활동");
    en.push("China Coast Guard large-cutters activity");
  }
  if (tags.includes("pafmm")) {
    ko.push("해상민병(PAFMM) 어선 집결");
    en.push("maritime militia (PAFMM) fishing-fleet concentration");
  }
  if (tags.includes("roro")) {
    ko.push("민간 카페리·Ro-Ro선 집결(상륙 예비선단)");
    en.push("civilian ferry and Ro-Ro concentration (amphibious sealift reserve)");
  }
  return {
    tags,
    line: {
      ko: `${ko.join(" · ")} — 회색지대·봉쇄 전조 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
      en: `${en.join(" · ")} — possible grey-zone or blockade precursor (${CHINA_WATCH_DISCLAIMER.en})`,
    },
  };
}

const DISSENT_FEED = /(China Dissent Monitor|Freedom House|자유의\s*집|프리덤\s*하우스|중국\s*반대\s*목소리)/i;
const LGFV_TEXT = /(LGFV|local government financing vehicle|지방정부\s*융자|지방\s*부채|城投|隐性债务|hidden debt|지방채)/i;
const PROPERTY_TEXT = /(부동산|property crisis|property sector|real estate|Evergrande|에버그란데|항다\s*부동산|Country Garden|碧桂园|부동산\s*위기|주택\s*경기)/i;
const PROTEST_TEXT = /(labor\s*(strike|protest)|노동\s*시위|파업|시위|lawsuit|항의|demolition|강제\s*철거|white\s*paper|백지\s*시위|protest|strike|strikes)/i;

/** 내부 균열 신호: 반대 목소리 추적(Freedom House China Dissent Monitor)·지방부채(LGFV)·부동산·노동시위 */
export function chinaInternalStrainText(text: string | null | undefined): { tags: string[]; line: { ko: string; en: string } } | null {
  const t = text ?? "";
  const tags: string[] = [];
  if (DISSENT_FEED.test(t)) tags.push("dissent-monitor");
  if (LGFV_TEXT.test(t)) tags.push("lgfv");
  if (PROPERTY_TEXT.test(t)) tags.push("property");
  if (PROTEST_TEXT.test(t)) tags.push("protest");
  // protest는 중국 관련 문맥이 있을 때만
  const chinaContext = /(China|중국|중화인민|중공|Chinese|CCP|베이징|Beijing)/i.test(t);
  const filtered = tags.filter((g) => g !== "protest" || chinaContext);
  if (filtered.length === 0) return null;
  const koMap: Record<string, string> = {
    "dissent-monitor": "Freedom House 중국 반대 목소리 추적(China Dissent Monitor)",
    lgfv: "지방정부 융자기구(LGFV)·지방부채",
    property: "부동산 위기",
    protest: "노동·사회 시위",
  };
  const enMap: Record<string, string> = {
    "dissent-monitor": "Freedom House China Dissent Monitor",
    lgfv: "local government financing vehicles (LGFV) debt",
    property: "property-sector stress",
    protest: "labor or social protest",
  };
  return {
    tags: filtered,
    line: {
      ko: `${filtered.map((g) => koMap[g]).join(" · ")} — 중국 내부 불안 선행지표 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
      en: `${filtered.map((g) => enMap[g]).join(" · ")} — possible leading indicator of internal instability in China (${CHINA_WATCH_DISCLAIMER.en})`,
    },
  };
}

const SPACE_TRACK = /(Yuan\s*Wang|위안왕|远望|遥望|tracking\s*ship|우주\s*추적선|추적선)/i;
const ASAT_TEXT = /(ASAT|anti[-\s]?satellite|요격\s*시험|미사일\s*요격|direct[-\s]?ascent|DACS|동시\s*폭발|초음속|hypersonic|극초음속|FOBS|궤도\s*폭격)/i;

/** 우주·ASAT·원양 추적선(위안왕호) */
export function chinaSpaceTrackText(text: string | null | undefined): { tags: string[]; line: { ko: string; en: string } } | null {
  const t = text ?? "";
  const tags: string[] = [];
  if (SPACE_TRACK.test(t)) tags.push("yuanwang");
  if (ASAT_TEXT.test(t)) tags.push("asat");
  if (tags.length === 0) return null;
  const ko: string[] = [];
  const en: string[] = [];
  if (tags.includes("yuanwang")) {
    ko.push("위안왕(Yuan Wang) 우주추적선 전개");
    en.push("Yuan Wang space tracking ship deployment");
  }
  if (tags.includes("asat")) {
    ko.push("ASAT·초음속 시험 경보");
    en.push("ASAT or hypersonic test warning");
  }
  return {
    tags,
    line: {
      ko: `${ko.join(" · ")} — 우주·전략 억제 시험 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
      en: `${en.join(" · ")} — possible space or strategic-deterrence test (${CHINA_WATCH_DISCLAIMER.en})`,
    },
  };
}

const TECH_THEFT = /(BIS|Bureau of Industry and Security|Entity\s*List|엔티티\s*리스트|수출통제\s*위반|export\s*control(led)?\s*(violation|evasion)|밀수|smuggl|우회\s*수출|diversion)/i;
const TECH_CRIME = /(DOJ|Justice\s*Department|법무부|FBI|indict\w*|기소|산업\s*스파이|trade\s*secret|영업\s*비밀|기술\s*탈취|technology\s*theft|espionage|스파이|전용\s*시도|conspir\w*)/i;
const TECH_TARGET = /(semiconductor|반도체|GPU|Nvidia|엔비디아|HBM|ASML|노광|lithograph|SMIC|YMTC|CXMT|중심국제|창장저장|창신저장|AI\s*chip|첨단\s*칩|웨이퍼|fab)/i;

/** 반도체 기술 탈취·수출통제 우회(BIS·DOJ·FBI) */
export function chinaTechTheftText(text: string | null | undefined): { tags: string[]; line: { ko: string; en: string } } | null {
  const t = text ?? "";
  const hasTarget = TECH_TARGET.test(t);
  const hasEnforcement = TECH_THEFT.test(t) || TECH_CRIME.test(t);
  if (!hasEnforcement) return null;
  if (!hasTarget && !/(China|중국|Chinese|중국계|베이징|Beijing)/i.test(t)) return null;
  const tags: string[] = [];
  if (TECH_THEFT.test(t)) tags.push("export-control");
  if (TECH_CRIME.test(t)) tags.push("enforcement");
  if (TECH_TARGET.test(t)) tags.push("chips");
  const ko: string[] = [];
  const en: string[] = [];
  if (tags.includes("export-control")) {
    ko.push("수출통제·BIS 엔티티 리스트·밀수 우회 단속");
    en.push("export-control, BIS Entity List or smuggling enforcement");
  }
  if (tags.includes("enforcement")) {
    ko.push("DOJ·FBI 기술 탈취·산업 스파이 기소");
    en.push("DOJ or FBI technology-theft or espionage indictment");
  }
  if (tags.includes("chips")) {
    ko.push("첨단 GPU·HBM·노광장비·SMIC/YMTC/CXMT 공급망 연동");
    en.push("linked to advanced GPU, HBM, lithography or SMIC/YMTC/CXMT supply chains");
  }
  return {
    tags,
    line: {
      ko: `${ko.join(" · ")} — 반도체 기술 탈취·수출통제 우회 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
      en: `${en.join(" · ")} — possible chip technology theft or export-control evasion (${CHINA_WATCH_DISCLAIMER.en})`,
    },
  };
}

export type FerryRoroAisHit = {
  zone: "fujian" | "bohai";
  total: number;
  passengerRoro: number;
  slow: number;
  line: { ko: string; en: string };
  raw: string;
};

/** 푸젠·보하이 해역 민간 여객·Ro-Ro선 집결 — 대지속도 저하와 함께 본다 */
export function ferryRoroAisWatch(
  ais: readonly (Pick<AisVessel, "lat" | "lng" | "speedOverGround" | "shipName" | "mmsi"> & { shipType?: number | null })[] | null | undefined,
): FerryRoroAisHit[] {
  if (!Array.isArray(ais) || ais.length === 0) return [];
  const zones: { zone: "fujian" | "bohai"; bbox: [number, number, number, number]; ko: string; en: string }[] = [
    { zone: "fujian", bbox: [115.8, 23.5, 120.7, 28.4], ko: "푸젠 연안", en: "Fujian coast" },
    { zone: "bohai", bbox: [117.5, 37.0, 122.6, 41.0], ko: "보하이 해역", en: "Bohai Sea" },
  ];
  const out: FerryRoroAisHit[] = [];
  for (const z of zones) {
    let total = 0;
    let passengerRoro = 0;
    let slow = 0;
    for (const v of ais) {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) continue;
      const [w, s, e, n] = z.bbox;
      if (v.lat < s || v.lat > n || v.lng < w || v.lng > e) continue;
      total += 1;
      // ITU ship type: 60–69 여객, 그 밖에 70대 화물(Ro-Ro 포함)도 함께 센다
      const st = typeof v.shipType === "number" ? v.shipType : null;
      if (st != null && st >= 60 && st <= 79) passengerRoro += 1;
      if (typeof v.speedOverGround === "number" && v.speedOverGround <= LOITERING_SPEED_KN) slow += 1;
    }
    if (total === 0) continue;
    out.push({
      zone: z.zone,
      total,
      passengerRoro,
      slow,
      raw: `AIS ${total} · passenger/ro-ro ${passengerRoro} · slow ${slow}`,
      line: {
        ko: `${z.ko} AIS ${total}척(여객·Ro-Ro ${passengerRoro}척, 저속 ${slow}척) — 민간 선박 집결·상륙 예비선단 전조 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
        en: `${total} AIS vessel${total === 1 ? "" : "s"} off the ${z.en} (${passengerRoro} passenger/Ro-Ro, ${slow} slow) — possible civilian sealift concentration (${CHINA_WATCH_DISCLAIMER.en})`,
      },
    });
  }
  return out;
}

/* ── 추가 3축: 이중용도 우회·인지전/비밀경찰서·북극/원양어선 ─── */

const DUALUSE_ITEM = /(CNC|공작기계|machine\s*tool|니트로셀룰로스|nitrocellulose|화약|드론\s*부품|drone\s*(part|component)|UAV\s*(part|component)|fibre\s*optic|광학|optics|칩|semiconductor)/i;
const DUALUSE_CHANNEL = /(페이퍼\s*컴퍼니|paper\s*compan|유령\s*회사|shell\s*compan|선전|Shenzhen|홍콩|Hong\s*Kong|중소\s*은행|지방\s*은행|small\s*bank|regional\s*bank|위안\s*결제|yuan\s*(payment|settlement)|renminbi\s*settlement|中银|昆仑银行)/i;
const DUALUSE_SANCTION = /(OFAC|EU\s*sanction|유럽연합\s*제재|제재\s*우회|sanction\s*evasion|evasion|우회|수출\s*제한|export\s*restriction|제재\s*대상)/i;

/** 이중용도(Dual-use) 제재 우회 공급망 — CNC·니트로셀룰로스·드론 부품, 선전·홍콩 유령회사, 중소은행 위안 결제 */
export function chinaDualUseEvasionText(text: string | null | undefined): { tags: string[]; line: { ko: string; en: string } } | null {
  const t = text ?? "";
  if (!DUALUSE_SANCTION.test(t)) return null;
  if (!DUALUSE_ITEM.test(t) && !DUALUSE_CHANNEL.test(t)) return null;
  const tags: string[] = [];
  if (DUALUSE_ITEM.test(t)) tags.push("dual-use-item");
  if (DUALUSE_CHANNEL.test(t)) tags.push("channel");
  if (/(OFAC|EU\s*sanction|유럽연합\s*제재|제재\s*우회|sanction\s*evasion)/i.test(t)) tags.push("sanctions");
  const ko: string[] = [];
  const en: string[] = [];
  if (tags.includes("dual-use-item")) { ko.push("CNC·니트로셀룰로스·드론 부품 등 이중용도 물자"); en.push("dual-use items such as CNC tools, nitrocellulose or drone parts"); }
  if (tags.includes("channel")) { ko.push("선전·홍콩 유령회사 또는 중국 중소은행 위안화 결제 경로"); en.push("Shenzhen/Hong Kong shell-company or Chinese small-bank yuan settlement channel"); }
  if (tags.includes("sanctions")) { ko.push("OFAC·EU 제재 우회 정황"); en.push("OFAC or EU sanctions-evasion indicators"); }
  return { tags, line: {
    ko: `${ko.join(" · ")} — 대러 군수 우회 공급망 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
    en: `${en.join(" · ")} — possible dual-use supply route for Russia-bound defense inputs (${CHINA_WATCH_DISCLAIMER.en})`,
  } };
}

const UFWD_TEXT = /(UFWD|United\s*Front\s*Work\s*Department|통일전선공작부|통전부|统一战线工作部|統戰部)/i;
const INFLUENCE_TEXT = /(영향력\s*공작|influence\s*operation|influence\s*campaign|비밀\s*경찰서|secret\s*police\s*station|overseas\s*(police|service)\s*station|중국\s*경찰서|해외\s*경찰|politic\s*interference|간섭|hoax| intimidation|협박)/i;
const BALLOON_TEXT = /(정찰\s*풍선|고고도\s*풍선|spy\s*balloon|surveillance\s*balloon|high[-\s]?altitude\s*balloon|풍선|balloon|무인기|드론|drone|UAV)/i;

/** 인지전·해외 비밀경찰서(UFWD)·정찰풍선 */
export function chinaInfluenceOpsText(text: string | null | undefined): { tags: string[]; line: { ko: string; en: string } } | null {
  const t = text ?? "";
  const tags: string[] = [];
  if (UFWD_TEXT.test(t)) tags.push("ufwd");
  if (INFLUENCE_TEXT.test(t)) tags.push("influence");
  if (BALLOON_TEXT.test(t) && /(China|중국|Chinese|CCP|대만|Taiwan|미국|US|U\.S\.)/i.test(t)) tags.push("balloon");
  if (tags.length === 0) return null;
  const ko: string[] = [];
  const en: string[] = [];
  if (tags.includes("ufwd")) { ko.push("통일전선공작부(UFWD) 공작"); en.push("United Front Work Department activity"); }
  if (tags.includes("influence")) { ko.push("해외 영향력 공작·비밀경찰서 적발"); en.push("overseas influence operation or secret police station finding"); }
  if (tags.includes("balloon")) { ko.push("고고도 정찰풍선·무인기 동향"); en.push("high-altitude balloon or drone activity"); }
  return { tags, line: {
    ko: `${ko.join(" · ")} — 인지전·간섭 작전 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
    en: `${en.join(" · ")} — possible influence operation or interference campaign (${CHINA_WATCH_DISCLAIMER.en})`,
  } };
}

const ICEBREAKER_TEXT = /(Xuelong|雪龙|쉐룽|쇄빙선|icebreaker|Polar\s*Silk\s*Road|빙상\s*실크로드|북극항로|Northern\s*Sea\s*Route|Arctic\s*(route|shipping)|베링해|Bering\s*(Sea|Strait))/i;
const DWF_TEXT = /(distant[-\s]?water\s*fleet|원양어선단|원양\s*어선|DWF|dark\s*fishing|다크\s*피싱|불법\s*어업|IUU|squid\s*fleet|오징어\s*선단|AIS\s*(off|gap|꺼진)|어선\s*집결|fishing\s*fleet|조업)/i;

/** 북극항로 쇄빙선(쉐룽)과 원양어선단(DWF)·다크피싱 */
export function chinaArcticFishingText(text: string | null | undefined): { tags: string[]; line: { ko: string; en: string } } | null {
  const t = text ?? "";
  const tags: string[] = [];
  if (ICEBREAKER_TEXT.test(t)) tags.push("icebreaker");
  if (DWF_TEXT.test(t)) tags.push("dwf");
  if (tags.length === 0) return null;
  if (!/(China|중국|Chinese|CCP|쉐룽|Xuelong|雪龙)/i.test(t) && tags.length < 2) return null;
  const ko: string[] = [];
  const en: string[] = [];
  if (tags.includes("icebreaker")) { ko.push("쉐룽(Xuelong) 쇄빙선·북극항로 전개"); en.push("Xuelong icebreaker or Arctic route deployment"); }
  if (tags.includes("dwf")) { ko.push("원양어선단(DWF) 집결·다크피싱(AIS 차단)"); en.push("distant-water fleet concentration or dark fishing (AIS gap)"); }
  return { tags, line: {
    ko: `${ko.join(" · ")} — 북극·원해 서사 확장 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
    en: `${en.join(" · ")} — possible Arctic or distant-water fleet expansion (${CHINA_WATCH_DISCLAIMER.en})`,
  } };
}

/* ── 블록 만들기 ─────────────────────────────────────────────── */

export type ChinaWatchSignals = {
  /** 위성 열점 요약 (dossierSignals의 heat) */
  heat?: { count: number; nearestKm: number; radiusKm: number; maxFrp?: number | null } | null;
  loadedFires?: boolean;
};

export type BuildChinaWatchArgs = {
  lat?: number | null;
  lng?: number | null;
  at?: number | null;
  text?: string | null;
  signals?: ChinaWatchSignals | null;
  ais?: readonly (Pick<AisVessel, "lat" | "lng" | "speedOverGround" | "shipName" | "mmsi"> & { shipType?: number | null })[] | null;
  aircraft?: readonly Pick<MilitaryAircraft, "lat" | "lng" | "callsign">[] | null;
  quakes?: readonly ShallowQuakeRow[] | null;
  lang: ChinaWatchLang;
};

export function buildChinaWatch(args: BuildChinaWatchArgs): ChinaWatchBlock | null {
  const text = args.text ?? "";
  const contexts = chinaWatchContexts({ lat: args.lat, lng: args.lng, text }, 3);
  const axes: ChinaWatchAxis[] = [];
  const extraLines: { ko: string; en: string }[] = [];

  // 1) 로프누르 얕은 지진
  const lop = lopNurShallowQuake(args.quakes, { lat: args.lat, lng: args.lng, text });
  if (lop) {
    axes.push({
      id: "usgs",
      state: "hit",
      detail: lop.line,
      raw: lop.raw,
      at: lop.quake.at ?? null,
    });
  }

  // 2) LNG 터미널 AIS / 케이블 구간 AIS
  const lng = lngTerminalAisWatch(args.ais, { lat: args.lat, lng: args.lng, text });
  for (const h of lng) extraLines.push(h.line);
  if (lng.length > 0) {
    const first = lng[0]!;
    axes.push({
      id: "ais",
      state: "hit",
      detail: first.line,
      raw: lng.map((h) => `${h.placeNameKo}: ${h.raw}`).join(" | "),
      at: null,
    });
  }
  const cable = cableZoneAisWatch(args.ais, { lat: args.lat, lng: args.lng, text });
  for (const h of cable) extraLines.push(h.line);
  if (cable.length > 0 && lng.length === 0) {
    const first = cable[0]!;
    axes.push({
      id: "ais",
      state: "hit",
      detail: first.line,
      raw: cable.map((h) => `${h.placeNameKo}: ${h.raw}`).join(" | "),
      at: null,
    });
  }

  // 3) 정찰기 집결
  const recon = reconAircraftNearChina(args.aircraft, { lat: args.lat, lng: args.lng });
  if (recon.length > 0) {
    const first = recon[0]!;
    const ko = `${first.place.nameKo} 반경 ${RECON_AIRCRAFT_RADIUS_KM}km 안 정찰기 ${first.count}대(${first.callsigns.join(", ") || "호출부호 미상"}, 가장 가까운 ${kmText(first.nearestKm, "ko")}) — 집결 정황(${CHINA_WATCH_DISCLAIMER.ko})`;
    const en = `${first.count} ISR aircraft within ${RECON_AIRCRAFT_RADIUS_KM} km of ${first.place.nameEn} (${first.callsigns.join(", ") || "callsign unknown"}, nearest ${kmText(first.nearestKm, "en")}) — concentration (${CHINA_WATCH_DISCLAIMER.en})`;
    axes.push({
      id: "adsb",
      state: "hit",
      detail: { ko, en },
      raw: recon.map((r) => `${r.place.nameKo}: ${r.raw}`).join(" | "),
      at: null,
    });
  }

  // 4) 위성 열점
  const heat = args.signals?.heat;
  if (heat && heat.count > 0) {
    const ko = `반경 ${heat.radiusKm}km 안 위성 열점 ${heat.count}건(가장 가까운 ${kmText(heat.nearestKm, "ko")}) — 연소·폭발 열원 가능성(${CHINA_WATCH_DISCLAIMER.ko})`;
    const en = `${heat.count} heat detection${heat.count === 1 ? "" : "s"} within ${heat.radiusKm} km (nearest ${kmText(heat.nearestKm, "en")}) — possible burn or explosion heat source (${CHINA_WATCH_DISCLAIMER.en})`;
    axes.push({
      id: "firms",
      state: "hit",
      detail: { ko, en },
      raw: heat.maxFrp != null ? `max FRP ${Math.round(heat.maxFrp)}MW` : null,
      at: null,
    });
  }

  // 5) 수출통제 문구
  const exportHit = isChinaExportControlText(text);
  if (exportHit) {
    extraLines.push({
      ko: `수출통제·핵심광물 공시 문구 — 공급망 충격·가격 변동 가능성(${CHINA_WATCH_DISCLAIMER.ko})`,
      en: `Export-control or critical-minerals wording — possible supply-chain shock or price move (${CHINA_WATCH_DISCLAIMER.en})`,
    });
  }

  // 6) 추가 4축 + 3축: 사이버 침투·해경/해상민병·Ro-Ro 집결·내부 균열·우주/ASAT·이중용도 우회·인지전·북극/원양어선
  const cyberHit = chinaCyberAdvisoryText(text);
  if (cyberHit) extraLines.push(cyberHit.line);
  const grayHit = chinaGrayZoneText(text);
  if (grayHit) extraLines.push(grayHit.line);
  const strainHit = chinaInternalStrainText(text);
  if (strainHit) extraLines.push(strainHit.line);
  const spaceHit = chinaSpaceTrackText(text);
  if (spaceHit) extraLines.push(spaceHit.line);
  const techHit = chinaTechTheftText(text);
  if (techHit) extraLines.push(techHit.line);
  const dualHit = chinaDualUseEvasionText(text);
  if (dualHit) extraLines.push(dualHit.line);
  const inflHit = chinaInfluenceOpsText(text);
  if (inflHit) extraLines.push(inflHit.line);
  const arcticHit = chinaArcticFishingText(text);
  if (arcticHit) extraLines.push(arcticHit.line);

  // 7) 푸젠·보하이 민간 여객·Ro-Ro선 집결
  const ferry = ferryRoroAisWatch(args.ais);
  for (const h of ferry) extraLines.push(h.line);
  if (ferry.length > 0 && axes.every((a) => a.id !== "ais")) {
    axes.push({
      id: "ais",
      state: "hit",
      detail: ferry[0]!.line,
      raw: ferry.map((h) => `${h.zone}: ${h.raw}`).join(" | "),
      at: null,
    });
  }

  if (contexts.length === 0 && axes.length === 0 && extraLines.length === 0) return null;

  const primary = contexts[0];
  const primaryGroup: ChinaOsintGroup =
    primary?.group ??
    (lop
      ? "nuclear-test"
      : lng.length > 0 || cable.length > 0
        ? "energy"
        : exportHit || techHit || dualHit || cyberHit
          ? "economic"
          : grayHit || ferry.length > 0
            ? "amphibious"
            : inflHit
              ? "overseas"
              : spaceHit || arcticHit
                ? "rocket"
                : strainHit
                  ? "economic"
                  : "rocket");
  const lang = args.lang;

  const headline =
    contexts.length > 0
      ? lang === "en"
        ? `China context · ${contexts.map((c) => c.place.nameEn).join(" / ")}`
        : `중국 맥락 · ${contexts.map((c) => c.place.nameKo).join(" / ")}`
      : lang === "en"
        ? `China context · ${CHINA_OSINT_GROUP_LABEL[primaryGroup].en}`
        : `중국 맥락 · ${CHINA_OSINT_GROUP_LABEL[primaryGroup].ko}`;

  const pieces: string[] = [];
  for (const c of contexts) pieces.push(lang === "en" ? c.line.en : c.line.ko);
  for (const l of extraLines) pieces.push(lang === "en" ? l.en : l.ko);

  // 텍스트만 매칭되고 좌표가 없으면 그 사실을 적는다
  const detail =
    lang === "en"
      ? pieces.join(" · ") || `China context — ${CHINA_WATCH_DISCLAIMER.en}`
      : pieces.join(" · ") || `중국 맥락 — ${CHINA_WATCH_DISCLAIMER.ko}`;

  const tone: ChinaWatchBlock["tone"] = axes.length > 0 ? "steady" : "plain";
  const readout = [
    primary ? `${lang === "en" ? primary.place.nameEn : primary.place.nameKo}` : "",
    ...axes.map((a) => `${a.id}:${a.state}`),
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: "china",
    label: { ko: "중국\n맥락", en: "china\ncontext" },
    headline: { ko: headline, en: headline },
    detail: { ko: detail, en: detail },
    tone,
    axes,
    readout,
    contexts,
    group: primaryGroup,
  };
}

/** 브리핑용 한 줄 — 사건 좌표·제목에 걸리는 대중국 맥락이 있을 때만 돌려준다 */
export function chinaBriefingLine(args: {
  lat?: number | null;
  lng?: number | null;
  text?: string | null;
  lang: ChinaWatchLang;
}): string | null {
  const contexts = chinaWatchContexts(args, 2);
  if (contexts.length === 0) return null;
  return contexts.map((c) => (args.lang === "en" ? c.line.en : c.line.ko)).join(" · ");
}

/** 테스트·디버그용 — 보유 거점 수 */
export function chinaOsintPlaceCount(): number {
  return CHINA_OSINT_PLACES.length;
}
