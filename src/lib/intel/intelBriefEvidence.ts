/**
 * 싱크탱크·정보기관 브리핑에 붙는 근거 찾기.
 *
 * 브리핑 한 줄에 제목과 링크만 있으면 오신트가 아니다. 같은 사안을 다룬 보도, 그 사안에 걸린 공식 문서,
 * 지구본에 이미 찍힌 현장 신호를 함께 붙여야 「무엇을 근거로 하는 말인가」가 남는다.
 *
 * 붙이는 기준은 저장소가 이미 쓰는 단서를 그대로 쓴다(`rareTagsOf`·`actorsOf`·`eventFamilies`·
 * `distinctiveTerms`·`frontsOf`). 새로 판정하지 않고, 두 글에서 실제로 겹치는 단서만 센다.
 *
 * - 전선(지역)이 서로 다르면 붙이지 않는다. 한쪽에 지역 신호가 없으면 단정하지 않는다.
 * - 사안 낱말이 두 개 이상 겹치면 붙인다(같은 사안을 다르게 쓴 글).
 * - 당사국이 겹치고 사안 유형이나 낱말이 하나라도 겹치면 붙인다(북한 브리핑 ↔ 북한 미사일 보도).
 * - 사안 유형과 전선이 겹치고 당사국이나 낱말이 하나라도 겹치면 붙인다.
 * - 그 밖에는 붙이지 않는다. 0건이면 화면도 0건이라고 적는다.
 *
 * 공식 문서는 `polledDocsForFlash`(자동 수집 문서용 점수 규칙)를 그대로 쓴다. 그 규칙을 통과하지 못하면
 * 근거로 세지 않는다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { polledDocsForFlash } from "@/lib/officialDocs/matchPolled";
import { distinctiveTerms, eventFamilies } from "@/lib/officialDocs/relevance";
import { frontsOf } from "@/lib/officialDocs/strictMatch";
import { actorsOf, rareTagsOf } from "@/lib/news/eventScenarios";
import { flashMatchText, newsItemMatchText } from "@/lib/news/matchText";
import { isSecurityIntelText } from "@/lib/intel/thinkTankSignal";

/** 브리핑 앞뒤 이만큼 안의 자료만 근거로 본다 */
export const EVIDENCE_WINDOW_MS = 5 * 86_400_000;
/** 줄마다 보여 줄 근거 수 — 더 보여 주면 목록이 근거 목록으로 바뀐다 */
export const MAX_EVIDENCE_ARTICLES = 6;
export const MAX_EVIDENCE_DOCS = 3;
export const MAX_EVIDENCE_SIGNALS = 4;

/** 한 글에서 읽은 단서. 풀 전체를 한 번만 훑으려고 미리 만들어 둔다. */
export type TextProfile = {
  tags: Set<string>;
  actors: Set<string>;
  families: Set<string>;
  terms: Set<string>;
  fronts: Set<string>;
  /** 안보·정보 사안을 다루는 글인가 */
  security: boolean;
};

export function profileOf(text: string): TextProfile {
  return {
    tags: new Set(rareTagsOf(text)),
    actors: new Set(actorsOf(text)),
    families: new Set(eventFamilies(text)),
    terms: distinctiveTerms(text),
    fronts: frontsOf(text),
    security: isSecurityIntelText(text),
  };
}

function intersects<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  for (const value of a) if (b.has(value)) return true;
  return false;
}

function overlapSize<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): number {
  let n = 0;
  for (const value of a) if (b.has(value)) n += 1;
  return n;
}

/** 두 글이 같은 사안을 다루는가. 전선이 어긋나면 다른 사안으로 본다. */
export function relatedCoverage(a: TextProfile, b: TextProfile): boolean {
  if (a.fronts.size > 0 && b.fronts.size > 0 && !intersects(a.fronts, b.fronts)) return false;

  const terms = overlapSize(a.terms, b.terms);
  const sameActor = intersects(a.actors, b.actors);
  const sameFamily = intersects(a.families, b.families);
  const sameTag = intersects(a.tags, b.tags);

  if (terms >= 2) return true;
  if (sameActor && (sameFamily || terms >= 1)) return true;
  if (sameFamily && sameTag && (sameActor || terms >= 1)) return true;
  // 같은 당사국·같은 전선의 안보 보도 — 브리핑이 다루는 나라의 군사 소식이다.
  if (sameActor && a.fronts.size > 0 && intersects(a.fronts, b.fronts) && a.security && b.security) return true;
  return false;
}

export type BriefEvidenceArticle = {
  id: string;
  title: string;
  titleKo?: string;
  url: string;
  source: string;
  at: number;
  tier: 1 | 2 | 3;
};

export type BriefEvidenceDoc = {
  id: string;
  title: string;
  titleKo?: string;
  issuerId: string;
  url: string;
  publishedAt: string | null;
};

export type BriefEvidenceSignal = {
  id: string;
  title: string;
  at: number;
  place: string;
};

export type BriefEvidence = {
  articles: BriefEvidenceArticle[];
  docs: BriefEvidenceDoc[];
  signals: BriefEvidenceSignal[];
};

export const EMPTY_EVIDENCE: BriefEvidence = { articles: [], docs: [], signals: [] };

type ProfiledArticle = { item: NewsStreamItem; profile: TextProfile; at: number };
type ProfiledSignal = { item: StackItem; profile: TextProfile; at: number };

export type EvidencePool = {
  articles: ProfiledArticle[];
  docs: readonly PolledDoc[];
  signals: ProfiledSignal[];
};

/** 근거 후보를 한 번만 훑어 단서를 만들어 둔다. 브리핑이 여러 건이어도 이 비용은 한 번이다. */
export function buildEvidencePool(input: {
  news?: readonly NewsStreamItem[];
  docs?: readonly PolledDoc[];
  signals?: readonly StackItem[];
}): EvidencePool {
  const articles: ProfiledArticle[] = [];
  for (const item of input.news ?? []) {
    const at = Date.parse(item.pubDate);
    if (!item.title?.trim() || !Number.isFinite(at)) continue;
    articles.push({ item, profile: profileOf(newsItemMatchText(item)), at });
  }
  const signals: ProfiledSignal[] = [];
  for (const item of input.signals ?? []) {
    if (!item.title?.trim() || !Number.isFinite(item.at)) continue;
    signals.push({ item, profile: profileOf(flashMatchText(item)), at: item.at });
  }
  return { articles, docs: input.docs ?? [], signals };
}

export type BriefForEvidence = {
  /** 매칭에 쓰는 글 — 원문 제목·요약을 함께 담는다 */
  text: string;
  /** 브리핑 발행 시각(epoch ms). 모르면 지금 */
  at: number;
  /** 브리핑 자신의 주소 — 근거 목록에서 뺀다 */
  url?: string | null;
};

/**
 * 브리핑 한 건의 근거. 없는 칸은 빈 배열로 남긴다 — 화면이 0건이라고 적을 수 있어야 한다.
 */
export function evidenceFromPool(pool: EvidencePool, brief: BriefForEvidence): BriefEvidence {
  const profile = profileOf(brief.text);
  const at = Number.isFinite(brief.at) ? brief.at : Date.now();

  const articles: BriefEvidenceArticle[] = [];
  const seen = new Set<string>();
  for (const row of pool.articles) {
    if (row.item.link === brief.url || seen.has(row.item.link)) continue;
    if (Math.abs(row.at - at) > EVIDENCE_WINDOW_MS) continue;
    if (!relatedCoverage(profile, row.profile)) continue;
    seen.add(row.item.link);
    articles.push({
      id: row.item.id,
      title: row.item.title.trim(),
      titleKo: row.item.titleKo?.trim() || undefined,
      url: row.item.link,
      source: (row.item.publisher || row.item.source).trim(),
      at: row.at,
      tier: row.item.trustTier,
    });
  }
  articles.sort((a, b) => a.tier - b.tier || b.at - a.at);

  const docs: BriefEvidenceDoc[] = polledDocsForFlash(brief.text, at, pool.docs)
    .slice(0, MAX_EVIDENCE_DOCS)
    .map(({ doc }) => ({
      id: doc.id,
      title: doc.title,
      titleKo: doc.titleKo,
      issuerId: doc.issuerId,
      url: doc.url,
      publishedAt: doc.publishedAt,
    }));

  const signals: BriefEvidenceSignal[] = [];
  for (const row of pool.signals) {
    if (Math.abs(row.at - at) > EVIDENCE_WINDOW_MS) continue;
    if (!relatedCoverage(profile, row.profile)) continue;
    signals.push({
      id: row.item.id,
      title: row.item.title,
      at: row.at,
      place: row.item.place,
    });
  }
  signals.sort((a, b) => b.at - a.at);

  return {
    articles: articles.slice(0, MAX_EVIDENCE_ARTICLES),
    docs,
    signals: signals.slice(0, MAX_EVIDENCE_SIGNALS),
  };
}

export function evidenceCount(evidence: BriefEvidence): number {
  return evidence.articles.length + evidence.docs.length + evidence.signals.length;
}

/** 「연관 보도 3건 · 공식문서 1건 · 현장 신호 2건」. 0건은 숨기지 않고 그대로 적는다. */
export function evidenceSummaryLabel(evidence: BriefEvidence, lang: "ko" | "en"): string {
  const parts: string[] = [];
  const ko = lang === "ko";
  if (evidence.articles.length > 0) {
    parts.push(ko ? `연관 보도 ${evidence.articles.length}건` : `${evidence.articles.length} related reports`);
  }
  if (evidence.docs.length > 0) {
    parts.push(ko ? `공식문서 ${evidence.docs.length}건` : `${evidence.docs.length} official docs`);
  }
  if (evidence.signals.length > 0) {
    parts.push(ko ? `현장 신호 ${evidence.signals.length}건` : `${evidence.signals.length} field signals`);
  }
  if (parts.length === 0) return ko ? "연관 근거 0건" : "No linked evidence";
  return parts.join(ko ? " · " : " · ");
}
