/**
 * 트레이더 월 「기업 검색」 — 히트맵 유니버스(S&P 500 503종목 기본 · 나스닥 100 101종목)를
 * 종목코드·회사명·한국어 이름으로 찾는다.
 *
 * 바깥 호출 없이 저장소 안 구성 종목 표(`sp500.ts`·`nasdaq100.ts`)와 별칭 표(`sp500Aliases.ts`)만 본다.
 * 순위: 종목코드 일치 → 종목코드 앞부분 → 이름(또는 별칭) 앞부분 → 이름 낱말 앞부분 → 이름 속 포함.
 * 같은 순위 안에서는 짧은 이름이 먼저, 그다음 종목코드 알파벳 순이다.
 */

import { SP500_CONSTITUENTS, sp500ShortName, type Sp500Constituent } from "@/lib/sp500";
import { SP500_EXTRA_ALIASES } from "@/lib/sp500Aliases";

export type Sp500SearchHit = {
  /** Yahoo 심볼(BRK-B) — 히트맵·시세·재무가 쓰는 키 */
  yahoo: string;
  /** 표 그대로의 종목코드(BRK.B) */
  symbol: string;
  name: string;
  constituent: Sp500Constituent;
  /** 검색어가 걸린 별칭(한국어 이름 등). 회사명·종목코드로 걸렸으면 null */
  matchedAlias: string | null;
  /** 낮을수록 위 */
  rank: number;
};

export const SP500_SEARCH_LIMIT = 8;

type IndexRow = {
  constituent: Sp500Constituent;
  ticker: string; // 대문자, 점·하이픈 없이 비교용
  tickerRaw: string;
  names: string[]; // 소문자 — 정식 이름, 짧은 이름
  aliases: { text: string; lower: string }[];
};

function tickerKey(value: string): string {
  return value.toUpperCase().replace(/[.\-\s]/g, "");
}

function buildIndex(constituents: readonly Sp500Constituent[]): IndexRow[] {
  const allowed = new Set(constituents.map((row) => row.yahoo));
  const aliasByYahoo = new Map<string, { text: string; lower: string }[]>();
  for (const [alias, yahoo] of SP500_EXTRA_ALIASES) {
    if (!allowed.has(yahoo)) continue;
    const list = aliasByYahoo.get(yahoo) ?? [];
    list.push({ text: alias, lower: alias.toLowerCase() });
    aliasByYahoo.set(yahoo, list);
  }
  return constituents.map((constituent) => {
    const short = sp500ShortName(constituent.name);
    const names = [constituent.name.toLowerCase()];
    if (short && short.toLowerCase() !== names[0]) names.push(short.toLowerCase());
    return {
      constituent,
      ticker: tickerKey(constituent.symbol),
      tickerRaw: constituent.symbol,
      names,
      aliases: aliasByYahoo.get(constituent.yahoo) ?? [],
    };
  });
}

const INDEX_CACHE = new WeakMap<readonly Sp500Constituent[], IndexRow[]>();
function indexFor(constituents: readonly Sp500Constituent[]): IndexRow[] {
  let rows = INDEX_CACHE.get(constituents);
  if (!rows) {
    rows = buildIndex(constituents);
    INDEX_CACHE.set(constituents, rows);
  }
  return rows;
}

function wordStarts(text: string, query: string): boolean {
  return text.split(/[\s.,&()'/-]+/).some((word) => word.startsWith(query));
}

function rankRow(row: IndexRow, query: string, queryTicker: string): { rank: number; alias: string | null } | null {
  if (queryTicker && row.ticker === queryTicker) return { rank: 0, alias: null };
  if (queryTicker && row.ticker.startsWith(queryTicker)) return { rank: 1, alias: null };
  if (row.names.some((name) => name.startsWith(query))) return { rank: 2, alias: null };
  const aliasPrefix = row.aliases.find((alias) => alias.lower.startsWith(query));
  if (aliasPrefix) return { rank: 2, alias: aliasPrefix.text };
  if (row.names.some((name) => wordStarts(name, query))) return { rank: 3, alias: null };
  const aliasWord = row.aliases.find((alias) => wordStarts(alias.lower, query));
  if (aliasWord) return { rank: 3, alias: aliasWord.text };
  if (query.length >= 2) {
    if (row.names.some((name) => name.includes(query))) return { rank: 4, alias: null };
    const aliasIn = row.aliases.find((alias) => alias.lower.includes(query));
    if (aliasIn) return { rank: 4, alias: aliasIn.text };
  }
  return null;
}

/** 검색어로 주어진 구성 종목 목록을 찾는다. 빈 검색어는 빈 목록 */
export function searchConstituents(
  raw: string,
  constituents: readonly Sp500Constituent[],
  limit = SP500_SEARCH_LIMIT,
): Sp500SearchHit[] {
  const query = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!query) return [];
  // 「$NVDA」「nvda」 모두 종목코드로 본다. 공백이 섞인 검색어는 종목코드가 아니다
  const tickerish = query.replace(/^\$/, "");
  const queryTicker = /^[a-z]{1,5}([.\-][a-z]{1,2})?$/.test(tickerish) ? tickerKey(tickerish) : "";
  const rows = indexFor(constituents);
  const hits: Sp500SearchHit[] = [];
  for (const row of rows) {
    const match = rankRow(row, query, queryTicker);
    if (!match) continue;
    hits.push({
      yahoo: row.constituent.yahoo,
      symbol: row.tickerRaw,
      name: row.constituent.name,
      constituent: row.constituent,
      matchedAlias: match.alias,
      rank: match.rank,
    });
  }
  hits.sort(
    (a, b) =>
      a.rank - b.rank ||
      sp500ShortName(a.name).length - sp500ShortName(b.name).length ||
      a.symbol.localeCompare(b.symbol),
  );
  return hits.slice(0, Math.max(0, limit));
}

/** 검색어로 S&P 500 종목을 찾는다. 빈 검색어는 빈 목록 */
export function searchSp500(raw: string, limit = SP500_SEARCH_LIMIT): Sp500SearchHit[] {
  return searchConstituents(raw, SP500_CONSTITUENTS, limit);
}
