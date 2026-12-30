/**
 * 미·중·러 3대 핵잠 — 공식 확인 72시간 노출 규칙(순수 함수, React·네트워크 없음).
 *
 *  1. 입력: 기존 공개 데이터 `/api/official-docs`(국방부·해군·통합막료감부 공식 발표),
 *     `/api/news-stream`(확인 매체 보도), 그리고 수동 검증 시드.
 *  2. 거르기: ① 미·중·러 핵추진 잠수함(SSBN·SSGN·SSN)만 ② 공식 기항·해협 부상 통과 같은
 *     실제 사건 ③ 공개 좌표가 붙는 항구·해협 이름 ④ 확인 시각 ⑤ 실제 http(s) 원문 URL,
 *     이 다섯이 모두 있어야 한다. 하나라도 없으면 버린다(좌표·URL 누락 제외).
 *  3. 노출: 확인 시각부터 0~48시간은 일반 표시, 48~72시간은 점선 링과 함께 opacity가
 *     떨어지는 페이드아웃, 72시간이 넘으면 지구본에서 자동 숨김(레코드에는 남는다).
 *  4. 가짜 위치는 0건 — 추정 순찰 위치·가짜 이동 좌표를 만들지 않는다.
 */

import officialFeeds from "@/data/officialFeeds.json";
import officialListPages from "@/data/officialListPages.json";
import {
  NUCLEAR_SUB_EMPTY_TEXT_EN,
  NUCLEAR_SUB_EMPTY_TEXT_KO,
  NUCLEAR_SUB_FADE_START_HOURS,
  NUCLEAR_SUB_PLACES,
  NUCLEAR_SUB_VERIFIED_SEEDS,
  NUCLEAR_SUB_WINDOW_HOURS,
  nuclearSubPlaceById,
  type NuclearSubCountry,
  type NuclearSubEventKind,
  type NuclearSubPlace,
  type NuclearSubSeedRecord,
} from "@/data/nuclearSubs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { NewsStreamItem } from "@/lib/news/types";
import { officialSiteFromUrl } from "@/lib/officialSites";
import { isVettedOutlet } from "@/lib/news/mediaTiers";

export { NUCLEAR_SUB_FADE_START_HOURS, NUCLEAR_SUB_WINDOW_HOURS };

/** 피드에서 최근 이 기간까지의 공개 확인을 살핀다(72시간 창 + 지난 기록 보관용) */
export const NUCLEAR_SUB_FEED_LOOKBACK_HOURS = 24 * 7;

export type NuclearSubBasis = "official" | "reported" | "verified-seed";

export type NuclearSubRecord = {
  id: string;
  country: NuclearSubCountry;
  classKo: string;
  classEn: string;
  hullName?: string;
  eventKind: NuclearSubEventKind;
  placeId: string;
  placeNameKo: string;
  placeNameEn: string;
  lat: number;
  lng: number;
  confirmedAt: string;
  sourceUrl: string;
  sourceNameKo: string;
  sourceNameEn: string;
  basis: NuclearSubBasis;
  evidenceKo: string;
  evidenceEn: string;
};

export type NuclearSubExposurePhase = "full" | "fading" | "expired";

export type NuclearSubExposure = {
  phase: NuclearSubExposurePhase;
  ageHours: number;
  remainingMs: number;
  remainingLabelKo: string;
  remainingLabelEn: string;
  /** 마커 전체 opacity — 48시간부터 1 → 0.38로 줄어든다 */
  opacity: number;
  /** 48시간 이후 점선 링 */
  dashedRing: boolean;
};

export type NuclearSubWatchItem = NuclearSubRecord & { exposure: NuclearSubExposure };

export type NuclearSubWatchResult = {
  /** 만료된 기록도 포함해 보관(Hidden after 72h but kept) */
  records: NuclearSubWatchItem[];
  /** 지구본에 그릴 항목 — phase가 full 또는 fading */
  visible: NuclearSubWatchItem[];
  expiredCount: number;
};

/* ───────────────────────── URL·호스트 ───────────────────────── */

export function isHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.trim() === "") return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function hostOfUrl(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

type FeedRow = { url?: unknown };

function feedHosts(): ReadonlySet<string> {
  const out = new Set<string>();
  for (const row of [...(officialFeeds as FeedRow[]), ...(officialListPages as FeedRow[])]) {
    const host = typeof row?.url === "string" ? hostOfUrl(row.url) : "";
    if (host) out.add(host);
  }
  return out;
}

const OFFICIAL_FEED_HOSTS = feedHosts();

/** 정부·군·국제기구 공식 도메인 또는 우리가 수집 중인 공식 피드 호스트인가 */
export function isOfficialSourceUrl(raw: string): boolean {
  if (!isHttpUrl(raw)) return false;
  const host = hostOfUrl(raw);
  if (!host) return false;
  if (officialSiteFromUrl(raw) !== null) return true;
  for (const allowed of OFFICIAL_FEED_HOSTS) {
    if (host === allowed || host.endsWith(`.${allowed}`)) return true;
  }
  return false;
}

/* ───────────────────────── 72시간 노출 계산 ───────────────────────── */

function formatRemaining(ms: number, lang: "ko" | "en"): string {
  if (ms <= 0) return lang === "en" ? "Expired" : "만료";
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (lang === "en") {
    if (hours <= 0) return `${minutes}m remaining`;
    return minutes > 0 ? `${hours}h ${minutes}m remaining` : `${hours}h remaining`;
  }
  if (hours <= 0) return `${minutes}분 남음`;
  return minutes > 0 ? `${hours}시간 ${minutes}분 남음` : `${hours}시간 남음`;
}

/**
 * 확인 시각으로부터 지금까지 얼마나 지났는지와 노출 단계를 돌려준다.
 *  - 0~48h : full (opacity 1, 실선)
 *  - 48~72h: fading (opacity 1 → 0.38, 점선 링)
 *  - 72h~  : expired (숨김)
 */
export function nuclearSubExposure(confirmedAt: string | number, now: number): NuclearSubExposure | null {
  const at = typeof confirmedAt === "number" ? confirmedAt : Date.parse(confirmedAt);
  if (!Number.isFinite(at) || !Number.isFinite(now)) return null;
  const ageMs = Math.max(0, now - at);
  const ageHours = ageMs / 3_600_000;
  const windowMs = NUCLEAR_SUB_WINDOW_HOURS * 3_600_000;
  const remainingMs = Math.max(0, windowMs - ageMs);

  if (ageHours >= NUCLEAR_SUB_WINDOW_HOURS) {
    return {
      phase: "expired",
      ageHours,
      remainingMs: 0,
      remainingLabelKo: formatRemaining(0, "ko"),
      remainingLabelEn: formatRemaining(0, "en"),
      opacity: 0,
      dashedRing: true,
    };
  }

  if (ageHours >= NUCLEAR_SUB_FADE_START_HOURS) {
    const t = (ageHours - NUCLEAR_SUB_FADE_START_HOURS) / (NUCLEAR_SUB_WINDOW_HOURS - NUCLEAR_SUB_FADE_START_HOURS);
    const opacity = Number(Math.max(0.38, 1 - 0.62 * t).toFixed(2));
    return {
      phase: "fading",
      ageHours,
      remainingMs,
      remainingLabelKo: formatRemaining(remainingMs, "ko"),
      remainingLabelEn: formatRemaining(remainingMs, "en"),
      opacity,
      dashedRing: true,
    };
  }

  return {
    phase: "full",
    ageHours,
    remainingMs,
    remainingLabelKo: formatRemaining(remainingMs, "ko"),
    remainingLabelEn: formatRemaining(remainingMs, "en"),
    opacity: 1,
    dashedRing: false,
  };
}

/* ───────────────────────── 문장 판별 ───────────────────────── */

type ClassRule = {
  country: NuclearSubCountry;
  re: RegExp;
  classKo: string;
  classEn: string;
};

/** 함급 → 국가 매핑. 미·중·러 3대국만 */
export const NUCLEAR_SUB_CLASS_RULES: readonly ClassRule[] = [
  {
    country: "CN",
    re: /\btype\s*0?94(?:a)?\b|094\s*형|094형|094型|\bjin[- ]class\b/i,
    classKo: "094형(진급) SSBN",
    classEn: "Type 094 (Jin-class) SSBN",
  },
  {
    country: "CN",
    re: /\btype\s*0?93(?:a|b|g)?\b|093\s*형|093형|093型|\bshang[- ]class\b/i,
    classKo: "093형(상급) SSN",
    classEn: "Type 093 (Shang-class) SSN",
  },
  {
    country: "CN",
    re: /\btype\s*0?92\b|092\s*형|092형|092型|\bxia[- ]class\b/i,
    classKo: "092형(하급) SSBN",
    classEn: "Type 092 (Xia-class) SSBN",
  },
  {
    country: "RU",
    re: /\bbore[iy](?:[- ]class)?\b|보레이|project\s*955|955a\b/i,
    classKo: "보레이급 SSBN",
    classEn: "Borei-class SSBN",
  },
  {
    country: "RU",
    re: /\byasen(?:[- ]class)?\b|야센|project\s*885|885m\b/i,
    classKo: "야센급 SSGN/SSN",
    classEn: "Yasen-class SSGN/SSN",
  },
  {
    country: "RU",
    re: /\bakula(?:[- ]class)?\b|아쿨라|project\s*971/i,
    classKo: "아쿨라급 SSN",
    classEn: "Akula-class SSN",
  },
  {
    country: "RU",
    re: /\bdelta[- ]iv(?:[- ]class)?\b|델타\s*4|project\s*667/i,
    classKo: "델타 IV급 SSBN",
    classEn: "Delta IV-class SSBN",
  },
  {
    country: "US",
    re: /\bohio[- ]class\b|오하이오급/i,
    classKo: "오하이오급 SSBN/SSGN",
    classEn: "Ohio-class SSBN/SSGN",
  },
  {
    country: "US",
    re: /\bcolumbia[- ]class\b|컬럼비아급/i,
    classKo: "컬럼비아급 SSBN",
    classEn: "Columbia-class SSBN",
  },
  {
    country: "US",
    re: /\bvirginia[- ]class\b|버지니아급/i,
    classKo: "버지니아급 SSN",
    classEn: "Virginia-class SSN",
  },
  {
    country: "US",
    re: /\blos[- ]angeles[- ]class\b|로스앤젤레스급/i,
    classKo: "로스앤젤레스급 SSN",
    classEn: "Los Angeles-class SSN",
  },
  {
    country: "US",
    re: /\bseawolf[- ]class\b|시울프급|씨울프급/i,
    classKo: "시울프급 SSN",
    classEn: "Seawolf-class SSN",
  },
];

/** 핵추진 잠수함을 가리키는 낱말 — 일반 잠수함·AIP·재래식만 있으면 거른다 */
const NUCLEAR_SUB_TERM =
  /\b(?:SSBN|SSGN|SSN)\b|nuclear[- ]powered (?:attack |ballistic[- ]missile |guided[- ]missile )?submarine|nuclear (?:attack |ballistic[- ]missile |guided[- ]missile )?submarine|ballistic[- ]missile submarine|guided[- ]missile submarine|fleet ballistic missile submarine|핵추진\s*잠수함|핵잠수함|핵 잠수함|원자력\s*잠수함|전략\s*핵잠|전략핵잠|원잠|탄도미사일\s*잠수함|核潜艇|核潛艇|核动力潜艇|核動力潛艇|弹道导弹核潜艇|彈道飛彈核潛艦/i;

const COUNTRY_NAME_RULES: ReadonlyArray<{ country: NuclearSubCountry; re: RegExp }> = [
  {
    country: "US",
    re: /\bU\.?S\.?\b|\bUnited States\b|\bAmerican\b|\bUSFK\b|\b7th Fleet\b|미국|미 해군/i,
  },
  {
    country: "CN",
    re: /\bChina\b|\bChinese\b|\bPLA(?:N)?\b|\bPeople's Liberation Army\b|중국|중국군|중국 해군/i,
  },
  {
    country: "RU",
    re: /\bRussia\b|\bRussian\b|\bRFN\b|러시아|러시아군|러시아 해군/i,
  },
];

const PORT_VISIT_RE =
  /\bport visit\b|\bport call\b|\barriv(?:es?|ed|ing)\b|\bcalls? (?:at|in|on)\b|\bsailed? into\b|\bsteamed? into\b|\bdocked\b|\bin port\b|입항|기항|도착|정박/i;
const STRAIT_TRANSIT_RE =
  /\btransit(?:s|ed|ing)?\b|\bpass(?:es|ed|ing)? through\b|\bthrough the .{0,40}strait\b|\bsailed? through\b|\bsurfac(?:ed|es|ing)\b|(?:해협|해역)[^.]{0,12}(?:통과|부상)|(?:통과|부상)[^.]{0,12}(?:해협|해역)/i;
const SATELLITE_RE =
  /\bsatellite (?:imagery|image|images|photos?|pictures?)\b|\bsatellite[- ]imagery\b|위성\s*(?:사진|영상|이미지)/i;
const ANNOUNCEMENT_RE =
  /\bannounc(?:es?|ed|ing|ement)\b|\bpress release\b|\bdeclared\b|공식\s?(?:발표|확인)|(?:발표|확인)\s?(?:했다|했다는|됨|한\s?것으로)|보도자료/i;

/** 확인 매체 보도가 «공식 발표·공개 위성»을 근거로 삼는지 — «officials say» 같은 막연한 인용은 근거가 아니다 */
const NEWS_CONFIRM_BASIS_RE =
  /\b(?:defense ministry|defence ministry|ministry of (?:national )?defense|navy|army|air force|military|forces?|command|government|officials?|authorities)\b[^.]{0,50}\b(?:said|announced|confirmed|stated|reported|acknowledged|released)\b|\bsaid it was monitoring\b|\bsatellite (?:imagery|image|images|photos?|pictures?)\b|국방부|해군\b[^.]{0,20}(?:발표|확인|밝혔)|위성\s*(?:사진|영상|이미지)/i;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const PLACE_MATCHERS: ReadonlyArray<{ place: NuclearSubPlace; re: RegExp; length: number }> =
  NUCLEAR_SUB_PLACES.flatMap((place) =>
    place.keywords.map((kw) => {
      const ascii = /^[A-Za-z0-9 .'-]+$/.test(kw);
      const re = ascii
        ? new RegExp(`(?:^|[^a-zA-Z0-9])${escapeRegExp(kw)}(?=$|[^a-zA-Z0-9])`, "i")
        : new RegExp(escapeRegExp(kw), "i");
      return { place, re, length: kw.length };
    }),
  );

/** 문장에서 가장 긴 이름이 걸린 항구·해협을 찾는다. 없으면 null(좌표 없음 → 제외) */
export function matchNuclearSubPlace(text: string): NuclearSubPlace | null {
  let best: { place: NuclearSubPlace; length: number } | null = null;
  for (const m of PLACE_MATCHERS) {
    if (!m.re.test(text)) continue;
    if (!best || m.length > best.length) best = { place: m.place, length: m.length };
  }
  return best ? best.place : null;
}

function detectCountry(text: string): NuclearSubCountry | null {
  const byClass = NUCLEAR_SUB_CLASS_RULES.filter((r) => r.re.test(text));
  const classCountries = Array.from(new Set(byClass.map((r) => r.country)));
  if (classCountries.length === 1) return classCountries[0];
  if (classCountries.length > 1) return null;
  const byName = COUNTRY_NAME_RULES.filter((r) => r.re.test(text)).map((r) => r.country);
  const unique = Array.from(new Set(byName));
  return unique.length === 1 ? unique[0] : null;
}

function detectClass(text: string, country: NuclearSubCountry): { classKo: string; classEn: string } {
  const hit = NUCLEAR_SUB_CLASS_RULES.find((r) => r.country === country && r.re.test(text));
  if (hit) return { classKo: hit.classKo, classEn: hit.classEn };
  if (country === "US") return { classKo: "미 핵추진 잠수함(함급 미확인)", classEn: "U.S. nuclear-powered submarine (class unconfirmed)" };
  if (country === "CN") return { classKo: "중 핵추진 잠수함(함급 미확인)", classEn: "Chinese nuclear-powered submarine (class unconfirmed)" };
  return { classKo: "러 핵추진 잠수함(함급 미확인)", classEn: "Russian nuclear-powered submarine (class unconfirmed)" };
}

function detectHullName(text: string, country: NuclearSubCountry): string | undefined {
  if (country !== "US") return undefined;
  // 현번(SSBN-737)이 함께 적힌 표기를 먼저 찾고, 없으면 함명만 쓴다
  const withNumber = text.match(/\bUSS\s+[A-Z][A-Za-z0-9-]+\s*\(\s*(?:SSBN|SSGN|SSN)[\s-]*\d+\s*\)/);
  if (withNumber) return withNumber[0].replace(/\s+/g, " ").trim();
  const m = text.match(/\bUSS\s+[A-Z][A-Za-z0-9-]+/);
  return m ? m[0].replace(/\s+/g, " ").trim() : undefined;
}

/** 사건 종류 — 기항 → 해협 통과 → 위성 → 공식 발표 순으로 고른다. 사건 동사가 없으면 null */
export function detectNuclearSubEventKind(text: string): NuclearSubEventKind | null {
  if (PORT_VISIT_RE.test(text)) return "port-visit";
  if (STRAIT_TRANSIT_RE.test(text)) return "strait-transit";
  if (SATELLITE_RE.test(text)) return "satellite-report";
  if (ANNOUNCEMENT_RE.test(text)) return "official-statement";
  return null;
}

export type NuclearSubMention = {
  country: NuclearSubCountry;
  classKo: string;
  classEn: string;
  hullName?: string;
  eventKind: NuclearSubEventKind;
  place: NuclearSubPlace;
};

/**
 * 문장 하나에서 3대 핵잠 공개 확인 기록을 뽑는다.
 * 핵추진 잠수함 낱말·국가·사건 종류·장소(좌표)가 모두 있어야 통과한다.
 */
export function detectNuclearSubMention(text: string, eventKindOverride?: NuclearSubEventKind | null): NuclearSubMention | null {
  const raw = (text || "").trim();
  if (!raw || !NUCLEAR_SUB_TERM.test(raw)) return null;
  const country = detectCountry(raw);
  if (!country) return null;
  const place = matchNuclearSubPlace(raw);
  if (!place) return null;
  const eventKind = eventKindOverride ?? detectNuclearSubEventKind(raw);
  if (!eventKind) return null;
  const cls = detectClass(raw, country);
  return {
    country,
    classKo: cls.classKo,
    classEn: cls.classEn,
    hullName: detectHullName(raw, country),
    eventKind,
    place,
  };
}

/* ───────────────────────── 입력 → 레코드 ───────────────────────── */

function cleanText(v: unknown, max = 220): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function docText(doc: PolledDoc): string {
  return [
    doc.title,
    doc.titleKo,
    doc.titleEn,
    doc.summary,
    doc.summaryKo,
    doc.summaryEn,
    doc.tags,
    doc.agency,
  ]
    .filter((v): v is string => typeof v === "string" && v.trim() !== "")
    .join(" ");
}

function newsText(item: NewsStreamItem): string {
  // bodyKo(번역 본문 전문)는 보지 않는다 — 본문 한 줄의 «핵잠» 언급으로 기록이 생기던 자리
  return [item.title, item.titleKo, item.summary, item.publisher, item.source]
    .filter((v): v is string => typeof v === "string" && v.trim() !== "")
    .join(" ");
}

function withinFeedLookback(confirmedAt: string, now: number): boolean {
  const at = Date.parse(confirmedAt);
  if (!Number.isFinite(at)) return false;
  const ageHours = (now - at) / 3_600_000;
  // 시각대 차이로 조금 미래로 찍힌 발행 시각은 허용, 24시간 넘게 미래면 버린다
  return ageHours >= -24 && ageHours <= NUCLEAR_SUB_FEED_LOOKBACK_HOURS;
}

function makeRecordId(prefix: string, rawId: unknown, m: NuclearSubMention, confirmedAt: string): string {
  const base = cleanText(rawId, 80) || `${m.country}-${m.place.id}-${confirmedAt}`;
  return `${prefix}:${base}`;
}

/** `/api/official-docs` 문서 한 건 → 공개 확인 기록. 조건이 안 맞으면 null */
export function matchNuclearSubDoc(doc: PolledDoc, now: number): NuclearSubRecord | null {
  if (!doc || !isHttpUrl(doc.url) || !isOfficialSourceUrl(doc.url)) return null;
  const confirmedAt = cleanText(doc.publishedAt, 40);
  if (!confirmedAt || !withinFeedLookback(confirmedAt, now)) return null;
  const text = docText(doc);
  const m = detectNuclearSubMention(text);
  if (!m) return null;
  const evidence = cleanText(doc.summary || doc.title, 220);
  const agency = cleanText(doc.agency || doc.issuerId, 80) || doc.issuerId;
  return {
    id: makeRecordId("doc", doc.id, m, confirmedAt),
    country: m.country,
    classKo: m.classKo,
    classEn: m.classEn,
    hullName: m.hullName,
    eventKind: m.eventKind,
    placeId: m.place.id,
    placeNameKo: m.place.nameKo,
    placeNameEn: m.place.nameEn,
    lat: m.place.lat,
    lng: m.place.lng,
    confirmedAt,
    sourceUrl: doc.url.trim(),
    sourceNameKo: agency,
    sourceNameEn: agency,
    basis: "official",
    evidenceKo: evidence,
    evidenceEn: evidence,
  };
}

/** `/api/news-stream` 기사 한 건 → 공개 확인 기록. 확인 매체 + 공식 발표 근거가 있어야 한다 */
export function matchNuclearSubNews(item: NewsStreamItem, now: number): NuclearSubRecord | null {
  if (!item || !isHttpUrl(item.link)) return null;
  const confirmedAt = cleanText(item.pubDate, 40);
  if (!confirmedAt || !withinFeedLookback(confirmedAt, now)) return null;

  const hostOfficial = isOfficialSourceUrl(item.link);
  if (!hostOfficial) {
    if (typeof item.trustTier === "number" && item.trustTier > 2) return null;
    const sourceName = cleanText(item.publisher || item.source, 80);
    const vetted =
      typeof item.outletVetted === "boolean" ? item.outletVetted : isVettedOutlet(sourceName, item.link);
    if (!vetted) return null;
  }

  // 사건 동사는 제목이 말해야 한다 — «중국 핵잠: 관계자들이 말하는 대만해협» 같은 해설은 기록이 아니다
  const titleText = [item.title, item.titleKo]
    .filter((v): v is string => typeof v === "string" && v.trim() !== "")
    .join(" ");
  const titleEvent = detectNuclearSubEventKind(titleText);
  if (!titleEvent) return null;

  const text = newsText(item);
  if (!NEWS_CONFIRM_BASIS_RE.test(text)) return null;
  const m = detectNuclearSubMention(text, titleEvent);
  if (!m) return null;

  const evidence = cleanText(item.summary || item.title, 220);
  const sourceName = cleanText(item.publisher || item.source, 80) || "News";
  return {
    id: makeRecordId("news", item.id, m, confirmedAt),
    country: m.country,
    classKo: m.classKo,
    classEn: m.classEn,
    hullName: m.hullName,
    eventKind: m.eventKind,
    placeId: m.place.id,
    placeNameKo: m.place.nameKo,
    placeNameEn: m.place.nameEn,
    lat: m.place.lat,
    lng: m.place.lng,
    confirmedAt,
    sourceUrl: item.link.trim(),
    sourceNameKo: sourceName,
    sourceNameEn: sourceName,
    basis: hostOfficial ? "official" : "reported",
    evidenceKo: evidence,
    evidenceEn: evidence,
  };
}

/** 수동 검증 시드 → 레코드. 좌표·URL·시각이 없으면 버린다 */
export function seedToRecord(seed: NuclearSubSeedRecord): NuclearSubRecord | null {
  const place = nuclearSubPlaceById(seed.placeId);
  if (!place) return null;
  if (!isHttpUrl(seed.sourceUrl)) return null;
  if (!Number.isFinite(Date.parse(seed.confirmedAt))) return null;
  return {
    id: seed.id,
    country: seed.country,
    classKo: seed.classKo,
    classEn: seed.classEn,
    hullName: seed.hullName,
    eventKind: seed.eventKind,
    placeId: place.id,
    placeNameKo: place.nameKo,
    placeNameEn: place.nameEn,
    lat: place.lat,
    lng: place.lng,
    confirmedAt: seed.confirmedAt,
    sourceUrl: seed.sourceUrl,
    sourceNameKo: seed.sourceNameKo,
    sourceNameEn: seed.sourceNameEn,
    basis: "verified-seed",
    evidenceKo: seed.evidenceKo,
    evidenceEn: seed.evidenceEn,
  };
}

const BASIS_RANK: Record<NuclearSubBasis, number> = { "verified-seed": 3, official: 2, reported: 1 };

function recordKey(r: NuclearSubRecord): string {
  const day = new Date(Date.parse(r.confirmedAt)).toISOString().slice(0, 10);
  // 함명 표기 차이(SSBN-737 vs SSBN 737, 현번 생략, 대소문자)를 같은 사건으로 묶는다
  const hullBase = (r.hullName || r.classKo).replace(/\([^)]*\)/g, " ");
  const hullOrClass = hullBase.toUpperCase().replace(/[\s\-_()]/g, "");
  return [r.country, r.placeId, r.eventKind, hullOrClass, day].join("|");
}

function isBetterRecord(next: NuclearSubRecord, prev: NuclearSubRecord): boolean {
  const rankDiff = BASIS_RANK[next.basis] - BASIS_RANK[prev.basis];
  if (rankDiff !== 0) return rankDiff > 0;
  return Date.parse(next.confirmedAt) < Date.parse(prev.confirmedAt);
}

export type CollectNuclearSubInput = {
  docs?: readonly PolledDoc[];
  news?: readonly NewsStreamItem[];
  seeds?: readonly NuclearSubSeedRecord[];
  now: number;
};

/** 문서·뉴스·시드를 모아 중복을 합치고 72시간 노출 단계를 붙인다 */
export function collectNuclearSubWatch(input: CollectNuclearSubInput): NuclearSubWatchResult {
  const now = input.now;
  const byKey = new Map<string, NuclearSubRecord>();

  const push = (rec: NuclearSubRecord | null) => {
    if (!rec) return;
    if (nuclearSubExposure(rec.confirmedAt, now) === null) return;
    const key = recordKey(rec);
    const prev = byKey.get(key);
    if (!prev || isBetterRecord(rec, prev)) byKey.set(key, rec);
  };

  for (const doc of input.docs ?? []) push(matchNuclearSubDoc(doc, now));
  for (const item of input.news ?? []) push(matchNuclearSubNews(item, now));
  for (const seed of input.seeds ?? NUCLEAR_SUB_VERIFIED_SEEDS) push(seedToRecord(seed));

  const items: NuclearSubWatchItem[] = [];
  for (const rec of byKey.values()) {
    const exposure = nuclearSubExposure(rec.confirmedAt, now);
    if (!exposure) continue;
    items.push({ ...rec, exposure });
  }
  items.sort((a, b) => Date.parse(b.confirmedAt) - Date.parse(a.confirmedAt));

  const visible = items.filter((i) => i.exposure.phase !== "expired");
  return { records: items, visible, expiredCount: items.length - visible.length };
}

/** 만료를 뺀 지구본 표시 목록 */
export function visibleNuclearSubRecords(records: readonly NuclearSubRecord[], now: number): NuclearSubWatchItem[] {
  const out: NuclearSubWatchItem[] = [];
  for (const rec of records) {
    const exposure = nuclearSubExposure(rec.confirmedAt, now);
    if (exposure && exposure.phase !== "expired") out.push({ ...rec, exposure });
  }
  return out.sort((a, b) => Date.parse(b.confirmedAt) - Date.parse(a.confirmedAt));
}

/* ───────────────────────── 상태 문구 ───────────────────────── */

export type NuclearSubStatusInput = {
  loaded: boolean;
  /** 공식 문서·뉴스 두 곳 모두 응답 받았는가 */
  complete: boolean;
  visibleCount: number;
  archivedCount: number;
  lang: "ko" | "en";
};

/**
 * 빈 상태 문구.
 *  - 로딩 전: "" (아직 말하지 않는다)
 *  - 일부 소스를 못 읽음: 「없음」이라고 단정하지 않는다
 *  - 72시간 안 공개 확인 0건: "최근 72시간 공개 확인된 핵잠 기항/통과 없음"
 */
export function nuclearSubStatusText(input: NuclearSubStatusInput): string {
  const { loaded, complete, visibleCount, archivedCount, lang } = input;
  if (!loaded) return "";
  const en = lang === "en";
  if (visibleCount > 0) {
    return en
      ? `3 nuclear subs · ${visibleCount} publicly confirmed (72h window · not live positions)`
      : `3대 핵잠 공개 확인 ${visibleCount}건 · 72시간 노출 중 (실시간 위치 아님)`;
  }
  if (!complete) {
    return en
      ? "Could not read some public sources — 72h confirmation status not confirmed"
      : "일부 공개 소스를 읽지 못했습니다 · 최근 72시간 확인 여부 미확인";
  }
  const base = en ? NUCLEAR_SUB_EMPTY_TEXT_EN : NUCLEAR_SUB_EMPTY_TEXT_KO;
  if (archivedCount > 0) {
    return en ? `${base} · ${archivedCount} archived past 72h` : `${base} · 이력 ${archivedCount}건 보관`;
  }
  return base;
}
