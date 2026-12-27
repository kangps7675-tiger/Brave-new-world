/**
 * 글로벌 탄도미사일 · ICBM · 핵실험 경보 — 순수 함수만 둔다(React·네트워크 없음).
 *
 * 한반도 전용 감시(dprkOsint · russiaOsint · chinaOsintWatch)를 넓혀 전 세계를 한 틀에서 본다.
 *
 *  1. 전략 정찰 · 핵지휘기(ADS-B) — RC-135S 코브라볼(탄도미사일 추적), WC-135R 콘스턴트 피닉스
 *     (대기 방사성 물질 포집), E-6B 머큐리(핵 지휘통제·공중 지휘소). 기종 코드(type designator)와
 *     콜사인으로 식별한다. 지금 화면의 위치 스냅샷일 뿐 임무·출동 목적은 말하지 않는다.
 *  2. 탄도미사일 · ICBM 발사 교차확인 — 러시아(야르스·사르마트·오레시니크), 중국(DF 계열),
 *     이란·후티, 북한, 미국(STRATCOM 시험발사), 인도·파키스탄의 발사 보도를 모아
 *     「공식 국방부·군 발표」 또는 「Tier 1 외신 교차확인」일 때만 Flash(`ballistic_icbm`)를 허용한다.
 *     추정 · 단독 보도 · 루머 · 부인 · 예고는 차단한다.
 *  3. 핵실험장 천발 지진파 — 풍계리 · 노바야젬랴 · 롭누르 · 네바다 · 포카란 · 차가이 · 나탄즈 ·
 *     포르도 · 세미팔라틴스크 인근에서 USGS 깊이 0~2km · 규모 4.0+ 천발 지진이 잡히면
 *     「지진파 포착 · 핵실험 여부 공식 확인 대기」 관측 신호로 표시한다. 핵실험이라고 단정하지 않는다.
 *  4. NOTAM · NAVAREA 발사체 낙하 · 위험구역 — 탄도미사일 · 발사체 · 낙하물 · 재진입 · 우주발사
 *     키워드를 가진 공역 · 해역 경보를 글로벌 사전 징후로 묶는다.
 *
 * 하지 않는 것: 「곧 발사한다」 「핵실험이다」 같은 단정 · 예측 · 점수. 보도와 센서가 실제로
 * 말한 사실까지만 적는다.
 */

import type { Geometry } from "geojson";
import { haversineKm } from "@/lib/vesselIncidentMatch";
import { officialSiteFromUrl } from "@/lib/officialSites";
import type { MilitaryAircraft } from "@/data/geoTypes";

/* ───────────────────────── 1. 전략 정찰 · 핵지휘기 (ADS-B) ───────────────────────── */

export type StrategicReconKind = "cobra-ball" | "constant-phoenix" | "mercury";

export type StrategicReconAircraftDef = {
  id: StrategicReconKind;
  /** ICAO type designator */
  typeDesignator: string;
  labelKo: string;
  labelEn: string;
  missionKo: string;
  missionEn: string;
};

export const STRATEGIC_RECON_AIRCRAFT: readonly StrategicReconAircraftDef[] = [
  {
    id: "cobra-ball",
    typeDesignator: "RC-135S",
    labelKo: "RC-135S 코브라볼",
    labelEn: "RC-135S Cobra Ball",
    missionKo: "탄도미사일 발사 추적 · 광학 정찰",
    missionEn: "Ballistic missile launch tracking / optical ISR",
  },
  {
    id: "constant-phoenix",
    typeDesignator: "WC-135R",
    labelKo: "WC-135R 콘스턴트 피닉스",
    labelEn: "WC-135R Constant Phoenix",
    missionKo: "대기 방사성 물질 포집",
    missionEn: "Atmospheric radioactivity collection",
  },
  {
    id: "mercury",
    typeDesignator: "E-6B",
    labelKo: "E-6B 머큐리",
    labelEn: "E-6B Mercury",
    missionKo: "핵 지휘통제 · 공중 지휘소(TACAMO)",
    missionEn: "Nuclear command and control / airborne command post (TACAMO)",
  },
];

/** type designator 정규화 — 대문자 영숫자만 */
function normType(value: string | null | undefined): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const TYPE_MATCHERS: ReadonlyArray<{ id: StrategicReconKind; re: RegExp }> = [
  { id: "cobra-ball", re: /^RC135S\d*$/ },
  { id: "constant-phoenix", re: /^WC135[RCW]?\d*$/ },
  { id: "mercury", re: /^E6(?:B)?\d*$/ },
];

/**
 * 콜사인 · 등록번호만으로 보는 보조 규칙. 기종 코드가 비어 있는 ADS-B 표본을 위해 둔다.
 * E-6B는 콜사인만으로 특정하지 않는다 — TACAMO 계열 콜사인은 다른 기체에도 붙는다.
 */
const CALLSIGN_MATCHERS: ReadonlyArray<{ id: StrategicReconKind; re: RegExp }> = [
  { id: "cobra-ball", re: /\bCOBRA\s?BALL\b|\bCOBRA\s?\d{1,3}\b/ },
  { id: "constant-phoenix", re: /\bCONSTANT\s?PHOENIX\b|\bWC-?135\b/ },
];

export type StrategicReconAircraftHit = {
  id: StrategicReconKind;
  typeDesignator: string;
  labelKo: string;
  labelEn: string;
  missionKo: string;
  missionEn: string;
  matchedBy: "type" | "callsign";
  matchedValue: string;
};

export function strategicReconById(id: StrategicReconKind): StrategicReconAircraftDef | null {
  return STRATEGIC_RECON_AIRCRAFT.find((d) => d.id === id) ?? null;
}

/**
 * ADS-B 기체 한 대가 전략 정찰 · 핵지휘기인가.
 * type designator를 먼저 보고, 비어 있으면 콜사인 · 등록번호로만 보조 판별한다.
 */
export function identifyStrategicReconAircraft(
  aircraft: Pick<MilitaryAircraft, "type" | "callsign" | "registration">,
): StrategicReconAircraftHit | null {
  const t = normType(aircraft.type);
  if (t) {
    for (const m of TYPE_MATCHERS) {
      if (m.re.test(t)) {
        const def = strategicReconById(m.id);
        if (!def) continue;
        return {
          id: def.id,
          typeDesignator: def.typeDesignator,
          labelKo: def.labelKo,
          labelEn: def.labelEn,
          missionKo: def.missionKo,
          missionEn: def.missionEn,
          matchedBy: "type",
          matchedValue: aircraft.type ?? def.typeDesignator,
        };
      }
    }
  }
  const raw = `${aircraft.callsign ?? ""} ${aircraft.registration ?? ""}`.toUpperCase();
  if (raw.trim()) {
    for (const m of CALLSIGN_MATCHERS) {
      if (m.re.test(raw)) {
        const def = strategicReconById(m.id);
        if (!def) continue;
        return {
          id: def.id,
          typeDesignator: def.typeDesignator,
          labelKo: def.labelKo,
          labelEn: def.labelEn,
          missionKo: def.missionKo,
          missionEn: def.missionEn,
          matchedBy: "callsign",
          matchedValue: raw.trim(),
        };
      }
    }
  }
  return null;
}

/** 응답 기체에 전략 정찰 분류를 붙인다. 이미 붙은 값은 그대로 둔다. */
export function tagStrategicReconAircraft<T extends MilitaryAircraft>(
  aircraft: readonly T[],
): T[] {
  return aircraft.map((ac) => {
    if (ac.strategicRecon !== undefined) return ac;
    const hit = identifyStrategicReconAircraft(ac);
    return hit ? { ...ac, strategicRecon: hit.id } : ac;
  });
}

export type StrategicReconContact = {
  id: StrategicReconKind;
  labelKo: string;
  labelEn: string;
  missionKo: string;
  missionEn: string;
  hex: string;
  callsign: string | null;
  type: string | null;
  lat: number;
  lng: number;
  altitude: number | null;
  groundSpeed: number | null;
  matchedBy: "type" | "callsign";
  matchedValue: string;
};

/**
 * 전 세계 어디든 지금 ADS-B에 잡힌 전략 정찰 · 핵지휘기 목록.
 * 위치 스냅샷이며 출동 시각 · 임무 목적 · 목적지는 말하지 않는다.
 */
export function strategicReconContacts(
  aircraft: readonly MilitaryAircraft[] | null | undefined,
): StrategicReconContact[] {
  if (!aircraft || aircraft.length === 0) return [];
  const out: StrategicReconContact[] = [];
  for (const ac of aircraft) {
    if (!Number.isFinite(ac.lat) || !Number.isFinite(ac.lng)) continue;
    const hit = identifyStrategicReconAircraft(ac);
    if (!hit) continue;
    out.push({
      id: hit.id,
      labelKo: hit.labelKo,
      labelEn: hit.labelEn,
      missionKo: hit.missionKo,
      missionEn: hit.missionEn,
      hex: ac.hex,
      callsign: ac.callsign?.trim() || null,
      type: ac.type?.trim() || null,
      lat: ac.lat,
      lng: ac.lng,
      altitude: ac.altitude != null && Number.isFinite(ac.altitude) ? ac.altitude : null,
      groundSpeed: ac.groundSpeed != null && Number.isFinite(ac.groundSpeed) ? ac.groundSpeed : null,
      matchedBy: hit.matchedBy,
      matchedValue: hit.matchedValue,
    });
  }
  return out;
}

/* ───────────────────────── 2. 글로벌 탄도미사일 · ICBM 발사 교차확인 ───────────────────────── */

export type BallisticActorId =
  | "russia"
  | "china"
  | "north-korea"
  | "iran"
  | "houthis"
  | "united-states"
  | "india"
  | "pakistan"
  | "israel"
  | "unknown";

export type BallisticSignalClass = "icbm" | "slbm" | "irbm" | "mrbm" | "srbm" | "hypersonic" | "ballistic";

export type BallisticActorDef = {
  id: BallisticActorId;
  labelKo: string;
  labelEn: string;
  /** 행위자 · 국가를 가리키는 말 */
  actorRe: RegExp;
};

/** 국가 · 행위자. 무기 이름은 아래 WEAPONS에서 따로 찾는다. */
export const BALLISTIC_ACTORS: readonly BallisticActorDef[] = [
  {
    id: "russia",
    labelKo: "러시아",
    labelEn: "Russia",
    actorRe: /\b(russia|russian|kremlin|moscow|putin)\b|러시아|크렘린|모스크바/i,
  },
  {
    id: "china",
    labelKo: "중국",
    labelEn: "China",
    actorRe: /\b(china|chinese|pla|beijing|xi jinping)\b|중국|베이징|인민해방군/i,
  },
  {
    id: "north-korea",
    labelKo: "북한",
    labelEn: "North Korea",
    actorRe: /\b(north korea|north korean|dprk|pyongyang|kim jong[ -]?un|kcna)\b|북한|북조선|평양|조선중앙통신/i,
  },
  {
    id: "iran",
    labelKo: "이란",
    labelEn: "Iran",
    actorRe: /\b(iran|iranian|irgc|tehran|revolutionary guard)\b|이란|테헤란|혁명수비대/i,
  },
  {
    id: "houthis",
    labelKo: "후티",
    labelEn: "Houthis",
    actorRe: /\b(houthi|houthis|ansarullah|ansar allah)\b|후티/i,
  },
  {
    id: "united-states",
    labelKo: "미국",
    labelEn: "United States",
    actorRe: /\b(united states|u\.s\.|usaf|usstratcom|stratcom|pentagon|vandenberg|minuteman)\b|미국|미\s?전략사령부|밴덴버그/i,
  },
  {
    id: "india",
    labelKo: "인도",
    labelEn: "India",
    actorRe: /\b(india|indian|drdo)\b|인도/i,
  },
  {
    id: "pakistan",
    labelKo: "파키스탄",
    labelEn: "Pakistan",
    actorRe: /\b(pakistan|pakistani|ispr)\b|파키스탄/i,
  },
  {
    id: "israel",
    labelKo: "이스라엘",
    labelEn: "Israel",
    actorRe: /\b(israel|israeli|idf)\b|이스라엘/i,
  },
];

export type BallisticWeaponDef = {
  id: string;
  labelKo: string;
  labelEn: string;
  actorId: BallisticActorId;
  signalClass: BallisticSignalClass;
  re: RegExp;
};

/** 무기 체계 이름 — 보도에 실제로 나오는 표기만. 이름이 없어도 「탄도미사일」 낱말로 잡는다. */
export const BALLISTIC_WEAPONS: readonly BallisticWeaponDef[] = [
  // Russia
  { id: "rs-24-yars", labelKo: "야르스", labelEn: "Yars", actorId: "russia", signalClass: "icbm", re: /\b(yars|rs-?24|rt-?2pm2)\b|야르스/i },
  { id: "rs-28-sarmat", labelKo: "사르마트", labelEn: "Sarmat", actorId: "russia", signalClass: "icbm", re: /\b(sarmat|rs-?28)\b|사르마트/i },
  { id: "oreshnik", labelKo: "오레시니크", labelEn: "Oreshnik", actorId: "russia", signalClass: "irbm", re: /\b(oreshnik|orechnik)\b|오레시니크/i },
  { id: "rs-26-rubezh", labelKo: "루베즈", labelEn: "Rubezh", actorId: "russia", signalClass: "icbm", re: /\b(rubezh|rs-?26)\b|루베즈/i },
  { id: "topol", labelKo: "토폴", labelEn: "Topol", actorId: "russia", signalClass: "icbm", re: /\b(topol|ss-?27|rs-?12m)\b|토폴/i },
  { id: "bulava", labelKo: "불라바", labelEn: "Bulava", actorId: "russia", signalClass: "slbm", re: /\b(bulava|rsm-?56)\b|불라바/i },
  { id: "sineva", labelKo: "시네바", labelEn: "Sineva", actorId: "russia", signalClass: "slbm", re: /\b(sineva|r-?29|rsm-?54)\b|시네바/i },
  { id: "iskander", labelKo: "이스칸데르", labelEn: "Iskander", actorId: "russia", signalClass: "srbm", re: /\b(iskander|9m72[39])\b|이스칸데르/i },
  { id: "avangard", labelKo: "아방가르드", labelEn: "Avangard", actorId: "russia", signalClass: "hypersonic", re: /\b(avangard)\b|아방가르드/i },
  // China
  { id: "df-41", labelKo: "DF-41", labelEn: "DF-41", actorId: "china", signalClass: "icbm", re: /\bdf-?41\b/i },
  { id: "df-31", labelKo: "DF-31", labelEn: "DF-31", actorId: "china", signalClass: "icbm", re: /\bdf-?31[a-z]?\b/i },
  { id: "df-26", labelKo: "DF-26", labelEn: "DF-26", actorId: "china", signalClass: "irbm", re: /\bdf-?26\b/i },
  { id: "df-21", labelKo: "DF-21", labelEn: "DF-21", actorId: "china", signalClass: "mrbm", re: /\bdf-?21[a-z]?\b/i },
  { id: "df-17", labelKo: "DF-17", labelEn: "DF-17", actorId: "china", signalClass: "hypersonic", re: /\bdf-?17\b/i },
  { id: "df-16", labelKo: "DF-16", labelEn: "DF-16", actorId: "china", signalClass: "srbm", re: /\bdf-?16\b/i },
  { id: "df-15", labelKo: "DF-15", labelEn: "DF-15", actorId: "china", signalClass: "srbm", re: /\bdf-?15\b/i },
  { id: "jl-3", labelKo: "JL-3", labelEn: "JL-3", actorId: "china", signalClass: "slbm", re: /\bjl-?[23]\b/i },
  // North Korea
  { id: "hwasong-18", labelKo: "화성-18", labelEn: "Hwasong-18", actorId: "north-korea", signalClass: "icbm", re: /\bhwasong[ -]?18\b|화성[- ]?18/i },
  { id: "hwasong-17", labelKo: "화성-17", labelEn: "Hwasong-17", actorId: "north-korea", signalClass: "icbm", re: /\bhwasong[ -]?17\b|화성[- ]?17/i },
  { id: "hwasong-19", labelKo: "화성-19", labelEn: "Hwasong-19", actorId: "north-korea", signalClass: "icbm", re: /\bhwasong[ -]?19\b|화성[- ]?19/i },
  { id: "kn-23", labelKo: "KN-23", labelEn: "KN-23", actorId: "north-korea", signalClass: "srbm", re: /\bkn-?2[3-8]\b/i },
  { id: "pukguksong", labelKo: "북극성", labelEn: "Pukguksong", actorId: "north-korea", signalClass: "slbm", re: /\bpukguksong\b|북극성/i },
  // Iran
  { id: "kheibar-shekan", labelKo: "케이바르 셰칸", labelEn: "Kheibar Shekan", actorId: "iran", signalClass: "mrbm", re: /\bkheibar\s?shekan\b|케이바르\s?셰칸/i },
  { id: "fattah", labelKo: "파타", labelEn: "Fattah", actorId: "iran", signalClass: "hypersonic", re: /\bfattah\b|파타/i },
  { id: "emad", labelKo: "에마드", labelEn: "Emad", actorId: "iran", signalClass: "mrbm", re: /\bemad\b|에마드/i },
  { id: "sejjil", labelKo: "세질", labelEn: "Sejjil", actorId: "iran", signalClass: "mrbm", re: /\bsejjil\b|세질/i },
  { id: "khorramshahr", labelKo: "호람샤흐르", labelEn: "Khorramshahr", actorId: "iran", signalClass: "mrbm", re: /\bkhorramshahr\b|호람샤흐르/i },
  { id: "ghadr", labelKo: "가드르", labelEn: "Ghadr", actorId: "iran", signalClass: "mrbm", re: /\bghadr\b|가드르/i },
  { id: "shahab", labelKo: "샤하브", labelEn: "Shahab", actorId: "iran", signalClass: "mrbm", re: /\bshahab\b|샤하브/i },
  { id: "zolfaghar", labelKo: "졸피가르", labelEn: "Zolfaghar", actorId: "iran", signalClass: "srbm", re: /\bzolfaghar\b|졸피가르/i },
  // Houthis
  { id: "palestine-2", labelKo: "팔레스타인-2", labelEn: "Palestine-2", actorId: "houthis", signalClass: "hypersonic", re: /\bpalestine[ -]?2\b|팔레스타인[- ]?2/i },
  { id: "aasef", labelKo: "아세프", labelEn: "Aasef", actorId: "houthis", signalClass: "ballistic", re: /\baasef\b|아세프/i },
  // United States
  { id: "minuteman-3", labelKo: "미니트맨 III", labelEn: "Minuteman III", actorId: "united-states", signalClass: "icbm", re: /\bminuteman\s?(?:iii|3|ii)?\b|lGM-?30/i },
  { id: "trident-2", labelKo: "트라이던트 II", labelEn: "Trident II", actorId: "united-states", signalClass: "slbm", re: /\btrident\s?(?:ii|2|d5)\b/i },
  { id: "sentinel", labelKo: "센티널", labelEn: "Sentinel", actorId: "united-states", signalClass: "icbm", re: /\bsentinel\b|lGM-?35/i },
  // India
  { id: "agni", labelKo: "아그니", labelEn: "Agni", actorId: "india", signalClass: "ballistic", re: /\bagni[- ]?[1-6ivx]*\b|아그니/i },
  { id: "k-4", labelKo: "K-4", labelEn: "K-4", actorId: "india", signalClass: "slbm", re: /\bk-?4\b/i },
  { id: "shaurya", labelKo: "사우리아", labelEn: "Shaurya", actorId: "india", signalClass: "srbm", re: /\bshaurya\b|사우리아/i },
  // Pakistan
  { id: "shaheen", labelKo: "샤힌", labelEn: "Shaheen", actorId: "pakistan", signalClass: "mrbm", re: /\bshaheen\b|샤힌/i },
  { id: "ghauri", labelKo: "가우리", labelEn: "Ghauri", actorId: "pakistan", signalClass: "mrbm", re: /\bghauri\b|가우리/i },
  { id: "ababeel", labelKo: "아바빌", labelEn: "Ababeel", actorId: "pakistan", signalClass: "mrbm", re: /\bababeel\b|아바빌/i },
  // Israel
  { id: "jericho", labelKo: "예리코", labelEn: "Jericho", actorId: "israel", signalClass: "ballistic", re: /\bjericho\b|예리코/i },
];

/** 탄도미사일 · ICBM 계열 낱말 */
export const BALLISTIC_MISSILE_RE =
  /\b(ballistic\s+missiles?|intercontinental\s+ballistic|icbm|irbm|slbm|srbm|mrbm|quasi[-\s]?ballistic|hypersonic\s+(?:missile|glide\s+vehicle|boost[-\s]?glide)|re-?entry\s+vehicle)\b|탄도\s?미사일|탄도탄|대륙간\s?탄도|잠수함\s?발사\s?탄도|극초음속\s?(?:미사일|활공체)/i;

/** 실제로 발사했다는 동사 — 예고 · 계획이 아니라 완료된 발사만 */
export const BALLISTIC_LAUNCH_VERB_RE =
  /\b(test[-\s]?(?:fired?|fires?|launch\w*|flight|flies|flew)|launch(?:ed|es|ing)?|fired?|fires|firing|splash(?:ed|down)?|impact(?:ed|s)?|blasted\s+off|lifted\s+off)\b|발사|시험\s?발사|쏘아\s?올렸|쐈다|날아가/i;

/** 추정 · 예고 · 전망 — 아직 벌어지지 않은 이야기는 발사 보도로 세지 않는다 */
const BALLISTIC_SPECULATIVE_RE =
  /\b(will|would|could|may|might|expected\s+to|set\s+to|plan(?:s|ned|ning)?|prepar\w*|warns?|threat(?:ens?|ened)?|possible|possibly|reportedly\s+(?:may|might|could)|rumou?rs?|unconfirmed|unverified|alleged|speculat\w*|what\s+if)\b|계획|예정|검토|할\s?수|가능성|미확인|추정|루머|카더라/i;

/** 부인 · 부정 — 「발사하지 않았다」 「발사 없음」은 발사 사건이 아니다 */
const BALLISTIC_NEGATED_RE =
  /\b(did\s+not|has\s+not|have\s+not|had\s+not|never|den(?:y|ies|ied)|reject(?:s|ed|ing)?|no\s+(?:launch|test|firing|missile)|without\s+(?:launching|firing|a\s+launch))\b|부인|하지\s?않|발사가\s?없|발사\s?없/i;

/** 방어 · 요격 문구 — 발사 사건이 아니다 */
const BALLISTIC_NOT_LAUNCH_RE =
  /\b(intercept\w*|shot\s+down|shoot\s+down|downed|air\s?defen[cs]e|missile\s+defen[cs]e)\b|요격|격추|방공|방어\s?체계/i;

/**
 * 공식 국방부 · 군 발표로 보는 출처 — 정부 · 군 공보실. 국영 통신(KCNA·TASS 등)은 여기 넣지 않는다.
 * (그들은 당사자 발표 = Tier 3이며, 외신 교차확인이 붙어야 Flash로 간다.)
 */
const OFFICIAL_DEFENSE_RE = new RegExp(
  [
    String.raw`\b(?:ministry\s+of\s+(?:national\s+)?defen[cs]e|defen[cs]e\s+(?:ministry|department|headquarters)|national\s+defen[cs]e\s+ministry|department of defense|dept\.? of defense|dod|mod|mnd|joint chiefs(?: of staff)?|jcs|general staff|armed forces|defen[cs]e forces|strategic command|stratcom|usstratcom|norad|centcom|indopacom|eucom|africom|pentagon|drdo|ispr|irgc|revolutionary guards?|military spokesperson|defence hq)\b`,
    String.raw`합참|합동참모본부|국방부|국방성|방위성|방위대신|통합막료감부|자위대|전략사령부|미\s?전략사령부|인민해방군|동부전구|군\s?당국|국방\s?당국|군\s?대변인`,
  ].join("|"),
  "i",
);

/** 본문이 국방부 · 군 당국 발표를 인용하는가 */
const OFFICIAL_CITATION_RE = new RegExp(
  [
    String.raw`\b(?:defen[cs]e\s+ministry|ministry of defen[cs]e|defen[cs]e\s+department|joint chiefs|general staff|armed forces|strategic command|stratcom|pentagon|military\s+said|defen[cs]e\s+official|military\s+spokesperson|drdo|ispr|irgc)\b\s*(?:said|says|announced|confirmed|stated|reported)?`,
    String.raw`(?:국방부|국방성|합참|합동참모본부|방위성|자위대|전략사령부|군\s?당국|군\s?대변인|인민해방군).{0,10}(?:발표|밝혔|확인|공식)`,
  ].join("|"),
  "i",
);

/** Tier 1 통신 · 주요 외신으로 보는 출처 (mediaTiers와 별개로 발사 교차확인용 최소 목록) */
const TIER1_LAUNCH_WIRE_RE =
  /\b(reuters|associated press|ap\b|afp|agence france|bloomberg|bbc|the guardian|new york times|washington post|wall street journal|wsj|financial times|kyodo|jiji|yonhap|연합뉴스)\b/i;

export type BallisticLaunchEvidence = {
  title: string;
  summary?: string | null;
  publisher?: string | null;
  source?: string | null;
  link?: string | null;
  /** mediaTiers 등급 — 1·2·3 */
  trustTier?: number | null;
  outletVetted?: boolean | null;
  /** 호출자가 이미 공식 발표임을 확인한 경우 */
  official?: boolean | null;
  /** 속보 클러스터 확인 상태 */
  verdict?: "confirmed" | "likely" | "solo" | "nodata" | null;
  tier1Confirmed?: boolean | null;
  independentCount?: number | null;
  /** 발행 시각(epoch ms) — 중복 알림 키에만 쓴다 */
  at?: number | null;
};

export type BallisticLaunchReason = "official" | "cross-verified" | "unverified-source";

export type BallisticLaunchAssessment = {
  /** Flash 분류 · 신호 이름 */
  kind: "ballistic_icbm";
  /** Flash 허용 여부 — 공식 발표 또는 Tier 1 교차확인만 true */
  allowed: boolean;
  reason: BallisticLaunchReason;
  actor: { id: BallisticActorId; ko: string; en: string };
  weapons: BallisticWeaponDef[];
  signalClass: BallisticSignalClass;
  sourceCount: number;
  officialCount: number;
  tier1Count: number;
  dedupeKey: string;
  titleKo: string;
  titleEn: string;
};

function publisherKeyOf(ev: BallisticLaunchEvidence): string {
  return (ev.publisher ?? ev.source ?? "")
    .toLowerCase()
    .replace(/\b(news|the|world|international|online|co\.?|ltd\.?)\b/g, " ")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
}

function isOfficialDefenseEvidence(ev: BallisticLaunchEvidence, blob: string): boolean {
  if (ev.official === true) return true;
  const names = `${ev.publisher ?? ""} ${ev.source ?? ""}`.trim();
  if (names && OFFICIAL_DEFENSE_RE.test(names)) return true;
  if (ev.link) {
    const site = officialSiteFromUrl(ev.link);
    if (site?.kind === "military") return true;
    if (site && OFFICIAL_DEFENSE_RE.test(names)) return true;
  }
  // Tier 1 · 2 매체가 국방부 · 군 당국 발표를 직접 인용한 기사
  const vettedTier = ev.trustTier === 1 || ev.trustTier === 2 || ev.outletVetted === true;
  if (vettedTier && OFFICIAL_CITATION_RE.test(blob)) return true;
  return false;
}

function isTier1Outlet(ev: BallisticLaunchEvidence): boolean {
  if (ev.trustTier === 1) return true;
  const names = `${ev.publisher ?? ""} ${ev.source ?? ""}`.trim();
  return names !== "" && TIER1_LAUNCH_WIRE_RE.test(names);
}

function detectSignalClass(
  text: string,
  weapons: readonly BallisticWeaponDef[],
): BallisticSignalClass | null {
  if (weapons.length > 0) return weapons[0].signalClass;
  if (/\bicbm\b|intercontinental|대륙간/i.test(text)) return "icbm";
  if (/\bslbm\b|submarine[-\s]?launched|잠수함/i.test(text)) return "slbm";
  if (/\birbm\b|intermediate[-\s]?range/i.test(text)) return "irbm";
  if (/\bmrbm\b|medium[-\s]?range/i.test(text)) return "mrbm";
  if (/\bsrbm\b|short[-\s]?range/i.test(text)) return "srbm";
  if (/hypersonic|극초음속/i.test(text)) return "hypersonic";
  if (BALLISTIC_MISSILE_RE.test(text)) return "ballistic";
  return null;
}

const SIGNAL_CLASS_LABEL: Record<BallisticSignalClass, { ko: string; en: string }> = {
  icbm: { ko: "ICBM", en: "ICBM" },
  slbm: { ko: "SLBM", en: "SLBM" },
  irbm: { ko: "IRBM", en: "IRBM" },
  mrbm: { ko: "MRBM", en: "MRBM" },
  srbm: { ko: "SRBM", en: "SRBM" },
  hypersonic: { ko: "극초음속 미사일", en: "Hypersonic missile" },
  ballistic: { ko: "탄도미사일", en: "Ballistic missile" },
};

/**
 * 탄도미사일 · ICBM 발사 보도 한 묶음을 심사한다.
 *
 * - 사건을 가리키는 보도(발사 사실 + 탄도 · 무기 이름)가 아니면 null.
 * - 「공식 국방부 · 군 발표」 또는 「확인된 교차보도(Tier 1 + 독립 매체 2곳 이상)」만 allowed=true.
 * - 단독 보도 · 당사자 발표만(Tier 3) · 미검증 · 루머 · 추정은 allowed=false.
 * - 어떤 입력에도 「곧 쏠 것이다」 같은 예측은 반환하지 않는다.
 */
export function assessGlobalBallisticLaunch(
  evidence: readonly BallisticLaunchEvidence[] | null | undefined,
): BallisticLaunchAssessment | null {
  if (!evidence || evidence.length === 0) return null;

  const relevant: Array<{ ev: BallisticLaunchEvidence; blob: string; weapons: BallisticWeaponDef[] }> = [];
  for (const ev of evidence) {
    if (!ev || typeof ev.title !== "string") continue;
    const blob = `${ev.title} ${ev.summary ?? ""}`.trim();
    if (!blob) continue;
    // 추정 · 예고 · 부인은 제목에서 본다 — 본문의 평범한 "could" 같은 표현으로 실제 발사 보도를 놓치지 않게
    if (BALLISTIC_SPECULATIVE_RE.test(ev.title)) continue;
    if (BALLISTIC_NEGATED_RE.test(ev.title)) continue;
    if (BALLISTIC_NOT_LAUNCH_RE.test(blob)) continue;
    const weapons = BALLISTIC_WEAPONS.filter((w) => w.re.test(blob));
    const namedMissile = weapons.length > 0;
    if (!namedMissile && !BALLISTIC_MISSILE_RE.test(blob)) continue;
    const hasLaunchVerb = BALLISTIC_LAUNCH_VERB_RE.test(blob);
    // 무기 이름만 있고 발사 동사가 없으면 발사 사건이 아니다(배치 · 열람 · 협상 등)
    if (!hasLaunchVerb) continue;
    relevant.push({ ev, blob, weapons });
  }
  if (relevant.length === 0) return null;

  const combined = relevant.map((r) => r.blob).join(" ");
  const weapons = dedupeWeapons(relevant.flatMap((r) => r.weapons));
  const signalClass = detectSignalClass(combined, weapons) ?? "ballistic";

  // 행위자 — 무기에서 먼저, 없으면 본문
  let actor: BallisticActorDef | null = null;
  if (weapons.length > 0) {
    actor = BALLISTIC_ACTORS.find((a) => a.id === weapons[0].actorId) ?? null;
  }
  if (!actor) actor = BALLISTIC_ACTORS.find((a) => a.actorRe.test(combined)) ?? null;
  const actorInfo = actor
    ? { id: actor.id, ko: actor.labelKo, en: actor.labelEn }
    : { id: "unknown" as const, ko: "발사 주체 미상", en: "Actor not stated" };

  // 출처 심사 — 매체 단위로 센다(같은 매체의 기사 여러 건은 한 곳)
  const seenKeys = new Set<string>();
  const seenPublishers = new Set<string>();
  const seenTier1Publishers = new Set<string>();
  const seenOfficialPublishers = new Set<string>();
  const seenIndependentPublishers = new Set<string>();
  let sourceCount = 0;
  let confirmedVerdict = false;
  let tier1Confirmed = false;
  for (const { ev, blob } of relevant) {
    if (ev.verdict === "confirmed") confirmedVerdict = true;
    if (ev.tier1Confirmed === true) tier1Confirmed = true;
    const key = `${publisherKeyOf(ev)}|${ev.title.trim().toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const pub = publisherKeyOf(ev) || key;
    if (!seenPublishers.has(pub)) {
      seenPublishers.add(pub);
      sourceCount += 1;
    }
    if (isOfficialDefenseEvidence(ev, blob)) seenOfficialPublishers.add(pub);
    if (isTier1Outlet(ev)) seenTier1Publishers.add(pub);
    if (ev.trustTier === 1 || ev.trustTier === 2 || ev.outletVetted === true || isTier1Outlet(ev)) {
      seenIndependentPublishers.add(pub);
    }
  }
  const officialCount = seenOfficialPublishers.size;
  const tier1Count = seenTier1Publishers.size;
  const tier1IndependentCount = seenIndependentPublishers.size;
  // 클러스터 판정이 독립 매체 수를 들고 오면 그 값을 쓴다(더 보수적으로 큰 쪽).
  const reportedIndependent = Math.max(
    0,
    ...relevant.map((r) =>
      typeof r.ev.independentCount === "number" && Number.isFinite(r.ev.independentCount)
        ? r.ev.independentCount
        : 0,
    ),
  );
  const independentCount = Math.max(tier1IndependentCount, reportedIndependent);

  let allowed = false;
  let reason: BallisticLaunchReason = "unverified-source";
  if (officialCount > 0) {
    allowed = true;
    reason = "official";
  } else if (
    confirmedVerdict ||
    (tier1Confirmed && (independentCount >= 2 || tier1Count >= 2)) ||
    tier1Count >= 2
  ) {
    allowed = true;
    reason = "cross-verified";
  }

  const classLabel = SIGNAL_CLASS_LABEL[signalClass];
  const reasonKo = reason === "official" ? "공식 발표" : reason === "cross-verified" ? "교차확인" : "미검증 · 단독";
  const reasonEn = reason === "official" ? "official announcement" : reason === "cross-verified" ? "cross-verified" : "unverified / single source";
  const weaponKo = weapons.length > 0 ? ` ${weapons[0].labelKo}` : "";
  const weaponEn = weapons.length > 0 ? ` ${weapons[0].labelEn}` : "";
  const titleKo = `${actorInfo.ko}${weaponKo} ${classLabel.ko} 발사 — ${reasonKo}`;
  const titleEn = `${actorInfo.en}${weaponEn} ${classLabel.en.toLowerCase()} launch — ${reasonEn}`;

  const at = Math.max(0, ...relevant.map((r) => (typeof r.ev.at === "number" && Number.isFinite(r.ev.at) ? r.ev.at : 0)));
  const bucket = at > 0 ? Math.floor(at / (6 * 3_600_000)) : 0;
  const dedupeKey = `ballistic_icbm:${actorInfo.id}:${weapons[0]?.id ?? signalClass}:${bucket}`;

  return {
    kind: "ballistic_icbm",
    allowed,
    reason,
    actor: actorInfo,
    weapons,
    signalClass,
    sourceCount,
    officialCount,
    tier1Count,
    dedupeKey,
    titleKo,
    titleEn,
  };
}

function dedupeWeapons(list: readonly BallisticWeaponDef[]): BallisticWeaponDef[] {
  const seen = new Set<string>();
  const out: BallisticWeaponDef[] = [];
  for (const w of list) {
    if (seen.has(w.id)) continue;
    seen.add(w.id);
    out.push(w);
  }
  return out;
}

/** 이 발사 보도가 「탄도미사일 · ICBM 발사」 낱말을 담은 사건인가(Flash 심사 전의 거친 판별) */
export function isBallisticLaunchText(text: string | null | undefined): boolean {
  const blob = (text ?? "").trim();
  if (!blob) return false;
  if (BALLISTIC_NOT_LAUNCH_RE.test(blob)) return false;
  if (BALLISTIC_SPECULATIVE_RE.test(blob)) return false;
  if (BALLISTIC_NEGATED_RE.test(blob)) return false;
  if (!BALLISTIC_LAUNCH_VERB_RE.test(blob)) return false;
  return BALLISTIC_MISSILE_RE.test(blob) || BALLISTIC_WEAPONS.some((w) => w.re.test(blob));
}

/** 탄도미사일 · ICBM 계열 주제인가(발사 여부 · 추정 여부와 무관) — 추정 · 예고 제목을 걸러낼 때 쓴다 */
export function isBallisticMissileTopicText(text: string | null | undefined): boolean {
  const blob = (text ?? "").trim();
  if (!blob) return false;
  if (BALLISTIC_NOT_LAUNCH_RE.test(blob)) return false;
  return BALLISTIC_MISSILE_RE.test(blob) || BALLISTIC_WEAPONS.some((w) => w.re.test(blob));
}

/* ───────────────────────── 3. 핵실험장 USGS 천발 지진파 ───────────────────────── */

export type NuclearSiteKind = "test-site" | "enrichment";

export type NuclearTestSite = {
  id: string;
  nameKo: string;
  nameEn: string;
  countryKo: string;
  countryEn: string;
  lat: number;
  lng: number;
  /** 이 반경 안의 천발 지진을 그 시설 인근으로 본다(km) */
  radiusKm: number;
  kind: NuclearSiteKind;
};

/** 주요 핵실험장 · 핵시설 — 공개된 대표 좌표(대략 중심) */
export const NUCLEAR_TEST_SITES: readonly NuclearTestSite[] = [
  { id: "punggye-ri", nameKo: "풍계리 핵시험장", nameEn: "Punggye-ri Nuclear Test Site", countryKo: "북한", countryEn: "North Korea", lat: 41.28, lng: 129.08, radiusKm: 25, kind: "test-site" },
  { id: "novaya-zemlya", nameKo: "노바야젬랴 핵시험장", nameEn: "Novaya Zemlya Test Site", countryKo: "러시아", countryEn: "Russia", lat: 74.0, lng: 55.5, radiusKm: 120, kind: "test-site" },
  { id: "lop-nur", nameKo: "롭누르 핵시험장", nameEn: "Lop Nur Nuclear Test Site", countryKo: "중국", countryEn: "China", lat: 41.5, lng: 88.7, radiusKm: 120, kind: "test-site" },
  { id: "nevada-nts", nameKo: "네바다 핵시험장", nameEn: "Nevada National Security Site", countryKo: "미국", countryEn: "United States", lat: 37.07, lng: -116.05, radiusKm: 70, kind: "test-site" },
  { id: "pokhran", nameKo: "포카란 핵시험장", nameEn: "Pokhran Test Range", countryKo: "인도", countryEn: "India", lat: 27.1, lng: 71.8, radiusKm: 40, kind: "test-site" },
  { id: "chagai", nameKo: "차가이 핵시험장", nameEn: "Chagai (Ras Koh) Test Site", countryKo: "파키스탄", countryEn: "Pakistan", lat: 28.9, lng: 64.6, radiusKm: 60, kind: "test-site" },
  { id: "semipalatinsk", nameKo: "세미팔라틴스크 핵시험장", nameEn: "Semipalatinsk Test Site", countryKo: "카자흐스탄", countryEn: "Kazakhstan", lat: 50.0, lng: 79.0, radiusKm: 120, kind: "test-site" },
  { id: "natanz", nameKo: "나탄즈 농축시설", nameEn: "Natanz Enrichment Site", countryKo: "이란", countryEn: "Iran", lat: 33.72, lng: 51.73, radiusKm: 25, kind: "enrichment" },
  { id: "fordow", nameKo: "포르도 농축시설", nameEn: "Fordow Enrichment Site", countryKo: "이란", countryEn: "Iran", lat: 34.885, lng: 50.995, radiusKm: 15, kind: "enrichment" },
];

/** 핵실험장 천발 지진으로 보는 깊이 상한(km) */
export const NUCLEAR_SEISMIC_MAX_DEPTH_KM = 2;
/** 핵실험장 천발 지진으로 보는 최소 규모 */
export const NUCLEAR_SEISMIC_MIN_MAG = 4.0;

/** 단정하지 않는 관측 신호 문구 — 지진파가 잡혔다는 사실까지만 */
export const NUCLEAR_SEISMIC_SIGNAL_TEXT = {
  ko: "지진파 포착 · 핵실험 여부 공식 확인 대기",
  en: "Seismic waves detected · awaiting official confirmation on whether it was a nuclear test",
} as const;

export type NuclearSeismicQuake = {
  id: string;
  mag: number | null;
  depthKm: number | null;
  timeMs: number;
  lat: number;
  lng: number;
  place?: string | null;
  url?: string | null;
  type?: string | null;
};

export type NuclearTestSeismicSignal = {
  site: NuclearTestSite;
  quake: NuclearSeismicQuake;
  distanceKm: number;
  titleKo: string;
  titleEn: string;
  factKo: string;
  factEn: string;
  dedupeKey: string;
};

function isEarthquakeOnly(type: string | null | undefined): boolean {
  if (!type) return true;
  const t = type.trim().toLowerCase();
  return t === "" || t === "earthquake";
}

function utcStamp(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function nearestNuclearTestSite(
  lat: number,
  lng: number,
): { site: NuclearTestSite; distanceKm: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: { site: NuclearTestSite; distanceKm: number } | null = null;
  for (const site of NUCLEAR_TEST_SITES) {
    const distanceKm = haversineKm(lat, lng, site.lat, site.lng);
    if (distanceKm > site.radiusKm) continue;
    if (!best || distanceKm < best.distanceKm) best = { site, distanceKm };
  }
  return best;
}

/**
 * USGS 지진 한 건이 핵실험 · 핵시설 인근의 천발 지진(깊이 0~2km · 규모 4.0+)인가.
 * 맞으면 「지진파 포착 · 핵실험 여부 공식 확인 대기」 신호를 돌려준다. 아니면 null.
 * 핵실험이라고 판정하지 않는다 — 자연 지진일 수도 있다.
 */
export function nuclearTestSiteSeismicSignal(
  quake: NuclearSeismicQuake | null | undefined,
): NuclearTestSeismicSignal | null {
  if (!quake || typeof quake !== "object") return null;
  if (!Number.isFinite(quake.lat) || !Number.isFinite(quake.lng)) return null;
  if (quake.depthKm == null || !Number.isFinite(quake.depthKm)) return null;
  if (quake.mag == null || !Number.isFinite(quake.mag)) return null;
  if (quake.depthKm < 0 || quake.depthKm > NUCLEAR_SEISMIC_MAX_DEPTH_KM) return null;
  if (quake.mag < NUCLEAR_SEISMIC_MIN_MAG) return null;
  if (!isEarthquakeOnly(quake.type)) return null;
  const near = nearestNuclearTestSite(quake.lat, quake.lng);
  if (!near) return null;

  const { site, distanceKm } = near;
  const km = Math.round(distanceKm);
  const mag = quake.mag.toFixed(1);
  const depth = quake.depthKm.toFixed(1);
  const when = Number.isFinite(quake.timeMs) ? utcStamp(quake.timeMs) : "시각 미상";
  const whenEn = Number.isFinite(quake.timeMs) ? utcStamp(quake.timeMs) : "time unknown";
  const siteName = site.nameKo || site.nameEn;
  const siteNameEn = site.nameEn || site.nameKo;
  const factKo = `${siteName} 반경 ${km}km 안 USGS 규모 ${mag} · 깊이 ${depth}km 천발 지진(관측 ${when}). ${NUCLEAR_SEISMIC_SIGNAL_TEXT.ko} — 자연 지진인지 다른 원인인지는 미확인입니다.`;
  const factEn = `USGS magnitude ${mag}, depth ${depth} km shallow quake within ${km} km of ${siteNameEn} (observed ${whenEn}). ${NUCLEAR_SEISMIC_SIGNAL_TEXT.en}. Natural quake or another cause is unconfirmed.`;
  return {
    site,
    quake,
    distanceKm,
    titleKo: NUCLEAR_SEISMIC_SIGNAL_TEXT.ko,
    titleEn: NUCLEAR_SEISMIC_SIGNAL_TEXT.en,
    factKo,
    factEn,
    dedupeKey: `usgs-nuclear-site:${site.id}:${quake.id}`,
  };
}

/** 지진 목록에서 핵실험장 · 핵시설 인근 천발 지진만 골라낸다 */
export function nuclearTestSiteSeismicSignals(
  quakes: readonly NuclearSeismicQuake[] | null | undefined,
): NuclearTestSeismicSignal[] {
  if (!quakes || quakes.length === 0) return [];
  const out: NuclearTestSeismicSignal[] = [];
  const seen = new Set<string>();
  for (const q of quakes) {
    const signal = nuclearTestSiteSeismicSignal(q);
    if (!signal) continue;
    if (seen.has(signal.dedupeKey)) continue;
    seen.add(signal.dedupeKey);
    out.push(signal);
  }
  return out;
}

/* ───────────────────────── 4. NOTAM · NAVAREA 발사체 낙하 · 위험구역 ───────────────────────── */

export type LaunchHazardKind = "ballistic" | "space-launch" | "launch-hazard";

const BALLISTIC_HAZARD_RE =
  /\b(BALLISTIC|ICBM|IRBM|SRBM|SLBM|MRBM|MISSILE(?:\s+(?:TEST|LAUNCH|FIRING|OPERATIONS?|HAZARD|AREA|ZONE|WARNING))?|ROCKET\s+FIRING)\b|탄도\s?미사일|미사일\s?(?:발사|시험|위험)/i;

const SPACE_LAUNCH_HAZARD_RE =
  /\b(SPACE\s?LAUNCH|LAUNCH(?:ING)?\s+(?:VEHICLE|OPERATIONS?|WINDOW|HAZARD|AREA|ZONE)|ROCKET\s+LAUNCH|ORBITAL\s+LAUNCH|SATELLITE\s+LAUNCH|LAUNCH\s+AND\s+RE-?ENTRY|RE-?ENTRY\s+(?:AREA|ZONE)|SPACE\s+DEBRIS|ROCKET\s+STAGE|BOOSTER|LAUNCH\s+TEST|TEST\s+LAUNCH)\b|우주\s?발사|발사체|로켓\s?발사/i;

const LAUNCH_DEBRIS_HAZARD_RE =
  /\b(FALLING\s+OBJECT|FALLING\s+DEBRIS|SPLASH\s?DOWN|DEBRIS\s+(?:AREA|HAZARD)|IMPACT\s+AREA|LAUNCH\s+HAZARD|SPACE\s+DEBRIS)\b|낙하\s?(?:구역|물|체)|파편|충돌\s?구역/i;

export type LaunchHazardMatch = { kind: LaunchHazardKind; matched: string };

/**
 * NOTAM · NAVAREA 본문이 탄도미사일 · 발사체 · 낙하물 위험구역을 가리키는가.
 * 탄도 · 미사일 → 우주발사 · 발사체 → 낙하 · 재진입 순으로 본다.
 */
export function classifyLaunchHazardText(text: string | null | undefined): LaunchHazardMatch | null {
  const blob = (text ?? "").trim();
  if (!blob) return null;
  const ballistic = BALLISTIC_HAZARD_RE.exec(blob);
  if (ballistic) return { kind: "ballistic", matched: ballistic[0] };
  const space = SPACE_LAUNCH_HAZARD_RE.exec(blob);
  if (space) return { kind: "space-launch", matched: space[0] };
  const debris = LAUNCH_DEBRIS_HAZARD_RE.exec(blob);
  if (debris) return { kind: "launch-hazard", matched: debris[0] };
  return null;
}

export function isLaunchHazardText(text: string | null | undefined): boolean {
  return classifyLaunchHazardText(text) != null;
}

export type LaunchHazardSource = "navarea" | "military-zone" | "notam";

export type LaunchHazardPrecursor = {
  id: string;
  source: LaunchHazardSource;
  kind: LaunchHazardKind;
  labelKo: string;
  labelEn: string;
  region: string | null;
  lat: number | null;
  lng: number | null;
  /** 원문 발췌 — 한 줄로 눌러 담은 경보 문구 */
  text: string;
  windowFrom: string | null;
  windowTo: string | null;
  /** 발행 기관 코드 — jhod · nga · msa · faa-tfr · faa-nas-status (있으면) */
  sourceKey?: string | null;
  /** 실제 공식 원문 페이지 URL — 확인된 공식 주소만 넣는다 */
  sourceUrl?: string | null;
  /** 원문에서 실제로 뽑은 지오메트리(있으면). 없으면 null — 지어내지 않는다 */
  geometry?: Geometry | null;
  geometryType?: string | null;
  radiusNm?: number | null;
};

export type LaunchHazardNavareaInput = {
  id: string;
  region?: string | null;
  areaHint?: string | null;
  description?: string | null;
  date?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** 원문 발행 기관 코드(jhod · nga · msa) — API 라우트가 넘긴다 */
  source?: string | null;
  geometry?: Geometry | null;
  geometryType?: string | null;
  radiusNm?: number | null;
};

export type LaunchHazardZoneInput = {
  id: string;
  region?: string | null;
  waters?: string | null;
  kind?: string | null;
  activityLine?: string | null;
  description?: string | null;
  schedule?: { fromIso?: string | null; toIso?: string | null } | null;
  center?: { lat: number; lng: number } | null;
};

export type LaunchHazardNotamInput = {
  id: string;
  category?: string | null;
  categoryLabel?: string | null;
  title?: string | null;
  summary?: string | null;
  status?: string | null;
  effectiveAt?: string | null;
  expiresAt?: string | null;
  area?: { lat?: number | null; lng?: number | null; radiusNm?: number | null } | null;
  geometry?: Geometry | null;
  sourceKey?: string | null;
  sourceUrl?: string | null;
};

/**
 * NAVAREA 소스별 공식 공개 페이지. 실제로 확인한 주소만 둔다.
 * (NGA·JHOD·중국 해사국 모두 로그인 없이 열리는 공식 안내 페이지)
 */
export const NAVAREA_SOURCE_URLS: Readonly<Record<string, string>> = {
  jhod: "https://www1.kaiho.mlit.go.jp/TUHO/keiho/navarea11_en.html",
  nga: "https://msi.nga.mil/",
  msa: "https://www.msa.gov.cn/",
};

export function navareaSourceUrl(source: string | null | undefined): string | null {
  const key = (source ?? "").trim().toLowerCase();
  return NAVAREA_SOURCE_URLS[key] ?? null;
}

/**
 * 짧은 발행 기관 표기 — 라벨·카드 제목에 쓴다.
 * 중국 해사국은 NAVAREA XI 안의 연안 항행경고라 "NAVAREA XI"로 적지 않고 기관명을 적는다.
 */
export function launchAuthorityShort(
  sourceKey: string | null | undefined,
  region: string | null | undefined,
  lang: "ko" | "en",
): string {
  const key = (sourceKey ?? "").trim().toLowerCase();
  if (key === "msa") return lang === "ko" ? "중국 해사국" : "China MSA";
  if (key === "jhod") return `NAVAREA ${region || "XI"}`;
  if (key === "nga") return region ? `NAVAREA ${region}` : "NAVAREA";
  if (key.startsWith("faa-tfr")) return "FAA TFR";
  if (key.startsWith("faa-nas")) return "FAA NAS";
  return region ? `NAVAREA ${region}` : lang === "ko" ? "공식 통보" : "Official notice";
}

function launchKindLabel(kind: LaunchHazardKind, lang: "ko" | "en"): string {
  const ko = lang === "ko";
  if (kind === "ballistic") return ko ? "탄도미사일 위험구역" : "Ballistic missile hazard area";
  if (kind === "space-launch") return ko ? "발사체 · 우주발사 위험구역" : "Launch vehicle / space launch hazard area";
  return ko ? "발사체 낙하 · 재진입 위험구역" : "Launch debris / re-entry hazard area";
}

function oneLine(text: string | null | undefined, max = 220): string {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1)}…`;
}

/**
 * 기존 NAVAREA · 군사훈련 통제구역 · FAA 공역경보(NOTAM/TFR) 목록에서
 * 탄도미사일 · 발사체 낙하 · 위험구역 경보만 글로벌 사전 징후로 모은다.
 */
export function buildLaunchHazardPrecursors(input: {
  navareas?: readonly LaunchHazardNavareaInput[] | null;
  zones?: readonly LaunchHazardZoneInput[] | null;
  notams?: readonly LaunchHazardNotamInput[] | null;
}): LaunchHazardPrecursor[] {
  const out: LaunchHazardPrecursor[] = [];
  const seen = new Set<string>();

  for (const n of input.navareas ?? []) {
    if (!n || !n.id) continue;
    const blob = `${n.areaHint ?? ""}\n${n.description ?? ""}`;
    if (/\bCANCELLED\b|\bCANCELED\b/i.test(blob)) continue;
    const match = classifyLaunchHazardText(blob);
    if (!match) continue;
    const key = `navarea:${n.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: n.id,
      source: "navarea",
      kind: match.kind,
      labelKo: `${launchAuthorityShort(n.source, n.region, "ko")} ${launchKindLabel(match.kind, "ko")}`.trim(),
      labelEn: `${launchAuthorityShort(n.source, n.region, "en")} ${launchKindLabel(match.kind, "en")}`.trim(),
      region: n.region ?? null,
      lat: typeof n.lat === "number" && Number.isFinite(n.lat) ? n.lat : null,
      lng: typeof n.lng === "number" && Number.isFinite(n.lng) ? n.lng : null,
      text: oneLine(n.description || n.areaHint || match.matched),
      windowFrom: n.date ?? null,
      windowTo: null,
      sourceKey: n.source ?? null,
      sourceUrl: navareaSourceUrl(n.source),
      geometry: n.geometry ?? null,
      geometryType: n.geometryType ?? n.geometry?.type ?? null,
      radiusNm:
        typeof n.radiusNm === "number" && Number.isFinite(n.radiusNm) ? n.radiusNm : null,
    });
  }

  for (const z of input.zones ?? []) {
    if (!z || !z.id) continue;
    const blob = `${z.waters ?? ""}\n${z.activityLine ?? ""}\n${z.description ?? ""}`;
    const match =
      z.kind === "missile-test"
        ? (classifyLaunchHazardText(blob) ?? { kind: "ballistic" as LaunchHazardKind, matched: "missile-test" })
        : classifyLaunchHazardText(blob);
    if (!match) continue;
    const key = `zone:${z.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const where = [z.waters, z.region ? `NAVAREA ${z.region}` : null].filter(Boolean).join(" · ");
    out.push({
      id: z.id,
      source: "military-zone",
      kind: match.kind,
      labelKo: `${where ? `${where} ` : ""}${launchKindLabel(match.kind, "ko")}`.trim(),
      labelEn: `${where ? `${where} ` : ""}${launchKindLabel(match.kind, "en")}`.trim(),
      region: z.region ?? null,
      lat: z.center && Number.isFinite(z.center.lat) ? z.center.lat : null,
      lng: z.center && Number.isFinite(z.center.lng) ? z.center.lng : null,
      text: oneLine(z.activityLine || z.description || match.matched),
      windowFrom: z.schedule?.fromIso ?? null,
      windowTo: z.schedule?.toIso ?? null,
    });
  }

  for (const a of input.notams ?? []) {
    if (!a || !a.id) continue;
    if (a.status === "expired") continue;
    const blob = `${a.category ?? ""}\n${a.categoryLabel ?? ""}\n${a.title ?? ""}\n${a.summary ?? ""}`;
    const categoryIsSpace = /\bSPACE\b/i.test(a.category ?? "");
    const match = classifyLaunchHazardText(blob) ?? (categoryIsSpace ? { kind: "space-launch" as LaunchHazardKind, matched: a.category ?? "SPACE" } : null);
    if (!match) continue;
    const key = `notam:${a.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: a.id,
      source: "notam",
      kind: match.kind,
      labelKo: `NOTAM · ${launchKindLabel(match.kind, "ko")}`,
      labelEn: `NOTAM · ${launchKindLabel(match.kind, "en")}`,
      region: a.category ?? null,
      lat: typeof a.area?.lat === "number" && Number.isFinite(a.area.lat) ? a.area.lat : null,
      lng: typeof a.area?.lng === "number" && Number.isFinite(a.area.lng) ? a.area.lng : null,
      text: oneLine(a.title || a.summary || match.matched),
      windowFrom: a.effectiveAt ?? null,
      windowTo: a.expiresAt ?? null,
      sourceKey: a.sourceKey ?? null,
      sourceUrl: a.sourceUrl ?? null,
      geometry: a.geometry ?? null,
      geometryType: a.geometry?.type ?? null,
      radiusNm:
        typeof a.area?.radiusNm === "number" && Number.isFinite(a.area.radiusNm)
          ? a.area.radiusNm
          : null,
    });
  }

  return out;
}

export const GLOBAL_MISSILE_WATCH_DISCLAIMER = {
  ko: "관측 · 보도된 사실만 적습니다. 발사 · 핵실험 여부를 단정하거나 예측하지 않습니다.",
  en: "Observed and reported facts only. Does not assert or forecast a launch or nuclear test.",
} as const;
