import { evidenceForRefs } from "./koreaCard";
import { rareTagsOf } from "@/lib/news/eventScenarios";
import {
  BRIEF_SECTIONS,
  IMPLICATIONS,
  implicationRefs,
  type BriefDoc,
  type BriefNews,
  type BriefSectionId,
  type KoreaBrief,
} from "./koreaBrief";
import { classifyPrimarySource, type PrimarySourceInput } from "./primarySources";

/**
 * 메일용 브리핑 정리 — 화면은 그대로 두고 **메일만** 두 가지 규칙을 더한다.
 *
 *  1) 소식은 최신 24시간만. 매일 아침 메일은 「어제 아침 이후 새로 일어난 일」이다. 72시간 창(화면)을 그대로 실으면
 *     같은 기사가 사흘 내내 다시 실린다. 기사는 `at`(발행 시각)이 24시간 안일 때만 남기고, 남는 소식이 없으면
 *     메일 자체를 만들지 않는다(옛 기사로 채우지 않는다).
 *  2) 관보·근거법령은 **오늘 사건에 맞을 때만** 싣고, 날짜로는 자르지 않는다. 제재 법령·조약·관보는 어제 나온 것이
 *     아니라 몇 달·몇 해 전에 서 있는 규범인 경우가 많다 — 오늘의 사건을 읽는 배경이면 오래된 문서도 싣는다.
 *     다만 오늘 새 소식과 상관없는 관보를 습관처럼 붙이지 않는다: 오늘 살아 있는 분야(새 소식·새 문서가 있는 분야)에
 *     주제로 맞은 문서이거나, 오늘 기사와 같은 낱말(사건·나라·기관)을 가진 문서만 남긴다.
 *     **몇 해 전 조약·법령도 같은 문턱을 지난다** — 갈래가 법령·관보이고(관보 호스트·조약·시행령…), 오늘 살아 있는
 *     분야의 주제에 맞거나 오늘 기사와 낱말이 겹쳐야 한다(아무 옛 문서를 붙이지 않는다). 다만 최근 문서가 많은 날
 *     10년 전 조약이 영이 밀려나지 않도록 분야마다 과거 자리를 하나씩 떼어 두고, 그 자리는 오늘 사건과 가장 강하게
 *     맞물린 문서(드문 지명 > 고유한 낱말 > 나라·주제)가 차지한다. 표시는 「과거 근거 · N년 전」이다.
 *
 * 분야가 비면 시사점도 뺀다(화면과 같은 규칙) — 새 소식 없이 「한국에는 이렇다」만 남기지 않는다.
 */

export const EMAIL_FRESH_MS = 24 * 3_600_000;

/** 1년보다 오래된 조약·법령은 「과거 근거 · N년 전」 배경 — 오늘 사건과 아주 강하게 맞을 때만 싣는다 */
export const PAST_DOC_MS = 365 * 86_400_000;

/** 한 분야·외교 칸에 싣는 공식 문서 수와, 그중 과거 문서에 내주는 자리(최근 문서에 밀리지 않게) */
export const MAIL_DOC_SLOTS = { section: 4, sectionPast: 1, diplomacy: 10, diplomacyPast: 2 } as const;

/** 앞으로 조금 미래로 찍힌 발행 시각(시계 오차)은 오늘 것으로 본다 */
const FUTURE_SLACK_MS = 3_600_000;

const LEGAL_BASIS_HOSTS = [
  "federalregister.gov",
  "govinfo.gov",
  "eur-lex.europa.eu",
  "gwanbo.go.kr",
  "legislation.gov.uk",
  "gesetze-im-internet.de",
  "legifrance.gouv.fr",
  "law.go.kr",
  "officialgazette.gov",
];

const LEGAL_BASIS_TEXT = /근거\s*법령|시행령|시행규칙|관보|statutory|statute|federal register|eur-lex|official journal/i;

/** 낱말 겹침을 볼 때 의미 없는 말은 빼고 센다 */
const RELEVANCE_STOP = new Set([
  "the", "and", "for", "with", "from", "that", "this", "其", "report", "notice", "statement", "press", "release",
  "united", "states", "government", "federal", "department", "official", "journal", "rule", "rules", "order",
  "대한민국", "정부", "발표", "자료", "보고서", "관보", "법령", "성명", "회담", "공동",
]);

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * 관보·근거법령 문서인가 — 메일에서는 「오늘 사건에 맞을 때만」 싣는다(날짜 제한 없음).
 * 갈래가 `gazette`(관보)이거나 `treaty`(조약·협정)면 그 자체로 서 있는 규범이다 — 몇 해 전에 맺은 조약도 오늘 사건의 배경이 된다.
 */
export function isLegalBasisDoc(doc: {
  link: string;
  kind?: string;
  title?: string;
  issuer?: string;
}): boolean {
  const kind = (doc.kind ?? "").trim().toLowerCase();
  if (kind === "gazette" || kind === "treaty") return true;
  const host = hostOf(doc.link);
  if (host && LEGAL_BASIS_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  return LEGAL_BASIS_TEXT.test(`${doc.title ?? ""} ${doc.issuer ?? ""}`);
}

const isRecent = (at: number, now: number): boolean =>
  Number.isFinite(at) && at >= now - EMAIL_FRESH_MS && at <= now + FUTURE_SLACK_MS;

/** 기사 하나를 메일에 실을 수 있는가 (24시간 안에 난 것) */
export function isFreshNews(n: Pick<BriefNews, "at">, now: number): boolean {
  return isRecent(n.at, now);
}

/** 오늘 소식으로 칠 수 있는 문서인가 (24시간 안에 나온, 관보·법령이 아닌 문서) */
export function isFreshDoc(d: Pick<BriefDoc, "at" | "link" | "kind" | "title" | "issuer">, now: number): boolean {
  return isRecent(d.at, now) && !isLegalBasisDoc(d);
}

function tokensOf(text: string): string[] {
  return (text.toLowerCase().match(/[가-힣]{2,}|[a-z]{4,}/g) ?? []).filter((t) => !RELEVANCE_STOP.has(t));
}

function docText(d: Pick<BriefDoc, "title" | "issuer" | "summaryExcerpt">): string {
  return `${d.title} ${d.summaryExcerpt ?? ""} ${d.issuer}`;
}

/** 오늘 살아 있는 분야들의 주제(나라·분쟁·지역)에 맞는가 — `buildKoreaBrief`가 쓰는 것과 같은 규칙 */
export function matchesLiveTopic(text: string, liveIds: readonly BriefSectionId[]): boolean {
  return BRIEF_SECTIONS.some((def) => liveIds.includes(def.id) && def.docTopic.test(text));
}

/** 오늘 기사와 같은 낱말(사건·나라·기관)을 가졌는가 */
export function sharesWordWith(text: string, freshText: string): boolean {
  if (!freshText) return false;
  const hay = freshText.toLowerCase();
  return tokensOf(text).some((t) => hay.includes(t));
}

/** 오늘 기사와 같은 드문 지명(지역·분쟁 이름)을 가졌는가 — 나라 이름보다 훨씬 좁은 단서 */
export function sharesPlaceWith(text: string, freshText: string): boolean {
  if (!freshText) return false;
  const fresh = new Set(rareTagsOf(freshText));
  if (fresh.size === 0) return false;
  return rareTagsOf(text).some((t) => fresh.has(t));
}

/** 1년보다 오래된 문서인가 — 메일에서는 「N년 전」 배경으로 부른다 */
export function isPastDoc(d: Pick<BriefDoc, "at">, now: number): boolean {
  return Number.isFinite(d.at) && now - d.at > PAST_DOC_MS;
}

/**
 * 과거 문서가 오늘 사건과 얼마나 강하게 맞물리는가 — 과거 자리를 누가 차지할지 정하는 순서다.
 * 드문 지명이 겹치면 가장 세고(가자·호르무즈처럼 좁은 단서), 고유한 낱말이 겹치면 그다음, 나라·주제만 맞으면 가장 약하다.
 * 세다고 해서 대상을 넓히지는 않는다 — 문턱은 기존 판정(법령 문서 + 오늘 살아 있는 분야의 주제·낱말) 그대로다.
 */
export function pastTieScore(
  d: Pick<BriefDoc, "title" | "issuer" | "at" | "summaryExcerpt"> & { tie?: number },
  freshText: string,
): number {
  let score = 0;
  // 오늘 전선 기사와 드문 지명이 겹친 문서는 koreaBrief가 미리 표시해 둔다
  if ((d.tie ?? 0) > 0 || sharesPlaceWith(docText(d), freshText)) score += 2;
  if (sharesWordWith(docText(d), freshText)) score += 1;
  return score;
}

/**
 * 최근 것 먼저, 그 뒤에 오늘 사건과 강하게 맞는 과거 문서를 남긴다.
 * 과거 자리를 따로 떼어 두지 않으면, 최근 문서가 많은 날 10년 전 조약은 영이 자리를 얻지 못한다.
 * 그 자리는 오늘 사건과 가장 강하게 맞물린 문서가 차지한다(같은 세기면 최근 것).
 */
function splitDocsByAge<T extends Pick<BriefDoc, "at" | "title" | "issuer" | "summaryExcerpt"> & { tie?: number }>(
  matched: readonly T[],
  now: number,
  freshText: string,
  max: number,
  pastSlots: number,
): T[] {
  const past = matched
    .filter((d) => isPastDoc(d, now))
    .sort((a, b) => pastTieScore(b, freshText) - pastTieScore(a, freshText) || b.at - a.at)
    .slice(0, pastSlots);
  const recent = matched
    .filter((d) => !past.includes(d))
    .sort((a, b) => b.at - a.at)
    .slice(0, max - past.length);
  return [...recent, ...past];
}

export type EmailRelevance = {
  /** 오늘 새 소식·새 문서가 있는 분야 */
  liveSections: BriefSectionId[];
  /** 오늘 기사 제목·요약을 이어 붙인 글(낱말 겹침 판정용, 소문자) */
  freshText: string;
};

/** 줄인 브리핑에서 「오늘 살아 있는 분야」와 「오늘 기사 글자」를 뽑는다 — 1차 자료의 관련성 판정에 쓴다 */
export function emailRelevance(brief: KoreaBrief): EmailRelevance {
  const freshText = brief.sections
    .flatMap((s) => s.news.map((n) => `${n.title} ${n.summary ?? ""}`))
    .join(" ")
    .toLowerCase();
  return {
    liveSections: brief.sections.filter((s) => s.active).map((s) => s.id),
    freshText,
  };
}

/** 화면용 브리핑을 메일용으로 줄인다. 남는 소식이 없으면 분야가 전부 비고, 부르는 쪽이 메일을 만들지 않는다. */
export function briefForEmail(brief: KoreaBrief, now: number = brief.generatedAt): KoreaBrief {
  let dropped = brief.droppedStale;

  const prepared = brief.sections.map((s) => {
    const news = s.news.filter((n) => {
      const keep = isFreshNews(n, now);
      if (!keep) dropped += 1;
      return keep;
    });
    const freshDocs = s.docs.filter((d) => {
      if (isLegalBasisDoc(d)) return false;
      const keep = isRecent(d.at, now);
      if (!keep) dropped += 1;
      return keep;
    });
    return { section: s, news, freshDocs, legalDocs: s.docs.filter((d) => isLegalBasisDoc(d)) };
  });

  const liveIds = prepared
    .filter((p) => p.news.length > 0 || p.freshDocs.length > 0)
    .map((p) => p.section.id);
  const freshText = prepared.flatMap((p) => p.news.map((n) => `${n.title} ${n.summary ?? ""}`)).join(" ");

  const sections = prepared.map(({ section, news, freshDocs, legalDocs }) => {
    // 관보·근거법령: 오늘이 살아 있는 분야에서 주제로 맞았거나, 오늘 기사와 낱말이 겹칠 때만(날짜 제한 없음)
    const matched = legalDocs.filter(
      (d) => (liveIds.includes(section.id) && matchesLiveTopic(docText(d), [section.id])) || sharesWordWith(docText(d), freshText),
    );
    // 최근 문서 먼저, 오늘 사건과 강하게 맞는 몇 해 전 조약·법령에는 자리를 하나 남긴다
    const legal = splitDocsByAge(matched, now, freshText, MAIL_DOC_SLOTS.section, MAIL_DOC_SLOTS.sectionPast);
    const docs = [...freshDocs, ...legal].sort((a, b) => b.at - a.at);
    const active = news.length > 0 || docs.length > 0;
    const implication = active ? IMPLICATIONS[section.id] : null;
    return {
      ...section,
      news,
      docs,
      active,
      implication,
      evidence: implication ? evidenceForRefs(implicationRefs(implication), now) : null,
    };
  });

  const diplomacyFresh = brief.diplomacy.docs.filter((d) => {
    if (isLegalBasisDoc(d)) return false;
    const keep = isRecent(d.at, now);
    if (!keep) dropped += 1;
    return keep;
  });
  const diplomacyMatched = brief.diplomacy.docs.filter(
    (d) => isLegalBasisDoc(d) && (matchesLiveTopic(docText(d), liveIds) || sharesWordWith(docText(d), freshText)),
  );
  const diplomacyLegal = splitDocsByAge(
    diplomacyMatched,
    now,
    freshText,
    MAIL_DOC_SLOTS.diplomacy,
    MAIL_DOC_SLOTS.diplomacyPast,
  );
  const diplomacyDocs = [...diplomacyFresh, ...diplomacyLegal].sort((a, b) => b.at - a.at);
  const diplomacyImplication = diplomacyDocs.length > 0 ? IMPLICATIONS.diplomacy : null;

  const activeIds = new Set(sections.filter((s) => s.active).map((s) => s.id));
  const crossOn = activeIds.has("middle-east") && activeIds.has("china-taiwan");

  const times = [
    ...sections.flatMap((s) => [...s.news.map((n) => n.at), ...s.docs.map((d) => d.at)]),
    ...diplomacyDocs.map((d) => d.at),
  ];

  return {
    ...brief,
    sections,
    diplomacy: {
      docs: diplomacyDocs,
      implication: diplomacyImplication,
      evidence: diplomacyImplication ? evidenceForRefs(implicationRefs(diplomacyImplication), now) : null,
    },
    cross: crossOn
      ? { implication: IMPLICATIONS.cross, evidence: evidenceForRefs(implicationRefs(IMPLICATIONS.cross), now) }
      : null,
    newestAt: times.length ? Math.max(...times) : null,
    droppedStale: dropped,
  };
}

/**
 * 「원문 1차 자료」 — 오늘 소식에 맞는 것만.
 *
 * 기사·발표문·팩트시트·연구보고서는 최신 24시간 안의 것. 관보·근거법령은 날짜로 자르지 않되(서 있는 법령은 오래됐다),
 * 오늘 살아 있는 분야의 주제에 맞거나 오늘 기사와 낱말이 겹칠 때만 — 상관없는 관보를 습관처럼 붙이지 않는다.
 */
export function primarySourcesForEmail(
  items: readonly PrimarySourceInput[],
  now: number,
  relevance?: EmailRelevance,
): PrimarySourceInput[] {
  const cutoffDate = new Date(now - EMAIL_FRESH_MS).toISOString().slice(0, 10);
  return items.filter((item) => {
    const legal = isLegalBasisDoc({ link: item.url, kind: item.kind, title: item.title, issuer: item.publisher }) ||
      classifyPrimarySource(item) === "gazette";
    const text = `${item.title} ${item.section ?? ""} ${item.publisher ?? ""}`;
    if (legal) {
      if (!relevance) return false;
      return matchesLiveTopic(text, relevance.liveSections) || sharesWordWith(text, relevance.freshText);
    }
    const date = (item.date ?? "").trim();
    return date !== "" && date >= cutoffDate;
  });
}
