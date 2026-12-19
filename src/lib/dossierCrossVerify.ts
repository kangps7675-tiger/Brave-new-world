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
  pointInPolygon,
  type DossierSignalSet,
} from "@/lib/dossierSignals";
import { haversineKm } from "@/lib/vesselIncidentMatch";
import { emergencySquawkMeaning, isEmergencySquawk, normalizeSquawk } from "@/lib/adsbEmergency";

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
  | "market";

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
};

function axis(
  id: CrossAxisId,
  state: CrossAxisState,
  detail: { ko: string; en: string },
  extra: { href?: string | null; raw?: string | null; at?: number | null; outOfScope?: boolean } = {},
): CrossAxis {
  return { id, state, detail, href: extra.href ?? null, raw: extra.raw ?? null, at: extra.at ?? null, outOfScope: extra.outOfScope };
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

/* ── 블록 ────────────────────────────────────────────────────── */

export type CrossBlockId = "statement" | "strike" | "maritime" | "crackdown" | "market";

export type CrossBlock = {
  id: CrossBlockId;
  /** 왼쪽 여백의 두 줄 이름 */
  label: { ko: string; en: string };
  headline: { ko: string; en: string };
  detail: { ko: string; en: string };
  axes: CrossAxis[];
  tone: "alert" | "steady" | "muted" | "plain";
};

const BLOCK_LABEL: Record<CrossBlockId, { ko: string; en: string }> = {
  statement: { ko: "발언\n현장", en: "words\nvs signals" },
  strike: { ko: "공습·폭발\n현장 기록", en: "strike\nfield records" },
  maritime: { ko: "해상\n네 축", en: "sea\nfour axes" },
  crackdown: { ko: "계엄·진압\n통신", en: "crackdown\nnetworks" },
  market: { ko: "시장\n현장", en: "market\nvs signals" },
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

/* ── 한 사건의 교차검증 묶음 ──────────────────────────────────── */

export type CrossBadgeId =
  | "statement-mismatch"
  | "statement-aligned"
  | "satellite-heat"
  | "outage-seen"
  | "market-nervous"
  | "maritime-axes";

export type CrossBadge = {
  id: CrossBadgeId;
  label: { ko: string; en: string };
  tone: "alert" | "steady" | "muted";
  title: { ko: string; en: string };
};

export type CrossVerifyResult = {
  blocks: CrossBlock[];
  badges: CrossBadge[];
  statement: StatementCheck | null;
  strike: StrikeCheck | null;
  maritime: MaritimeCheck | null;
  crackdown: CrackdownCheck | null;
  market: MarketCheck | null;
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

  const blocks = [statement?.block, strike?.block, maritime?.block, crackdown?.block, market?.block].filter(
    (block): block is CrossBlock => Boolean(block),
  );

  const candidates: CrossBadge[] = [];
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

  return {
    blocks,
    badges: candidates.slice(0, 2),
    statement,
    strike,
    maritime,
    crackdown,
    market,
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
  ko: "위성 열점·해상 경보·GPS 교란·지진은 사건 시각 기준이고, AIS·군용기·항공기 비상신호·공역·시장은 지금 조회 시각 기준입니다. 확인하지 못한 축은 0이 아니라 미확인으로 남깁니다. 원문 주소는 응답이 준 값만 싣고, 없으면 없음으로 적습니다.",
  en: "Heat, sea warnings, GPS jamming and quakes are measured around the event time. AIS, military aircraft, emergency squawks, airspace and market figures are the current snapshot. Unchecked axes stay unknown, not zero. Source links appear only when the response carried one.",
} as const;
