import { analysisForFlash, type AnalysisMatch } from "@/lib/analysis/match";
import type { AnalysisItem } from "@/lib/analysis/feed";
import { articlesForFlash, type RelatedArticle } from "@/lib/officialDocs/match";
import { polledDocsForFlash, type PolledDoc, type PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 공식 원문 하나에 묶이는 연관 자료. 속보에서 근거를 찾는 것과 같은 규칙을 거꾸로 쓴다 —
 * 이 문서의 제목·요약을 "속보 글"로 보고, 같은 시기의 기사·싱크탱크 분석·다른 공식 문서(맞서는 당사국 포함)를 찾는다.
 */
export type DocBundle = {
  articles: RelatedArticle[];
  analysis: AnalysisMatch[];
  docs: PolledDocMatch[];
};

export function docBundleText(doc: PolledDoc): string {
  return [doc.title, doc.titleEn, doc.summary, doc.summaryEn].filter((s): s is string => Boolean(s && s.trim())).join(". ");
}

export const EMPTY_BUNDLE: DocBundle = { articles: [], analysis: [], docs: [] };

export function bundleForDoc(
  doc: PolledDoc,
  pools: { news: readonly NewsStreamItem[]; analysis: readonly AnalysisItem[]; polled: readonly PolledDoc[] },
): DocBundle {
  const at = doc.publishedAt ? Date.parse(doc.publishedAt) : NaN;
  const text = docBundleText(doc);
  if (!Number.isFinite(at) || !text.trim()) return EMPTY_BUNDLE;
  return {
    articles: articlesForFlash(text, at, pools.news, doc.url),
    analysis: analysisForFlash(text, at, pools.analysis),
    // 자기 자신과 같은 주소(같은 문서의 다른 행)는 뺀다
    docs: polledDocsForFlash(
      text,
      at,
      pools.polled.filter((d) => d.id !== doc.id && d.url !== doc.url),
      { excludeUrls: new Set([doc.url]) },
    ),
  };
}

export function bundleCount(b: DocBundle): number {
  return b.articles.length + b.analysis.length + b.docs.length;
}
