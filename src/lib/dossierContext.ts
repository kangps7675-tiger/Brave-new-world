/**
 * 양피지 사건 파일의 심층 맥락 — 연관 사건과 연관 공식 문서.
 *
 * 사건 파일은 한 사건의 근거를 한 장에 놓는다. 그 아래에 이 사건을 더 깊이 읽는 두 갈래를 붙인다.
 *  1. 연관 사건: 대시보드가 들고 있는 다른 사건 중 같은 전선·해역·지명·당사자이거나 7일 안에 붙은 것.
 *  2. 연관 공식 문서: 같은 지명·주제·낱말이 겹치는 조약·성명·관보. 왜 붙였는지 한 줄을 함께 남긴다.
 *
 * 지키는 것
 *  - 나라 이름 하나만으로는 붙이지 않는다. 미국이 나왔다고 미국 문서를 다 붙이면 근거가 아니라 잡음이다.
 *  - 붙인 이유를 화면에 그대로 적는다. 이유를 말할 수 없는 문서는 목록에 넣지 않는다.
 *  - 시간·거리·태그는 우리가 이미 들고 있는 값만 쓴다. 없는 좌표나 날짜를 지어내지 않는다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { DocKind, OfficialDocMeta } from "@/data/officialDocs";
import { actorsOf, rareTagsOf } from "@/lib/news/eventScenarios";
import { flashMatchText } from "@/lib/news/matchText";
import { distanceKm, NEARBY_KM } from "@/lib/flashNeon";
import { ACTOR_OF_ISSUER, docsForFlash } from "@/lib/officialDocs/match";
import { polledDocsForFlash, type PolledDoc, type PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import { EVENT_FAMILY_LABELS, sharedEventFamilies } from "@/lib/officialDocs/relevance";
import { KIND_KO } from "@/lib/officialDocs/classify";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { defenseLinksForPolledDoc, type DefenseCompanyLink } from "@/lib/defenseCompanyLinks";

const DAY_MS = 86_400_000;

/* ── 이름표 ───────────────────────────────────────────────────── */

/** eventScenarios가 글에서 읽는 당사자 id → 화면에 쓰는 이름 */
export const ACTOR_LABELS: Record<string, { ko: string; en: string }> = {
  iran: { ko: "이란", en: "Iran" },
  israel: { ko: "이스라엘", en: "Israel" },
  russia: { ko: "러시아", en: "Russia" },
  ukraine: { ko: "우크라이나", en: "Ukraine" },
  china: { ko: "중국", en: "China" },
  taiwan: { ko: "대만", en: "Taiwan" },
  dprk: { ko: "북한", en: "North Korea" },
  rok: { ko: "한국", en: "South Korea" },
  us: { ko: "미국", en: "United States" },
  nato: { ko: "나토", en: "NATO" },
  houthi: { ko: "후티", en: "Houthis" },
  hezbollah: { ko: "헤즈볼라", en: "Hezbollah" },
};

/** 희귀 지명 태그 id → 화면에 쓰는 이름 */
export const PLACE_TAG_LABELS: Record<string, { ko: string; en: string }> = {
  hormuz: { ko: "호르무즈", en: "Hormuz" },
  "red-sea": { ko: "홍해", en: "Red Sea" },
  bab: { ko: "바브엘만데브", en: "Bab el-Mandeb" },
  zaporizhzhia: { ko: "자포리자", en: "Zaporizhzhia" },
  kharkiv: { ko: "하르키우", en: "Kharkiv" },
  donbas: { ko: "돈바스", en: "Donbas" },
  bakhmut: { ko: "바흐무트", en: "Bakhmut" },
  kherson: { ko: "헤르손", en: "Kherson" },
  rafah: { ko: "라파", en: "Rafah" },
  gaza: { ko: "가자", en: "Gaza" },
  "taiwan-strait": { ko: "대만해협", en: "Taiwan Strait" },
  kinmen: { ko: "진먼", en: "Kinmen" },
  dmz: { ko: "비무장지대", en: "DMZ" },
};

/** 문서 태그의 `topic:` id → 화면에 쓰는 이름 */
export const TOPIC_LABELS: Record<string, { ko: string; en: string }> = {
  semiconductor: { ko: "반도체", en: "semiconductors" },
  "ai-compute": { ko: "AI 연산", en: "AI compute" },
  "defense-industry": { ko: "방산", en: "defense" },
  "export-control": { ko: "수출통제", en: "export controls" },
  sanctions: { ko: "제재", en: "sanctions" },
  "investment-screening": { ko: "투자심사", en: "investment screening" },
  "critical-minerals": { ko: "핵심광물", en: "critical minerals" },
  "tech-supply-chain": { ko: "기술 공급망", en: "tech supply chain" },
  "biotech-quantum": { ko: "바이오·양자", en: "biotech/quantum" },
  macro: { ko: "거시", en: "macro" },
  "monetary-policy": { ko: "통화정책", en: "monetary policy" },
  rates: { ko: "금리", en: "rates" },
  inflation: { ko: "물가", en: "inflation" },
  "labor-market": { ko: "고용", en: "labor market" },
  growth: { ko: "경기", en: "growth" },
  tariff: { ko: "관세", en: "tariffs" },
  fiscal: { ko: "재정", en: "fiscal" },
  energy: { ko: "에너지", en: "energy" },
};

/** StackItem.sea → 화면에 쓰는 해역 이름 */
export const SEA_LABELS: Record<string, { ko: string; en: string }> = {
  hormuz: { ko: "호르무즈", en: "Hormuz" },
  red_sea: { ko: "홍해", en: "Red Sea" },
  gulf_of_aden: { ko: "아덴만", en: "Gulf of Aden" },
  black_sea: { ko: "흑해", en: "Black Sea" },
  baltic: { ko: "발트해", en: "Baltic" },
};

function tagLabel(id: string, en: boolean): string {
  const row = PLACE_TAG_LABELS[id];
  return row ? (en ? row.en : row.ko) : id;
}

function actorLabel(id: string, en: boolean): string {
  const row = ACTOR_LABELS[id];
  return row ? (en ? row.en : row.ko) : id;
}

function seaLabel(id: string, en: boolean): string {
  const row = SEA_LABELS[id];
  return row ? (en ? row.en : row.ko) : id;
}

/**
 * 사건 글 — 제목·본문·상세를 한 덩어리로. 태그·당사자를 읽고 문서를 맞추는 입력이다.
 * 화면이 한국어 번역을 보여 주더라도 원문(영어) 제목·본문을 함께 넣는다 — 번역문만 넣으면
 * 영어 핵심어가 사라져 엉뚱한 문서가 붙거나 같은 사안의 문서가 붙지 않는다(`lib/news/matchText`).
 */
export function dossierEventText(item: StackItem): string {
  return flashMatchText(item);
}

/* ── 연관 사건 ────────────────────────────────────────────────── */

/** 앞뒤로 이만큼 안에 있는 사건을 인접 시기로 본다 */
export const RELATED_EVENT_WINDOW_MS = 7 * DAY_MS;
/** 화면에 놓는 최대 건수 */
export const RELATED_EVENT_MAX = 4;
/** 이 점수를 못 넘으면 붙이지 않는다. 나라 이름 하나(1점)로는 붙지 않는다. */
const RELATED_EVENT_MIN_SCORE = 3;
/** 전장 id(middle-east 같은 소문자·하이픈) — 지명이 아니라 분류다. 같은 전장만으로는 붙이지 않는다 */
const THEATER_SLUG = /^[a-z-]+$/;

export type RelatedEvent = {
  item: StackItem;
  /** 클수록 이 사건과 가깝다 */
  score: number;
  /** 왜 나란히 두는지 — 화면에 그대로 쓴다 */
  reason: { ko: string; en: string };
};

function gapText(dt: number, en: boolean): string {
  const ago = dt < 0;
  const abs = Math.abs(dt);
  const hours = Math.max(1, Math.round(abs / 3_600_000));
  if (hours < 24) {
    if (en) return ago ? `${hours}h earlier` : `${hours}h later`;
    return ago ? `${hours}시간 전` : `${hours}시간 뒤`;
  }
  const days = Math.max(1, Math.round(abs / DAY_MS));
  if (en) return ago ? `${days}d earlier` : `${days}d later`;
  return ago ? `${days}일 전` : `${days}일 뒤`;
}

function kmText(km: number, en: boolean): string {
  const rounded = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return en ? `${rounded} km` : `${rounded}km`;
}

export function buildRelatedEvents(args: {
  item: StackItem;
  /** 대시보드가 들고 있는 사건 목록(최신순) */
  pool?: readonly StackItem[];
  /** 250km 안 최근 7일 — pool이 비었을 때만 쓴다 */
  nearby?: readonly StackItem[];
  en?: boolean;
  limit?: number;
}): RelatedEvent[] {
  const { item } = args;
  const en = args.en ?? false;
  const limit = Math.max(1, Math.min(args.limit ?? RELATED_EVENT_MAX, RELATED_EVENT_MAX));
  const candidates = args.pool && args.pool.length > 0 ? args.pool : (args.nearby ?? []);
  const baseText = dossierEventText(item);
  const baseTags = new Set(rareTagsOf(baseText));
  const baseActors = new Set(actorsOf(baseText));
  const out: RelatedEvent[] = [];

  for (const row of candidates) {
    if (!row || row.id === item.id) continue;
    if (!Number.isFinite(row.at) || !Number.isFinite(item.at)) continue;
    const dt = row.at - item.at;
    if (Math.abs(dt) > RELATED_EVENT_WINDOW_MS) continue;

    const text = dossierEventText(row);
    const sharedTags = rareTagsOf(text).filter((tag) => baseTags.has(tag));
    const sharedActors = actorsOf(text).filter((actor) => baseActors.has(actor));
    const samePlace = Boolean(item.place && row.place && item.place === row.place && !THEATER_SLUG.test(item.place));
    const sameTheater = Boolean(item.place && row.place && item.place === row.place && THEATER_SLUG.test(item.place));
    const sameSea = Boolean(item.sea && row.sea && item.sea === row.sea);
    const coords = [item.lat, item.lng, row.lat, row.lng];
    const km = coords.every((v) => Number.isFinite(v)) ? distanceKm(item, row) : null;
    const near = km != null && km <= NEARBY_KM;

    // 이름 있는 단서가 하나는 있어야 나란히 놓는다. 같은 전장 분류나 나라 이름만으로는 붙이지 않는다.
    const namedTie = samePlace || sameSea || sharedTags.length > 0 || near;
    if (!namedTie) continue;

    let score = 0;
    if (samePlace) score += 3;
    if (sameTheater) score += 1;
    if (sameSea) score += 3;
    score += Math.min(sharedTags.length, 2) * 2;
    score += Math.min(sharedActors.length, 2);
    if (near) score += 2;
    score += Math.abs(dt) <= DAY_MS ? 2 : 1;
    if (score < RELATED_EVENT_MIN_SCORE) continue;

    out.push({
      item: row,
      score,
      reason: reasonOf({
        samePlace,
        sameTheater,
        sea: sameSea ? item.sea : null,
        sharedTags,
        sharedActors,
        km,
        dt,
        place: item.place,
        en,
      }),
    });
  }

  out.sort((a, b) => b.score - a.score || Math.abs(a.item.at - item.at) - Math.abs(b.item.at - item.at));
  return out.slice(0, limit);
}

function reasonOf(args: {
  samePlace: boolean;
  /** 같은 전장 분류(middle-east 같은 id)인가 — 지명이 아니라 배경 */
  sameTheater: boolean;
  /** 같은 해역이면 그 해역, 아니면 null */
  sea: StackItem["sea"] | null;
  sharedTags: readonly string[];
  sharedActors: readonly string[];
  km: number | null;
  dt: number;
  place: string;
  en: boolean;
}): { ko: string; en: string } {
  const { en } = args;
  const gap = gapText(args.dt, en);
  const primary = (() => {
    if (args.sea) {
      const name = seaLabel(args.sea, en);
      return en ? `same waters, ${name}` : `같은 해역, ${name}`;
    }
    if (args.samePlace) {
      const place = args.place.length > 24 ? `${args.place.slice(0, 23)}…` : args.place;
      return en ? `same front, ${place}` : `같은 전선, ${place}`;
    }
    if (args.sharedTags.length > 0) {
      const names = args.sharedTags.slice(0, 2).map((tag) => tagLabel(tag, en)).join(", ");
      return en ? `same place name, ${names}` : `같은 지명, ${names}`;
    }
    if (args.sharedActors.length > 0) {
      const names = args.sharedActors.slice(0, 2).map((actor) => actorLabel(actor, en)).join(", ");
      return en ? `same party, ${names}` : `같은 당사자, ${names}`;
    }
    if (args.km != null) return en ? `${kmText(args.km, en)} from the scene` : `사건 자리에서 ${kmText(args.km, en)}`;
    if (args.sameTheater) return en ? "same theater" : "같은 전장";
    return en ? "same hours" : "같은 시간대";
  })();
  return { ko: `${primary} · ${gap}`, en: `${primary} · ${gap}` };
}

/* ── 연관 공식 문서 ───────────────────────────────────────────── */

/** 화면에 놓는 최대 건수 */
export const RELATED_DOC_MAX = 4;

export type RelatedDoc = {
  id: string;
  title: string;
  /** 번역이 있어 원문 제목과 다를 때만 채운다 */
  original: string | null;
  issuer: string;
  kindLabel: string;
  /** 발행일(YYYY-MM-DD) */
  date: string;
  href: string;
  pdfHref: string | null;
  /** 왜 이 사건에 붙였는지 — 화면에 그대로 쓴다 */
  why: { ko: string; en: string };
  /** 사람이 확인해 둔 문서인가(수집 전 검수 목록) */
  reviewed: boolean;
  /** 문서 태그·원문 회사명으로 이은 상장 방산사. 없으면 생략 */
  companyLinks?: DefenseCompanyLink[];
};

function kindLabel(kind: string, en: boolean): string {
  if (en) return kind.replace(/-/g, " ");
  return KIND_KO[kind as DocKind] ?? kind;
}

/**
 * 승인 목록 문서를 붙인 이유. `docsForFlash`가 통과시킨 조건 중 하나를 그대로 적는다.
 * 조건: keywords 구절 · 둘 이상 당사자의 문서 · 지명 태그(가까운 날 또는 같은 사안 유형).
 */
function approvedWhy(doc: OfficialDocMeta, text: string, en: boolean): { ko: string; en: string } | null {
  const lower = text.toLowerCase();
  const tags = new Set(rareTagsOf(text));
  const tag = doc.relatedTags.find((id) => tags.has(id));
  if (tag) {
    const nameKo = tagLabel(tag, false);
    const nameEn = tagLabel(tag, true);
    return {
      ko: `같은 지명(${nameKo})으로 잇습니다.`,
      en: `Linked by the same place name (${nameEn}).`,
    };
  }
  const phrase = doc.keywords?.find((word) => word.trim() && lower.includes(word.toLowerCase()));
  if (phrase) {
    return {
      ko: `같은 말("${phrase}")이 나와 잇습니다.`,
      en: `Linked by the words "${phrase}" in the event text.`,
    };
  }
  const sides = doc.issuerIds.map((id) => ACTOR_OF_ISSUER[id]).filter((id): id is string => Boolean(id));
  const actors = new Set(actorsOf(text));
  if (doc.issuerIds.length >= 2 && sides.length === doc.issuerIds.length && sides.every((id) => actors.has(id))) {
    const names = doc.issuerIds.map((id) => (en ? issuerNameEn(id) : issuerNameKo(id))).join(", ");
    return {
      ko: `문서를 낸 ${names}가 모두 당사자라 잇습니다.`,
      en: `Linked because every issuer (${names}) is a party to this event.`,
    };
  }
  const families = sharedEventFamilies(text, `${doc.title} ${(doc.keywords ?? []).join(" ")}`);
  if (families.length > 0) {
    const names = families
      .slice(0, 2)
      .map((id) => (en ? EVENT_FAMILY_LABELS[id].en : EVENT_FAMILY_LABELS[id].ko))
      .join(", ");
    return {
      ko: `같은 사안(${names})을 다룬 문서라 잇습니다.`,
      en: `Linked by the same kind of event (${names}).`,
    };
  }
  return null;
}

/** 수집 문서를 붙인 이유. 단서를 앞세우고, 붙인 사실은 한 문장으로 끝낸다. */
function polledWhy(match: PolledDocMatch, en: boolean): { ko: string; en: string } {
  const { reasons } = match;
  const bits: string[] = [];
  if (reasons.places.length > 0) {
    const names = reasons.places.slice(0, 2).map((id) => tagLabel(id, en)).join(", ");
    bits.push(en ? `same place name (${names})` : `같은 지명(${names})`);
  }
  if (reasons.families.length > 0) {
    const names = reasons.families
      .slice(0, 2)
      .map((id) => (en ? EVENT_FAMILY_LABELS[id].en : EVENT_FAMILY_LABELS[id].ko))
      .join(", ");
    bits.push(en ? `same kind of event (${names})` : `같은 사안(${names})`);
  }
  if (reasons.topics.length > 0) {
    const names = reasons.topics
      .slice(0, 2)
      .map((id) => (TOPIC_LABELS[id] ? (en ? TOPIC_LABELS[id].en : TOPIC_LABELS[id].ko) : id))
      .join(", ");
    bits.push(en ? `same subject (${names})` : `같은 주제(${names})`);
  }
  if (reasons.terms.length > 0) {
    bits.push(en ? `shared words (${reasons.terms.join(", ")})` : `겹치는 낱말(${reasons.terms.join(", ")})`);
  }
  if (reasons.actor) bits.push(en ? "the issuer is a party" : "문서를 낸 나라가 당사자");
  if (reasons.rival) bits.push(en ? "the other party's document" : "상대 당사국의 문서");
  const list = bits.join(en ? ", " : ", ");
  return {
    ko: `${list}로 잇습니다.`,
    en: `Linked by ${list}.`,
  };
}

export function buildRelatedDocs(args: {
  item: StackItem;
  /** 사건 시각 — 발행일 창을 재는 기준. 없으면 item.at */
  at?: number | null;
  en?: boolean;
  /** 워커가 모은 문서(/api/official-docs) */
  polled?: readonly PolledDoc[];
  /** 사람이 승인한 문서(OFFICIAL_DOCS) */
  approved?: readonly OfficialDocMeta[];
  limit?: number;
}): RelatedDoc[] {
  const en = args.en ?? false;
  const text = dossierEventText(args.item);
  if (!text.trim()) return [];
  const at = Number.isFinite(args.at) ? (args.at as number) : args.item.at;
  const limit = Math.max(1, Math.min(args.limit ?? RELATED_DOC_MAX, RELATED_DOC_MAX));
  const out: RelatedDoc[] = [];
  const seen = new Set<string>();

  const push = (doc: RelatedDoc) => {
    const key = doc.href || doc.id;
    if (!key || seen.has(key) || out.length >= limit) return;
    seen.add(key);
    out.push(doc);
  };

  for (const doc of docsForFlash(text, args.approved ?? [], Number.isFinite(at) ? at : null)) {
    const why = approvedWhy(doc, text, en);
    if (!why) continue;
    push({
      id: doc.id,
      title: doc.title,
      original: null,
      issuer: doc.issuerIds.map((id) => (en ? issuerNameEn(id) : issuerNameKo(id))).join(", "),
      kindLabel: kindLabel(doc.kind, en),
      date: doc.publishedAt,
      href: doc.sourceUrl,
      pdfHref: null,
      why,
      reviewed: true,
    });
  }

  const polled = args.polled ?? [];
  if (polled.length > 0 && Number.isFinite(at)) {
    for (const match of polledDocsForFlash(text, at, polled)) {
      const doc = match.doc;
      const shown = localizedDoc(doc, en);
      const companyLinks = defenseLinksForPolledDoc(doc);
      push({
        id: doc.id,
        title: shown.title,
        original: shown.original,
        issuer: en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId),
        kindLabel: kindLabel(doc.kind, en),
        date: doc.publishedAt ?? "",
        href: doc.fileAvailable ? `/api/official-docs/file/${doc.id}` : doc.url,
        pdfHref: doc.pdfUrl && doc.pdfUrl !== doc.url ? doc.pdfUrl : null,
        why: polledWhy(match, en),
        reviewed: false,
        ...(companyLinks.length > 0 ? { companyLinks } : {}),
      });
    }
  }

  return out;
}
