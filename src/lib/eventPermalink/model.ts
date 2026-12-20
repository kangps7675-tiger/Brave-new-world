/**
 * 사건 파일 → 공유 가능한 한 사건(PermalinkEvent).
 *
 * 같은 사건이 세 화면(지구본 양피지·`/e/[id]` 공유 페이지·OG 카드)에 동시에
 * 나온다. 제목·판정·출처 목록을 화면마다 다시 고르면 한 곳은 「확인」, 다른
 * 곳은 「유력」이 된다. 그래서 **고르는 일은 여기서 한 번만** 한다.
 *
 * 값의 출처
 *  - 제목·시각·좌표·지역: 스택 한 건(`StackItem`)
 *  - 판정·독립 매체 수: `flashVerdictFor`가 계산한 `flashVerdict`(세 칸 그대로)
 *  - 출처: ① 그 사건을 처음 올린 곳 ② 같은 사건을 다룬 기사 ③ 맞는 정부 1차 문서
 */

import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import type { CitationEvent, CitationSource } from "@/lib/citationBundle";
import type { GeoVerification } from "@/lib/geoVerify/geoVerify";

/** 출처 목록 상한 — 인용 묶음이 한 화면을 넘지 않게 */
export const PERMALINK_SOURCE_MAX = 12;

export type PermalinkSource = CitationSource & {
  /** 무엇으로 이 출처를 붙였나 — 화면의 작은 표기 */
  kind: "origin" | "report" | "document";
};

export type PermalinkEvent = {
  id: string;
  title: string;
  /** 사건 시각 epoch ms */
  at: number | null;
  lat: number | null;
  lng: number | null;
  /** 지역·해역 표기 */
  place: string | null;
  verdict: FlashVerdict;
  independentCount: number;
  /** 판정에 든 매체 이름(최대 4곳) */
  sourceNames: string[];
  /** 같은 자리·시각의 물리 근거 문장. 대조하지 않았거나 잡힌 것이 없으면 null */
  physicalNote: string | null;
  /** 이 사건의 고유 링크 */
  url: string;
  sources: PermalinkSource[];
  /** 인용 묶음으로 바로 넘기는 모양 */
  citation: CitationEvent;
  /** 위치·시각을 무엇으로 확인했나(`geoVerify`). 계산하지 않았으면 null */
  geoVerify: GeoVerification | null;
  /** 위치·시각 근거 문장에 쓰는 원 출처 이름 */
  geoSourceName: string;
};

export type PermalinkEventInput = {
  id: string;
  title: string;
  at: number | null;
  lat?: number | null;
  lng?: number | null;
  place?: string | null;
  verdict: FlashVerdict;
  independentCount?: number;
  sourceNames?: readonly string[];
  /** 이 사건을 처음 올린 곳 (Liveuamap·UKMTO·원 게시물) */
  originLabel?: string | null;
  originUrl?: string | null;
  /** 같은 사건을 다룬 기사 */
  articles?: readonly RelatedArticle[];
  /** 붙은 정부 1차 문서 */
  docs?: readonly OfficialDocMeta[];
  /** 물리 근거 문장 (flashPhysicalSentence) */
  physicalNote?: string | null;
  url: string;
  geoVerify?: GeoVerification | null;
  geoSourceName?: string | null;
};

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function isHttp(url: string | null | undefined): url is string {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

/**
 * 출처 목록 — ① 원 게시물 ② 기사(최신순) ③ 문서(최신순).
 * 같은 주소는 한 번만, 자기 링크(`/e/…`)는 출처가 아니므로 뺀다.
 */
export function buildPermalinkSources(input: PermalinkEventInput): PermalinkSource[] {
  const out: PermalinkSource[] = [];
  const seen = new Set<string>();
  const push = (source: PermalinkSource) => {
    const url = source.url.trim();
    const key = isHttp(url) ? url : `${source.kind}:${source.publisher}:${source.title}`;
    if (seen.has(key)) return;
    if (isHttp(url) && url === input.url.trim()) return;
    seen.add(key);
    out.push({ ...source, url });
  };

  const originLabel = clean(input.originLabel);
  if (originLabel || isHttp(input.originUrl)) {
    push({
      kind: "origin",
      publisher: originLabel || "원 게시물",
      title: "",
      url: isHttp(input.originUrl) ? input.originUrl.trim() : "",
      at: input.at,
    });
  }

  const articles = [...(input.articles ?? [])].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  for (const article of articles) {
    if (!clean(article.title)) continue;
    push({
      kind: "report",
      publisher: clean(article.source),
      title: clean(article.title),
      url: isHttp(article.url) ? article.url.trim() : "",
      at: Number.isFinite(article.at) ? article.at : null,
    });
    if (out.length >= PERMALINK_SOURCE_MAX) return out;
  }

  const docs = [...(input.docs ?? [])].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  for (const doc of docs) {
    push({
      kind: "document",
      publisher: clean(doc.issuerIds.join(" · ")),
      title: clean(doc.title),
      url: isHttp(doc.sourceUrl) ? doc.sourceUrl.trim() : "",
      at: doc.publishedAt ? Date.parse(doc.publishedAt) || null : null,
    });
    if (out.length >= PERMALINK_SOURCE_MAX) return out;
  }

  return out;
}

/** 한 사건으로 묶는다. 화면·OG 카드·복사 버튼이 모두 이 값을 쓴다. */
export function buildPermalinkEvent(input: PermalinkEventInput): PermalinkEvent {
  const sources = buildPermalinkSources(input);
  const event: PermalinkEvent = {
    id: input.id,
    title: clean(input.title),
    at: input.at,
    lat: typeof input.lat === "number" && Number.isFinite(input.lat) ? input.lat : null,
    lng: typeof input.lng === "number" && Number.isFinite(input.lng) ? input.lng : null,
    place: clean(input.place) || null,
    verdict: input.verdict,
    independentCount: Math.max(0, input.independentCount ?? 0),
    sourceNames: (input.sourceNames ?? []).map(clean).filter(Boolean).slice(0, 4),
    physicalNote: clean(input.physicalNote) || null,
    url: input.url,
    sources,
    geoVerify: input.geoVerify ?? null,
    geoSourceName: clean(input.geoSourceName) || clean(input.originLabel) || "원 출처",
    citation: {
      title: clean(input.title),
      at: input.at,
      verdict: input.verdict,
      independentCount: Math.max(0, input.independentCount ?? 0),
      place: clean(input.place) || null,
      url: input.url,
      sources,
    },
  };
  return event;
}
