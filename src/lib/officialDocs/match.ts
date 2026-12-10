import type { OfficialDocMeta } from "@/data/officialDocs";
import { describeMedia } from "@/lib/news/mediaTiers";
import { actorsOf, rareTagsOf, sameEventText } from "@/lib/news/eventScenarios";
import type { NewsStreamItem } from "@/lib/news/types";
import { coreOverlapPasses, isStandingMeta, regionMismatch, withinMatchWindow } from "@/lib/officialDocs/strictMatch";

const MAX_DOCS = 3;
/**
 * 속보 하나에 붙이는 「같은 사건을 다룬 기사」 수 — 사건 파일에서 근거 보도를 넓게 보여 준다(최대 12건).
 * 판정(확인·유력·자료 없음)은 이 목록 전부를 세는 규칙 그대로다: 보이는 12건과 배지의 숫자가 어긋나지 않게 한 상한으로 통일한다.
 */
export const MAX_ARTICLES = 12;
const ARTICLE_WINDOW_MS = 72 * 3_600_000;

/** 문서를 낸 곳 → 사건 글에서 읽히는 당사자 id */
export const ACTOR_OF_ISSUER: Record<string, string> = {
  us: "us", ru: "russia", cn: "china", tw: "taiwan", kp: "dprk", kr: "rok", ir: "iran", il: "israel", ua: "ukraine", nato: "nato",
};

/** 문서를 판단할 때 읽는 글 — 제목·키워드·발행처 초록. 없는 칸은 건너뛴다 */
export function officialDocBody(doc: OfficialDocMeta): string {
  return [doc.title, ...(doc.keywords ?? []), doc.summary ?? ""].filter((part) => part && part.trim()).join(". ");
}

/**
 * 속보에 붙일 근거 문서. 나라 이름 하나만으로는 붙이지 않는다
 * (미국이 나왔다고 미국 문서를 다 붙이면 근거가 아니라 잡음이다).
 *
 * 붙는 길은 셋이고, 어느 길이든 공통 기준(`strictMatch`)을 먼저 통과해야 한다.
 *  0) 공통: 지역·주체가 다른 전선을 가리키면 안 된다. 사건 시각 앞뒤 30일 밖의 문서는
 *     조약·관보 같은 서 있는 규범이 아닌 한 붙이지 않는다.
 *  1) 문서의 keywords 구절이 속보 글에 그대로 들어 있다(예: "new start"). 가장 강한 단서다.
 *  2) 둘 이상이 낸 문서(공동성명·조약)인데, 낸 당사자가 모두 속보 글에 나온다.
 *  3) 속보 글의 희귀 지명이 문서의 relatedTags와 겹치고, 문서 본문(제목·키워드·초록)과
 *     핵심어가 3개 이상 겹친다. 지명 하나만 같은 문서 — 몇 해 전 조약이든 두 달 전 성명이든 —
 *     는 오늘 사건을 설명하지 않으므로 근거 자리에 앉히지 않는다.
 */
export function docsForFlash(
  text: string,
  docs: readonly OfficialDocMeta[],
  at: number | null = null,
): OfficialDocMeta[] {
  const lower = text.toLowerCase();
  const tags = new Set(rareTagsOf(text));
  const actors = new Set(actorsOf(text));
  return docs
    .filter((doc) => {
      const body = officialDocBody(doc);
      if (regionMismatch(text, body)) return false;
      if (at != null && !isStandingMeta(doc) && !withinMatchWindow(doc.publishedAt, at)) return false;

      if (doc.keywords?.some((phrase) => phrase.trim() && lower.includes(phrase.toLowerCase()))) return true;
      const sides = doc.issuerIds.map((id) => ACTOR_OF_ISSUER[id]).filter(Boolean);
      if (doc.issuerIds.length >= 2 && sides.length === doc.issuerIds.length && sides.every((id) => actors.has(id))) {
        return true;
      }
      if (!doc.relatedTags.some((tag) => tags.has(tag))) return false;
      return coreOverlapPasses(text, body);
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_DOCS);
}

export type RelatedArticle = {
  title: string;
  url: string;
  source: string;
  at: number;
  /** 3 = 당사자(정부·국영) 매체. 그 나라의 입장이다. */
  tier: 1 | 2 | 3;
  /** "러시아 국영", "미국 정부 발표"처럼 매체의 성격. 알 수 없으면 null. */
  label: string | null;
  labelEn?: string | null;
  /** 본문 요약(통신사 표기를 찾는 데만 쓴다. 화면에 싣지 않는다) */
  summary?: string;
};

/** 같은 사건을 다룬 최근 기사. 매체 등급을 같이 준다. 속보 자체와 같은 주소는 뺀다. */
export function articlesForFlash(
  text: string,
  at: number,
  pool: readonly NewsStreamItem[],
  ownUrl?: string,
): RelatedArticle[] {
  const seen = new Set<string>();
  const out: RelatedArticle[] = [];
  for (const row of pool) {
    if (!row.title?.trim() || !/^https?:\/\//i.test(row.link) || row.link === ownUrl || seen.has(row.link)) continue;
    const rowAt = Date.parse(row.pubDate);
    if (!Number.isFinite(rowAt) || Math.abs(rowAt - at) > ARTICLE_WINDOW_MS) continue;
    if (!sameEventText(text, row.title)) continue;
    seen.add(row.link);
    out.push({
      title: row.title.trim(),
      url: row.link,
      source: (row.publisher || row.source).trim(),
      at: rowAt,
      tier: row.trustTier,
      label: describeMedia(row.source, row.link).label,
      labelEn: describeMedia(row.source, row.link).labelEn,
      summary: row.summary,
    });
  }
  return out.sort((a, b) => a.tier - b.tier || b.at - a.at).slice(0, MAX_ARTICLES);
}
