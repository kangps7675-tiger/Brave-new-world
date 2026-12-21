/**
 * 양피지 사건 파일 — 발언과 현장을 나란히 놓는 교차검증.
 *
 * 사건 성격에 맞는 축만 고른다.
 *  - 발언·성명: 완화·철수·휴전(또는 고조) 발언 vs 같은 구역 물리 센서
 *  - 공습·폭발: 위성 열점(FIRMS) · 천층 진동(USGS) · 통신 장애(IODA) · 항공기 비상신호
 *  - 해상·봉쇄: UKMTO · AIS · GPS 교란 · 시장(전쟁위험 보험료·유가·해운지수)
 *  - 공역 통제(NOTAM/TFR)는 미국 FAA가 다루는 영공의 사건에만 붙인다. 밖이면 그 줄을 뺀다.
 *  - 계엄·시위 진압: 통신 장애(IODA) · 위성 열점
 *
 * 지키는 것
 *  - 받지 못한 자료는 `unknown`으로 둔다. 0으로 채우지 않는다.
 *  - 원문 주소는 응답이 실제로 준 값만 쓴다. 주소를 조합해 만들지 않는다. 없으면 null(화면은 "없음").
 *  - 센서가 말하는 것은 "같은 자리·같은 때에 그런 관측이 있었다"까지다. 원인도, 판정도 아니다.
 *  - 문장에서 뽑은 표현은 원문 그대로 보여 준다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */

import { gridDisk, latLngToCell } from "h3-js";
import type { AisVessel, CountryFeature, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { FreightIndex } from "@/lib/freightIndicesFetch";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import type { AirspaceAlert } from "@/lib/notam";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { WarRiskQuote } from "@/lib/warRiskQuotes";
import type { StackItem } from "@/lib/incidentStack/build";
import { dossierEventText } from "@/lib/dossierContext";
import {
  FIRMS_RADIUS_KM,
  FIRMS_WINDOW_HOURS,
  buildDossierSignals,
  countryIso2AtPoint,
  distanceToGeometryKm,
  iso2ForCountryName,
  pointInPolygon,
  type DossierSignalSet,
} from "@/lib/dossierSignals";
import { haversineKm } from "@/lib/vesselIncidentMatch";
import { emergencySquawkMeaning, isEmergencySquawk, normalizeSquawk } from "@/lib/adsbEmergency";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import {
  EXERCISE_ACTOR_LABEL,
  EXERCISE_CONFIDENCE_LABEL,
  EXERCISE_DOMAIN_LABEL,
  exerciseDomain,
  type MilitaryExercise,
} from "@/lib/militaryExercises";
import {
  BGP_COUNTRIES,
  type BgpAnomalyKind,
  type BgpCountrySnapshot,
  type BgpRoutingPayload,
} from "@/lib/bgpRouting";
import type { PowerGridAlertKind, PowerGridMarket, PowerGridPayload } from "@/lib/powerGrid";
import { secItemLabel, type SecFilingItem } from "@/lib/secFilings";
import { formatUsdCompact, type DscaFmsItem } from "@/lib/dscaFms";
import {
  CENTRAL_BANK_KEYWORD_LABELS,
  CENTRAL_BANK_META,
  type CentralBankCode,
  type CentralBankItem,
} from "@/lib/centralBankFeed";
import { AGSI_SITE_URL, type EuGasStoragePayload } from "@/lib/euGasStorage";
import {
  DPRK_DISCLAIMER,
  buildDprkOsintContext,
  dprkReconAircraftNear,
  isMissileNavareaText,
  needsDprkContext,
  westSeaGpsJamming,
} from "@/lib/dprkOsint";
import { DPRK_SITE_KIND_LABEL, type DprkSite } from "@/data/dprkStrategicSites";
import { buildChinaWatch, type ChinaWatchBlock } from "@/lib/chinaOsintWatch";
import { buildIranWatch, type IranWatchBlock } from "@/lib/iranOsintWatch";
import {
  ALLIED_NUCLEAR_CAVEAT,
  ALLIED_NUCLEAR_TITLE,
  alliedNuclearAxisLinks,
  alliedNuclearCountriesForMatch,
  alliedNuclearCountryById,
  alliedNuclearMatch,
  alliedNuclearTriggerLabel,
  type AlliedNuclearMatch,
} from "@/lib/alliedNuclear";
import { buildCrinkUnifiedWatch, toCrossBlock, type CrinkUnifiedWatch } from "@/lib/crinkUnified";
import { classifyAiCyber, type AiCyberHit } from "@/lib/aiCyber";

export type CrossLang = "ko" | "en";

/* ── 반경·시간창 ─────────────────────────────────────────────── */

/** UKMTO 경보는 해역 한 칸으로 본다. */
export const UKMTO_RADIUS_KM = 200;
export const UKMTO_WINDOW_DAYS = 7;
/** 공역 통제(TFR·공항 폐쇄)는 공항 하나가 아니라 그 주변 공역까지 본다. */
export const NOTAM_RADIUS_KM = 150;
/** 군용기 위치는 지금 화면의 스냅샷이다. 넓게 잡으면 어디나 잡히므로 150km로 좁힌다. */
export const ADSB_RADIUS_KM = 150;
/** AIS는 인접 해역까지 본다. */
export const AIS_RADIUS_KM = 200;
/** 전쟁위험 보험료 보도는 최근 반년 것만 인용한다. */
export const WAR_RISK_WINDOW_DAYS = 180;
/** GPSJam은 하루 한 장이다. 사건 날짜와 하루 넘게 벌어지면 대조하지 않는다. */
export const GPS_JAM_MAX_DAY_GAP = 1;
/** GPSJam 육각형 해상도 — 앱 지도 레이어와 같은 res-4. */
export const GPS_JAM_H3_RES = 4;
/** USGS는 폭발이 잡히는 범위로 좁게 본다. */
export const USGS_RADIUS_KM = 100;
export const USGS_WINDOW_HOURS = 24;
/** 천층으로 보는 깊이와 규모 하한. */
export const USGS_SHALLOW_KM = 10;
export const USGS_MIN_MAG = 2.0;
/** 항공기 비상신호(스쿼크 7700·7600·7500)는 지금 스냅샷이라 군용기처럼 좁게 본다. */
export const EMERGENCY_SQUAWK_RADIUS_KM = 150;
export const SQUAWK_RADIUS_KM = EMERGENCY_SQUAWK_RADIUS_KM;
/** 에너지 시설 이상은 시설 좌표 기준 신호라 사건 좌표에서 넉넉히 본다. */
export const ENERGY_RADIUS_KM = 100;
/** 에너지 이상 자료는 최근 하루(USGS 1일·FIRMS 24시간)만 받는다. */
export const ENERGY_WINDOW_HOURS = 24;
/** 군사훈련 구역은 다각형 안이거나 대표점에서 이 거리 안을 본다. */
export const EXERCISE_RADIUS_KM = 150;
/** 공시·중앙은행 기록은 사건 시각 앞뒤 이 기간만 본다. */
export const FILINGS_WINDOW_DAYS = 30;
/** EU 가스 저장고는 최신 가스데이가 사건 시각과 이만큼 벌어지면 대조하지 않는다. */
export const GAS_STORAGE_MAX_DAY_GAP = 7;
/** 나라를 못 찾았을 때 좌표만으로 전력·BGP 거점을 맞추는 반경. */
export const GRID_COORD_RADIUS_KM = 300;

const DAY_MS = 86_400_000;

/* ── 화면 이름 ───────────────────────────────────────────────── */

export type CrossAxisId =
  | "firms"
  | "gpsjam"
  | "notam"
  | "adsb"
  | "squawk"
  | "ukmto"
  | "ais"
  | "ioda"
  | "usgs"
  | "market"
  | "energy"
  | "exercise"
  | "grid"
  | "filings"
  | "navarea"
  | "alliednuclear"
  | "cyber"
  | "internal"
  | "covert"
  | "sanctions"
  | "crinkBloc"
  | "shipping"
  | "crinkQuake";

export const CROSS_AXIS_LABEL: Record<CrossAxisId, { ko: string; en: string }> = {
  firms: { ko: "위성 열점", en: "Satellite heat" },
  gpsjam: { ko: "GPS 교란", en: "GPS jamming" },
  notam: { ko: "공역 통제", en: "Airspace restriction" },
  adsb: { ko: "군용기 위치", en: "Military aircraft" },
  squawk: { ko: "항공기 비상신호", en: "Emergency squawk" },
  ukmto: { ko: "UKMTO 경보", en: "UKMTO warning" },
  ais: { ko: "AIS 선박", en: "AIS vessels" },
  ioda: { ko: "통신 장애", en: "Internet outage" },
  usgs: { ko: "천층 진동", en: "Shallow quake" },
  market: { ko: "시장 지표", en: "Market" },
  energy: { ko: "에너지 시설", en: "Energy facility" },
  exercise: { ko: "군사훈련 구역", en: "Military exercise" },
  grid: { ko: "전력·BGP", en: "Grid · BGP" },
  filings: { ko: "공시·정책", en: "Filings · policy" },
  navarea: { ko: "NAVAREA 경보", en: "NAVAREA warning" },
  alliednuclear: { ko: "동맹국 핵 임계", en: "Allied nuclear threshold" },
  cyber: { ko: "사이버 경보", en: "Cyber advisory" },
  internal: { ko: "내부 균열", en: "Internal strain" },
  covert: { ko: "해외 공작", en: "Overseas plots" },
  sanctions: { ko: "제재·밀수", en: "Sanctions · smuggling" },
  crinkBloc: { ko: "4국 공조·균열", en: "Four-state bloc" },
  shipping: { ko: "PortWatch 물동량", en: "PortWatch traffic" },
  crinkQuake: { ko: "천층 지진", en: "Shallow quake" },
};

export type CrossAxisState = "hit" | "clear" | "unknown";

export const CROSS_AXIS_STATE_LABEL: Record<CrossAxisState, { ko: string; en: string }> = {
  hit: { ko: "확인", en: "seen" },
  clear: { ko: "없음", en: "none" },
  unknown: { ko: "미확인", en: "not checked" },
};

/* ── 문장에서 읽는 신호 ───────────────────────────────────────── */

export type SignalTone = "calming" | "escalating";

type PhraseHit = { phrase: string; tone: SignalTone };

/** 완화·철수·안전·개방·휴전 계열. `lift the blockade`처럼 봉쇄 해제도 여기 들어간다. */
const CALMING_PATTERNS: Array<[RegExp, string]> = [
  [/\bcease[\s-]?fire\b|\btruce\b/i, "ceasefire"],
  [/\bde-?escalat\w*/i, "de-escalate"],
  [/\bwithdraw(?:al|als|s|ing|n)?\b|\bpull(?:ed|s|ing)?\s+back\b|\bpullback\b/i, "withdraw"],
  [/\bstand\s+down\b|\bhalt(?:ed|s|ing)?\s+(?:the\s+)?(?:strikes?|attacks?|operations?|offensive)\b/i, "halt"],
  [/\b(?:pause|end|stop)\s+(?:the\s+)?(?:strikes?|attacks?|fighting|hostilities)\b/i, "pause"],
  [/\bre-?open(?:ed|s|ing)?\b|\bsafe\s+passage\b|\bhumanitarian\s+corridor\b/i, "reopen"],
  [/\blift(?:ed|s|ing)?\s+(?:the\s+)?(?:blockade|sanctions|restrictions)\b|\bease\s+(?:restrictions|tensions)\b/i, "lift"],
  [/휴전|정전|종전/, "휴전"],
  [/철수|후퇴/, "철수"],
  [/긴장\s*완화|완화/, "완화"],
  [/(통행|항로|운항|수출|대화|협상|회담|영공)[^.!?]{0,8}재개/, "재개"],
  [/개방|안전\s*통행|안전\s*보장|민간인\s*보호/, "개방"],
  [/(공격|타격|작전)[^.!?]{0,6}(중단|멈춤)/, "중단"],
  [/停火|撤军|撤离|缓和|重新开放/, "停火"],
  [/перемири|отвод|деэскалац/i, "перемирие"],
];

/** 긴장 고조 계열. 봉쇄·확전·보복처럼 현장을 움직이는 말. */
const ESCALATING_PATTERNS: Array<[RegExp, string]> = [
  [/\bescalat\w*|\bfull[\s-]scale\b|\binvasion\b|\bdeclare[sd]?\s+war\b/i, "escalate"],
  [/\bretaliat\w*|\bstrike\s+back\b|\bimminent\s+attack\b/i, "retaliate"],
  [/\bblockade\b|\bmobiliz\w*|\bmobilis\w*/i, "blockade"],
  [/긴장\s*고조|확전|전면전/, "확전"],
  [/보복|반격|추가\s*공격|대규모\s*공격/, "보복"],
  [/봉쇄/, "봉쇄"],
  [/(최후\s*)?통첩|무력\s*사용|군\s*동원|병력\s*동원/, "무력 사용"],
  [/升级|封锁|威胁|报复/, "升级"],
  [/эскалац|угроз|ответн/i, "эскалация"],
];

/** 휴전이 깨졌다는 말은 완화가 아니라 고조다. */
const NEGATED_CALM =
  /(휴전|정전|cease[\s-]?fire|truce)[^.!?]{0,24}(결렬|파기|위반|붕괴|깨졌|무너|violat|collaps|breakdown|break\s?down|(?:has|have|had)\s+ended)/i;

/** 공습·폭격·포격·화재처럼 위성 열점이 따라붙는 사건. */
const STRIKE_PATTERNS: Array<[RegExp, string]> = [
  [/\bair[\s-]?strikes?\b|\bbomb(?:ing|ed|s|ardment)\b|\bshell(?:ing|ed|s)?\b/i, "airstrike"],
  [/\bmissile\s+(?:strike|attack|hit)s?\b|\bdrone\s+(?:strike|attack)s?\b|\bdrone\s+hit\b/i, "missile"],
  [/\bstruck\b|\bexplosion\b|\bablaze\b|\bblast\b/i, "struck"],
  [/공습|폭격|포격|폭파|미사일|드론\s*공격|타격|피격|폭발|화재/, "공습"],
  [/空袭|轰炸|炮击|导弹|无人机/, "空袭"],
  [/авиаудар|обстрел|бомбардиров|ракетн/i, "авиаудар"],
];

/** 폭발·탄약고·지하시설처럼 USGS 천층 진동을 대 보는 사건. */
const EXPLOSION_PATTERNS: Array<[RegExp, string]> = [
  [/\bexplosion\b|\bblast\b|\bammunition\b|\bmunitions?\b|\barms\s+depot\b|\bdepot\b|\bbunker\b|\bunderground\s+(?:facility|site|base)\b/i, "explosion"],
  [/폭발|탄약고|무기고|지하\s*(시설|벙커|기지)|대규모\s*공습/, "폭발"],
  [/爆炸|弹药库|地下设施/, "폭발"],
  [/взрыв|склад.*боеприпас|бункер/i, "взрыв"],
];

/** 계엄·시위 진압·인터넷 차단처럼 통신 장애와 붙여 보는 사건. */
const CRACKDOWN_PATTERNS: Array<[RegExp, string]> = [
  [/\bcrackdown\b|\bmartial\s+law\b|\bprotest(?:s|ers)?\b|\briot(?:s|ing)?\b|\binternet\s+(?:shutdown|blackout)\b|\bcommunication(?:s)?\s+(?:cut|shutdown)\b|\bcurfew\b/i, "crackdown"],
  [/계엄|시위|진압|소요|인터넷\s*(차단|단절)|통신\s*(차단|두절)|검열|집회/, "계엄"],
  [/戒严|示威|镇压|断网|宵禁/, "계엄"],
  [/комендант|протест|разгон|отключ\w*\s*интернет/i, "комендант"],
];

/** 해협·선박·항로·봉쇄처럼 해상 축이 붙는 사건. */
const MARITIME_PATTERNS: Array<[RegExp, string]> = [
  [/\bstrait\b|\bchokepoint\b|\bshipping\s+lane\b|\bmaritime\b|\bnaval\b/i, "strait"],
  [/\bvessels?\b|\btankers?\b|\bcargo\s+ship\b|\bbulk\s+carrier\b|\bconvoy\b|\bport\b/i, "vessel"],
  [/\bblockade\b|\bseiz(?:e|ed|ure)\b|\bboarded\b|\bhijack\w*\b/i, "blockade"],
  [/해협|선박|유조선|화물선|항로|봉쇄|나포|피격|억류|선단|해군|항만/, "선박"],
  [/호르무즈|홍해|아덴만|바브엘만데브|대만해협/, "해역"],
  [/海峡|船只|油轮|封锁|扣押/, "海峡"],
  [/пролив|судн|танкер|блокад/i, "пролив"],
];

/** 시장이 먼저 반응하는 사건 — 공급망·운임·유가를 입에 올릴 때. */
const SUPPLY_SHOCK_PATTERNS: Array<[RegExp, string]> = [
  [/\bsupply\s+chain\b|\bfreight\s+rate\b|\bshipping\s+rate\b|\boil\s+price\b|\bcrude\b|\bbrent\b|\bwti\b|\bcommodit(?:y|ies)\b/i, "supply"],
  [/공급망|해운|운임|유가|원유|물가|증시|원자재|급등|폭등/, "공급망"],
  [/供应链|运价|油价|原油|股市/, "공급망"],
  [/цепочк\w*\s*поставок|фрахт|нефт/i, "поставки"],
];

/** 큰 타격 — 시장 축을 함께 보는 규모. */
const MAJOR_SCALE = /\b(large|major|massive|widespread|large[\s-]scale)\b|대규모|대형|전면/i;

function firstHit(text: string, patterns: Array<[RegExp, string]>, tone: SignalTone): PhraseHit | null {
  for (const [re, phrase] of patterns) {
    const m = re.exec(text);
    if (m) return { phrase: m[0].trim() || phrase, tone };
  }
  return null;
}

/** 완화 발언. 휴전 결렬처럼 뒤집힌 말은 잡지 않는다. */
export function calmingPhrase(text: string): string | null {
  if (!text.trim()) return null;
  if (NEGATED_CALM.test(text)) return null;
  return firstHit(text, CALMING_PATTERNS, "calming")?.phrase ?? null;
}

export function escalatingPhrase(text: string): string | null {
  if (!text.trim()) return null;
  const negated = NEGATED_CALM.exec(text);
  if (negated) return negated[0];
  const calm = calmingPhrase(text);
  const hit = firstHit(text, ESCALATING_PATTERNS, "escalating");
  if (!hit) return null;
  // "봉쇄 해제"·"통행 재개"처럼 완화 표현 안에 들어간 낱말은 고조로 세지 않는다.
  if (calm && text.includes(calm) && hit.phrase === calm) return null;
  return hit.phrase;
}

export function strikePhrase(text: string): string | null {
  if (!text.trim()) return null;
  return firstHit(text, STRIKE_PATTERNS, "escalating")?.phrase ?? null;
}

export function explosionPhrase(text: string): string | null {
  if (!text.trim()) return null;
  return firstHit(text, EXPLOSION_PATTERNS, "escalating")?.phrase ?? null;
}

export function crackdownPhrase(text: string): string | null {
  if (!text.trim()) return null;
  return firstHit(text, CRACKDOWN_PATTERNS, "escalating")?.phrase ?? null;
}

export function maritimePhrase(text: string): string | null {
  if (!text.trim()) return null;
  return firstHit(text, MARITIME_PATTERNS, "escalating")?.phrase ?? null;
}

export function supplyShockPhrase(text: string): string | null {
  if (!text.trim()) return null;
  return firstHit(text, SUPPLY_SHOCK_PATTERNS, "escalating")?.phrase ?? null;
}

/** 큰 타격인가 — 시장 축을 함께 보는 규모 */
export function majorScale(text: string): boolean {
  return MAJOR_SCALE.test(text);
}

/** USGS 천층 진동을 받아 와야 하는 사건인가 (폭발·탄약고·지하시설·대규모 타격) */
export function needsQuakeCheck(text: string): boolean {
  return Boolean(explosionPhrase(text)) || (Boolean(strikePhrase(text)) && majorScale(text));
}

/** 시장 지표를 받아 와야 하는 사건인가 (해상·공급망·대규모 타격) */
export function needsMarketCheck(item: Pick<StackItem, "sea" | "lat" | "lng" | "place">, text: string): boolean {
  if (item.sea || warRiskRegionFor(item)) return true;
  if (supplyShockPhrase(text)) return true;
  return Boolean(strikePhrase(text)) && majorScale(text);
}

/* ── 센서 축 ─────────────────────────────────────────────────── */

export type CrossAxis = {
  id: CrossAxisId;
  state: CrossAxisState;
  /** 화면에 그대로 쓰는 한 줄 */
  detail: { ko: string; en: string };
  /** 응답이 실제로 준 원문 주소만. 없으면 null. 화면은 "없음"이라고 적는다. */
  href: string | null;
  /** 응답에서 옮긴 원시 값(규모·깊이·시각·좌표·출처 등). 없으면 null. */
  raw: string | null;
  /** 대표 시각(epoch ms). 없으면 null */
  at: number | null;
  /** 이 사건에는 이 피드가 닿지 않는 범위(예: 미국 밖 NOTAM) — 화면에서 뺀다 */
  outOfScope?: boolean;
  /** 축 하나에 근거 원문이 여러 개일 때 — 화면은 모두 링크로 그린다 */
  links?: Array<{ label: string; url: string }>;
};

function axis(
  id: CrossAxisId,
  state: CrossAxisState,
  detail: { ko: string; en: string },
  extra: {
    href?: string | null;
    raw?: string | null;
    at?: number | null;
    outOfScope?: boolean;
    links?: Array<{ label: string; url: string }>;
  } = {},
): CrossAxis {
  return {
    id,
    state,
    detail,
    href: extra.href ?? null,
    raw: extra.raw ?? null,
    at: extra.at ?? null,
    outOfScope: extra.outOfScope,
    links: extra.links,
  };
}

function kmText(km: number, lang: CrossLang): string {
  const rounded = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return lang === "en" ? `${rounded} km` : `${rounded}km`;
}

function utcShort(at: number | null): string {
  if (at == null || !Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(5, 16).replace("T", " ")} UTC`;
}

function numText(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return "";
  return String(Number(value.toFixed(digits)));
}

function dayGap(a: number, b: number): number {
  return Math.abs(Math.floor(a / DAY_MS) - Math.floor(b / DAY_MS));
}

/** 위성 열점 축 — 신호 묶음이 이미 계산해 둔 값을 그대로 쓴다. */
function firmsAxis(item: Pick<StackItem, "lat" | "lng">, signals: DossierSignalSet, lang: CrossLang): CrossAxis {
  if (!signals.loaded.fires) {
    return axis("firms", "unknown", { ko: "위성 열점 자료를 받지 못했습니다.", en: "Satellite heat data did not load." });
  }
  const heat = signals.heat;
  if (!heat) {
    return axis("firms", "clear", {
      ko: `반경 ${FIRMS_RADIUS_KM}km, 사건 시각 ±${FIRMS_WINDOW_HOURS}시간 안에 열점이 없습니다.`,
      en: `No heat detection within ${FIRMS_RADIUS_KM} km and ±${FIRMS_WINDOW_HOURS}h of the event.`,
    });
  }
  const first = heat.items[0];
  const confidence = first?.confidence ? `${first.confidence}` : "";
  const bitsKo = [`반경 ${heat.radiusKm}km 안 열점 ${heat.count}건`, `가장 가까운 ${kmText(heat.nearestKm, "ko")}`];
  const bitsEn = [
    `${heat.count} heat detection${heat.count === 1 ? "" : "s"} within ${heat.radiusKm} km`,
    `nearest ${kmText(heat.nearestKm, "en")}`,
  ];
  if (heat.maxFrp != null) {
    bitsKo.push(`최대 FRP ${Math.round(heat.maxFrp)}MW`);
    bitsEn.push(`max FRP ${Math.round(heat.maxFrp)} MW`);
  }
  if (heat.nearestAt != null) {
    bitsKo.push(`관측 ${utcShort(heat.nearestAt)}`);
    bitsEn.push(`seen ${utcShort(heat.nearestAt)}`);
  }
  const raw = first
    ? [
        confidence ? `confidence ${confidence}` : "",
        first.satellite ?? "",
        first.at != null ? utcShort(first.at) : "",
        `${first.lat.toFixed(3)}, ${first.lng.toFixed(3)}`,
        first.frp != null ? `FRP ${numText(first.frp)}MW` : "",
        kmText(first.km, lang),
      ]
        .filter(Boolean)
        .join(" · ")
    : null;
  return axis(
    "firms",
    "hit",
    { ko: `${bitsKo.join(" · ")}.`, en: `${bitsEn.join(" · ")}.` },
    { raw, at: heat.nearestAt },
  );
}

/** GPS 교란 축 — GPSJam 하루 한 장(res-4)에서 사건 격자와 이웃 한 칸을 본다. */
export function gpsJamAxis(
  item: Pick<StackItem, "lat" | "lng" | "at">,
  snapshot: { date: string | null; cells: readonly GpsJamCell[] } | null | undefined,
  lang: CrossLang,
): CrossAxis {
  if (!snapshot) {
    return axis("gpsjam", "unknown", { ko: "GPS 교란 자료를 받지 못했습니다.", en: "GPS jamming data did not load." });
  }
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return axis("gpsjam", "unknown", {
      ko: "사건 좌표가 없어 격자를 맞추지 못했습니다.",
      en: "No event coordinates, so the grid could not be matched.",
    });
  }
  const snapshotAt = snapshot.date ? Date.parse(`${snapshot.date}T00:00:00Z`) : NaN;
  if (
    snapshot.date &&
    Number.isFinite(snapshotAt) &&
    Number.isFinite(item.at) &&
    dayGap(snapshotAt, item.at) > GPS_JAM_MAX_DAY_GAP
  ) {
    return axis("gpsjam", "unknown", {
      ko: `사건 시각대 자료가 없습니다. 가장 최근 GPS 교란 자료는 ${snapshot.date} 것입니다.`,
      en: `No jamming data around the event time. The latest snapshot is ${snapshot.date}.`,
    });
  }
  let cells: Set<string>;
  try {
    const center = latLngToCell(item.lat, item.lng, GPS_JAM_H3_RES);
    cells = new Set(gridDisk(center, 1));
  } catch {
    return axis("gpsjam", "unknown", {
      ko: "사건 좌표를 격자로 바꾸지 못했습니다.",
      en: "The event point could not be mapped to a grid cell.",
    });
  }
  const hits = snapshot.cells.filter((cell) => cells.has(cell.hex));
  if (hits.length === 0) {
    return axis("gpsjam", "clear", {
      ko: `사건 격자와 이웃 한 칸에 GPS 교란 셀이 없습니다${snapshot.date ? ` (${snapshot.date} 자료)` : ""}.`,
      en: `No jamming cell in the event grid or its neighbours${snapshot.date ? ` (${snapshot.date} data)` : ""}.`,
    });
  }
  const top = [...hits].sort((a, b) => b.ratio - a.ratio)[0]!;
  const raw = [
    `${lang === "en" ? "cell" : "격자"} ${top.hex}`,
    `${lang === "en" ? "abnormal" : "이상"} ${Math.round(top.ratio * 1000) / 10}%`,
    `${lang === "en" ? "aircraft" : "항공기"} ${top.total}`,
    snapshot.date ?? "",
  ]
    .filter(Boolean)
    .join(" · ");
  return axis(
    "gpsjam",
    "hit",
    {
      ko: `사건 격자와 이웃 한 칸에 교란 셀 ${hits.length}개. 가장 센 셀은 이상 보고 ${Math.round(top.ratio * 100)}%(${top.total}대 관측)${snapshot.date ? `, ${snapshot.date} 자료` : ""}.`,
      en: `${hits.length} jamming cell${hits.length === 1 ? "" : "s"} in the event grid and its neighbours. Worst cell: ${Math.round(top.ratio * 100)}% abnormal reports (${top.total} aircraft)${snapshot.date ? `, ${snapshot.date} data` : ""}.`,
    },
    { raw, at: Number.isFinite(snapshotAt) ? snapshotAt : null },
  );
}

/** FAA가 받는 범위 — 본토·알래스카·하와이. 그 밖은 이 피드에 없다. */
export function inFaaScope(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const continental = lat >= 24 && lat <= 49.5 && lng >= -125 && lng <= -66.5;
  const alaska = lat >= 51 && lat <= 72 && lng >= -170 && lng <= -130;
  const hawaii = lat >= 18 && lat <= 23 && lng >= -161 && lng <= -154;
  return continental || alaska || hawaii;
}

function alertDistanceKm(item: Pick<StackItem, "lat" | "lng">, alert: AirspaceAlert): number {
  if (pointInPolygon(item.lng, item.lat, alert.geometry)) return 0;
  const edge = distanceToGeometryKm(item.lat, item.lng, alert.geometry);
  const anchor =
    typeof alert.area.lat === "number" &&
    typeof alert.area.lng === "number" &&
    Number.isFinite(alert.area.lat) &&
    Number.isFinite(alert.area.lng)
      ? haversineKm(item.lat, item.lng, alert.area.lat, alert.area.lng)
      : Number.POSITIVE_INFINITY;
  return Math.min(edge, anchor);
}

/** 공역 통제 축 — 지금 발효 중인 미국 FAA 경보만 본다. */
export function notamAxis(
  item: Pick<StackItem, "lat" | "lng">,
  alerts: readonly AirspaceAlert[] | null | undefined,
  lang: CrossLang,
): CrossAxis {
  // 미국 영공 밖이면 자료를 받았든 못 받았든 이 축은 이 사건에 닿지 않는다(화면에서 뺀다).
  if (!inFaaScope(item.lat, item.lng)) {
    return axis(
      "notam",
      "unknown",
      {
        ko: "미국 공역 밖입니다. 지금 받는 공역 자료는 FAA(미국)뿐이라 이 사건은 대조하지 못합니다.",
        en: "Outside US airspace. The airspace feed covers FAA (US) only, so this event cannot be compared.",
      },
      { outOfScope: true },
    );
  }
  if (!alerts) {
    return axis("notam", "unknown", { ko: "공역 통제 자료를 받지 못했습니다.", en: "Airspace restriction data did not load." });
  }
  const live = alerts.filter((alert) => alert.status === "active" || alert.status === "upcoming");
  const near = live
    .map((alert) => ({ alert, km: alertDistanceKm(item, alert) }))
    .filter((row) => Number.isFinite(row.km) && row.km <= NOTAM_RADIUS_KM)
    .sort((a, b) => a.km - b.km);
  if (near.length === 0) {
    return axis("notam", "clear", {
      ko: `반경 ${NOTAM_RADIUS_KM}km 안에 지금 발효 중인 임시비행제한이 없습니다.`,
      en: `No active temporary flight restriction within ${NOTAM_RADIUS_KM} km.`,
    });
  }
  const first = near[0]!;
  const where =
    first.km <= 0.5 ? (lang === "en" ? "inside the restricted area" : "제한 구역 안") : kmText(first.km, lang);
  const raw = [
    first.alert.notamId ? `NOTAM ${first.alert.notamId}` : "",
    first.alert.category,
    first.alert.status,
    first.alert.effectiveAt ?? "",
    first.alert.expiresAt ? `~${first.alert.expiresAt}` : "",
    first.alert.area.name ?? "",
  ]
    .filter(Boolean)
    .join(" · ");
  return axis(
    "notam",
    "hit",
    {
      ko: `반경 ${NOTAM_RADIUS_KM}km 안에 발효 중인 공역 경보 ${near.length}건. 가장 가까운 것은 ${first.alert.categoryLabel}(${where})${first.alert.notamId ? ` · NOTAM ${first.alert.notamId}` : ""}.`,
      en: `${near.length} active airspace restriction${near.length === 1 ? "" : "s"} within ${NOTAM_RADIUS_KM} km. Nearest: ${first.alert.categoryLabel} (${where})${first.alert.notamId ? ` · NOTAM ${first.alert.notamId}` : ""}.`,
    },
    { raw: raw || null, href: first.alert.sourceUrl || null, at: first.alert.effectiveAt ? Date.parse(first.alert.effectiveAt) : null },
  );
}

/** 군용기 위치 축 — 화면이 들고 있는 지금 스냅샷을 사건 좌표로 걸러 본다. */
export function milAircraftAxis(
  item: Pick<StackItem, "lat" | "lng">,
  aircraft: readonly MilitaryAircraft[] | null | undefined,
  lang: CrossLang,
): CrossAxis {
  if (!aircraft) {
    return axis("adsb", "unknown", { ko: "군용기 위치를 받지 못했습니다.", en: "Military aircraft positions did not load." });
  }
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return axis("adsb", "unknown", {
      ko: "사건 좌표가 없어 거리를 재지 못했습니다.",
      en: "No event coordinates, so distance could not be measured.",
    });
  }
  const near = aircraft.filter(
    (plane) =>
      Number.isFinite(plane.lat) &&
      Number.isFinite(plane.lng) &&
      haversineKm(item.lat, item.lng, plane.lat, plane.lng) <= ADSB_RADIUS_KM,
  );
  if (near.length === 0) {
    // 전 세계 스냅샷이 비었으면 "군용기 없음"이 아니라 "못 받음"이다.
    if (aircraft.length === 0) {
      return axis("adsb", "unknown", {
        ko: "지금 군용기 위치 자료가 비어 있습니다. 반경 안에 없다는 뜻이 아닙니다.",
        en: "The military aircraft snapshot is empty. That does not mean none were nearby.",
      });
    }
    return axis("adsb", "clear", {
      ko: `지금 화면에서 반경 ${ADSB_RADIUS_KM}km 안에 군용기가 잡히지 않았습니다.`,
      en: `No military aircraft within ${ADSB_RADIUS_KM} km in the current snapshot.`,
    });
  }
  const roles = new Set(near.map((plane) => plane.role).filter(Boolean));
  const roleKo = [...roles].slice(0, 3).join(" · ");
  const nearestKm = Math.min(...near.map((plane) => haversineKm(item.lat, item.lng, plane.lat, plane.lng)));
  const raw = near
    .slice(0, 3)
    .map((plane) => [plane.callsign ?? plane.hex, plane.role ?? "", plane.altitude != null ? `${Math.round(plane.altitude)}ft` : ""].filter(Boolean).join(" "))
    .concat(`${lang === "en" ? "nearest" : "가장 가까운"} ${kmText(nearestKm, lang)}`)
    .join(" · ");
  return axis(
    "adsb",
    "hit",
    {
      ko: `지금 반경 ${ADSB_RADIUS_KM}km 안 군용기 ${near.length}대${roleKo ? `(${roleKo})` : ""}. 사건 시각이 아니라 지금 화면의 위치입니다.`,
      en: `${near.length} military aircraft within ${ADSB_RADIUS_KM} km now${roleKo ? ` (${roleKo})` : ""}. This is the current snapshot, not the event time.`,
    },
    { raw: raw || null },
  );
}

/** 기체가 보낸 비상 코드. 스쿼크 칸이 비었어도 emergency 표기가 있으면 코드로 옮긴다. */
function emergencyCodeOf(plane: MilitaryAircraft): string | null {
  const sq = normalizeSquawk(plane.squawk);
  if (isEmergencySquawk(sq)) return sq;
  const em = (plane.emergency ?? "").trim().toLowerCase();
  if (em === "general" || em === "7700") return "7700";
  if (em === "radio" || em === "7600") return "7600";
  if (em === "hijack" || em === "7500") return "7500";
  return null;
}

function squawkAircraftLabel(plane: MilitaryAircraft): string {
  return [plane.callsign?.trim(), plane.type?.trim()].filter(Boolean).join(" ") || plane.hex;
}

/**
 * 항공기 비상신호 축 — 지금 스쿼크 7700·7600·7500을 보내는 항공기를 사건 좌표로 걸러 본다.
 * 코드는 비상이라는 사실만 말하고 사유는 담지 않는다. 자료를 못 받거나 좌표가 없으면 미확인으로 둔다.
 */
export function emergencySquawkAxis(
  item: Pick<StackItem, "lat" | "lng">,
  aircraft: readonly MilitaryAircraft[] | null | undefined,
  lang: CrossLang,
): CrossAxis {
  if (!aircraft) {
    return axis("squawk", "unknown", {
      ko: "항공기 비상신호 자료를 받지 못했습니다.",
      en: "Emergency squawk data did not load.",
    });
  }
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return axis("squawk", "unknown", {
      ko: "사건 좌표가 없어 거리를 재지 못했습니다.",
      en: "No event coordinates, so distance could not be measured.",
    });
  }
  const near = aircraft
    .map((plane) => {
      const code = emergencyCodeOf(plane);
      if (!code) return null;
      if (!Number.isFinite(plane.lat) || !Number.isFinite(plane.lng)) return null;
      return { plane, code, km: haversineKm(item.lat, item.lng, plane.lat, plane.lng) };
    })
    .filter((row): row is { plane: MilitaryAircraft; code: string; km: number } => row != null)
    .filter((row) => row.km <= EMERGENCY_SQUAWK_RADIUS_KM)
    .sort((a, b) => a.km - b.km);
  if (near.length === 0) {
    return axis("squawk", "clear", {
      ko: `반경 내 항공기 비상신호(7700·7600·7500) 없음. (반경 ${EMERGENCY_SQUAWK_RADIUS_KM}km, 지금 스냅샷)`,
      en: `No aircraft emergency squawk (7700/7600/7500) within the radius. (${EMERGENCY_SQUAWK_RADIUS_KM} km, current snapshot)`,
    });
  }
  const first = near[0]!;
  const label = squawkAircraftLabel(first.plane);
  const meaning = emergencySquawkMeaning(first.code, lang === "ko");
  const raw = near
    .slice(0, 3)
    .map((row) =>
      [
        row.plane.hex,
        row.plane.callsign?.trim() ?? "",
        row.plane.type?.trim() ?? "",
        `squawk ${row.code}`,
        `${row.plane.lat.toFixed(3)}, ${row.plane.lng.toFixed(3)}`,
        kmText(row.km, lang),
      ]
        .filter(Boolean)
        .join(" "),
    )
    .join(" · ");
  return axis(
    "squawk",
    "hit",
    {
      ko: `반경 ${EMERGENCY_SQUAWK_RADIUS_KM}km 안 항공기 비상신호 ${near.length}대. 가장 가까운 것은 ${label} · ${meaning} · ${kmText(first.km, "ko")}. 지금 스냅샷이라 사건 시각이 아닙니다.`,
      en: `${near.length} aircraft broadcasting an emergency squawk within ${EMERGENCY_SQUAWK_RADIUS_KM} km. Nearest: ${label} · ${meaning} · ${kmText(first.km, "en")}. Current snapshot, not the event time.`,
    },
    { raw: raw || null },
  );
}

export const squawkAxis = emergencySquawkAxis;

/** UKMTO 해상 경보 축 — 반경 200km, 사건 시각 ±7일. */
export function ukmtoAxis(
  item: Pick<StackItem, "lat" | "lng" | "at">,
  incidents: readonly UkmtoIncidentPoint[] | null | undefined,
  lang: CrossLang,
): CrossAxis {
  if (!incidents) {
    return axis("ukmto", "unknown", { ko: "UKMTO 경보를 받지 못했습니다.", en: "UKMTO warnings did not load." });
  }
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return axis("ukmto", "unknown", {
      ko: "사건 좌표가 없어 거리를 재지 못했습니다.",
      en: "No event coordinates, so distance could not be measured.",
    });
  }
  const rows = incidents
    .filter((row) => Number.isFinite(row.lat) && Number.isFinite(row.lng))
    .map((row) => ({
      row,
      km: haversineKm(item.lat, item.lng, row.lat, row.lng),
      at: row.utcDateOfIncident ? Date.parse(row.utcDateOfIncident) : NaN,
    }))
    .filter((entry) => entry.km <= UKMTO_RADIUS_KM)
    .filter((entry) => {
      if (!Number.isFinite(item.at) || !Number.isFinite(entry.at)) return false;
      return Math.abs(entry.at - item.at) <= UKMTO_WINDOW_DAYS * DAY_MS;
    })
    .sort((a, b) => a.km - b.km);
  if (rows.length === 0) {
    if (incidents.length === 0) {
      return axis("ukmto", "unknown", {
        ko: "UKMTO 경보 목록이 비어 있습니다. 반경 안에 없다는 뜻이 아닙니다.",
        en: "The UKMTO list is empty. That does not mean there was no warning nearby.",
      });
    }
    return axis("ukmto", "clear", {
      ko: `반경 ${UKMTO_RADIUS_KM}km, 사건 시각 ±${UKMTO_WINDOW_DAYS}일 안에 UKMTO 경보가 없습니다.`,
      en: `No UKMTO warning within ${UKMTO_RADIUS_KM} km and ±${UKMTO_WINDOW_DAYS} days of the event.`,
    });
  }
  const first = rows[0]!;
  const raw = [
    first.row.incidentNumber != null ? `#${first.row.incidentNumber}` : "",
    first.row.incidentTypeName,
    first.row.vesselName ?? "",
    first.row.utcDateOfIncident ?? "",
    `${first.row.lat.toFixed(3)}, ${first.row.lng.toFixed(3)}`,
    kmText(first.km, lang),
    first.row.detail ? first.row.detail.slice(0, 140) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return axis(
    "ukmto",
    "hit",
    {
      ko: `반경 ${UKMTO_RADIUS_KM}km, ±${UKMTO_WINDOW_DAYS}일 안 UKMTO 경보 ${rows.length}건. 가장 가까운 것은 ${first.row.incidentTypeName}(${kmText(first.km, "ko")})${Number.isFinite(first.at) ? `, ${utcShort(first.at)}` : ""}.`,
      en: `${rows.length} UKMTO warning${rows.length === 1 ? "" : "s"} within ${UKMTO_RADIUS_KM} km and ±${UKMTO_WINDOW_DAYS} days. Nearest: ${first.row.incidentTypeName} (${kmText(first.km, "en")})${Number.isFinite(first.at) ? `, ${utcShort(first.at)}` : ""}.`,
    },
    { raw: raw || null, at: Number.isFinite(first.at) ? first.at : null },
  );
}

/** AIS 축 — 반경 안에서 위장·다크 의심 또는 제재 일치로 표시된 선박을 센다. */
export function aisAxis(
  item: Pick<StackItem, "lat" | "lng">,
  vessels: readonly AisVessel[] | null | undefined,
  lang: CrossLang,
): CrossAxis {
  if (!vessels) {
    return axis("ais", "unknown", { ko: "선박 위치 자료를 받지 못했습니다.", en: "Vessel position data did not load." });
  }
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return axis("ais", "unknown", {
      ko: "사건 좌표가 없어 거리를 재지 못했습니다.",
      en: "No event coordinates, so distance could not be measured.",
    });
  }
  const near = vessels.filter(
    (vessel) =>
      Number.isFinite(vessel.lat) &&
      Number.isFinite(vessel.lng) &&
      haversineKm(item.lat, item.lng, vessel.lat, vessel.lng) <= AIS_RADIUS_KM,
  );
  const flagged = near.filter((vessel) => vessel.disguised || vessel.sanctionsMatch);
  if (flagged.length === 0) {
    // 위치 자료가 통째로 비었으면 "이상 선박 없음"이 아니라 "못 받음"이다.
    if (vessels.length === 0) {
      return axis("ais", "unknown", {
        ko: "이 시각 선박 위치 자료가 비어 있습니다. 반경 안에 배가 없다는 뜻이 아닙니다.",
        en: "The vessel position feed is empty right now. That does not mean no ship was nearby.",
      });
    }
    return axis("ais", "clear", {
      ko: `지금 반경 ${AIS_RADIUS_KM}km 안 AIS 선박 ${near.length}척 중 위장·다크 의심이나 제재 일치로 표시된 배는 없습니다.`,
      en: `Of ${near.length} AIS vessel${near.length === 1 ? "" : "s"} within ${AIS_RADIUS_KM} km now, none is flagged as disguised, dark or sanctions-matched.`,
    });
  }
  const names = flagged
    .slice(0, 2)
    .map((vessel) => vessel.shipName || vessel.mmsi)
    .filter(Boolean)
    .join(", ");
  const raw = flagged
    .slice(0, 3)
    .map((vessel) =>
      [
        vessel.shipName ?? "",
        `MMSI ${vessel.mmsi}`,
        vessel.disguisedKind ?? (vessel.disguised ? "disguised" : ""),
        vessel.sanctionsMatch ? `제재 일치 ${vessel.sanctionsMatch.entityName} (${vessel.sanctionsMatch.list})` : "",
        `${vessel.lat.toFixed(3)}, ${vessel.lng.toFixed(3)}`,
        kmText(haversineKm(item.lat, item.lng, vessel.lat, vessel.lng), lang),
      ]
        .filter(Boolean)
        .join(" "),
    )
    .join(" · ");
  return axis(
    "ais",
    "hit",
    {
      ko: `지금 반경 ${AIS_RADIUS_KM}km 안 AIS 선박 ${near.length}척 중 ${flagged.length}척이 위장·다크 의심 또는 제재 일치${names ? `(${names})` : ""}. 사건 시각이 아니라 지금 스냅샷입니다.`,
      en: `${flagged.length} of ${near.length} AIS vessels within ${AIS_RADIUS_KM} km now are flagged as disguised, dark or sanctions-matched${names ? ` (${names})` : ""}. This is the current snapshot, not the event time.`,
    },
    { raw: raw || null },
  );
}

/** 통신 장애 축 — IODA가 사건 나라에서 낸 신호. */
export function iodaAxis(
  item: Pick<StackItem, "lat" | "lng" | "at">,
  signals: DossierSignalSet,
  countriesKnown: boolean,
  lang: CrossLang,
): CrossAxis {
  if (!signals.loaded.outages) {
    return axis("ioda", "unknown", { ko: "통신 장애 자료를 받지 못했습니다.", en: "Internet outage data did not load." });
  }
  if (!countriesKnown) {
    return axis("ioda", "unknown", {
      ko: "사건 좌표가 속한 나라를 확인하지 못해 통신 장애와 연결하지 못했습니다.",
      en: "The country at the event point could not be identified, so no outage match was attempted.",
    });
  }
  if (signals.outages.length === 0) {
    return axis("ioda", "clear", {
      ko: `사건 나라에 사건 시각 ±12시간 안 IODA 장애 신호가 없습니다.`,
      en: `No IODA outage signal in the event country within ±12h of the event.`,
    });
  }
  const first = signals.outages[0]!;
  const raw = [
    first.countryLabel,
    first.severity,
    `${lang === "en" ? "start" : "시작"} ${utcShort(Date.parse(first.startTime))}`,
    `${lang === "en" ? "last seen" : "마지막 감지"} ${utcShort(Date.parse(first.lastSeenTime))}`,
    first.condition ? `${lang === "en" ? "condition" : "조건"} ${first.condition}` : "",
    first.sources.join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
  const names = signals.outages.map((row) => row.countryLabel).join(", ");
  return axis(
    "ioda",
    "hit",
    {
      ko: `${names}에 IODA 장애 신호 ${signals.outages.length}건(마지막 감지 ${utcShort(Date.parse(first.lastSeenTime))}). IODA는 이상 신호를 낸 것이라 원인이나 단절 확정은 아닙니다.`,
      en: `${signals.outages.length} IODA signal${signals.outages.length === 1 ? "" : "s"} in ${names} (last seen ${utcShort(Date.parse(first.lastSeenTime))}). IODA reports a signal, not a cause or a confirmed blackout.`,
    },
    { href: first.url || null, raw: raw || null, at: Date.parse(first.lastSeenTime) },
  );
}

/** USGS 천층 진동 축. */
export type UsgsQuakeRow = {
  id: string;
  mag: number | null;
  depthKm: number | null;
  at: number;
  lat: number;
  lng: number;
  place: string;
  url: string | null;
  type: string | null;
  title: string | null;
};

export function usgsAxis(
  item: Pick<StackItem, "lat" | "lng" | "at">,
  quakes: readonly UsgsQuakeRow[] | null | undefined,
  lang: CrossLang,
): CrossAxis {
  if (!quakes) {
    return axis("usgs", "unknown", { ko: "지진 자료를 받지 못했습니다.", en: "Earthquake data did not load." });
  }
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return axis("usgs", "unknown", {
      ko: "사건 좌표가 없어 거리를 재지 못했습니다.",
      en: "No event coordinates, so distance could not be measured.",
    });
  }
  const rows = quakes
    .filter((quake) => Number.isFinite(quake.lat) && Number.isFinite(quake.lng) && Number.isFinite(quake.at))
    .map((quake) => ({ quake, km: haversineKm(item.lat, item.lng, quake.lat, quake.lng) }))
    .filter((entry) => entry.km <= USGS_RADIUS_KM)
    .filter(
      (entry) =>
        entry.quake.depthKm != null &&
        entry.quake.depthKm <= USGS_SHALLOW_KM &&
        entry.quake.mag != null &&
        entry.quake.mag >= USGS_MIN_MAG,
    )
    .filter((entry) => (Number.isFinite(item.at) ? Math.abs(entry.quake.at - item.at) <= USGS_WINDOW_HOURS * 3_600_000 : true))
    .sort((a, b) => (b.quake.mag ?? 0) - (a.quake.mag ?? 0) || a.km - b.km);
  if (rows.length === 0) {
    return axis("usgs", "clear", {
      ko: `반경 ${USGS_RADIUS_KM}km, 사건 시각 ±${USGS_WINDOW_HOURS}시간 안에 깊이 ${USGS_SHALLOW_KM}km 이하·규모 ${USGS_MIN_MAG} 이상 기록이 없습니다. 규모가 작은 폭발은 USGS에 잡히지 않을 수 있습니다.`,
      en: `No record within ${USGS_RADIUS_KM} km and ±${USGS_WINDOW_HOURS}h at depth ${USGS_SHALLOW_KM} km or less and magnitude ${USGS_MIN_MAG}+. Small explosions may not register with USGS.`,
    });
  }
  const first = rows[0]!;
  const raw = [
    first.quake.title ?? first.quake.id,
    first.quake.depthKm != null ? `깊이 ${numText(first.quake.depthKm, 1)}km` : "",
    utcShort(first.quake.at),
    `${first.quake.lat.toFixed(3)}, ${first.quake.lng.toFixed(3)}`,
    first.quake.place,
    first.quake.type ?? "",
    kmText(first.km, lang),
  ]
    .filter(Boolean)
    .join(" · ");
  return axis(
    "usgs",
    "hit",
    {
      ko: `반경 ${USGS_RADIUS_KM}km, ±${USGS_WINDOW_HOURS}시간 안 천층 진동 ${rows.length}건. 가장 큰 것은 규모 ${numText(first.quake.mag, 1)}·깊이 ${numText(first.quake.depthKm, 1)}km(${first.quake.place || `${kmText(first.km, "ko")} 떨어진 곳`}, ${utcShort(first.quake.at)}). 폭발이 지진처럼 기록된 것일 수 있지만, 원인은 USGS가 말하지 않습니다.`,
      en: `${rows.length} shallow record${rows.length === 1 ? "" : "s"} within ${USGS_RADIUS_KM} km and ±${USGS_WINDOW_HOURS}h. Largest: M ${numText(first.quake.mag, 1)}, depth ${numText(first.quake.depthKm, 1)} km (${first.quake.place || `${kmText(first.km, "en")} away`}, ${utcShort(first.quake.at)}). An explosion can register as a quake, but USGS does not say what caused it.`,
    },
    { href: first.quake.url, raw: raw || null, at: first.quake.at },
  );
}

/** 보도 기준 전쟁위험 보험료의 해역 id. */
export function warRiskRegionFor(item: Pick<StackItem, "sea" | "lat" | "lng" | "place">): string | null {
  const text = `${item.place ?? ""}`.toLowerCase();
  if (item.sea === "hormuz" || /hormuz/.test(text)) return "hormuz";
  if (item.sea === "red_sea" || item.sea === "gulf_of_aden" || /red sea|bab el|aden/.test(text)) return "red-sea";
  if (item.sea === "black_sea") return "black-sea";
  if (/taiwan/.test(text)) return "taiwan-strait";
  return null;
}

export type MarketSnapshot = {
  /** 해운지수(BDRY·ZIM·SBLK) — /api/freight-indices */
  freight: readonly FreightIndex[] | null;
  /** 유가·VIX — /api/stock-tickers */
  stocks: readonly StockTickerItem[] | null;
  /** 보도 기준 전쟁위험 보험료 — /api/war-risk */
  warRisk: readonly WarRiskQuote[] | null;
};

/** 등락이 "뛰었다"고 부를 하한. 전일 대비 %다. */
export const MARKET_UP = { oil: 1.5, vix: 5, freight: 2 } as const;

function stockOf(stocks: readonly StockTickerItem[] | null, symbol: string): StockTickerItem | null {
  return stocks?.find((row) => row.symbol === symbol) ?? null;
}

/** 시장 축 — 전쟁위험 보험료·유가·해운지수가 같은 방향으로 뛰었는지. */
export function marketAxis(
  item: Pick<StackItem, "sea" | "lat" | "lng" | "place" | "at">,
  market: MarketSnapshot | null | undefined,
  lang: CrossLang,
): CrossAxis {
  const region = warRiskRegionFor(item);
  if (!market) {
    return axis("market", "unknown", { ko: "시장 자료를 받지 못했습니다.", en: "Market data did not load." });
  }
  const { freight, stocks, warRisk } = market;
  const loaded = Boolean(freight || stocks || warRisk);
  if (!loaded) {
    return axis("market", "unknown", { ko: "시장 자료를 받지 못했습니다.", en: "Market data did not load." });
  }

  const base = Number.isFinite(item.at) ? item.at : Date.now();
  const riskRows = (warRisk ?? [])
    .filter((quote) => region != null && quote.region === region && quote.ratePct != null)
    .map((quote) => ({ quote, at: quote.publishedAt ? Date.parse(quote.publishedAt) : NaN }))
    .filter((entry) => Number.isFinite(entry.at) && Math.abs(entry.at - base) <= WAR_RISK_WINDOW_DAYS * DAY_MS)
    .sort((a, b) => b.at - a.at);
  const risk = riskRows[0] ?? null;

  const oil = stockOf(stocks, "CL=F") ?? stockOf(stocks, "BZ=F");
  const vix = stockOf(stocks, "^VIX");
  const freights = (freight ?? []).filter((row) => Number.isFinite(row.changePercent));

  const oilUp = oil?.changePercent != null && oil.changePercent >= MARKET_UP.oil;
  const vixUp = vix?.changePercent != null && vix.changePercent >= MARKET_UP.vix;
  const freightUp = freights.filter((row) => row.changePercent >= MARKET_UP.freight);
  const riskUp = risk?.quote.direction === "up";

  const moversKo: string[] = [];
  const moversEn: string[] = [];
  const rawBits: string[] = [];
  if (oil && oil.changePercent != null) {
    if (oilUp) {
      moversKo.push(`${oil.label || oil.symbol} +${numText(oil.changePercent, 2)}%`);
      moversEn.push(`${oil.label || oil.symbol} +${numText(oil.changePercent, 2)}%`);
    }
    rawBits.push(
      [
        oil.symbol,
        oil.price != null ? String(oil.price) : "",
        `${oil.changePercent >= 0 ? "+" : ""}${numText(oil.changePercent, 2)}%`,
        oil.asOf ?? "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  }
  if (vix && vix.changePercent != null) {
    if (vixUp) {
      moversKo.push(`VIX +${numText(vix.changePercent, 1)}%`);
      moversEn.push(`VIX +${numText(vix.changePercent, 1)}%`);
    }
    rawBits.push([vix.symbol, `${vix.changePercent >= 0 ? "+" : ""}${numText(vix.changePercent, 2)}%`, vix.asOf ?? ""].filter(Boolean).join(" "));
  }
  for (const row of freights) {
    rawBits.push([row.symbol, `${row.changePercent >= 0 ? "+" : ""}${numText(row.changePercent, 2)}%`, row.updatedAt ?? ""].filter(Boolean).join(" "));
  }
  if (freightUp.length > 0) {
    const names = freightUp.map((row) => `${row.symbol} +${numText(row.changePercent, 2)}%`).join(" · ");
    moversKo.push(names);
    moversEn.push(names);
  }
  if (risk) {
    const high = risk.quote.rateHighPct != null ? `~${risk.quote.rateHighPct}%` : "";
    rawBits.push(
      [
        `${lang === "en" ? "war-risk" : "전쟁위험"} ${risk.quote.ratePct}${high}`,
        risk.quote.direction ?? "",
        risk.quote.outlet ?? "",
        risk.quote.publishedAt ?? "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    if (riskUp) {
      moversKo.push(`전쟁위험 보험료 ${risk.quote.ratePct}%${high}(오름)`);
      moversEn.push(`war-risk ${risk.quote.ratePct}%${high} (rising)`);
    }
  }

  const raw = rawBits.join(" · ");
  if (moversKo.length === 0) {
    const bitsKo: string[] = [];
    const bitsEn: string[] = [];
    if (oil?.changePercent != null) {
      bitsKo.push(`유가 ${oil.changePercent >= 0 ? "+" : ""}${numText(oil.changePercent, 2)}%`);
      bitsEn.push(`oil ${oil.changePercent >= 0 ? "+" : ""}${numText(oil.changePercent, 2)}%`);
    }
    if (freights.length > 0) {
      bitsKo.push(`해운지수 최대 ${numText(Math.max(...freights.map((row) => row.changePercent)), 2)}%`);
      bitsEn.push(`freight max ${numText(Math.max(...freights.map((row) => row.changePercent)), 2)}%`);
    }
    if (risk) {
      bitsKo.push(`전쟁위험 ${risk.quote.ratePct}%`);
      bitsEn.push(`war-risk ${risk.quote.ratePct}%`);
    }
    return axis("market", "clear", {
      ko: bitsKo.length > 0 ? `${bitsKo.join(" · ")}. 오늘 시세·보도에서 급등으로 부를 움직임이 없습니다.` : "이 해역을 겨냥한 시장 수치가 없습니다.",
      en: bitsEn.length > 0 ? `${bitsEn.join(" · ")}. Nothing in today's quotes or reports counts as a jump.` : "No market figure for this waterway.",
    }, { raw: raw || null });
  }
  return axis(
    "market",
    "hit",
    {
      ko: `${moversKo.join(" · ")} 올랐습니다. 전일 대비 등락이고, 보험사 견적표가 아닙니다.`,
      en: `${moversEn.join(" · ")} moved up. Change is versus the previous day, not an insurer quote.`,
    },
    { href: risk?.quote.url ?? null, raw: raw || null, at: risk?.at ?? null },
  );
}

/* ── 주변 맥락 4축: 에너지 시설 · 군사훈련 · 전력/BGP · 공시/정책 ── */

function severityRank(severity: EnergyAnomaly["severity"]): number {
  return severity === "critical" ? 2 : 1;
}

/**
 * 에너지 시설 이상 축 — 사건 좌표 반경 안 시설에서 지진·열점 이상이 잡혔는지.
 * 시설은 평시에도 가동·플레어링으로 열점이 잡힐 수 있어 인과로 말하지 않는다.
 */
export function energyAxis(
  item: Pick<StackItem, "lat" | "lng" | "at">,
  anomalies: readonly EnergyAnomaly[] | null | undefined,
  lang: CrossLang,
): CrossAxis {
  if (!anomalies) {
    return axis("energy", "unknown", {
      ko: "에너지 시설 이상 자료를 받지 못했습니다.",
      en: "Energy facility anomaly data did not load.",
    });
  }
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return axis("energy", "unknown", {
      ko: "사건 좌표가 없어 시설 거리를 재지 못했습니다.",
      en: "No event coordinates, so facility distance could not be measured.",
    });
  }
  const base = Number.isFinite(item.at) ? item.at : null;
  const rows = anomalies
    .filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng) && Number.isFinite(a.magnitudeOrFrp))
    .map((a) => {
      const at = Date.parse(a.occurredAt);
      return { a, km: haversineKm(item.lat, item.lng, a.lat, a.lng), at: Number.isFinite(at) ? at : null };
    })
    .filter((row) => row.km <= ENERGY_RADIUS_KM)
    .filter(
      (row) => base == null || row.at == null || Math.abs(row.at - base) <= ENERGY_WINDOW_HOURS * 3_600_000,
    )
    .sort((x, y) => severityRank(y.a.severity) - severityRank(x.a.severity) || x.km - y.km);

  const windowKo = base != null ? `, 사건 시각 ±${ENERGY_WINDOW_HOURS}시간` : "";
  const windowEn = base != null ? ` and ±${ENERGY_WINDOW_HOURS}h of the event` : "";
  if (rows.length === 0) {
    return axis("energy", "clear", {
      ko: `반경 ${ENERGY_RADIUS_KM}km${windowKo} 안에 에너지 시설 이상이 없습니다.`,
      en: `No energy facility anomaly within ${ENERGY_RADIUS_KM} km${windowEn}.`,
    });
  }
  const first = rows[0]!;
  const name = lang === "en" ? first.a.facilityName : first.a.facilityNameKo;
  const isThermal = first.a.kind === "thermal";
  const measure =
    lang === "en"
      ? isThermal
        ? `FRP ${numText(first.a.magnitudeOrFrp)} MW`
        : `M ${numText(first.a.magnitudeOrFrp)}`
      : isThermal
        ? `FRP ${numText(first.a.magnitudeOrFrp)}MW`
        : `규모 ${numText(first.a.magnitudeOrFrp)}`;
  const kindKo = isThermal ? "열점" : "지진";
  const kindEn = isThermal ? "heat" : "quake";
  const time = first.at != null ? utcShort(first.at) : "";
  const raw = [
    first.a.severity,
    `${kindEn} ${measure}`,
    name,
    `${lang === "en" ? "facility distance" : "시설 거리"} ${kmText(first.km, lang)}`,
    time,
  ]
    .filter(Boolean)
    .join(" · ");
  return axis(
    "energy",
    "hit",
    {
      ko: `반경 ${ENERGY_RADIUS_KM}km 안 에너지 시설 이상 ${rows.length}건. 가장 가까운 것은 ${name} · ${kmText(first.km, "ko")} · ${kindKo} ${measure}${time ? ` · ${time}` : ""}. 평시 가동·플레어링 가능성 있음. 직접 인과는 미확인입니다.`,
      en: `${rows.length} energy facility anomal${rows.length === 1 ? "y" : "ies"} within ${ENERGY_RADIUS_KM} km. Nearest: ${name} · ${kmText(first.km, "en")} · ${kindEn} ${measure}${time ? ` · ${time}` : ""}. Routine operation or flaring is possible. No causal link confirmed.`,
    },
    { href: first.a.sourceUrl || null, raw: raw || null, at: first.at },
  );
}

/**
 * 군사훈련 구역 축 — 지금 활성인 훈련의 다각형 안이거나 대표점 반경 안인지.
 * 좌표는 지명 기준 대략 위치라 정확한 구역 경계로 말하지 않는다.
 */
export function exerciseAxis(
  item: Pick<StackItem, "lat" | "lng">,
  exercises: readonly MilitaryExercise[] | null | undefined,
  lang: CrossLang,
): CrossAxis {
  if (!exercises) {
    return axis("exercise", "unknown", {
      ko: "군사훈련 구역 자료를 받지 못했습니다.",
      en: "Military exercise zone data did not load.",
    });
  }
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
    return axis("exercise", "unknown", {
      ko: "사건 좌표가 없어 훈련 구역과 대조하지 못했습니다.",
      en: "No event coordinates, so exercise zones could not be compared.",
    });
  }
  if (exercises.length === 0) {
    return axis("exercise", "unknown", {
      ko: "군사훈련 목록이 비어 있습니다. 반경 안에 없다는 뜻이 아닙니다.",
      en: "The military exercise list is empty. That does not mean none is nearby.",
    });
  }
  const active = exercises.filter((ex) => ex.active === true);
  if (active.length === 0) {
    return axis("exercise", "clear", {
      ko: "지금 활성 상태로 받은 군사훈련 구역이 없습니다.",
      en: "No military exercise zone is marked active right now.",
    });
  }
  const rows = active
    .map((ex) => {
      let inside = false;
      let km = Number.POSITIVE_INFINITY;
      if (ex.geojson && pointInPolygon(item.lng, item.lat, ex.geojson)) {
        inside = true;
        km = 0;
      } else {
        if (ex.geojson) km = Math.min(km, distanceToGeometryKm(item.lat, item.lng, ex.geojson));
        if (
          typeof ex.lat === "number" &&
          typeof ex.lng === "number" &&
          Number.isFinite(ex.lat) &&
          Number.isFinite(ex.lng)
        ) {
          km = Math.min(km, haversineKm(item.lat, item.lng, ex.lat, ex.lng));
        }
      }
      return { ex, inside, km };
    })
    .filter((row) => row.inside || row.km <= EXERCISE_RADIUS_KM)
    .sort((a, b) => Number(b.inside) - Number(a.inside) || a.km - b.km);
  if (rows.length === 0) {
    return axis("exercise", "clear", {
      ko: `반경 ${EXERCISE_RADIUS_KM}km 안에 지금 활성인 군사훈련 구역이 없습니다.`,
      en: `No active military exercise zone within ${EXERCISE_RADIUS_KM} km.`,
    });
  }
  const first = rows[0]!;
  const domain = exerciseDomain(first.ex);
  const domainLabel = EXERCISE_DOMAIN_LABEL[domain][lang];
  const actors = first.ex.actors.map((ac) => EXERCISE_ACTOR_LABEL[ac]?.[lang] ?? ac).join(", ");
  const where = first.inside
    ? lang === "en"
      ? "inside the zone"
      : "구역 안"
    : `${kmText(first.km, lang)}${lang === "en" ? " away" : " 떨어진 곳"}`;
  const href = first.ex.sources.find((source) => typeof source.url === "string" && source.url)?.url ?? null;
  const startMs = first.ex.startsAt ? Date.parse(first.ex.startsAt) : NaN;
  const raw = [
    domain,
    first.ex.title,
    actors,
    first.ex.startsAt && first.ex.endsAt
      ? `${first.ex.startsAt}~${first.ex.endsAt}`
      : first.ex.startsAt ?? "",
    first.ex.locationLabel ?? "",
    EXERCISE_CONFIDENCE_LABEL[first.ex.confidence][lang],
    first.inside ? (lang === "en" ? "inside zone" : "구역 안") : kmText(first.km, lang),
  ]
    .filter(Boolean)
    .join(" · ");
  return axis(
    "exercise",
    "hit",
    {
      ko: `반경 ${EXERCISE_RADIUS_KM}km 안 활성 군사훈련 ${rows.length}건. ${domainLabel} · ${first.ex.title}${actors ? `(${actors})` : ""} · ${where}. 지명 기준 대략 위치입니다. 직접 인과는 미확인입니다.`,
      en: `${rows.length} active military exercise${rows.length === 1 ? "" : "s"} within ${EXERCISE_RADIUS_KM} km. ${domainLabel} · ${first.ex.title}${actors ? ` (${actors})` : ""} · ${where}. Approximate location by place name. No causal link confirmed.`,
    },
    { href, raw: raw || null, at: Number.isFinite(startMs) ? startMs : null },
  );
}

const POWER_MARKET_ISO2: Record<string, string> = { uk: "GB", de: "DE" };
const POWER_MARKET_ANCHOR: Record<string, { lat: number; lng: number }> = {
  uk: { lat: 51.51, lng: -0.13 },
  de: { lat: 51.16, lng: 10.45 },
};
const POWER_MARKET_NAME: Record<string, { ko: string; en: string }> = {
  uk: { ko: "영국", en: "UK" },
  de: { ko: "독일", en: "Germany" },
};
const POWER_ALERT_LABEL: Record<PowerGridAlertKind, { ko: string; en: string }> = {
  negative: { ko: "도매가 마이너스", en: "negative price" },
  spike: { ko: "도매가 스파이크", en: "price spike" },
  jump: { ko: "24시간 급변", en: "24h jump" },
};
const BGP_ALERT_LABEL: Record<BgpAnomalyKind, { ko: string; en: string }> = {
  "prefix-drop": { ko: "프리픽스 감소", en: "prefix drop" },
  "prefix-surge": { ko: "프리픽스 급증", en: "prefix surge" },
  "asn-change": { ko: "ASN 수 변화", en: "ASN change" },
};

export type GridAxisInput = {
  powerGrid?: PowerGridPayload | null;
  bgpRouting?: BgpRoutingPayload | null;
  /** 사건 좌표가 속한 나라 ISO2 — 없으면 좌표 거리로만 본다 */
  countryIso2?: string | null;
  /** 좌표 없는 사건(제재·거시·사이버)에서 사건 글이 가리킨 나라들 — 하나라도 감시 대상이면 본다 */
  countryIso2s?: readonly string[] | null;
  /** 좌표 없이 나라 코드만으로 감시 대상과 맞출지. 기본은 거짓(기존 호출 규칙 유지) */
  allowCoordinateFree?: boolean;
};

function powerMarketLine(market: PowerGridMarket, lang: CrossLang): { text: string; raw: string } {
  const alerts = market.alerts.map((kind) => POWER_ALERT_LABEL[kind][lang]).join(", ");
  const name = lang === "en" ? market.nameEn : market.nameKo;
  const price = `${market.currency === "GBP" ? "£" : "€"}${market.price.toFixed(2)}/MWh`;
  const pct = market.change24hPct != null ? ` · 24h ${market.change24hPct > 0 ? "+" : ""}${numText(market.change24hPct)}%` : "";
  return {
    text: `${name} ${alerts} ${price}${pct}`,
    raw: `${market.id.toUpperCase()} ${price} · alerts ${market.alerts.join(",")}${pct} · ${market.observedAt}`,
  };
}

function bgpCountryLine(country: BgpCountrySnapshot, lang: CrossLang): { text: string; raw: string } {
  const alerts = country.alerts.map((kind) => BGP_ALERT_LABEL[kind][lang]).join(", ");
  const name = lang === "en" ? country.nameEn : country.nameKo;
  return {
    text: `${name} BGP ${alerts}`,
    raw: `${country.code} IPv4 ${country.v4} · IPv6 ${country.v6} · ASN ${country.asns} · alerts ${country.alerts.join(",")} · ${country.observedAt}`,
  };
}

/**
 * 전력·BGP 장애 축 — 영국·독일 전력 도매가와 RIPE BGP 국가 집계에서 지금 경보가 있는지.
 * 감시 대상 밖 나라는 outOfScope로 표시하고, 받지 못한 자료는 미확인으로 둔다.
 */
export function gridAxis(
  item: Pick<StackItem, "lat" | "lng">,
  inputs: GridAxisInput | null | undefined,
  lang: CrossLang,
): CrossAxis {
  const power =
    inputs?.powerGrid &&
    inputs.powerGrid.ok === true &&
    Array.isArray(inputs.powerGrid.markets) &&
    inputs.powerGrid.markets.length > 0
      ? inputs.powerGrid
      : null;
  const bgp =
    inputs?.bgpRouting &&
    inputs.bgpRouting.ok === true &&
    Array.isArray(inputs.bgpRouting.countries) &&
    inputs.bgpRouting.countries.length > 0
      ? inputs.bgpRouting
      : null;
  if (!power && !bgp) {
    return axis("grid", "unknown", {
      ko: "전력·BGP 장애 자료를 받지 못했습니다.",
      en: "Power grid and BGP data did not load.",
    });
  }
  const isoList = new Set<string>();
  for (const code of inputs?.countryIso2s ?? []) if (code) isoList.add(code.toUpperCase());
  if (inputs?.countryIso2) isoList.add(inputs.countryIso2.toUpperCase());
  const hasPoint = Number.isFinite(item.lat) && Number.isFinite(item.lng);
  if (!hasPoint && !(inputs?.allowCoordinateFree && isoList.size > 0)) {
    return axis("grid", "unknown", {
      ko: "사건 좌표가 없어 전력·BGP 감시 지역과 맞추지 못했습니다.",
      en: "No event coordinates, so the grid/BGP watch region could not be matched.",
    });
  }
  const powerCover = Object.keys(POWER_MARKET_ANCHOR).filter((id) => {
    if (isoList.size > 0) return isoList.has(POWER_MARKET_ISO2[id]!);
    const anchor = POWER_MARKET_ANCHOR[id]!;
    return haversineKm(item.lat, item.lng, anchor.lat, anchor.lng) <= GRID_COORD_RADIUS_KM;
  });
  const bgpCover = BGP_COUNTRIES.filter((country) => {
    if (isoList.size > 0) return isoList.has(country.code);
    return haversineKm(item.lat, item.lng, country.lat, country.lng) <= GRID_COORD_RADIUS_KM;
  }).map((country) => country.code);
  if (powerCover.length === 0 && bgpCover.length === 0) {
    return axis(
      "grid",
      "unknown",
      {
        ko: "전력·BGP 감시 범위 밖입니다. 전력은 영국·독일, BGP는 우크라이나·이란·대만·이스라엘·러시아·팔레스타인만 봅니다.",
        en: "Outside the grid/BGP watch area. Power covers the UK and Germany; BGP covers Ukraine, Iran, Taiwan, Israel, Russia and Palestine.",
      },
      { outOfScope: true },
    );
  }

  const hits: Array<{ text: string; raw: string; href: string | null; at: number | null }> = [];
  const missingKo: string[] = [];
  const missingEn: string[] = [];
  const checkedKo: string[] = [];
  const checkedEn: string[] = [];

  for (const id of powerCover) {
    const name = POWER_MARKET_NAME[id] ?? { ko: id, en: id };
    if (!power) {
      missingKo.push(`${name.ko} 전력 도매가`);
      missingEn.push(`${name.en} power price`);
      continue;
    }
    const market = power.markets.find((row) => row.id === id) ?? null;
    if (!market) {
      missingKo.push(`${name.ko} 전력 도매가`);
      missingEn.push(`${name.en} power price`);
      continue;
    }
    checkedKo.push(`${name.ko} 전력 도매가`);
    checkedEn.push(`${name.en} power price`);
    if (market.alerts.length > 0) {
      const line = powerMarketLine(market, lang);
      const observed = Date.parse(market.observedAt);
      hits.push({
        text: line.text,
        raw: line.raw,
        href: market.sourceUrl || null,
        at: Number.isFinite(observed) ? observed : null,
      });
    }
  }

  for (const code of bgpCover) {
    const meta = BGP_COUNTRIES.find((country) => country.code === code)!;
    if (!bgp) {
      missingKo.push(`${meta.nameKo} BGP`);
      missingEn.push(`${meta.nameEn} BGP`);
      continue;
    }
    const country = bgp.countries.find((row) => row.code === code) ?? null;
    if (!country) {
      missingKo.push(`${meta.nameKo} BGP`);
      missingEn.push(`${meta.nameEn} BGP`);
      continue;
    }
    checkedKo.push(`${meta.nameKo} BGP`);
    checkedEn.push(`${meta.nameEn} BGP`);
    if (country.alerts.length > 0) {
      const line = bgpCountryLine(country, lang);
      const observed = Date.parse(country.observedAt);
      hits.push({
        text: line.text,
        raw: line.raw,
        href: country.sourceUrl || null,
        at: Number.isFinite(observed) ? observed : null,
      });
    }
  }

  if (hits.length > 0) {
    const first = hits[0]!;
    const texts = hits.slice(0, 2).map((hit) => hit.text);
    const rest = hits.length > 2 ? (lang === "en" ? ` +${hits.length - 2} more` : ` 외 ${hits.length - 2}건`) : "";
    return axis(
      "grid",
      "hit",
      {
        ko: `${texts.join(", ")}${rest}. 지금 스냅샷 기준이고 직접 인과는 미확인입니다.`,
        en: `${texts.join(", ")}${rest}. Current snapshot; no causal link confirmed.`,
      },
      { href: first.href, raw: hits.map((hit) => hit.raw).slice(0, 3).join(" · ") || null, at: first.at },
    );
  }
  if (missingKo.length > 0) {
    return axis("grid", "unknown", {
      ko: `${missingKo.join("·")} 자료를 받지 못했습니다.`,
      en: `Missing data: ${missingEn.join(", ")}.`,
    });
  }
  return axis("grid", "clear", {
    ko: `${checkedKo.join("·")} 감시에서 지금 장애·급변 경보가 없습니다. 지금 스냅샷 기준입니다.`,
    en: `No disruption or sudden-move alert in ${checkedEn.join(", ")} right now. Current snapshot.`,
  });
}

export type FilingsSnapshot = {
  sec?: readonly SecFilingItem[] | null;
  dsca?: readonly DscaFmsItem[] | null;
  centralBank?: readonly CentralBankItem[] | null;
  euGas?: EuGasStoragePayload | null;
};

export const DEFENSE_TOPIC =
  /\b(?:arms?|weapons?|defen[cs]e|munitions?|missiles?|artillery|howitzers?|ammunition|airstrikes?|fighters?|warships?|submarines?|tanks?|himars|patriot|nasams|tomahawk|f-?16|f-?35|dsca)\b|무기|방산|군수|탄약|미사일|방공|전투기|함정|잠수함|포병|장갑차|전차/i;
export const ENERGY_TOPIC =
  /\b(?:energy|oil|gas|natural gas|lng|refiner(?:y|ies)|pipeline|power plant|electricity|power grid|crude|petroleum|opec|storage)\b|에너지|가스|천연가스|원유|석유|정유|전력망|발전소|원전|송유관|가스관/i;
export const SANCTIONS_TOPIC =
  /\b(?:sanctions?|export controls?|embargo|blacklist|entity list|tariffs?)\b|제재|수출\s*통제|금수|블랙리스트/i;
export const MACRO_TOPIC =
  /\b(?:interest rates?|rate (?:cut|hike|decision)|central bank|federal reserve|fomc|ecb|boj|inflation|monetary policy|gdp|recession|treasury|yield|currenc(?:y|ies)|dollar|exchange rate)\b|금리|기준금리|연준|중앙은행|물가|인플레이션|통화정책|국채|환율|경기침체|달러/i;

export const EUROZONE = new Set([
  "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
]);
export const EU_MEMBERS = new Set([
  "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK",
]);

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizePlace(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
}

function withinDays(atMs: number, baseMs: number, days: number): boolean {
  return Math.abs(atMs - baseMs) <= days * DAY_MS;
}

function dateOnlyMs(value: string | null | undefined): number {
  if (!value) return NaN;
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
}

type FilingHit = {
  at: number | null;
  href: string | null;
  ko: string;
  en: string;
  raw: string;
};

/**
 * 관련 공시·정책 축 — 사건 나라·주제와 실제로 걸리는 최근 기록만 확인으로 센다.
 * 주제(무기·방산 / 에너지·가스 / 제재 / 거시)와 나라가 둘 다 맞아야 하며,
 * 기업 이름이 사건 본문에 직접 나오는 경우만 예외로 본다. 억지 매칭을 하지 않는다.
 */
export function filingsAxis(
  item: StackItem,
  snapshot: FilingsSnapshot | null | undefined,
  context: {
    countryIso2?: string | null;
    /** 사건 글이 가리킨 나라 코드들 — 좌표 없는 사건(제재·거시·사이버)에서 종이 아닌 여러 나라를 본다 */
    countryIso2s?: readonly string[] | null;
    countryName?: string | null;
  },
  lang: CrossLang,
): CrossAxis {
  if (!snapshot) {
    return axis("filings", "unknown", {
      ko: "공시·정책 자료를 받지 못했습니다.",
      en: "Filing and policy data did not load.",
    });
  }
  const sec: readonly SecFilingItem[] | null = Array.isArray(snapshot.sec) ? snapshot.sec : null;
  const dsca: readonly DscaFmsItem[] | null = Array.isArray(snapshot.dsca) ? snapshot.dsca : null;
  const cb: readonly CentralBankItem[] | null = Array.isArray(snapshot.centralBank) ? snapshot.centralBank : null;
  const gas = snapshot.euGas && snapshot.euGas.ok === true && snapshot.euGas.available !== false ? snapshot.euGas : null;
  if (!sec && !dsca && !cb && !gas) {
    return axis("filings", "unknown", {
      ko: "공시·정책 자료를 받지 못했습니다.",
      en: "Filing and policy data did not load.",
    });
  }

  const base = Number.isFinite(item.at) ? item.at : Date.now();
  const text = dossierEventText(item);
  const blob = `${text} ${item.place ?? ""}`;
  const placeNorm = normalizePlace(context.countryName) || normalizePlace(item.place);
  const isoSet = new Set<string>();
  for (const code of context.countryIso2s ?? []) if (code) isoSet.add(code.toUpperCase());
  if (context.countryIso2) isoSet.add(context.countryIso2.toUpperCase());
  const nameIso = iso2ForCountryName(context.countryName) ?? iso2ForCountryName(item.place);
  if (nameIso) isoSet.add(nameIso);
  const topics = {
    defense: DEFENSE_TOPIC.test(blob),
    energy: ENERGY_TOPIC.test(blob),
    sanctions: SANCTIONS_TOPIC.test(blob),
    macro: MACRO_TOPIC.test(blob),
  };
  const hits: FilingHit[] = [];

  if (sec) {
    for (const filing of sec) {
      const at = dateOnlyMs(filing.filingDate);
      if (!Number.isFinite(at) || !withinDays(at, base, FILINGS_WINDOW_DAYS)) continue;
      const mentioned = new RegExp(
        `\\b${escapeRegExp(filing.ticker)}\\b|\\b${escapeRegExp(filing.company)}\\b`,
        "i",
      ).test(blob);
      const countryMatch = isoSet.has("US");
      const sectorTopic =
        (filing.sector === "defense" && topics.defense) || (filing.sector === "energy" && topics.energy);
      if (!mentioned && !(countryMatch && sectorTopic)) continue;
      const items = filing.items
        .filter((code) => code !== "9.01")
        .slice(0, 2)
        .map((code) => secItemLabel(code, lang === "en"))
        .join(" · ");
      hits.push({
        at,
        href: filing.documentUrl || null,
        ko: `${filing.company}(${filing.ticker}) ${filing.form} 공시 · ${filing.filingDate}${items ? ` · ${items}` : ""}`,
        en: `${filing.company} (${filing.ticker}) ${filing.form} filing · ${filing.filingDate}${items ? ` · ${items}` : ""}`,
        raw: `${filing.ticker} ${filing.form} ${filing.filingDate} · ${filing.items.join(",") || "-"} · ${filing.sector}`,
      });
    }
  }

  if (dsca) {
    for (const notice of dsca) {
      const at = dateOnlyMs(notice.publishedDate);
      if (!Number.isFinite(at) || !withinDays(at, base, FILINGS_WINDOW_DAYS)) continue;
      const countryIso2 = iso2ForCountryName(notice.country) ?? iso2ForCountryName(notice.purchaser);
      const countryNorm = normalizePlace(notice.country);
      const countryMatch =
        (countryIso2 != null && isoSet.has(countryIso2)) ||
        (countryNorm.length >= 3 && placeNorm.length >= 3 && (placeNorm === countryNorm || (placeNorm.includes(countryNorm) && countryNorm.length >= 4) || (countryNorm.includes(placeNorm) && placeNorm.length >= 4)));
      const systemMentioned =
        Boolean(notice.system) && text.toLowerCase().includes(notice.system.toLowerCase());
      if (!countryMatch || !(topics.defense || systemMentioned)) continue;
      const value = formatUsdCompact(notice.valueUsd) || notice.valueText;
      hits.push({
        at,
        href: notice.sourceUrl || null,
        ko: `${notice.country} 무기수출 공고 · ${notice.system || notice.title}${value ? ` · ${value}` : ""} · ${notice.publishedDate}`,
        en: `${notice.country} arms sales notice · ${notice.system || notice.title}${value ? ` · ${value}` : ""} · ${notice.publishedDate}`,
        raw: `${notice.transmittalNo || notice.documentNumber} · ${notice.kind} · ${notice.country} · ${notice.system || notice.title} · ${value} · ${notice.publishedDate}`,
      });
    }
  }

  if (cb && topics.macro) {
    for (const release of cb) {
      if (release.tier !== "high") continue;
      const at = Date.parse(release.publishedAt);
      if (!Number.isFinite(at) || !withinDays(at, base, FILINGS_WINDOW_DAYS)) continue;
      const bankNamed =
        release.bank === "FED"
          ? /\b(?:federal reserve|fomc|powell)\b|연준|연방준비/i.test(blob)
          : release.bank === "BOJ"
            ? /\b(?:bank of japan|boj|ueda)\b|일본은행/i.test(blob)
            : /\b(?:european central bank|ecb|lagarde)\b|유럽중앙은행/i.test(blob);
      const bankMatch =
        bankNamed ||
        (release.bank === "FED"
          ? isoSet.has("US")
          : release.bank === "BOJ"
            ? isoSet.has("JP")
            : [...isoSet].some((code) => EUROZONE.has(code)));
      if (!bankMatch) continue;
      const meta = CENTRAL_BANK_META[release.bank as CentralBankCode];
      const bankName = meta ? meta.name[lang] : release.bankName;
      const keywords = release.keywords
        .slice(0, 2)
        .map((key) => CENTRAL_BANK_KEYWORD_LABELS[key]?.[lang] ?? key)
        .join(" · ");
      const date = release.publishedAt.slice(0, 10);
      hits.push({
        at,
        href: release.sourceUrl || null,
        ko: `${bankName} 발표 · ${release.title}${keywords ? ` · ${keywords}` : ""} · ${date}`,
        en: `${bankName} release · ${release.title}${keywords ? ` · ${keywords}` : ""} · ${date}`,
        raw: `${release.bank} · ${release.tier} · ${release.keywords.join(",")} · ${date}`,
      });
    }
  }

  if (gas && topics.energy) {
    let countryRow: (typeof gas.countries)[number] | null = null;
    for (const code of isoSet) {
      const row = gas.countries.find((itemRow) => itemRow.code === code) ?? null;
      if (row && row.fillPct != null) {
        countryRow = row;
        break;
      }
    }
    const euRow = !countryRow && [...isoSet].some((code) => EU_MEMBERS.has(code)) ? gas.eu : null;
    const row = countryRow ?? euRow;
    if (row && row.fillPct != null) {
      const gasDay = row.gasDay ?? gas.gasDay;
      const gasDayMs = dateOnlyMs(gasDay);
      const near = !Number.isFinite(gasDayMs) || Math.abs(gasDayMs - base) <= GAS_STORAGE_MAX_DAY_GAP * DAY_MS;
      if (near && Number.isFinite(gasDayMs)) {
        const name = countryRow
          ? lang === "en"
            ? countryRow.nameEn
            : countryRow.nameKo
          : "EU";
        const change = row.fillChangePctPt;
        const changeText =
          change != null ? `${change > 0 ? "+" : ""}${numText(change, 1)}%p` : null;
        hits.push({
          at: gasDayMs,
          href: AGSI_SITE_URL,
          ko: `${name} 가스 저장고 충전율 ${numText(row.fillPct, 1)}% (${gasDay})${changeText ? ` · 전일 대비 ${changeText}` : ""}`,
          en: `${name} gas storage ${numText(row.fillPct, 1)}% full (${gasDay})${changeText ? ` · ${changeText} vs previous day` : ""}`,
          raw: `${name} gasDay ${gasDay} · fill ${numText(row.fillPct, 1)}% · change ${changeText ?? "-"} · status ${row.status ?? ""}`,
        });
      }
    }
  }

  if (hits.length > 0) {
    hits.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
    const shown = hits.slice(0, 2);
    const rest = hits.length > 2 ? (lang === "en" ? ` +${hits.length - 2} more` : ` 외 ${hits.length - 2}건`) : "";
    const first = shown[0]!;
    return axis(
      "filings",
      "hit",
      {
        ko: `${shown.map((hit) => hit.ko).join(" · ")}${rest}. 최근 ${FILINGS_WINDOW_DAYS}일 기록이고 직접 인과는 미확인입니다.`,
        en: `${shown.map((hit) => hit.en).join(" · ")}${rest}. Records from the last ${FILINGS_WINDOW_DAYS} days; no causal link confirmed.`,
      },
      {
        href: first.href,
        raw: hits.slice(0, 3).map((hit) => hit.raw).join(" · ") || null,
        at: first.at,
      },
    );
  }

  const missing: string[] = [];
  if ((topics.defense || topics.energy || topics.sanctions) && !sec) missing.push(lang === "en" ? "SEC 8-K" : "SEC 8-K");
  if (topics.defense && !dsca) missing.push("DSCA FMS");
  if (topics.macro && !cb) missing.push(lang === "en" ? "central bank releases" : "중앙은행 발표");
  const gasRelevant =
    topics.energy &&
    [...isoSet].some((code) => EU_MEMBERS.has(code) || (gas?.countries.some((row) => row.code === code) ?? false));
  if (gasRelevant && !gas) missing.push(lang === "en" ? "EU gas storage" : "EU 가스 저장고");
  if (missing.length > 0) {
    return axis("filings", "unknown", {
      ko: `${missing.join("·")} 자료를 받지 못해 확인하지 못했습니다.`,
      en: `Could not check: ${missing.join(", ")} did not load.`,
    });
  }
  if (!topics.defense && !topics.energy && !topics.sanctions && !topics.macro) {
    return axis("filings", "clear", {
      ko: "사건이 무기·방산, 에너지·가스, 제재, 거시 주제 어디에도 걸리지 않아 공시·정책과 대조하지 않았습니다.",
      en: "The event does not touch weapons/defense, energy/gas, sanctions or macro topics, so no filing or policy match was attempted.",
    });
  }
  return axis("filings", "clear", {
    ko: `최근 ${FILINGS_WINDOW_DAYS}일 안에 이 사건의 국가·주제와 맞는 공시·정책 기록이 없습니다.`,
    en: `No filing or policy record matching this event's country and topic in the last ${FILINGS_WINDOW_DAYS} days.`,
  });
}

/* ── 블록 ────────────────────────────────────────────────────── */

export type CrossBlockId =
  | "statement"
  | "strike"
  | "maritime"
  | "crackdown"
  | "market"
  | "context"
  | "dprk"
  | "china"
  | "alliednuclear"
  | "iran"
  | "crink";

export type CrossVideoLink = {
  id: string;
  title: { ko: string; en: string };
  org: string;
  sourceUrl: string;
  kind: "clip" | "youtube";
};

export type CrossBlock = {
  id: CrossBlockId;
  /** 왼쪽 여백의 두 줄 이름 */
  label: { ko: string; en: string };
  headline: { ko: string; en: string };
  detail: { ko: string; en: string };
  axes: CrossAxis[];
  tone: "alert" | "steady" | "muted" | "plain";
  /** 상황실 카드에 붙은 공식/퍼블릭 도메인 영상 (있을 때만) */
  videos?: CrossVideoLink[];
};

const BLOCK_LABEL: Record<CrossBlockId, { ko: string; en: string }> = {
  statement: { ko: "발언\n현장", en: "words\nvs signals" },
  strike: { ko: "공습·폭발\n현장 기록", en: "strike\nfield records" },
  maritime: { ko: "해상\n네 축", en: "sea\nfour axes" },
  crackdown: { ko: "계엄·진압\n통신", en: "crackdown\nnetworks" },
  market: { ko: "시장\n현장", en: "market\nvs signals" },
  context: { ko: "주변\n맥락", en: "context\naround" },
  dprk: { ko: "북한\n특화 신호", en: "DPRK\nsignals" },
  china: { ko: "중국\n맥락", en: "china\ncontext" },
  alliednuclear: { ko: "동맹국\n핵 도미노", en: "allied\nnuclear" },
  iran: { ko: "이란\n맥락", en: "iran\ncontext" },
  crink: { ko: "CRINK\n통합", en: "CRINK\nunified" },
};

function namesOf(axes: readonly CrossAxis[], lang: CrossLang): string {
  return axes.map((row) => CROSS_AXIS_LABEL[row.id][lang]).join(" · ");
}

/** 배지를 띄우는 센서 — 군용기·AIS는 보조 관측이라 이것만으로 엇박자를 말하지 않는다. */
const MISMATCH_TRIGGERS: ReadonlySet<CrossAxisId> = new Set<CrossAxisId>(["firms", "gpsjam", "notam", "ukmto"]);

export type StatementCheck = {
  tone: SignalTone;
  phrase: string;
  verdict: "mismatch" | "aligned" | "quiet" | "unknown";
  block: CrossBlock;
  activeCount: number;
  unknownCount: number;
};

export function buildStatementCheck(args: {
  item: StackItem;
  signals: DossierSignalSet;
  gpsJam?: { date: string | null; cells: readonly GpsJamCell[] } | null;
  notam?: readonly AirspaceAlert[] | null;
  ukmto?: readonly UkmtoIncidentPoint[] | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  emergencyAircraft?: readonly MilitaryAircraft[] | null;
  lang: CrossLang;
}): StatementCheck | null {
  const text = dossierEventText(args.item);
  const calm = calmingPhrase(text);
  const escalating = calm ? null : escalatingPhrase(text);
  if (!calm && !escalating) return null;
  const tone: SignalTone = calm ? "calming" : "escalating";
  const phrase = (calm ?? escalating)!;

  // 공역 통제는 미국 FAA가 다루는 영공에만 붙인다. 밖이면 줄 자체를 만들지 않는다.
  const all: CrossAxis[] = [
    firmsAxis(args.item, args.signals, args.lang),
    gpsJamAxis(args.item, args.gpsJam, args.lang),
    ...(inFaaScope(args.item.lat, args.item.lng) ? [notamAxis(args.item, args.notam, args.lang)] : []),
    ukmtoAxis(args.item, args.ukmto, args.lang),
  ];
  const triggers = all.filter((row) => MISMATCH_TRIGGERS.has(row.id));
  const active = triggers.filter((row) => row.state === "hit");
  const clear = triggers.filter((row) => row.state === "clear");
  const unknown = triggers.filter((row) => row.state === "unknown" && !row.outOfScope);
  // 화면에는 값이 있는 축만 놓는다. 범위 밖(NOTAM)은 빼고, 전부 미확인이면 그 사실을 한 번만 적는다.
  const inScope = triggers.filter((row) => !row.outOfScope);
  const shown = active.length > 0 ? [...active, ...clear.slice(0, 1)] : clear.length > 0 ? clear : inScope;
  const axes = shown.slice(0, 4);
  // 군용기 위치·항공기 비상신호는 참고로 덧붙인다(값이 있을 때). 확인된 축을 먼저 놓는다.
  const extras = [
    milAircraftAxis(args.item, args.aircraft, args.lang),
    emergencySquawkAxis(args.item, args.emergencyAircraft, args.lang),
  ]
    .filter((row) => row.state !== "unknown")
    .sort((a, b) => Number(b.state === "hit") - Number(a.state === "hit"));
  for (const row of extras) {
    if (axes.length >= 5) break;
    if (!axes.some((existing) => existing.id === row.id)) axes.push(row);
  }

  const quietNoteKo = unknown.length > 0 ? ` 확인하지 못한 센서: ${namesOf(unknown, "ko")}.` : "";
  const quietNoteEn = unknown.length > 0 ? ` Not checked: ${namesOf(unknown, "en")}.` : "";

  if (active.length > 0 && tone === "calming") {
    return {
      tone,
      phrase,
      verdict: "mismatch",
      activeCount: active.length,
      unknownCount: unknown.length,
      block: {
        id: "statement",
        label: BLOCK_LABEL.statement,
        headline: { ko: "발언은 완화, 현장은 다릅니다", en: "Calm words, active signals" },
        detail: {
          ko: `"${phrase}"라고 했지만 같은 구역에서 현장 신호 ${active.length}건이 살아 있습니다. 확인된 센서: ${namesOf(active, "ko")}.${quietNoteKo}`,
          en: `The text says "${phrase}", but ${active.length} physical signal${active.length === 1 ? " is" : "s are"} active in the same area. Seen in: ${namesOf(active, "en")}.${quietNoteEn}`,
        },
        axes,
        tone: "alert",
      },
    };
  }

  if (active.length > 0) {
    return {
      tone,
      phrase,
      verdict: "aligned",
      activeCount: active.length,
      unknownCount: unknown.length,
      block: {
        id: "statement",
        label: BLOCK_LABEL.statement,
        headline: { ko: "말과 현장이 같은 방향입니다", en: "Words and signals point the same way" },
        detail: {
          ko: `"${phrase}"라고 했고, 같은 구역에서 현장 신호 ${active.length}건이 잡힙니다. 확인된 센서: ${namesOf(active, "ko")}. 동시에 잡혔다는 것이지 원인이라는 뜻은 아닙니다.${quietNoteKo}`,
          en: `The text says "${phrase}", and ${active.length} physical signal${active.length === 1 ? " is" : "s are"} active in the same area. Seen in: ${namesOf(active, "en")}. Seen at the same time, not a cause.${quietNoteEn}`,
        },
        axes,
        tone: "steady",
      },
    };
  }

  if (clear.length === 0) {
    return {
      tone,
      phrase,
      verdict: "unknown",
      activeCount: 0,
      unknownCount: unknown.length,
      block: {
        id: "statement",
        label: BLOCK_LABEL.statement,
        headline: { ko: "발언은 잡혔지만 현장은 확인 못 했습니다", en: "Statement found, but signals were not checked" },
        detail: {
          ko: `"${phrase}" 계열 발언이 있습니다. 같은 구역 센서 자료를 하나도 받지 못해 대조하지 못했습니다: ${namesOf(unknown, "ko")}.`,
          en: `The text carries a "${phrase}" statement. No sensor data for the same area loaded, so it could not be compared: ${namesOf(unknown, "en")}.`,
        },
        axes,
        tone: "muted",
      },
    };
  }

  return {
    tone,
    phrase,
    verdict: "quiet",
    activeCount: 0,
    unknownCount: unknown.length,
    block: {
      id: "statement",
      label: BLOCK_LABEL.statement,
      headline:
        tone === "calming"
          ? { ko: "완화 발언, 확인한 센서도 조용합니다", en: "Calm words, quiet signals" }
          : { ko: "고조 발언, 확인한 센서는 조용합니다", en: "Escalating words, quiet signals" },
      detail: {
        ko:
          tone === "calming"
            ? `"${phrase}"라고 했고, 확인한 센서(${namesOf(clear, "ko")})에서 같은 구역 새 경보가 잡히지 않았습니다.${quietNoteKo}`
            : `"${phrase}"라고 했지만 확인한 센서(${namesOf(clear, "ko")})에서 같은 구역 새 경보가 잡히지 않았습니다. 말이 곧 실행은 아닙니다.${quietNoteKo}`,
        en:
          tone === "calming"
            ? `The text says "${phrase}", and no new warning appeared in the sensors checked (${namesOf(clear, "en")}).${quietNoteEn}`
            : `The text says "${phrase}", but no new warning appeared in the sensors checked (${namesOf(clear, "en")}). Words are not acts.${quietNoteEn}`,
      },
      axes,
      tone: "muted",
    },
  };
}

export type StrikeCheck = {
  phrase: string;
  /** heat: 열점 있음 / none: 확인했는데 없음 / unknown: 자료 없음 */
  verdict: "heat" | "none" | "unknown";
  block: CrossBlock;
};

export function buildStrikeCheck(args: {
  item: StackItem;
  signals: DossierSignalSet;
  quakes?: readonly UsgsQuakeRow[] | null;
  countriesKnown?: boolean;
  emergencyAircraft?: readonly MilitaryAircraft[] | null;
  lang: CrossLang;
}): StrikeCheck | null {
  const text = dossierEventText(args.item);
  const phrase = strikePhrase(text);
  if (!phrase) return null;
  const { signals, lang } = args;

  const firms = firmsAxis(args.item, signals, lang);
  const axes: CrossAxis[] = [firms];
  // 폭발·탄약고·지하시설이면 USGS를 붙인다. 자료를 못 받으면 그 사실을 적는다.
  if (needsQuakeCheck(text)) {
    axes.push(usgsAxis(args.item, args.quakes, lang));
  }
  // 통신 장애는 공습 때도 함께 본다. 나라를 모르면 미확인으로 남긴다.
  const ioda = iodaAxis(args.item, signals, args.countriesKnown ?? false, lang);
  if (ioda.state !== "unknown" || signals.loaded.outages) axes.push(ioda);
  // 같은 구역 항공기 비상신호도 함께 본다. 받은 자료가 있을 때만 줄을 놓는다.
  const squawk = emergencySquawkAxis(args.item, args.emergencyAircraft, lang);
  if (squawk.state !== "unknown") axes.push(squawk);

  const heat = signals.heat;
  const wording = (() => {
    if (!signals.loaded.fires) {
      return {
        verdict: "unknown" as const,
        headline: { ko: "위성 열점은 확인하지 못했습니다", en: "Satellite heat not checked" },
        detail: {
          ko: "화재 자료를 받지 못했습니다. 열점이 없다는 뜻이 아니라 아직 모른다는 뜻입니다.",
          en: "Fire data did not load. That is not the same as no heat detection.",
        },
        tone: "muted" as const,
      };
    }
    if (!heat) {
      return {
        verdict: "none" as const,
        headline: { ko: "같은 구역 위성 열점 없음", en: "No satellite heat in the area" },
        detail: {
          ko: `반경 ${FIRMS_RADIUS_KM}km, 사건 시각 ±${FIRMS_WINDOW_HOURS}시간 안에 위성 열점이 잡히지 않았습니다. 구름, 위성 통과 시차, 규모가 작은 화재는 잡히지 않을 수 있습니다.`,
          en: `No heat detection within ${FIRMS_RADIUS_KM} km and ±${FIRMS_WINDOW_HOURS}h. Clouds, satellite overpass timing or a small fire can hide one.`,
        },
        tone: "muted" as const,
      };
    }
    return {
      verdict: "heat" as const,
      headline: { ko: "위성 열점 동반 확인", en: "Satellite heat seen nearby" },
      detail: {
        ko: "타격 계열 보도와 같은 자리·같은 때에 위성 열점이 잡혔습니다. 열점은 다른 화재일 수도 있습니다.",
        en: "Heat was detected at the same place and time as the strike report. A heat detection can be another fire.",
      },
      tone: "steady" as const,
    };
  })();

  return {
    phrase,
    verdict: wording.verdict,
    block: {
      id: "strike",
      label: BLOCK_LABEL.strike,
      headline: wording.headline,
      detail: wording.detail,
      axes,
      tone: wording.tone,
    },
  };
}

export type MaritimeCheck = {
  phrase: string;
  region: string | null;
  block: CrossBlock;
  confirmed: number;
  /** 이 사건에 실제로 붙인 축 수(비상신호 자료를 받으면 5가 된다) */
  axisCount: number;
  unknownCount: number;
  /** 시장만 뛰고 현장이 잠잠한가 */
  marketNervous: boolean;
};

export function buildMaritimeCheck(args: {
  item: StackItem;
  gpsJam?: { date: string | null; cells: readonly GpsJamCell[] } | null;
  ukmto?: readonly UkmtoIncidentPoint[] | null;
  ais?: readonly AisVessel[] | null;
  market?: MarketSnapshot | null;
  signals: DossierSignalSet;
  emergencyAircraft?: readonly MilitaryAircraft[] | null;
  lang: CrossLang;
}): MaritimeCheck | null {
  const text = dossierEventText(args.item);
  const phrase = maritimePhrase(text);
  const region = warRiskRegionFor(args.item);
  if (!phrase && !args.item.sea && !region) return null;
  const { lang } = args;

  const axes: CrossAxis[] = [
    ukmtoAxis(args.item, args.ukmto, lang),
    aisAxis(args.item, args.ais, lang),
    gpsJamAxis(args.item, args.gpsJam, lang),
    marketAxis(args.item, args.market, lang),
  ];
  const squawk = emergencySquawkAxis(args.item, args.emergencyAircraft, lang);
  if (squawk.state !== "unknown") axes.push(squawk);
  const axisCount = axes.length;
  const confirmed = axes.filter((row) => row.state === "hit").length;
  const unknown = axes.filter((row) => row.state === "unknown").length;
  const physicalHit = axes.some((row) => (row.id === "ukmto" || row.id === "ais" || row.id === "gpsjam") && row.state === "hit");
  const physicalClear = axes.some((row) => (row.id === "ukmto" || row.id === "ais" || row.id === "gpsjam") && row.state === "clear");
  const market = axes.find((row) => row.id === "market");
  const marketNervous = market?.state === "hit" && physicalClear && !physicalHit;
  const unconfirmed = axes.filter((row) => row.state !== "hit");
  const hitNames = namesOf(axes.filter((row) => row.state === "hit"), lang);

  return {
    phrase: phrase ?? (lang === "en" ? "sea area" : "해역"),
    region,
    confirmed,
    axisCount,
    unknownCount: unknown,
    marketNervous,
    block: {
      id: "maritime",
      label: BLOCK_LABEL.maritime,
      headline: {
        ko: `교차검증 ${confirmed}/${axisCount}축 확인${marketNervous ? " · 시장 과민(물리 미확인)" : ""}`,
        en: `${confirmed}/${axisCount} axes cross-checked${marketNervous ? " · market ahead of signals" : ""}`,
      },
      detail: {
        ko: `${confirmed > 0 ? `확인된 축: ${hitNames}. ` : "확인된 축이 없습니다. "}${unconfirmed.length > 0 ? `확인되지 않은 ${unconfirmed.length}축은 0이 아니라 모른다는 뜻입니다.` : ""}${marketNervous ? " 시장만 먼저 반응했습니다." : ""}`,
        en: `${confirmed > 0 ? `Seen in: ${hitNames}. ` : "No axis confirmed. "}${unconfirmed.length > 0 ? `The ${unconfirmed.length} unconfirmed axes mean unknown, not zero.` : ""}${marketNervous ? " Only the market moved first." : ""}`,
      },
      axes,
      tone: marketNervous ? "alert" : confirmed >= 3 ? "steady" : "muted",
    },
  };
}

export type CrackdownCheck = {
  phrase: string;
  block: CrossBlock;
};

export function buildCrackdownCheck(args: {
  item: StackItem;
  signals: DossierSignalSet;
  countriesKnown: boolean;
  emergencyAircraft?: readonly MilitaryAircraft[] | null;
  lang: CrossLang;
}): CrackdownCheck | null {
  const text = dossierEventText(args.item);
  const phrase = crackdownPhrase(text);
  if (!phrase) return null;
  const { lang } = args;
  const ioda = iodaAxis(args.item, args.signals, args.countriesKnown, lang);
  const firms = firmsAxis(args.item, args.signals, lang);
  const axes: CrossAxis[] = [ioda, firms];
  const squawk = emergencySquawkAxis(args.item, args.emergencyAircraft, lang);
  if (squawk.state !== "unknown") axes.push(squawk);

  const verdict =
    ioda.state === "hit"
      ? {
          headline: { ko: "통신 차단 동반", en: "Internet outage seen too" },
          detail: {
            ko: "진압·계엄 보도와 같은 나라·같은 시간대에 IODA 장애 신호가 잡혔습니다. 신호가 원인을 말하지는 않습니다.",
            en: "An IODA outage signal was seen in the same country and time window as the crackdown report. The signal does not name a cause.",
          },
          tone: "steady" as const,
        }
      : ioda.state === "clear"
        ? {
            headline: { ko: "통신 장애 신호는 없습니다", en: "No outage signal" },
            detail: {
              ko: "IODA가 같은 나라·같은 시간대에 장애 신호를 내지 않았습니다. 현장 통신이 살아 있었다는 뜻은 아닙니다.",
              en: "IODA reported no outage signal in the same country and window. That does not prove networks stayed up.",
            },
            tone: "muted" as const,
          }
        : {
            headline: { ko: "통신 장애는 확인 못 했습니다", en: "Outage not checked" },
            detail: {
              ko: "IODA 자료를 받지 못했거나 사건 나라를 확인하지 못했습니다.",
              en: "IODA data did not load, or the event country could not be identified.",
            },
            tone: "muted" as const,
          };

  return {
    phrase,
    block: {
      id: "crackdown",
      label: BLOCK_LABEL.crackdown,
      headline: verdict.headline,
      detail: verdict.detail,
      axes,
      tone: verdict.tone,
    },
  };
}

export type MarketCheck = {
  block: CrossBlock;
  nervous: boolean;
};

export function buildMarketCheck(args: {
  item: StackItem;
  signals: DossierSignalSet;
  market?: MarketSnapshot | null;
  gpsJam?: { date: string | null; cells: readonly GpsJamCell[] } | null;
  ukmto?: readonly UkmtoIncidentPoint[] | null;
  emergencyAircraft?: readonly MilitaryAircraft[] | null;
  lang: CrossLang;
}): MarketCheck | null {
  const text = dossierEventText(args.item);
  const supply = supplyShockPhrase(text);
  const strike = strikePhrase(text);
  const major = MAJOR_SCALE.test(text);
  if (!supply && !(strike && major)) return null;
  const { lang } = args;

  const market = marketAxis(args.item, args.market, lang);
  if (market.state === "unknown") return null;
  const physical: CrossAxis[] = [
    firmsAxis(args.item, args.signals, lang),
    gpsJamAxis(args.item, args.gpsJam, lang),
    ukmtoAxis(args.item, args.ukmto, lang),
  ];
  const physicalHit = physical.filter((row) => row.state === "hit");
  const physicalClear = physical.filter((row) => row.state === "clear");
  const axes: CrossAxis[] = [market, ...physical.filter((row) => row.state !== "unknown").slice(0, 2)];
  const squawk = emergencySquawkAxis(args.item, args.emergencyAircraft, lang);
  if (squawk.state !== "unknown") axes.push(squawk);
  const nervous = market.state === "hit" && physicalClear.length > 0 && physicalHit.length === 0;

  const headline = nervous
    ? { ko: "시장 과민 (물리 미확인)", en: "Market ahead of physical signals" }
    : market.state === "hit" && physicalHit.length > 0
      ? { ko: "시장도 현장도 움직였습니다", en: "Market and field both moved" }
      : market.state === "hit"
        ? { ko: "시장만 뛰었습니다", en: "Only the market moved" }
        : { ko: "시장은 아직 조용합니다", en: "Market still quiet" };

  return {
    nervous,
    block: {
      id: "market",
      label: BLOCK_LABEL.market,
      headline,
      detail: {
        ko: nervous
          ? "시장 지표는 올랐는데 같은 구역 물리 센서에서는 새 경보가 잡히지 않았습니다. 시장이 먼저 반응한 것일 수도, 과민일 수도 있습니다."
          : "시장 지표와 같은 구역 물리 신호를 나란히 놓았습니다. 등락은 전일 대비이고, 보험사 견적표가 아닙니다.",
        en: nervous
          ? "Market measures rose while no new physical warning appeared in the same area. The market may be early, or overshooting."
          : "Market measures sit next to physical signals from the same area. Change is versus the previous day, not an insurer quote.",
      },
      axes,
      tone: nervous ? "alert" : market.state === "hit" ? "steady" : "muted",
    },
  };
}

export type ContextCheck = {
  block: CrossBlock;
  confirmed: number;
  axisCount: number;
  unknownCount: number;
};

/**
 * 주변 맥락 블록 — 에너지 시설·군사훈련·전력/BGP·공시/정책 네 축을 한 블록으로 묶는다.
 * 하나라도 실제로 확인(hit·clear)된 축이 있을 때만 블록을 만든다.
 */
export function buildContextCheck(args: {
  item: StackItem;
  energyAnomalies?: readonly EnergyAnomaly[] | null;
  exercises?: readonly MilitaryExercise[] | null;
  powerGrid?: PowerGridPayload | null;
  bgpRouting?: BgpRoutingPayload | null;
  filings?: FilingsSnapshot | null;
  countryIso2?: string | null;
  /** 좌표 없는 사건에서 사건 글이 가리킨 나라 코드들 */
  countryIso2s?: readonly string[] | null;
  countryName?: string | null;
  lang: CrossLang;
}): ContextCheck | null {
  const { lang } = args;
  const hasPoint = Number.isFinite(args.item.lat) && Number.isFinite(args.item.lng);
  const all: CrossAxis[] = [
    energyAxis(args.item, args.energyAnomalies, lang),
    exerciseAxis(args.item, args.exercises, lang),
    gridAxis(
      args.item,
      {
        powerGrid: args.powerGrid,
        bgpRouting: args.bgpRouting,
        countryIso2: args.countryIso2,
        countryIso2s: args.countryIso2s,
        allowCoordinateFree: !hasPoint,
      },
      lang,
    ),
    filingsAxis(
      args.item,
      args.filings,
      { countryIso2: args.countryIso2, countryIso2s: args.countryIso2s, countryName: args.countryName },
      lang,
    ),
  ];
  const inScope = all.filter((row) => !row.outOfScope);
  const checked = all.filter((row) => row.state === "hit" || row.state === "clear");
  if (checked.length === 0) return null;
  const hits = inScope.filter((row) => row.state === "hit");
  const unknown = inScope.filter((row) => row.state === "unknown");
  const axisCount = inScope.length;
  const confirmed = hits.length;
  const unknownNoteKo =
    unknown.length > 0 ? ` 확인하지 못한 ${unknown.length}축은 0이 아니라 모른다는 뜻입니다.` : "";
  const unknownNoteEn =
    unknown.length > 0 ? ` The ${unknown.length} unchecked axes mean unknown, not zero.` : "";
  return {
    confirmed,
    axisCount,
    unknownCount: unknown.length,
    block: {
      id: "context",
      label: BLOCK_LABEL.context,
      headline:
        confirmed > 0
          ? { ko: `주변 기록 ${confirmed}/${axisCount}축 확인`, en: `${confirmed}/${axisCount} context axes seen` }
          : { ko: "주변 기록에서 걸리는 신호 없음", en: "No matching context signal" },
      detail: {
        ko: hasPoint
          ? `에너지 시설 이상·군사훈련 구역·전력/BGP·공시·정책을 같은 좌표와 나라로 대조했습니다.${unknownNoteKo} 같은 자리·같은 때에 잡혔다는 것이지 직접 인과는 미확인입니다.`
          : `좌표가 없는 사건이라 사건 글이 가리킨 나라와 주제로 전력·BGP·공시·정책을 대조했습니다.${unknownNoteKo} 같은 때에 잡혔다는 것이지 직접 인과는 미확인입니다.`,
        en: hasPoint
          ? `Energy facility anomalies, military exercise zones, grid/BGP and filings were compared against the same point and country.${unknownNoteEn} Seen nearby, not a confirmed cause.`
          : `No event coordinates, so grid/BGP and filings were compared against the country and topic named in the event text.${unknownNoteEn} Seen at the same time, not a confirmed cause.`,
      },
      axes: inScope,
      tone: confirmed > 0 ? "steady" : "muted",
    },
  };
}

/* ── 동맹국 핵 임계·핵확산 도미노 맥락 ───────────────────────── */

export type AlliedNuclearCheck = {
  block: CrossBlock;
  match: AlliedNuclearMatch;
  /** 링크로 그릴 검증 원문 */
  links: Array<{ label: string; url: string }>;
  countryNames: string[];
};

/**
 * 사건 글이 CRINK 핵·미사일 도발, 미국 확장억제 동요, 동맹국 핵 논의에 닿을 때
 * 동맹국 핵 확산 도미노 맥락을 한 블록으로 붙인다. 맞지 않으면 null — 모든 사건에 붙이지 않는다.
 * 검증 원문 링크를 축에 그대로 실어 화면에서 클릭할 수 있게 한다.
 */
export function buildAlliedNuclearCheck(args: {
  item: StackItem;
  lang: CrossLang;
}): AlliedNuclearCheck | null {
  const { item, lang } = args;
  const text = `${item.title ?? ""} ${dossierEventText(item)} ${item.place ?? ""}`;
  const match = alliedNuclearMatch(text);
  if (!match.matched) return null;
  const ids = alliedNuclearCountriesForMatch(match);
  const countries = ids
    .map((id) => alliedNuclearCountryById(id))
    .filter((country): country is NonNullable<typeof country> => Boolean(country));
  const countryNames = countries.map((country) => (lang === "en" ? country.nameEn : country.nameKo));
  const links = alliedNuclearAxisLinks(match);
  const trigger = alliedNuclearTriggerLabel(match, lang === "en");
  const rawLines = [
    `${lang === "en" ? "Triggers" : "트리거"}: ${trigger}`,
    `${lang === "en" ? "Watched countries" : "감시 국가"}: ${countryNames.join(", ")}`,
    ...links.map((link) => `${link.label} — ${link.url}`),
  ];
  const detailKo = `확장억제 균열에 따른 동맹국 핵 논의 연동 가능성 — 직접 인과는 미확인. 이 사건 글은 ${trigger} 신호와 맞물립니다. 감시 대상은 ${countryNames.join("·")}이며, 단계는 ${countries
    .flatMap((country) => country.items.map((row) => row.stage))
    .filter((stage, i, arr) => arr.indexOf(stage) === i)
    .map((stage) => ({ debate: "논의", signal: "시그널", threshold: "임계점" })[stage])
    .join("·")}입니다. ${ALLIED_NUCLEAR_CAVEAT.ko}`;
  const detailEn = `Strains in extended deterrence may be linked to allied nuclear debate — no direct causal link is confirmed. This event text matches ${trigger} signals. Watched countries: ${countryNames.join(", ")}. ${ALLIED_NUCLEAR_CAVEAT.en}`;
  const axisRow = axis(
    "alliednuclear",
    "hit",
    { ko: detailKo, en: detailEn },
    {
      href: links[0]?.url ?? null,
      links,
      raw: rawLines.join("\n"),
      at: null,
    },
  );
  return {
    match,
    links,
    countryNames,
    block: {
      id: "alliednuclear",
      label: BLOCK_LABEL.alliednuclear,
      headline: {
        ko: "확장억제 균열에 따른 동맹국 핵 논의 연동 가능성 — 직접 인과는 미확인",
        en: "Allied nuclear debate may follow strains in extended deterrence — no direct causal link confirmed",
      },
      detail: {
        ko: `${ALLIED_NUCLEAR_TITLE.ko} 데이터에서 이 사건과 맞물리는 동맹국 항목을 찾았습니다. ${trigger} 신호입니다. ${ALLIED_NUCLEAR_CAVEAT.ko}`,
        en: `Matched allied entries from the ${ALLIED_NUCLEAR_TITLE.en} dataset. Signals: ${trigger}. ${ALLIED_NUCLEAR_CAVEAT.en}`,
      },
      axes: [axisRow],
      tone: "steady",
    },
  };
}

/* ── 한 사건의 교차검증 묶음 ──────────────────────────────────── */

export type CrossBadgeId =
  | "statement-mismatch"
  | "statement-aligned"
  | "satellite-heat"
  | "outage-seen"
  | "market-nervous"
  | "maritime-axes"
  | "dprk-signal"
  | "allied-nuclear-ripple";

export type CrossBadge = {
  id: CrossBadgeId;
  label: { ko: string; en: string };
  tone: "alert" | "steady" | "muted";
  title: { ko: string; en: string };
};

export type DprkCheck = {
  sites: DprkSite[];
  /** 확인된 북한 특화 축 수 */
  confirmed: number;
  block: CrossBlock;
};

function dprkSitesLabel(sites: readonly DprkSite[], lang: CrossLang): string {
  return sites
    .slice(0, 3)
    .map((site) => `${lang === "en" ? site.labelEn : site.labelKo} (${DPRK_SITE_KIND_LABEL[site.kind][lang]})`)
    .join(" · ");
}

/**
 * 대북한 특화 교차감시 블록 — 거점 · 위성 열점 · 서해/NLL GPS 교란 · 한반도 정찰기 · NAVAREA XI.
 * 교전·발언 사건의 기존 블록과 따로 붙는다. 같은 자리·같은 때의 관측일 뿐이고 인과는 단정하지 않는다.
 */
export function buildDprkCheck(args: {
  item: StackItem;
  signals: DossierSignalSet;
  gpsJam?: { date: string | null; cells: readonly GpsJamCell[] } | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  lang: CrossLang;
}): DprkCheck | null {
  const text = dossierEventText(args.item);
  const { lang } = args;
  const ctx = buildDprkOsintContext({
    text,
    lat: args.item.lat,
    lng: args.item.lng,
    gpsJam: args.gpsJam,
    aircraft: args.aircraft,
    heat: Boolean(args.signals.heat),
  });
  // 북한 사안이거나, 한미·주일·괌 기지 주변 전략자산이 잡혔을 때만 붙인다.
  if (!needsDprkContext({ text, lat: args.item.lat, lng: args.item.lng }) && ctx.strategic.length === 0) return null;
  const axes: CrossAxis[] = [];

  // 1) 위성 열점 — 사건 반경 기준
  axes.push(firmsAxis(args.item, args.signals, lang));

  // 2) GPS 교란 — 서해5도·NLL 권역 셀이 잡히면 그 사실을 먼저 적고, 없으면 사건 격자를 본다
  const jam = westSeaGpsJamming(args.gpsJam?.cells);
  if (jam && jam.count > 0) {
    const pct = jam.worst ? Math.round(jam.worst.ratio * 100) : null;
    const raw = [
      `${lang === "en" ? "cell" : "격자"} ${jam.worst?.hex ?? ""}`,
      pct != null ? `${lang === "en" ? "abnormal" : "이상"} ${pct}%` : "",
      args.gpsJam?.date ?? "",
    ]
      .filter(Boolean)
      .join(" · ");
    axes.push(
      axis(
        "gpsjam",
        "hit",
        {
          ko: `서해5도·NLL 권역 GPS 교란 셀 ${jam.count}개${pct != null ? `. 최대 이상 보고 ${pct}%` : ""}${args.gpsJam?.date ? `, ${args.gpsJam.date} 자료` : ""}. 전파교란 가능성은 있으나 직접 인과는 미확인입니다.`,
          en: `${jam.count} GPS jamming cell${jam.count === 1 ? "" : "s"} in the West Sea NLL area${pct != null ? `; worst ${pct}% abnormal` : ""}${args.gpsJam?.date ? `, ${args.gpsJam.date} data` : ""}. Interference is possible; a direct link is unconfirmed.`,
        },
        { raw: raw || null },
      ),
    );
  } else {
    axes.push(gpsJamAxis(args.item, args.gpsJam, lang));
  }

  // 3) 한반도 주변 정찰기·전략자산 — 스냅샷이다
  if (args.aircraft) {
    const recon = dprkReconAircraftNear(args.aircraft);
    const strategic = ctx.strategic;
    if (recon.length > 0 || strategic.length > 0) {
      const names = [...recon.map((row) => row.label), ...strategic.map((row) => `${row.label}(${row.base.labelKo})`)]
        .slice(0, 4)
        .join(" · ");
      const bases = Array.from(new Set(strategic.map((row) => row.base.labelKo))).join(" · ");
      axes.push(
        axis(
          "adsb",
          "hit",
          {
            ko: `한반도·주변 기지에서 정찰기·공중급유기·전략자산 ${recon.length + strategic.length}대가 지금 잡혀 있습니다(${names})${bases ? `. 기지 권역: ${bases}` : ""}. 사건 시각이 아니라 현재 화면의 위치 스냅샷이며 출동 목적은 확인되지 않았습니다.`,
            en: `${recon.length + strategic.length} recon, tanker or strategic aircraft tracked around the Korean Peninsula and nearby bases now (${names})${bases ? `. Base areas: ${bases}` : ""}. This is the current snapshot, not the event time, and the mission is not confirmed.`,
          },
          { raw: names || null },
        ),
      );
    } else {
      axes.push(
        axis("adsb", "clear", {
          ko: "지금 화면에서 한반도 주변 정찰기·공중급유기(RC-135·RQ-4·U-2·P-8·KC-135·KC-46 등)가 잡히지 않았습니다.",
          en: "No recon or tanker aircraft (RC-135, RQ-4, U-2, P-8, KC-135, KC-46 and similar) tracked around the Korean Peninsula in the current snapshot.",
        }),
      );
    }
  } else {
    axes.push(
      axis("adsb", "unknown", {
        ko: "항공기 위치 자료를 받지 못했습니다.",
        en: "Aircraft position data did not load.",
      }),
    );
  }

  // 4) NAVAREA 경보 — 탄도미사일·발사체 경보가 사건 권역에 있으면 확인
  const missileNav = args.signals.navarea.find(
    (nav) => isMissileNavareaText(`${nav.description} ${nav.areaHint}`) && (nav.inside || nav.km <= 300),
  );
  if (missileNav) {
    axes.push(
      axis(
        "navarea",
        "hit",
        {
          ko: `사건 권역에 NAVAREA ${missileNav.region} 탄도미사일·발사체 경보(${missileNav.id})가 유효합니다. 발사·낙하 가능성은 있으나 직접 인과는 미확인입니다.`,
          en: `A NAVAREA ${missileNav.region} ballistic missile or launch hazard warning (${missileNav.id}) is in force in the event area. A launch or splash is possible; a direct link is unconfirmed.`,
        },
        { raw: `${missileNav.id} · ${missileNav.date}` },
      ),
    );
  } else if (args.signals.loaded.navarea) {
    axes.push(
      axis("navarea", "clear", {
        ko: "사건 반경 300km 안에 탄도미사일·발사체 NAVAREA 경보가 없습니다.",
        en: "No ballistic missile or launch hazard NAVAREA warning within 300 km of the event.",
      }),
    );
  }

  const confirmed = axes.filter((row) => row.state === "hit").length;
  const siteText = dprkSitesLabel(ctx.sites, lang);
  const nearText =
    !siteText && ctx.nearestSite
      ? lang === "en"
        ? `Near ${ctx.nearestSite.site.labelEn} (${Math.round(ctx.nearestSite.km)} km)`
        : `${ctx.nearestSite.site.labelKo} 인근 ${Math.round(ctx.nearestSite.km)}km`
      : siteText;
  const headline =
    confirmed > 0
      ? {
          ko: `북한 특화 신호 ${confirmed}축 확인${nearText ? ` · ${nearText}` : ""}`,
          en: `DPRK signals: ${confirmed} axe${confirmed === 1 ? "" : "s"} seen${nearText ? ` · ${nearText}` : ""}`,
        }
      : {
          ko: `북한 권역: 확인된 신호 없음${nearText ? ` · ${nearText}` : ""}`,
          en: `DPRK area: no signal seen${nearText ? ` · ${nearText}` : ""}`,
        };
  const detail = {
    ko: `발사·연소·환적·전파교란 가능성은 있으나 ${DPRK_DISCLAIMER.ko}`,
    en: `A launch, combustion, transshipment or jamming link is possible, but ${DPRK_DISCLAIMER.en.charAt(0).toLowerCase()}${DPRK_DISCLAIMER.en.slice(1)}`,
  };

  return {
    sites: ctx.sites,
    confirmed,
    block: {
      id: "dprk",
      label: BLOCK_LABEL.dprk,
      headline,
      detail,
      axes,
      tone: confirmed > 0 ? "steady" : "muted",
    },
  };
}

export type CrossVerifyResult = {
  blocks: CrossBlock[];
  badges: CrossBadge[];
  statement: StatementCheck | null;
  strike: StrikeCheck | null;
  maritime: MaritimeCheck | null;
  crackdown: CrackdownCheck | null;
  market: MarketCheck | null;
  context: ContextCheck | null;
  dprk: DprkCheck | null;
  /** 대중국 특화 맥락 — 거점·센서가 걸릴 때만 만든다. 없으면 null */
  china?: ChinaWatchBlock | null;
  alliedNuclear: AlliedNuclearCheck | null;
  /** 대이란 특화 맥락 — 거점·센서·문구가 걸릴 때만 만든다. 없으면 null */
  iran?: IranWatchBlock | null;
  /** CRINK 통합 교차감시 — 4국 공조·사이버 귀속·제재·PortWatch가 걸릴 때만 만든다. 없으면 null */
  crink?: CrinkUnifiedWatch | null;
  /** AI 악용 사이버 해킹 신호(AI 피싱·딥페이크·자동 익스플로잇·AI 공급망) — 공개 보안기관·위협인텔 평가 기준. 없으면 null */
  aiCyber?: AiCyberHit | null;
};

export function buildCrossVerify(args: {
  item: StackItem;
  signals: DossierSignalSet;
  countriesKnown?: boolean;
  gpsJam?: { date: string | null; cells: readonly GpsJamCell[] } | null;
  notam?: readonly AirspaceAlert[] | null;
  ukmto?: readonly UkmtoIncidentPoint[] | null;
  ais?: readonly AisVessel[] | null;
  market?: MarketSnapshot | null;
  quakes?: readonly UsgsQuakeRow[] | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  emergencyAircraft?: readonly MilitaryAircraft[] | null;
  /** 주변 맥락 4축 — 보고 들은 자료만 넘긴다. 빠진 자료는 미확인으로 남는다. */
  energyAnomalies?: readonly EnergyAnomaly[] | null;
  exercises?: readonly MilitaryExercise[] | null;
  powerGrid?: PowerGridPayload | null;
  bgpRouting?: BgpRoutingPayload | null;
  filings?: FilingsSnapshot | null;
  countryIso2?: string | null;
  /** 좌표 없는 사건에서 사건 글이 가리킨 나라 코드들 */
  countryIso2s?: readonly string[] | null;
  countryName?: string | null;
  lang: CrossLang;
}): CrossVerifyResult {
  const statement = buildStatementCheck(args);
  const strike = buildStrikeCheck({
    item: args.item,
    signals: args.signals,
    quakes: args.quakes,
    countriesKnown: args.countriesKnown,
    emergencyAircraft: args.emergencyAircraft,
    lang: args.lang,
  });
  const maritime = buildMaritimeCheck({
    item: args.item,
    signals: args.signals,
    gpsJam: args.gpsJam,
    ukmto: args.ukmto,
    ais: args.ais,
    market: args.market,
    emergencyAircraft: args.emergencyAircraft,
    lang: args.lang,
  });
  const crackdown = strike || maritime ? null : buildCrackdownCheck({
    item: args.item,
    signals: args.signals,
    countriesKnown: args.countriesKnown ?? false,
    emergencyAircraft: args.emergencyAircraft,
    lang: args.lang,
  });
  const market = maritime ? null : buildMarketCheck({
    item: args.item,
    signals: args.signals,
    market: args.market,
    gpsJam: args.gpsJam,
    ukmto: args.ukmto,
    emergencyAircraft: args.emergencyAircraft,
    lang: args.lang,
  });
  const dprk = buildDprkCheck({
    item: args.item,
    signals: args.signals,
    gpsJam: args.gpsJam,
    aircraft: args.aircraft,
    lang: args.lang,
  });

  // 대중국 특화 맥락 — 중국 거점 반경에 들거나 제목에 중국 거점·수출통제 문구가 있을 때만.
  const china = buildChinaWatch({
    lat: args.item.lat,
    lng: args.item.lng,
    at: args.item.at,
    text: dossierEventText(args.item),
    signals: { heat: args.signals.heat, loadedFires: args.signals.loaded.fires },
    ais: args.ais,
    aircraft: args.aircraft,
    quakes: args.quakes,
    lang: args.lang,
  });
  const chinaBlock: CrossBlock | null = china
    ? {
        id: "china",
        label: china.label,
        headline: china.headline,
        detail: china.detail,
        axes: china.axes.map((row) => ({
          id: row.id,
          state: row.state,
          detail: row.detail,
          href: null,
          raw: row.raw,
          at: row.at,
        })),
        tone: china.tone,
      }
    : null;

  const context = buildContextCheck({
    item: args.item,
    energyAnomalies: args.energyAnomalies,
    exercises: args.exercises,
    powerGrid: args.powerGrid,
    bgpRouting: args.bgpRouting,
    filings: args.filings,
    countryIso2: args.countryIso2,
    countryIso2s: args.countryIso2s,
    countryName: args.countryName,
    lang: args.lang,
  });
  const alliedNuclear = buildAlliedNuclearCheck({ item: args.item, lang: args.lang });

  const blocks = [
    statement?.block,
    strike?.block,
    maritime?.block,
    crackdown?.block,
    market?.block,
    context?.block,
    dprk?.block,
    chinaBlock,
    alliedNuclear?.block,
  ].filter((block): block is CrossBlock => Boolean(block));

  // 대이란 특화 맥락 — 이란·저항의 축 거점 반경이나 제목의 이란 관련 문구가 있을 때만.
  const iran = buildIranWatch({
    lat: args.item.lat,
    lng: args.item.lng,
    at: args.item.at,
    text: dossierEventText(args.item),
    signals: { heat: args.signals.heat, loadedFires: args.signals.loaded.fires },
    outages: args.signals.outages,
    ais: args.ais,
    aircraft: args.aircraft,
    quakes: args.quakes,
    ukmto: args.ukmto,
    notam: args.notam,
    lang: args.lang,
  });
  if (iran) {
    blocks.push({
      id: "iran",
      label: iran.label,
      headline: iran.headline,
      detail: iran.detail,
      axes: iran.axes.map((row) => ({
        id: row.id,
        state: row.state,
        detail: row.detail,
        href: null,
        raw: row.raw,
        at: row.at,
      })),
      tone: iran.tone,
    });
  }

  const candidates: CrossBadge[] = [];
  // CRINK 통합 교차감시 — 4국 공조·사이버 공개 귀속·제재·PortWatch가 걸릴 때만 붙인다.
  const eventText = dossierEventText(args.item);
  const aiCyber = classifyAiCyber(eventText);
  const crink = buildCrinkUnifiedWatch({
    text: eventText,
    lat: args.item.lat,
    lng: args.item.lng,
    quakes: args.quakes,
  });
  if (crink) blocks.push(toCrossBlock(crink));

  if (statement?.verdict === "mismatch") {
    candidates.push({
      id: "statement-mismatch",
      label: { ko: "발언·현장 엇박자", en: "Words vs signals" },
      tone: "alert",
      title: statement.block.headline,
    });
  }
  if (maritime?.marketNervous) {
    candidates.push({
      id: "market-nervous",
      label: { ko: "시장 과민(물리 미확인)", en: "Market ahead" },
      tone: "alert",
      title: maritime.block.headline,
    });
  }
  if (market?.nervous) {
    candidates.push({
      id: "market-nervous",
      label: { ko: "시장 과민(물리 미확인)", en: "Market ahead" },
      tone: "alert",
      title: market.block.headline,
    });
  }
  const outageBlock = blocks.find((block) => block.axes.some((row) => row.id === "ioda" && row.state === "hit"));
  if (outageBlock) {
    candidates.push({
      id: "outage-seen",
      label: { ko: "통신 차단 동반", en: "Outage seen" },
      tone: "steady",
      title: outageBlock.headline,
    });
  }
  if (strike?.verdict === "heat") {
    candidates.push({
      id: "satellite-heat",
      label: { ko: "위성 열점 확인", en: "Heat seen" },
      tone: "steady",
      title: strike.block.headline,
    });
  }
  if (statement?.verdict === "aligned" && candidates.length < 2) {
    candidates.push({
      id: "statement-aligned",
      label: { ko: "말·현장 같은 방향", en: "Words match signals" },
      tone: "steady",
      title: statement.block.headline,
    });
  }
  if (maritime && maritime.confirmed >= 3 && candidates.length < 2) {
    candidates.push({
      id: "maritime-axes",
      label: { ko: `해상 ${maritime.confirmed}/${maritime.axisCount}축 확인`, en: `Sea ${maritime.confirmed}/${maritime.axisCount} axes` },
      tone: "steady",
      title: maritime.block.headline,
    });
  }
  if (dprk && dprk.confirmed > 0 && candidates.length < 2) {
    candidates.push({
      id: "dprk-signal",
      label: { ko: `북한 특화 신호 ${dprk.confirmed}축`, en: `DPRK signals ${dprk.confirmed}` },
      tone: "steady",
      title: dprk.block.headline,
    });
  }
  if (alliedNuclear && candidates.length < 2) {
    candidates.push({
      id: "allied-nuclear-ripple",
      label: { ko: "동맹국 핵 도미노 맥락", en: "Allied nuclear ripple" },
      tone: "steady",
      title: alliedNuclear.block.headline,
    });
  }

  return {
    blocks,
    badges: candidates.slice(0, 2),
    statement,
    strike,
    maritime,
    crackdown,
    market,
    context,
    dprk,
    china,
    alliedNuclear,
    iran,
    crink,
    aiCyber,
  };
}

/**
 * 속보 목록용 — 열지 않고도 확인되는 축의 상태만 돌려준다(위성 열점·통신).
 * 사건 성격상 확인이 필요한 글만 계산하고, 나머지는 아예 부르지 않는다.
 * 받지 못한 자료는 `unknown`이 아니라 `undefined`로 두어 분모에 넣지 않는다.
 */
export function quickCrossAxisStates(args: {
  item: StackItem;
  fires?: readonly FirmsFire[] | null;
  outages?: readonly InternetOutageAlert[] | null;
  countries?: readonly CountryFeature[] | null;
  lang: CrossLang;
}): { heat?: CrossAxisState; network?: CrossAxisState } {
  const text = dossierEventText(args.item);
  const strike = strikePhrase(text);
  const crackdown = crackdownPhrase(text);
  const calm = calmingPhrase(text);
  if (!strike && !crackdown && !calm) return {};
  const signals = buildDossierSignals({
    item: args.item,
    fires: args.fires,
    outages: crackdown || strike ? args.outages : null,
    countries: args.countries,
    lang: args.lang,
  });
  const out: { heat?: CrossAxisState; network?: CrossAxisState } = {};
  // 빈 배열은 "불이 없다"가 아니라 아직 받지 못한 상태일 수 있다. 좌표·시각도 있어야 판정한다.
  const firesReady =
    Array.isArray(args.fires) &&
    args.fires.length > 0 &&
    Number.isFinite(args.item.lat) &&
    Number.isFinite(args.item.lng) &&
    Number.isFinite(args.item.at);
  if ((strike || calm) && firesReady) out.heat = signals.heat ? "hit" : "clear";
  // 나라를 못 찾으면 IODA는 빈 배열을 돌려준다. 그때는 "없음"이 아니라 미확인이다.
  const countryKnown = countryIso2AtPoint(args.item.lat, args.item.lng, args.countries) != null;
  if ((crackdown || strike) && Array.isArray(args.outages) && countryKnown) {
    out.network = signals.outages.length > 0 ? "hit" : "clear";
  }
  return out;
}

/**
 * 속보 카드 목록용 — 열기 전에 붙는 결론 딱지 1~2개.
 * 목록에는 센서 스냅샷이 위성 열점·IODA뿐이라, 그 둘로 말할 수 있는 것만 단다.
 */
export function quickCrossBadges(args: {
  item: StackItem;
  fires?: readonly FirmsFire[] | null;
  outages?: readonly InternetOutageAlert[] | null;
  countries?: readonly CountryFeature[] | null;
  lang: CrossLang;
}): CrossBadge[] {
  const text = dossierEventText(args.item);
  const strike = strikePhrase(text);
  const calm = calmingPhrase(text);
  const crackdown = crackdownPhrase(text);
  if (!strike && !calm && !crackdown) return [];
  // 필요한 신호만 만든다 — 목록 50건마다 나라 폴리곤을 다 뒤지지 않게.
  const signals = buildDossierSignals({
    item: args.item,
    fires: args.fires,
    outages: crackdown || strike ? args.outages : null,
    countries: args.countries,
    lang: args.lang,
  });
  const out: CrossBadge[] = [];
  if (calm && signals.heat) {
    out.push({
      id: "statement-mismatch",
      label: { ko: "발언·현장 엇박자", en: "Words vs signals" },
      tone: "alert",
      title: {
        ko: `완화 발언인데 반경 ${signals.heat.radiusKm}km 안 위성 열점 ${signals.heat.count}건`,
        en: `Calm wording, but ${signals.heat.count} heat detection(s) within ${signals.heat.radiusKm} km`,
      },
    });
  }
  if ((crackdown || strike) && signals.outages.length > 0) {
    out.push({
      id: "outage-seen",
      label: { ko: "통신 차단 동반", en: "Outage seen" },
      tone: "steady",
      title: {
        ko: `IODA 장애 신호 ${signals.outages.length}건 (${signals.outages[0]!.countryLabel})`,
        en: `${signals.outages.length} IODA outage signal(s) (${signals.outages[0]!.countryLabel})`,
      },
    });
  }
  if (strike && signals.heat) {
    out.push({
      id: "satellite-heat",
      label: { ko: "위성 열점 확인", en: "Heat seen" },
      tone: "steady",
      title: {
        ko: `반경 ${signals.heat.radiusKm}km 안 위성 열점 ${signals.heat.count}건`,
        en: `${signals.heat.count} heat detection(s) within ${signals.heat.radiusKm} km`,
      },
    });
  }
  return out.slice(0, 2);
}

/** 화면 아래 각주 — 센서가 무엇을 말하고 무엇을 말하지 않는지. */
export const CROSS_VERIFY_FOOTNOTE = {
  ko: "위성 열점·해상 경보·GPS 교란·지진은 사건 시각 기준이고, AIS·군용기·항공기 비상신호·공역·시장·주변 맥락 네 축은 지금 받은 최신 스냅샷 기준입니다. 동맹국 핵 임계 감시는 정책 논의·시그널·임계점 데이터이고, 사건 글의 낱말이 맞을 때만 붙으며 직접 인과는 미확인입니다. 확인하지 못한 축은 0이 아니라 미확인으로 남기고, 걸렸다는 것이 원인이라는 뜻은 아닙니다. 원문 주소는 응답이 준 값만 싣고, 없으면 없음으로 적습니다.",
  en: "Heat, sea warnings, GPS jamming and quakes are measured around the event time. AIS, military aircraft, emergency squawks, airspace, market and the four context axes are the latest snapshot. The allied nuclear threshold watch is policy-debate, signal and threshold data shown only when event wording matches; no direct causal link is confirmed. Unchecked axes stay unknown, not zero, and a match is not a cause. Source links appear only when the response carried one.",
} as const;
