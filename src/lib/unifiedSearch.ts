/**
 * 통합 검색 — 한 칸에 다섯 갈래를 같이 찾는다.
 *
 *   ① 지명·지역   : 이미 있는 `chromeSearch`의 장소 인덱스
 *   ② 속보·기사   : 이미 있는 `chromeSearch`의 기사 인덱스
 *   ③ 공식 자료   : `/api/official-docs`가 돌려주는 문서(조약·관보·성명·팩트시트)
 *   ④ 예측 시장   : `/api/polymarket`의 질문 20건
 *   ⑤ 바로가기    : 사이트 안 페이지와 사건 파일 번호(`searchCommands`)
 *
 * 화면은 갈래 탭과 "전체" 한 줄을 같이 보여 준다. 갈래별 개수를 먼저 세는 이유는,
 * 지명이 12건 나오는 검색에서 공식 문서 1건이 맨 아래로 밀려 사라지지 않게 하기 위해서다.
 * 정렬은 갈래별로 따로 하고(점수 낮은 순), 전체 탭에서만 갈래를 섞는다.
 */

import Fuse from "fuse.js";
import type { ChromeSearchNewsHit, ChromeSearchPlaceHit } from "@/lib/chromeSearch";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { CommandHit } from "@/lib/searchCommands";

export type SearchDoc = {
  id: string;
  title: string;
  titleKo?: string | null;
  summary?: string | null;
  summaryKo?: string | null;
  url: string;
  publishedAt?: string | null;
  agency?: string | null;
  issuerId?: string | null;
  kind?: string | null;
};

export type DocSearchHit = { doc: SearchDoc; score: number };
export type MarketSearchHit = { market: PolymarketMarket; score: number };

export type UnifiedCategory = "place" | "news" | "doc" | "market" | "command";

export const UNIFIED_CATEGORY_LABEL: Record<UnifiedCategory, { ko: string; en: string }> = {
  place: { ko: "지명·지역", en: "Places" },
  news: { ko: "속보·기사", en: "News" },
  doc: { ko: "공식 자료", en: "Documents" },
  market: { ko: "예측 시장", en: "Markets" },
  command: { ko: "바로가기", en: "Shortcuts" },
};

const DOC_KEYS = [
  { name: "title", weight: 0.42 },
  { name: "titleKo", weight: 0.3 },
  { name: "summary", weight: 0.12 },
  { name: "summaryKo", weight: 0.08 },
  { name: "agency", weight: 0.05 },
  { name: "kind", weight: 0.03 },
] as const;

const MARKET_KEYS = [
  { name: "question", weight: 0.5 },
  { name: "eventTitle", weight: 0.32 },
  { name: "tags", weight: 0.1 },
  { name: "subjects.ko", weight: 0.04 },
  { name: "subjects.en", weight: 0.04 },
] as const;

/** 공식 문서 Fuse 인덱스 — 문서 목록은 검색창이 열릴 때만 받는다 */
export function createDocSearchIndex(docs: SearchDoc[]) {
  return new Fuse(docs, {
    keys: [...DOC_KEYS],
    threshold: 0.4,
    ignoreLocation: true,
    includeScore: true,
  });
}

export function createMarketSearchIndex(markets: PolymarketMarket[]) {
  return new Fuse(markets, {
    keys: [...MARKET_KEYS],
    threshold: 0.42,
    ignoreLocation: true,
    includeScore: true,
  });
}

export function searchDocHits(
  query: string,
  index: Fuse<SearchDoc> | null,
  limit = 5,
): DocSearchHit[] {
  const q = query.trim();
  if (!q || !index) return [];
  return index
    .search(q)
    .map((row) => ({ doc: row.item, score: row.score ?? 1 }))
    .slice(0, limit);
}

export function searchMarketHits(
  query: string,
  index: Fuse<PolymarketMarket> | null,
  limit = 4,
): MarketSearchHit[] {
  const q = query.trim();
  if (!q || !index) return [];
  return index
    .search(q)
    .map((row) => ({ market: row.item, score: row.score ?? 1 }))
    .slice(0, limit);
}

export type UnifiedResult = {
  place: ChromeSearchPlaceHit[];
  news: ChromeSearchNewsHit[];
  doc: DocSearchHit[];
  market: MarketSearchHit[];
  /** 페이지·사건 파일 바로가기. 없으면 비어 있는 것으로 본다 */
  command?: CommandHit[];
};

export type UnifiedHit =
  | { category: "place"; hit: ChromeSearchPlaceHit }
  | { category: "news"; hit: ChromeSearchNewsHit }
  | { category: "doc"; hit: DocSearchHit }
  | { category: "market"; hit: MarketSearchHit }
  | { category: "command"; hit: CommandHit };

/** 갈래별 개수 — 탭에 숫자로 붙는다 */
export function countByCategory(results: UnifiedResult): Record<UnifiedCategory, number> {
  return {
    place: results.place.length,
    news: results.news.length,
    doc: results.doc.length,
    market: results.market.length,
    command: results.command?.length ?? 0,
  };
}

export function totalCount(results: UnifiedResult): number {
  const c = countByCategory(results);
  return c.place + c.news + c.doc + c.market + c.command;
}

/**
 * 전체 탭의 한 줄 — 갈래를 섞는다.
 * 섞는 순서는 ① 지명 ② 속보 ③ 공식 자료 ④ 예측 시장이다. 지명 하나로 지구본을 옮기는 것이
 * 이 검색창의 원래 일이었고, 나머지는 그 아래에 붙는 것이 읽기 순서에 맞는다.
 * 각 갈래 안에서는 점수 낮은 순(정확한 것부터).
 */
export function interleave(results: UnifiedResult): UnifiedHit[] {
  const out: UnifiedHit[] = [];
  const places = results.place;
  const news = results.news;
  for (const hit of places) out.push({ category: "place", hit });
  // 바로가기는 지명 바로 뒤. 페이지 이름을 정확히 쳤을 때 속보 기사에 밀리지 않게 한다.
  for (const hit of results.command ?? []) out.push({ category: "command", hit });
  for (const hit of news) out.push({ category: "news", hit });
  for (const hit of results.doc) out.push({ category: "doc", hit });
  for (const hit of results.market) out.push({ category: "market", hit });
  return out;
}

/** 탭 하나에 보여 줄 줄 */
export function hitsForCategory(results: UnifiedResult, category: "all" | UnifiedCategory): UnifiedHit[] {
  if (category === "all") return interleave(results);
  if (category === "place") return results.place.map((hit) => ({ category: "place" as const, hit }));
  if (category === "news") return results.news.map((hit) => ({ category: "news" as const, hit }));
  if (category === "doc") return results.doc.map((hit) => ({ category: "doc" as const, hit }));
  if (category === "command") return (results.command ?? []).map((hit) => ({ category: "command" as const, hit }));
  return results.market.map((hit) => ({ category: "market" as const, hit }));
}

/** 검색창 아래 안내문에 쓸 "무엇을 찾았나" — 0건일 때 어떤 말로 되물을지 */
export function emptyHint(query: string, en: boolean): string {
  const q = query.trim();
  if (!q) return "";
  return en
    ? `Nothing matches “${q}”. Try a city, country, conflict, document, or market question.`
    : `“${q}”에 맞는 결과가 없습니다. 지명·국가·분쟁·문서·시장 질문으로 찾아보세요.`;
}
