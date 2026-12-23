/**
 * 공식 문서 피드(D1 `official_doc_feed`)에서 외국 항모·키로프급 기함 위치 변동을
 * **결정론적으로만** 뽑는 스캐너 (LLM 0원 · 외부 호출 0).
 *
 * 규칙 — 하나라도 어긋나면 후보를 만들지 않고 스킵 사유만 남긴다.
 *  1. 문서 하나에서 함정은 정확히 한 척만 걸려야 한다(여러 척이 걸리면 ambiguous_ship).
 *  2. 같은 문맥 창(함명 언급 앞뒤 약 200~240자) 안에 좌표 사전의 항구·기지가 정확히 하나 있어야 한다.
 *  3. 같은 창에 상태 변화(입항·출항·정비 등) 낱말이 정확히 한 갈래만 있어야 한다.
 *  4. 계획·예정·전망·부정 표현(planned, expected to, 예정 …)이 있는 창은 쓰지 않는다.
 *  5. 출처 URL은 https이고 `classifyNavalSource(url, 국가)` 등급이 unverified가 아니어야 한다.
 *  6. 기준일은 문서의 공개일(publishedAt)이며, 실제 병합 전에 `validateNavalPositionOverride`를
 *     다시 거쳐 3요소(HTTPS URL · asOf · 좌표)를 재확인한다.
 *
 * 애매하면 언제나 스킵한다 — 오매칭 0건이 목표다.
 */
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import { classifyNavalSource } from "@/data/navalSourceTiers";
import type { UsCarrierStatus } from "@/data/usCarriers";
import { navalAsOfDateKey, type NavalPositionOverrideDraft } from "./validation";

export type NavalOfficialDocRow = {
  id: string;
  url: string;
  title?: string | null;
  summary?: string | null;
  titleEn?: string | null;
  summaryEn?: string | null;
  publishedAt?: string | null;
};

export type NavalDocSkipReason =
  | "invalid_document"
  | "invalid_source"
  | "missing_context"
  | "no_ship_match"
  | "ambiguous_ship"
  | "no_place_match"
  | "ambiguous_place"
  | "no_status_verb"
  | "conflicting_status"
  | "uncertain_wording"
  | "ambiguous_context";

export type NavalDocScanCandidate = {
  docId: string;
  shipId: string;
  placeId: string;
  draft: NavalPositionOverrideDraft;
};

export type NavalDocScanSkipped = { docId: string; reason: NavalDocSkipReason };

export type NavalDocScanResult = {
  candidates: NavalDocScanCandidate[];
  skipped: NavalDocScanSkipped[];
};

/* ───────────────────────── 함정 이름 매처 ───────────────────────── */

type ShipMatcher = {
  shipId: string;
  patterns: readonly RegExp[];
  /** 함명만으로 다른 뜻이 흔한 함정은 함께 있어야 할 맥락 낱말 */
  requireContext?: RegExp;
};

const SHIP_MATCHERS: readonly ShipMatcher[] = [
  {
    shipId: "cn-cv-16",
    patterns: [
      /\bPLANS?\s+Liaoning\b/i,
      /\bCV[-\s]?16\b/i,
      /辽宁(?:舰|号|號)|遼寧(?:舰|号|號)/u,
      /\bLiaoning\s+(?:aircraft\s+)?carrier\b/i,
    ],
  },
  {
    shipId: "cn-cv-17",
    patterns: [
      /\bPLANS?\s+Shandong\b/i,
      /\bCV[-\s]?17\b/i,
      /山东(?:舰|号|號)|山東(?:舰|号|號)/u,
      /\bShandong\s+(?:aircraft\s+)?carrier\b/i,
    ],
  },
  {
    shipId: "cn-cv-18",
    patterns: [
      /\bPLANS?\s+Fujian\b/i,
      /\bCV[-\s]?18\b/i,
      /福建(?:舰|号|號)/u,
      /\bFujian\s+(?:aircraft\s+)?carrier\b/i,
    ],
  },
  {
    shipId: "ru-080",
    patterns: [/\bAdmiral\s+Nakhimov\b/i, /Адмирал\s+Нахимов/u],
  },
  {
    shipId: "ru-099",
    patterns: [/\bPyotr\s+Velik(?:iy|y)\b/i, /П[её]тр\s+Великий/u],
  },
  {
    shipId: "gb-r08",
    patterns: [/\bHMS\s+Queen\s+Elizabeth\b/i],
  },
  {
    shipId: "gb-r09",
    patterns: [/\bHMS\s+Prince\s+of\s+Wales\b/i],
  },
  {
    shipId: "fr-r91",
    patterns: [/\bCharles\s+de\s+Gaulle\b/i, /\bR91\b/],
    // 사람·공항 이름과 구분하려면 항모 맥락 낱말이 함께 있어야 한다
    requireContext:
      /\b(?:aircraft\s+)?carrier\b|\bcarrier\s+strike\s+group\b|\bporte-avions\b|\bR91\b|\bnuclear[- ]powered\b/i,
  },
  {
    shipId: "in-r11",
    patterns: [/\bINS\s+Vikrant\b/i],
  },
  {
    shipId: "in-r33",
    patterns: [/\bINS\s+Vikramaditya\b/i],
  },
  {
    shipId: "jp-ddh-183",
    patterns: [/\bJS\s+Izumo\b/i, /\bDDH[-\s]?183\b/i],
  },
  {
    shipId: "jp-ddh-184",
    patterns: [/\bJS\s+Kaga\b/i, /\bDDH[-\s]?184\b/i],
  },
];

/* ───────────────────────── 좌표 사전 ───────────────────────── */

export type NavalPlaceEntry = {
  id: string;
  country: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  patterns: readonly RegExp[];
};

/** 공개 좌표가 확실한 항구·기지만 둔다. 해역 이름(애매한 중심점)은 넣지 않는다. */
export const NAVAL_PLACE_DICTIONARY: readonly NavalPlaceEntry[] = [
  {
    id: "qingdao-yuchi",
    country: "CN",
    nameKo: "칭다오 위츠 해군기지",
    nameEn: "Yuchi Naval Base, Qingdao",
    lat: 35.7236,
    lng: 119.9967,
    patterns: [/\bQingdao\b/i, /\bYuchi\b/i, /칭다오/, /위츠/, /青岛|青島/u],
  },
  {
    id: "sanya-yulin",
    country: "CN",
    nameKo: "싼야 위린 해군기지",
    nameEn: "Yulin Naval Base, Sanya",
    lat: 18.228,
    lng: 109.545,
    patterns: [/\bSanya\b/i, /\bYulin\b/i, /싼야/, /위린/, /三亚|三亞|榆林/u],
  },
  {
    id: "severomorsk",
    country: "RU",
    nameKo: "세베로모르스크",
    nameEn: "Severomorsk",
    lat: 69.066,
    lng: 33.407,
    patterns: [/\bSeveromorsk\b/i, /세베로모르스크/, /Североморск/u],
  },
  {
    id: "severodvinsk",
    country: "RU",
    nameKo: "세베로드빈스크",
    nameEn: "Severodvinsk",
    lat: 64.563,
    lng: 39.835,
    patterns: [/\bSeverodvinsk\b/i, /세베로드빈스크/, /Северодвинск/u],
  },
  {
    id: "portsmouth",
    country: "GB",
    nameKo: "포츠머스 해군기지",
    nameEn: "Portsmouth Naval Base",
    lat: 50.8,
    lng: -1.103,
    patterns: [/\bPortsmouth\b/i, /포츠머스/],
  },
  {
    id: "toulon",
    country: "FR",
    nameKo: "톨롱 해군기지",
    nameEn: "Toulon naval base",
    lat: 43.108,
    lng: 5.93,
    patterns: [/\bToulon\b/i, /톨롱/],
  },
  {
    id: "karwar",
    country: "IN",
    nameKo: "카르와르 INS 카담바",
    nameEn: "INS Kadamba, Karwar",
    lat: 14.77,
    lng: 74.122,
    patterns: [/\bKarwar\b/i, /\bKadamba\b/i, /카르와르/],
  },
  {
    id: "visakhapatnam",
    country: "IN",
    nameKo: "비샤카파트남",
    nameEn: "Visakhapatnam",
    lat: 17.6868,
    lng: 83.2185,
    patterns: [/\bVisakhapatnam\b/i, /\bVizag\b/i, /비샤카파트남/],
  },
  {
    id: "yokosuka",
    country: "JP",
    nameKo: "요코스카 기지",
    nameEn: "Yokosuka base",
    lat: 35.295,
    lng: 139.665,
    patterns: [/\bYokosuka\b/i, /요코스카/, /横須賀|横须贺/u],
  },
  {
    id: "kure",
    country: "JP",
    nameKo: "구레 기지",
    nameEn: "Kure base",
    lat: 34.238,
    lng: 132.555,
    patterns: [/\bKure\b/i, /구레/, /呉基地|呉港|呉工廠|呉市/u],
  },
];

/* ───────────────────────── 상태 변화 낱말 ───────────────────────── */

const STATUS_PATTERNS: Record<UsCarrierStatus, readonly RegExp[]> = {
  maintenance: [
    /\bdry[-\s]?dock(?:ed|ing)?\b/i,
    /\b(?:refit|overhaul|maintenance|in\s+dock)\b/i,
    /\b(?:repair(?:s|ed)?|repair\s+period)\b/i,
    /개수|정비|수리|改修|修理|整備|维修|維修/u,
  ],
  deployed: [
    /\b(?:depart(?:s|ed|ing)?|leav(?:es|ing)|left\s+(?:port|base|harbou?r)|underway|deploy(?:s|ed|ing)?|deployment|sortie|sail(?:s|ed|ing)?\s+(?:from|out)|at\s+sea|transit(?:s|ed|ing)?)\b/i,
    /\b(?:began|begun|commenced|starts?)\b[^.]{0,40}\b(?:deployment|patrol)\b/i,
    /출항|전개|배치|원정|离港|出港|远海训练|遠洋訓練/u,
  ],
  home: [
    /\b(?:arriv(?:es|ed|ing)\s+(?:in|at)|return(?:s|ed|ing)?\s+(?:to|home)|in\s+port|enter(?:s|ed|ing)?\s+port|berth(?:s|ed|ing)?|anchor(?:s|ed|ing)?\s+at)\b/i,
    /\b(?:returned|arrived)\b[^.]{0,40}\b(?:port|base|harbou?r)\b/i,
    /입항|귀항|归港|返港|帰港|入港/u,
  ],
};

/** 계획·예정·전망·부정 표현 — 있는 문맥 창은 후보로 쓰지 않는다 */
const UNCERTAIN_WORDING_RE =
  /\b(?:will\s+(?:be|deploy|depart|leave|return|arrive|enter|begin|start|conduct)|is\s+set\s+to|plans?\s+to|planned|scheduled\s+(?:to|for)|expected\s+to|slated\s+to|next\s+year|home[\s-]?ported|home\s+port|based\s+(?:in|at)|stationed\s+(?:in|at)|not\s+(?:in\s+port|arrived|returned|deployed|departed|entered)|did\s+not\s+(?:arrive|return|deploy|depart|enter)|has\s+not\s+(?:arrived|returned|deployed|departed|entered))\b|예정|予定|计划|計畫|预计|預計/u;

const STATUS_LABELS: Record<UsCarrierStatus, { ko: string; en: string }> = {
  deployed: { ko: "작전·배치(공개 확인)", en: "Deployed (public confirmation)" },
  home: { ko: "항구·입항(공개 확인)", en: "In port (public confirmation)" },
  maintenance: { ko: "정비·도크(공개 확인)", en: "Maintenance / dock (public confirmation)" },
};

const STATUS_ORDER: readonly UsCarrierStatus[] = ["maintenance", "deployed", "home"];

const WINDOW_BEFORE = 200;
const WINDOW_AFTER = 240;

/* ───────────────────────── 스캐너 ───────────────────────── */

function onlyStrings(values: ReadonlyArray<unknown>): string[] {
  return values.filter((v): v is string => typeof v === "string" && v.trim() !== "");
}

function collectMatchIndexes(text: string, patterns: readonly RegExp[]): number[] {
  const out: number[] = [];
  for (const re of patterns) {
    const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
    const global = new RegExp(re.source, flags);
    let m: RegExpExecArray | null;
    while ((m = global.exec(text)) !== null) {
      out.push(m.index);
      if (m[0].length === 0) global.lastIndex += 1;
    }
  }
  return out;
}

export type NavalDocMatchResult =
  | { ok: true; candidate: NavalDocScanCandidate }
  | { ok: false; reason: NavalDocSkipReason };

/**
 * 공식 문서 한 건에서 오버라이드 후보 하나를 뽑는다.
 * 조건 하나라도 어긋나면 `{ ok:false, reason }`만 돌려준다.
 */
export function matchOfficialDocForNavalOverride(
  doc: NavalOfficialDocRow,
  now: number = Date.now(),
): NavalDocMatchResult {
  const id = typeof doc?.id === "string" ? doc.id.trim() : "";
  const url = typeof doc?.url === "string" ? doc.url.trim() : "";
  const asOf = typeof doc?.publishedAt === "string" ? doc.publishedAt.trim() : "";
  if (!id || !url || !/^https:\/\//i.test(url) || !navalAsOfDateKey(asOf)) {
    return { ok: false, reason: "invalid_document" };
  }

  const title = typeof doc.title === "string" ? doc.title.trim() : "";
  const text = onlyStrings([doc.title, doc.titleEn, doc.summary, doc.summaryEn])
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return { ok: false, reason: "invalid_document" };

  const shipHits = new Map<string, number[]>();
  for (const matcher of SHIP_MATCHERS) {
    const indexes = collectMatchIndexes(text, matcher.patterns);
    if (indexes.length > 0) shipHits.set(matcher.shipId, indexes);
  }
  if (shipHits.size === 0) return { ok: false, reason: "no_ship_match" };
  if (shipHits.size > 1) return { ok: false, reason: "ambiguous_ship" };

  const [shipId, mentionIndexes] = [...shipHits.entries()][0]!;
  const seed = FOREIGN_CARRIERS_SEED.find((carrier) => carrier.id === shipId);
  if (!seed) return { ok: false, reason: "no_ship_match" };
  const country = seed.foreign.country;
  const matcher = SHIP_MATCHERS.find((m) => m.shipId === shipId)!;
  if (matcher.requireContext && !matcher.requireContext.test(text)) {
    return { ok: false, reason: "missing_context" };
  }

  const sourceTier = classifyNavalSource(url, country).tier;
  if (sourceTier === "unverified") return { ok: false, reason: "invalid_source" };

  // 미래 공개일은 쓰지 않는다 (검증기와 별개로 빠르게 거른다)
  const publishedMs = Date.parse(asOf);
  if (Number.isFinite(publishedMs) && publishedMs > now + 86_400_000) {
    return { ok: false, reason: "invalid_document" };
  }

  const countryPlaces = NAVAL_PLACE_DICTIONARY.filter((place) => place.country === country);
  const outcomes = new Map<string, { place: NavalPlaceEntry; status: UsCarrierStatus }>();
  let sawUncertain = false;
  let sawPlace = false;
  let sawAmbiguousPlace = false;
  let sawVerb = false;
  let sawConflict = false;

  for (const index of mentionIndexes) {
    const start = Math.max(0, index - WINDOW_BEFORE);
    const end = Math.min(text.length, index + WINDOW_AFTER);
    const windowText = text.slice(start, end);

    if (UNCERTAIN_WORDING_RE.test(windowText)) {
      sawUncertain = true;
      continue;
    }

    const placeHits = countryPlaces.filter((place) =>
      place.patterns.some((re) => re.test(windowText)),
    );
    if (placeHits.length === 0) continue;
    sawPlace = true;
    if (placeHits.length > 1) {
      sawAmbiguousPlace = true;
      continue;
    }

    const statuses = STATUS_ORDER.filter((status) =>
      STATUS_PATTERNS[status].some((re) => re.test(windowText)),
    );
    if (statuses.length === 0) continue;
    sawVerb = true;
    if (statuses.length > 1) {
      sawConflict = true;
      continue;
    }

    const place = placeHits[0]!;
    const status = statuses[0]!;
    outcomes.set(`${place.id}:${status}`, { place, status });
  }

  if (outcomes.size > 1) return { ok: false, reason: "ambiguous_context" };
  if (outcomes.size === 0) {
    if (sawUncertain) return { ok: false, reason: "uncertain_wording" };
    if (sawAmbiguousPlace) return { ok: false, reason: "ambiguous_place" };
    if (sawConflict) return { ok: false, reason: "conflicting_status" };
    if (sawPlace && !sawVerb) return { ok: false, reason: "no_status_verb" };
    if (!sawPlace) return { ok: false, reason: "no_place_match" };
    return { ok: false, reason: "no_status_verb" };
  }

  const { place, status } = [...outcomes.values()][0]!;
  const labels = STATUS_LABELS[status];
  const draft: NavalPositionOverrideDraft = {
    shipId,
    status,
    lat: place.lat,
    lng: place.lng,
    locationKo: place.nameKo,
    locationEn: place.nameEn,
    statusLabelKo: labels.ko,
    statusLabelEn: labels.en,
    noteKo: `자동 확인 · ${title || place.nameKo}`.slice(0, 1000),
    asOf,
    evidenceUrl: url,
    sourceTier,
    updatedBy: "official-doc-scan",
  };
  return { ok: true, candidate: { docId: id, shipId, placeId: place.id, draft } };
}

/** 문서 목록 전체를 훑어 후보와 스킵 사유를 나눈다. */
export function scanOfficialDocsForNavalOverrides(
  docs: readonly NavalOfficialDocRow[],
  now: number = Date.now(),
): NavalDocScanResult {
  const candidates: NavalDocScanCandidate[] = [];
  const skipped: NavalDocScanSkipped[] = [];
  for (const doc of docs) {
    const result = matchOfficialDocForNavalOverride(doc, now);
    if (result.ok) candidates.push(result.candidate);
    else skipped.push({ docId: typeof doc?.id === "string" ? doc.id : "", reason: result.reason });
  }
  return { candidates, skipped };
}
