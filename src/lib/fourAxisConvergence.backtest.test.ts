import { describe, expect, it } from "vitest";
import {
  ODDS_VELOCITY_MIN_PP,
  computeOddsVelocity,
  diplomaticSignalsFromAdvisories,
  marketVelocitySignal,
  newsSurgeSignals,
  physicalSignalsFromUkmto,
} from "@/lib/fourAxisAdapters";
import {
  FOUR_AXIS_STAGE_RANK,
  evaluateFourAxisConvergence,
  highestFourAxisStage,
  type FourAxisId,
  type FourAxisSignal,
  type FourAxisStage,
} from "@/lib/fourAxisConvergence";
import { classifyUkFcdoAdvice, type TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolymarketHistoryPoint } from "@/lib/polymarket/types";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

/**
 * 4축 수렴 사다리 — 과거 사건 리플레이 백테스트 (테스트 전용, 프로덕션 번들에 안 들어간다).
 *
 * 모든 픽스처 시각은 공개 기록에서 확인한 값이다(원문 링크 주석).
 * 픽스처를 지어내지 않는다 — 시각을 모르면 그 사실을 주석에 적고 보수적으로 잡는다.
 */

const HOUR = 3_600_000;

type ReplayCheckpoint = {
  t: number;
  stage: FourAxisStage;
  axisCount: number;
  axes: FourAxisId[];
  evidenceIds: string[];
};

function hourly(entries: ReadonlyArray<readonly [string, number]>): PolymarketHistoryPoint[] {
  return entries.map(([iso, p]) => ({ t: Math.floor(Date.parse(iso) / 1000), p }));
}

function hourlyRange(fromIso: string, toIso: string, stepMs = HOUR): number[] {
  const out: number[] = [];
  for (let t = Date.parse(fromIso); t <= Date.parse(toIso); t += stepMs) out.push(t);
  return out;
}

function replay(checkpoints: number[], signalsAt: (t: number) => FourAxisSignal[]): ReplayCheckpoint[] {
  const times = [...new Set(checkpoints)].sort((a, b) => a - b);
  return times.map((t) => {
    const ev = evaluateFourAxisConvergence(signalsAt(t), { now: t });
    const top = ev.clusters[0] ?? null;
    return {
      t,
      stage: highestFourAxisStage(ev),
      axisCount: top?.axisCount ?? 0,
      axes: top ? [...top.axes] : [],
      evidenceIds: top ? top.evidence.map((e) => e.id) : [],
    };
  });
}

function firstReach(records: readonly ReplayCheckpoint[], stage: FourAxisStage): ReplayCheckpoint | null {
  const need = FOUR_AXIS_STAGE_RANK[stage];
  return records.find((r) => FOUR_AXIS_STAGE_RANK[r.stage] >= need) ?? null;
}

function leadHours(targetMs: number, record: ReplayCheckpoint | null): number | null {
  if (!record) return null;
  return Math.round(((targetMs - record.t) / HOUR) * 100) / 100;
}

/* ══════════════════════════════════════════════════════════════════
 *  Case A — 2026-12-31 ~ 2027-01-02 미국·이스라엘의 이란 공습
 * ══════════════════════════════════════════════════════════════════ */

/** 최종 확인 시각 — 트럼프 Truth Social (2027-01-01 18:17 ET = 23:17 UTC = 1/2 08:17 KST) */
const CASE_A_STRIKE_CONFIRMED_MS = Date.parse("2027-01-01T23:17:00Z");

const CASE_A_NEWS: NewsStreamItem[] = [
  // NYT — 2026-12-31 03:27 UTC (Business Standard 재게재: "Trump Weighs Fresh Major Strikes on Iran")
  {
    id: "a-nyt-1231",
    title: "Trump Weighs Fresh Major Strikes on Iran Amid Stalled Diplomatic Efforts",
    link: "https://www.business-standard.com/world-news/trump-weighs-fresh-major-strikes-on-iran-amid-stalled-diplomatic-efforts-126123100112_1.html",
    source: "The New York Times",
    publisher: "The New York Times",
    pubDate: "2026-12-31T03:27:00.000Z",
    theater: "middle-east",
    trustTier: 1,
  },
  // WSJ — 2026-12-31 06:30 UTC (tovima 재게재 시각)
  {
    id: "a-wsj-1231",
    title: "Trump Is Considering New Strikes on Iran",
    link: "https://www.tovima.com/wsj/trump-is-considering-new-strikes-on-iran/",
    source: "The Wall Street Journal",
    publisher: "The Wall Street Journal",
    pubDate: "2026-12-31T06:30:00.000Z",
    theater: "middle-east",
    trustTier: 1,
  },
  // Reuters — 2026-12-31 08:52 UTC ("nothing imminent"라고 했지만 이란 공습 보도 흐름의 한 건)
  {
    id: "a-reuters-1231",
    title: "Trump says 'nothing imminent' on Iran strikes as Tehran seeks regional talks",
    link: "https://www.reuters.com/3fec1b0a85a0/world/middle-east/iran-says-new-us-attack-would-threaten-whole-region-2026-12-31/",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-31T08:52:00.000Z",
    theater: "middle-east",
    trustTier: 1,
  },
  // AFP — 2026-12-31 11:38 UTC
  {
    id: "a-afp-1231",
    title: "Trump mulling new attacks on Iran: Axios and NYT",
    link: "https://www.afp.com/en/trump-mulling-new-attacks-iran-axios-and-nyt",
    source: "AFP",
    publisher: "AFP",
    pubDate: "2026-12-31T11:38:00.000Z",
    theater: "middle-east",
    trustTier: 1,
  },
  // Axios — 2026-12-31 17:55 UTC
  {
    id: "a-axios-1231",
    title: "Trump to Axios: \"We haven't made a decision\" on new Iran strikes",
    link: "https://www.axios.com/2026/12/31/trump-iran-war-major-combat-decision",
    source: "Axios",
    publisher: "Axios",
    pubDate: "2026-12-31T17:55:00.000Z",
    theater: "middle-east",
    trustTier: 1,
  },
  // CENTCOM — 2027-01-01 14:04 UTC 첫 보도 (Iran International): 20척 이상 함정 + 이란 봉쇄 + 323척 회항
  {
    id: "a-centcom-0101",
    title: "US says more than 20 warships support missions including Iran blockade",
    link: "https://www.iranintl.com/en/202701018417",
    source: "U.S. Central Command",
    publisher: "U.S. Central Command",
    pubDate: "2027-01-01T14:04:00.000Z",
    theater: "middle-east",
    trustTier: 1,
  },
];

/** UKMTO Warning 283-26 — 2026-12-31 22:56 UTC, 소하르 북쪽 9해리 유조선 투사체 폭발. */
const CASE_A_UKMTO: UkmtoIncidentPoint[] = [
  {
    id: "ukmto-283-26",
    incidentNumber: 283,
    incidentTypeName: "Attack",
    pinColour: null,
    lat: 24.49,
    lng: 56.71,
    region: "Gulf of Oman",
    place: "9 nm north of Sohar, Oman",
    vesselName: null,
    vesselType: "Tanker",
    detail: "A tanker has reported an explosion from an unknown projectile on the port side of the vessel.",
    utcDateOfIncident: "2026-12-31T22:56:00.000Z",
    // 경보 발표 시각. 원문 기사(Gulf News 03:25 UTC, AA 05:40 UTC)는 「목격자 보고 시각 22:56 UTC」로
    // 전한다 — 여기서는 사건 시각을 그대로 쓴다(발표는 그 직후).
    utcDateCreated: "2026-12-31T22:56:00.000Z",
  },
];

/** UK FCDO GOV.UK 이란 여행정보 갱신 — change_history public_timestamp 2027-01-01T17:05:51Z. */
const CASE_A_UK_SUMMARY =
  "Updated information that UK staff have been temporarily withdrawn from Iran due to the security situation. Our embassy continues to operate remotely. We continue to advise against all travel to Iran. ('Warnings and insurance' page)";

const CASE_A_ADVISORIES: TravelAdvisoryItem[] = [
  (() => {
    const c = classifyUkFcdoAdvice(CASE_A_UK_SUMMARY);
    return {
      id: "uk-fcdo:https-www-gov-uk-foreign-travel-advice-iran",
      source: "uk-fcdo" as const,
      agencyKo: "영국 외무·연방·개발부(FCDO)",
      agencyEn: "UK Foreign, Commonwealth & Development Office",
      country: "Iran",
      title: "Iran",
      summary: CASE_A_UK_SUMMARY,
      url: "https://www.gov.uk/foreign-travel-advice/iran",
      publishedAt: "2027-01-01T17:05:51.000Z",
      publishedAtMs: Date.parse("2027-01-01T17:05:51.000Z"),
      publishedPrecision: "datetime" as const,
      level: 4 as const,
      levelLabelKo: "여행 금지",
      levelLabelEn: "Do not travel",
      severity: c.severity,
      escalated: true,
      urgent: true,
      matchedTerms: c.matchedTerms,
    } satisfies TravelAdvisoryItem;
  })(),
];

/**
 * Polymarket 「US x Iran effective ceasefire continues through January 31, 2027?」 시계열.
 * 출처: https://data-api.polymarket.com/v2/prices-history?tokenId=1085110109… (Yes 토큰, 1분 간격을 1시간 봉으로)
 * Yes = 휴전 유지(완화) → Yes 하락은 격화 방향.
 */
const CASE_A_MARKET_JAN31: PolymarketHistoryPoint[] = hourly([
  ["2026-12-30T00:00:00Z", 0.435], ["2026-12-30T01:00:00Z", 0.435], ["2026-12-30T02:00:00Z", 0.435],
  ["2026-12-30T03:00:00Z", 0.435], ["2026-12-30T04:00:00Z", 0.445], ["2026-12-30T05:00:00Z", 0.445],
  ["2026-12-30T06:00:00Z", 0.45], ["2026-12-30T07:00:00Z", 0.45], ["2026-12-30T08:00:00Z", 0.435],
  ["2026-12-30T09:00:00Z", 0.435], ["2026-12-30T10:00:00Z", 0.435], ["2026-12-30T11:00:00Z", 0.435],
  ["2026-12-30T12:00:00Z", 0.435], ["2026-12-30T13:00:00Z", 0.435], ["2026-12-30T14:00:00Z", 0.435],
  ["2026-12-30T15:00:00Z", 0.435], ["2026-12-30T16:00:00Z", 0.435], ["2026-12-30T17:00:00Z", 0.435],
  ["2026-12-30T18:00:00Z", 0.435], ["2026-12-30T19:00:00Z", 0.415], ["2026-12-30T20:00:00Z", 0.35],
  ["2026-12-30T21:00:00Z", 0.355], ["2026-12-30T22:00:00Z", 0.35], ["2026-12-30T23:00:00Z", 0.34],
  ["2026-12-31T00:00:00Z", 0.325], ["2026-12-31T01:00:00Z", 0.0335], ["2026-12-31T02:00:00Z", 0.0405],
  ["2026-12-31T03:00:00Z", 0.0405], ["2026-12-31T04:00:00Z", 0.0415], ["2026-12-31T05:00:00Z", 0.0415],
  ["2026-12-31T06:00:00Z", 0.0425], ["2026-12-31T07:00:00Z", 0.0465], ["2026-12-31T08:00:00Z", 0.062],
  ["2026-12-31T09:00:00Z", 0.0645], ["2026-12-31T10:00:00Z", 0.07], ["2026-12-31T11:00:00Z", 0.066],
  ["2026-12-31T12:00:00Z", 0.066], ["2026-12-31T13:00:00Z", 0.067], ["2026-12-31T14:00:00Z", 0.067],
  ["2026-12-31T15:00:00Z", 0.062], ["2026-12-31T16:00:00Z", 0.065], ["2026-12-31T17:00:00Z", 0.064],
  ["2026-12-31T18:00:00Z", 0.0665], ["2026-12-31T19:00:00Z", 0.0775], ["2026-12-31T20:00:00Z", 0.0745],
  ["2026-12-31T21:00:00Z", 0.0015], ["2026-12-31T22:00:00Z", 0.001], ["2026-12-31T23:00:00Z", 0.001],
  ["2026-12-31T23:01:06Z", 0.0005], ["2026-12-31T23:01:07Z", 0.0],
]);

/** Polymarket 「…ceasefire continues through January 2, 2027?」 (2026-12-31 22:43 UTC 생성, 1/1~1/2 변동). */
const CASE_A_MARKET_JAN2: PolymarketHistoryPoint[] = hourly([
  ["2026-12-31T22:00:00Z", 0.5], ["2026-12-31T23:00:00Z", 0.76], ["2027-01-01T00:00:00Z", 0.34],
  ["2027-01-01T01:00:00Z", 0.685], ["2027-01-01T02:00:00Z", 0.735], ["2027-01-01T03:00:00Z", 0.775],
  ["2027-01-01T04:00:00Z", 0.775], ["2027-01-01T05:00:00Z", 0.775], ["2027-01-01T06:00:00Z", 0.815],
  ["2027-01-01T07:00:00Z", 0.825], ["2027-01-01T08:00:00Z", 0.82], ["2027-01-01T09:00:00Z", 0.815],
  ["2027-01-01T10:00:00Z", 0.86], ["2027-01-01T11:00:00Z", 0.85], ["2027-01-01T12:00:00Z", 0.845],
  ["2027-01-01T13:00:00Z", 0.785], ["2027-01-01T14:00:00Z", 0.83], ["2027-01-01T15:00:00Z", 0.73],
  ["2027-01-01T16:00:00Z", 0.755], ["2027-01-01T17:00:00Z", 0.745], ["2027-01-01T18:00:00Z", 0.59],
  ["2027-01-01T19:00:00Z", 0.52], ["2027-01-01T20:00:00Z", 0.495], ["2027-01-01T21:00:00Z", 0.285],
  ["2027-01-01T22:00:00Z", 0.41], ["2027-01-01T23:00:00Z", 0.014],
]);

function caseASignalsAt(t: number): FourAxisSignal[] {
  const marketSignals: FourAxisSignal[] = [];
  const m1 = marketVelocitySignal({
    id: "market:iran-ceasefire-jan31",
    question: "US x Iran effective ceasefire continues through January 31, 2027?",
    points: CASE_A_MARKET_JAN31,
    nowMs: t,
    lat: 35.7,
    lng: 51.4,
    sourceUrl: "https://polymarket.com/event/us-iran-effective-ceasefire-continues-throughptptpt-20261130",
  });
  if (m1) marketSignals.push(m1);
  const m2 = marketVelocitySignal({
    id: "market:iran-ceasefire-jan2",
    question: "US x Iran effective ceasefire continues through January 2, 2027?",
    points: CASE_A_MARKET_JAN2,
    nowMs: t,
    lat: 35.7,
    lng: 51.4,
    sourceUrl: "https://gamma-api.polymarket.com/markets/8165524",
  });
  if (m2) marketSignals.push(m2);
  return [
    ...diplomaticSignalsFromAdvisories(CASE_A_ADVISORIES),
    ...physicalSignalsFromUkmto(CASE_A_UKMTO),
    ...newsSurgeSignals(CASE_A_NEWS, { nowMs: t }),
    ...marketSignals,
  ];
}

export const CASE_A_CHECKPOINTS: number[] = [
  ...hourlyRange("2026-12-30T00:00:00Z", "2027-01-01T23:00:00Z", HOUR),
  Date.parse("2026-12-31T03:27:00Z"),
  Date.parse("2026-12-31T06:30:00Z"),
  Date.parse("2026-12-31T08:52:00Z"),
  Date.parse("2026-12-31T11:38:00Z"),
  Date.parse("2026-12-31T17:55:00Z"),
  Date.parse("2026-12-31T22:56:00Z"),
  Date.parse("2027-01-01T14:04:00Z"),
  Date.parse("2027-01-01T17:05:51Z"),
  Date.parse("2027-01-01T18:00:00Z"),
  Date.parse("2027-01-01T19:00:00Z"),
  Date.parse("2027-01-01T20:00:00Z"),
  Date.parse("2027-01-01T21:00:00Z"),
  Date.parse("2027-01-01T22:00:00Z"),
  CASE_A_STRIKE_CONFIRMED_MS,
];

/* ══════════════════════════════════════════════════════════════════
 *  Case B — 2026-12-28 쿠바 아바나항 공습 (16:00 KST = 06:57 UTC)
 * ══════════════════════════════════════════════════════════════════ */

const CASE_B_STRIKE_MS = Date.parse("2026-12-28T06:57:00Z");

const CASE_B_NEWS: NewsStreamItem[] = [
  // Newsweek — 2026-12-26 10:34 UTC (05:34 ET): 「Air Force Tankers Descend on Florida As Cuba Tensions Mount」
  {
    id: "b-newsweek-1226",
    title: "Air Force Tankers Descend on Florida As Cuba Tensions Mount",
    link: "https://www.newsweek.com/air-force-tankers-descend-florida-cuba-tensions-12874844",
    source: "Newsweek",
    publisher: "Newsweek",
    pubDate: "2026-12-26T10:34:00.000Z",
    theater: "south-america",
    trustTier: 1,
  },
  // Miami Herald — 2026-12-26 15:46 UTC (10:46 ET): 「Air Force tankers land in Florida as Trump weighs military action against Cuba」
  {
    id: "b-herald-1226",
    title: "Air Force tankers land in Florida as Trump weighs military action against Cuba",
    link: "https://www.miamiherald.com/news/nation-world/world/americas/cuba/article318737474.html",
    source: "Miami Herald",
    publisher: "Miami Herald",
    pubDate: "2026-12-26T15:46:00.000Z",
    theater: "south-america",
    trustTier: 1,
  },
  // AFP — 2026-12-27 03:17 UTC: 「Wave of US military aircraft positioning near Cuba」
  {
    id: "b-afp-1227",
    title: "Wave of US military aircraft positioning near Cuba: AFP analysis",
    link: "https://www.afp.com/en/wave-us-military-aircraft-positioning-near-cuba-afp-analysis",
    source: "AFP",
    publisher: "AFP",
    pubDate: "2026-12-27T03:17:00.000Z",
    theater: "south-america",
    trustTier: 1,
  },
];

/**
 * 물리 전조 픽스처 — 마이애미 허럴드(15:46 UTC)가 전한 「12대 이상 급유기 플로리다 착륙 + E-3」
 * 사실을 물리 관측으로 정리한 것. 좌표는 맥딜 공군기지(탬파)다.
 */
const CASE_B_PHYSICAL: FourAxisSignal[] = [
  {
    id: "physical:tanker-concentration:tampa",
    axis: "physical",
    subtype: "aircraft-concentration",
    lat: 27.85,
    lng: -82.52,
    at: "2026-12-26T15:46:00.000Z",
    severity: "high",
    sourceName: "Miami Herald · ADS-B Exchange",
    sourceUrl: "https://www.miamiherald.com/news/nation-world/world/americas/cuba/article318737474.html",
    evidenceQuote:
      "At least eight KC-135 Stratotankers landed at MacDill Air Force Base in Tampa … Eight KC-46A Pegasus planes arrived at Cecil Airport in Jacksonville.",
    detailKo: "플로리다에 KC-135 8대·KC-46A 8대 착륙, E-3 관제기 남플로리다 상공 비행",
    detailEn: "8 KC-135s and 8 KC-46As landed in Florida; an E-3 Sentry flew over South Florida",
  },
  // Military.com: FAA W-174C 야간 군사 공역 공지가 12/20부터 매일 밤 이어짐(Dec 26 11:01pm ET = Dec 27 04:01 UTC).
  {
    id: "physical:notam-w174c:1227",
    axis: "physical",
    subtype: "airspace-warning",
    lat: 24.55,
    lng: -81.8,
    at: "2026-12-27T04:01:00.000Z",
    severity: "moderate",
    sourceName: "FAA NOTAM W-174C (Military.com review)",
    sourceUrl: "https://www.military.com/8-nights-of-key-west-airspace-warnings-preceded-us-f-35-strikes-on-cuba-mirroring-maduro-raid",
    evidenceQuote:
      "Dec. 27 flight warning was the eighth in a row, beginning Dec. 20. Each notice to pilots, or NOTAM, covered Navy warning area W-174C from 11:01 p.m. to 6:59 a.m. Eastern time.",
    detailKo: "키웨스트~쿠바 사이 해군 경고구역 야간 공지 8일 연속",
    detailEn: "Eighth consecutive overnight FAA notice for Navy warning area W-174C",
  },
];

/**
 * Polymarket 「US strike on Cuba by December 31?」 — 일별 점만 확인된다(00:00 UTC).
 * 출처: predictiongenius.io/markets/geo-strike-usa-cuba-26dec31 (Dec 1 7.4%, Dec 24 10.8%, Dec 26 17%, Dec 28 10.6%),
 *       「12/27 밤 11시~12/28 1시 ET 사이 10.9~11.9%」. 시간별 시계열이 없어 1·6·24시간 속도는 계산 불가.
 */
const CASE_B_MARKET_DAILY: PolymarketHistoryPoint[] = hourly([
  ["2026-12-01T00:00:00Z", 0.074],
  ["2026-12-24T00:00:00Z", 0.108],
  ["2026-12-26T00:00:00Z", 0.17],
  ["2026-12-27T00:00:00Z", 0.119],
  ["2026-12-28T00:00:00Z", 0.106],
]);

function caseBSignalsAt(t: number): FourAxisSignal[] {
  const market = marketVelocitySignal({
    id: "market:cuba-strike-dec31",
    question: "US strike on Cuba by December 31?",
    points: CASE_B_MARKET_DAILY,
    nowMs: t,
    lat: 22.0,
    lng: -79.5,
    sourceUrl: "https://predictiongenius.io/markets/geo-strike-usa-cuba-26dec31",
  });
  return [
    ...CASE_B_PHYSICAL.filter((s) => Date.parse(s.at) <= t),
    ...newsSurgeSignals(CASE_B_NEWS, { nowMs: t }),
    ...(market ? [market] : []),
    // 외교 축: 공습 전 확인된 공식 철수·여행금지 급상향 없음.
    // (주쿠바 미 대사관 Security Alert 2026-12-28 11:43 UTC, Level 3 상향 2026-12-29 — 모두 공습 뒤)
  ];
}

export const CASE_B_CHECKPOINTS: number[] = [
  ...hourlyRange("2026-12-26T00:00:00Z", "2026-12-28T07:00:00Z", HOUR),
  Date.parse("2026-12-26T10:34:00Z"),
  Date.parse("2026-12-26T15:46:00Z"),
  Date.parse("2026-12-27T03:17:00Z"),
  Date.parse("2026-12-27T04:01:00Z"),
  CASE_B_STRIKE_MS,
];

/* ══════════════════════════════════════════════════════════════════
 *  Case C — 평시 대조군 (단일 축 소음이 서로 다른 권역에 흩어진 48시간)
 * ══════════════════════════════════════════════════════════════════ */

const QUIET_BASE = Date.parse("2026-11-18T00:00:00Z");

const CASE_C_SIGNALS: FourAxisSignal[] = [
  // 발트해 권역: 다매체 보도 2곳뿐(축 1개) — 48.5N 34E
  {
    id: "c-news-baltic",
    axis: "news-surge",
    subtype: "corroborated",
    lat: 48.5,
    lng: 34.0,
    at: new Date(QUIET_BASE + 4 * HOUR).toISOString(),
    severity: "moderate",
    sourceName: "2 outlets · Reuters, AP",
    sourceUrl: "https://example.com/baltic-drill",
    evidenceQuote: "Routine military drills announced in the Baltic region",
  },
  // 대만: 예측시장 속도 고위험 단독(축 1개) — 24.5N 119.5E
  {
    id: "c-market-taiwan",
    axis: "market-velocity",
    subtype: "odds-jump",
    lat: 24.5,
    lng: 119.5,
    at: new Date(QUIET_BASE + 10 * HOUR).toISOString(),
    severity: "high",
    sourceName: "Polymarket",
    sourceUrl: "https://polymarket.com/event/example",
    evidenceQuote: "Yes 10%→26% (escalation +16%p/1h)",
  },
  // 홍해: UKMTO 의심 접근 moderate 단독(축 1개) — 15N 42E
  {
    id: "c-physical-redsea",
    axis: "physical",
    subtype: "ukmto",
    lat: 15.0,
    lng: 42.0,
    at: new Date(QUIET_BASE + 18 * HOUR).toISOString(),
    severity: "moderate",
    sourceName: "UKMTO #204",
    sourceUrl: null,
    evidenceQuote: "Suspicious approach reported by a merchant vessel",
  },
  // 남미: 3단계 여행경보 moderate 단독(축 1개) — 4N -73W (콜롬비아 중심 부근)
  {
    id: "c-diplomatic-level3",
    axis: "diplomatic",
    subtype: "level-3-advisory",
    lat: 4.0,
    lng: -73.0,
    at: new Date(QUIET_BASE + 26 * HOUR).toISOString(),
    severity: "moderate",
    sourceName: "Ministry of Foreign Affairs",
    sourceUrl: "https://example.com/travel",
    evidenceQuote: "Level 3: Reconsider travel",
  },
];

export const CASE_C_CHECKPOINTS: number[] = [
  ...hourlyRange("2026-11-18T00:00:00Z", "2026-11-20T12:00:00Z", 6 * HOUR),
];

/* ══════════════════════════════════════════════════════════════════
 *  테스트 — 사다리 첫 도달 시각과 리드타임
 * ══════════════════════════════════════════════════════════════════ */

describe("백테스트 Case A — 2026-12-31~2027-01-02 이란 공습", () => {
  const records = replay(CASE_A_CHECKPOINTS, caseASignalsAt);
  const firstWatch = firstReach(records, "WATCH");
  const firstElevated = firstReach(records, "ELEVATED");
  const firstImminent = firstReach(records, "IMMINENT");
  const atStrike = records[records.length - 1]!;

  it("공습 확인(2027-01-01 23:17 UTC) 전에 IMMINENT가 켜졌고, 상승 시각과 리드타임을 기록한다", () => {
    const summary = {
      strikeConfirmedUtc: new Date(CASE_A_STRIKE_CONFIRMED_MS).toISOString(),
      watch: firstWatch
        ? { at: new Date(firstWatch.t).toISOString(), leadHours: leadHours(CASE_A_STRIKE_CONFIRMED_MS, firstWatch), evidence: firstWatch.evidenceIds }
        : null,
      elevated: firstElevated
        ? { at: new Date(firstElevated.t).toISOString(), leadHours: leadHours(CASE_A_STRIKE_CONFIRMED_MS, firstElevated), evidence: firstElevated.evidenceIds }
        : null,
      imminent: firstImminent
        ? { at: new Date(firstImminent.t).toISOString(), leadHours: leadHours(CASE_A_STRIKE_CONFIRMED_MS, firstImminent), axes: firstImminent.axes, evidence: firstImminent.evidenceIds }
        : null,
      atStrike: { stage: atStrike.stage, axisCount: atStrike.axisCount, axes: atStrike.axes },
    };
    console.info("[four-axis backtest] Case A", JSON.stringify(summary, null, 2));

    expect(firstImminent).not.toBeNull();
    expect(firstImminent!.t).toBeLessThan(CASE_A_STRIKE_CONFIRMED_MS);
    expect(firstImminent!.stage).toBe("IMMINENT");
    // 12/31 22:56 UTC = 소하르 유조선 피격(물리 high)이 들어오며 3축(보도·시장·물리) 동시
    expect(new Date(firstImminent!.t).toISOString()).toBe("2026-12-31T22:56:00.000Z");
    expect(firstImminent!.axes).toEqual(["market-velocity", "physical", "news-surge"]);
    expect(leadHours(CASE_A_STRIKE_CONFIRMED_MS, firstImminent)).toBeCloseTo(24.35, 2);
    // WATCH는 최초 다매체 교차 확인(12/31 06:30 UTC)에서
    expect(firstWatch && new Date(firstWatch.t).toISOString()).toBe("2026-12-31T06:30:00.000Z");
    expect(leadHours(CASE_A_STRIKE_CONFIRMED_MS, firstWatch)).toBeCloseTo(40.78, 2);
    // 공습 확인 시점에는 4축 모두 켜진 IMMINENT
    expect(atStrike.stage).toBe("IMMINENT");
    expect(atStrike.axisCount).toBe(4);
    expect(atStrike.axes).toEqual(["diplomatic", "market-velocity", "physical", "news-surge"]);
  });

  it("영국 대사관 철수(1/1 17:05:51 UTC)는 외교 high 신호로 근거 목록에 남는다", () => {
    const at = Date.parse("2027-01-01T17:05:51Z");
    const ev = evaluateFourAxisConvergence(caseASignalsAt(at), { now: at });
    const top = ev.clusters[0]!;
    expect(top.stage).toBe("IMMINENT");
    const dip = top.evidence.find((e) => e.axis === "diplomatic");
    expect(dip).toBeDefined();
    expect(dip!.severity).toBe("high");
    expect(dip!.subtype).toBe("embassy-evacuation");
    expect(dip!.at).toBe("2027-01-01T17:05:51.000Z");
    expect(dip!.sourceUrl).toBe("https://www.gov.uk/foreign-travel-advice/iran");
    expect(dip!.evidenceQuote.toLowerCase()).toContain("withdrawn");
  });

  it("모든 IMMINENT 근거 줄은 축마다 독립 출처·시각·원문 주소를 갖는다", () => {
    const at = CASE_A_STRIKE_CONFIRMED_MS;
    const ev = evaluateFourAxisConvergence(caseASignalsAt(at), { now: at });
    const top = ev.clusters[0]!;
    expect(top.evidence.length).toBeGreaterThanOrEqual(4);
    const axesWithEvidence = new Set(top.evidence.map((e) => e.axis));
    expect([...axesWithEvidence].sort()).toEqual(["diplomatic", "market-velocity", "news-surge", "physical"]);
    for (const e of top.evidence) {
      expect(e.sourceName.trim().length).toBeGreaterThan(0);
      expect(e.evidenceQuote.trim().length).toBeGreaterThan(0);
      expect(Number.isFinite(Date.parse(e.at))).toBe(true);
    }
    // 물리 축 근거는 UKMTO 실 발표 시각·번호
    const phys = top.evidence.find((e) => e.axis === "physical");
    expect(phys!.sourceName).toBe("UKMTO #283");
    expect(phys!.at).toBe("2026-12-31T22:56:00.000Z");
  });
});

describe("백테스트 Case B — 2026-12-28 쿠바 아바나항 공습", () => {
  const records = replay(CASE_B_CHECKPOINTS, caseBSignalsAt);
  const firstElevated = firstReach(records, "ELEVATED");
  const firstImminent = firstReach(records, "IMMINENT");
  const atStrike = records[records.length - 1]!;

  it("공습 전 2축(물리 high + 다매체 보도)까지는 ELEVATED, 3축 IMMINENT는 켜지지 않았다 — 없는 축을 지어내지 않는다", () => {
    const summary = {
      strikeUtc: new Date(CASE_B_STRIKE_MS).toISOString(),
      elevated: firstElevated
        ? { at: new Date(firstElevated.t).toISOString(), leadHours: leadHours(CASE_B_STRIKE_MS, firstElevated), axes: firstElevated.axes, evidence: firstElevated.evidenceIds }
        : null,
      imminent: firstImminent,
      atStrike: { stage: atStrike.stage, axisCount: atStrike.axisCount, axes: atStrike.axes },
    };
    console.info("[four-axis backtest] Case B", JSON.stringify(summary, null, 2));

    expect(firstElevated).not.toBeNull();
    expect(new Date(firstElevated!.t).toISOString()).toBe("2026-12-26T15:46:00.000Z");
    expect(firstElevated!.axes).toEqual(["physical", "news-surge"]);
    expect(leadHours(CASE_B_STRIKE_MS, firstElevated)).toBeCloseTo(39.18, 2);
    expect(firstImminent).toBeNull();
    expect(atStrike.stage).toBe("ELEVATED");
    expect(atStrike.axisCount).toBe(2);
  });

  it("예측시장은 시간별 이력이 없어 insufficient_history — 1·6·24시간 속도를 지어내지 않는다", () => {
    const r = computeOddsVelocity({
      question: "US strike on Cuba by December 31?",
      points: CASE_B_MARKET_DAILY,
      nowMs: CASE_B_STRIKE_MS,
    });
    expect(r.escalating).toBe(false);
    // 1시간 변화는 점 간격이 24시간이라 계산하지 않는다 — 지어내지 않는다
    expect(r.horizons.find((h) => h.hours === 1)?.escalationDeltaPp).toBeNull();
    expect(r.maxEscalationPp ?? 0).toBeLessThan(ODDS_VELOCITY_MIN_PP);
    // 시장 가격 자체는 오르지 않았다 — 기억·추측으로 축을 켜지 않는다
    const AtDay = computeOddsVelocity({
      question: "US strike on Cuba by December 31?",
      points: CASE_B_MARKET_DAILY,
      nowMs: Date.parse("2026-12-27T00:00:00Z"),
    });
    expect(AtDay.escalating).toBe(false);
  });
});

describe("백테스트 Case C — 평시 대조군(단일 축 소음)", () => {
  const records = replay(CASE_C_CHECKPOINTS, () => CASE_C_SIGNALS);
  const falseAlarms = records.filter((r) => r.stage !== "NONE");

  it("48시간 내내 경보 0건(오탐 0)", () => {
    console.info(
      "[four-axis backtest] Case C",
      JSON.stringify({ checkpoints: records.length, falseAlarms: falseAlarms.length }),
    );
    expect(falseAlarms).toHaveLength(0);
    expect(records[records.length - 1]!.stage).toBe("NONE");
  });

  it("같은 네 신호가 마지막 시점에 단일 축으로만 남고 조용하다 (silentClusterCount 4)", () => {
    const ev = evaluateFourAxisConvergence(CASE_C_SIGNALS, { now: QUIET_BASE + 40 * HOUR });
    expect(ev.clusters).toEqual([]);
    expect(ev.silentClusterCount).toBe(4);
  });

  it("조용한 대조군에 외교 철수 고위험 하나가 끼면 단일 고위험 WATCH로만 표시된다(오탐 아님, 규칙 확인)", () => {
    const ev = evaluateFourAxisConvergence(
      [
        ...CASE_C_SIGNALS,
        {
          id: "c-diplomatic-evac",
          axis: "diplomatic",
          subtype: "embassy-evacuation",
          lat: 4.0,
          lng: -73.0,
          at: new Date(QUIET_BASE + 5 * HOUR).toISOString(),
          severity: "high",
          sourceName: "FCDO",
          sourceUrl: "https://example.com/gov",
          evidenceQuote: "UK staff have been temporarily withdrawn",
        },
      ],
      { now: QUIET_BASE + 40 * HOUR },
    );
    // 남미 클러스터는 외교 단독 → 단일 고위험 WATCH, 다른 클러스터는 NONE
    expect(ev.clusters).toHaveLength(1);
    expect(ev.clusters[0]!.stage).toBe("WATCH");
    expect(ev.clusters[0]!.singleHighRisk).toBe(true);
    expect(ev.clusters[0]!.axes).toEqual(["diplomatic"]);
  });
});
