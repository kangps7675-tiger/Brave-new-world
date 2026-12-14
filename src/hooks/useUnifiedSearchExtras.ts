"use client";

import { useEffect, useRef, useState } from "react";
import type { SearchDoc } from "@/lib/unifiedSearch";
import type { PolymarketListPayload, PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 통합 검색의 두 갈래(공식 자료·예측 시장)를 받아 온다.
 *
 * - 공식 자료(`/api/official-docs?q=`)는 검색어가 바뀔 때마다 한 번, 250ms 쉬었다가 묻는다.
 *   한 글자마다 묻으면 타이핑 한 번에 요청이 열 번 나간다.
 * - 예측 시장 목록(`/api/polymarket?limit=20`)은 검색창이 처음 열릴 때 한 번만 받아 두고
 *   검색어로는 화면에서 거른다. 목록이 20건이라 서버에 다시 물을 이유가 없다.
 * - 둘 다 실패해도 검색은 계속된다. 못 받은 갈래는 0건으로 남고, 지명·속보는 그대로 나온다.
 */

/** 문서 목록은 받은 뒤 10분간 재사용한다 — 같은 대화에서 검색을 반복해도 서버를 다시 부르지 않는다 */
const DOC_CACHE_MS = 10 * 60_000;
let docCache: { at: number; query: string; docs: SearchDoc[] } | null = null;
let marketCache: { at: number; markets: PolymarketMarket[] } | null = null;

export type UnifiedSearchExtras = {
  docs: SearchDoc[];
  markets: PolymarketMarket[];
  docsLoading: boolean;
  marketsLoading: boolean;
};

type DocsPayload = { docs?: unknown };
type MarketRow = Record<string, unknown>;

function pickString(row: MarketRow, key: string): string {
  const value = row[key];
  return typeof value === "string" ? value : "";
}

function asDoc(raw: unknown): SearchDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : "";
  const title = typeof row.title === "string" ? row.title : "";
  const url = typeof row.url === "string" ? row.url : "";
  if (!id || !url) return null;
  return {
    id,
    title: title || url,
    titleKo: typeof row.titleKo === "string" ? row.titleKo : null,
    summary: typeof row.summary === "string" ? row.summary : null,
    summaryKo: typeof row.summaryKo === "string" ? row.summaryKo : null,
    url,
    publishedAt: typeof row.publishedAt === "string" ? row.publishedAt : null,
    agency: typeof row.agency === "string" ? row.agency : null,
    issuerId: typeof row.issuerId === "string" ? row.issuerId : null,
    kind: typeof row.kind === "string" ? row.kind : null,
  };
}

/** 목록 응답에서 화면에 필요한 칸만 확인한다 — 모양이 다르면 그 행은 버린다 */
function asMarket(raw: unknown): PolymarketMarket | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as MarketRow;
  const id = pickString(row, "id");
  const question = pickString(row, "question");
  const tokenId = pickString(row, "tokenId");
  if (!id || !question || !tokenId) return null;
  const probability = typeof row.probability === "number" ? row.probability : Number.NaN;
  if (!Number.isFinite(probability)) return null;
  const market: PolymarketMarket = {
    id,
    eventId: pickString(row, "eventId"),
    eventSlug: pickString(row, "eventSlug"),
    eventTitle: pickString(row, "eventTitle"),
    question,
    tags: pickString(row, "tags"),
    topic: (pickString(row, "topic") || "other") as PolymarketMarket["topic"],
    probability,
    change24h: typeof row.change24h === "number" ? row.change24h : null,
    volume24h: typeof row.volume24h === "number" ? row.volume24h : null,
    liquidity: typeof row.liquidity === "number" ? row.liquidity : null,
    endDate: typeof row.endDate === "string" ? row.endDate : null,
    daysToClose: typeof row.daysToClose === "number" ? row.daysToClose : null,
    tokenId,
    noTokenId: typeof row.noTokenId === "string" ? row.noTokenId : null,
    conditionId: typeof row.conditionId === "string" ? row.conditionId : null,
    url: pickString(row, "url"),
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    spark: [],
  };
  return market;
}

export function useUnifiedSearchExtras({
  query,
  active,
}: {
  query: string;
  /** 검색창이 열려 있는가 — 닫혀 있으면 아무것도 묻지 않는다 */
  active: boolean;
}): UnifiedSearchExtras {
  const q = query.trim();
  const [docs, setDocs] = useState<SearchDoc[]>(docCache?.docs ?? []);
  const [markets, setMarkets] = useState<PolymarketMarket[]>(marketCache?.markets ?? []);
  const [docsLoading, setDocsLoading] = useState(false);
  const [marketsLoading, setMarketsLoading] = useState(false);
  const cacheRef = useRef(docCache);

  // 예측 시장 목록 — 한 번만
  useEffect(() => {
    if (!active) return;
    if (marketCache && Date.now() - marketCache.at < DOC_CACHE_MS) {
      setMarkets(marketCache.markets);
      return;
    }
    let alive = true;
    setMarketsLoading(true);
    void (async () => {
      try {
        const res = await fetch("/api/polymarket?limit=20");
        const json = (await res.json()) as PolymarketListPayload | { markets?: unknown };
        const rows = Array.isArray((json as PolymarketListPayload).markets)
          ? (json as PolymarketListPayload).markets
          : [];
        const list = rows.map(asMarket).filter((m): m is PolymarketMarket => m !== null);
        marketCache = { at: Date.now(), markets: list };
        if (alive) setMarkets(list);
      } catch {
        if (alive) setMarkets([]);
      } finally {
        if (alive) setMarketsLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [active]);

  // 공식 자료 — 검색어마다 250ms 쉬었다가
  useEffect(() => {
    if (!active || q.length < 2) {
      setDocs(docCache?.docs ?? []);
      return;
    }
    const cached = cacheRef.current;
    if (cached && cached.query === q && Date.now() - cached.at < DOC_CACHE_MS) {
      setDocs(cached.docs);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setDocsLoading(true);
      void (async () => {
        try {
          const res = await fetch(
            `/api/official-docs?q=${encodeURIComponent(q)}&limit=8&days=3650`,
            { signal: controller.signal },
          );
          const json = (await res.json()) as DocsPayload;
          const rows = Array.isArray(json.docs) ? json.docs : [];
          const list = rows.map(asDoc).filter((d): d is SearchDoc => d !== null);
          docCache = { at: Date.now(), query: q, docs: list };
          cacheRef.current = docCache;
          setDocs(list);
        } catch {
          // 실패는 조용히 0건 — 지명·속보 검색은 계속된다
          setDocs([]);
        } finally {
          setDocsLoading(false);
        }
      })();
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [active, q]);

  return { docs, markets, docsLoading, marketsLoading };
}
