/**
 * 핵심 섹터 기업 뉴스 묶음 — `/api/company-news/core` 라우트가 쓴다.
 *
 * 기존 `/api/company-news` 와 같은 무료 RSS 파이프라인(loadCompanyNews: Google News RSS →
 * 모자라면 Bing News RSS)을 회사별로 부르되, 한 번에 CORE_NEWS_CONCURRENCY 곳만 동시에 부른다.
 * 유료 API 없음. 한 회사가 실패해도 나머지는 그대로 싣고, 전부 실패하면 ok:false다.
 * 응답이 늦어져도 묶음 전체를 무한정 붙잡지 않도록 CORE_NEWS_DEADLINE_MS 가 지나면
 * 아직 시작하지 않은 회사는 실패로 남기고 이미 받은 기사만 싣는다.
 */

import { loadCompanyNews, type CompanyNewsResult } from "@/lib/companyNews";
import {
  CORE_SECTOR_COMPANIES,
  CORE_SECTOR_ORDER,
  type CoreCompany,
  type CoreCompanyNewsItem,
  type CoreCompanyNewsSectorStatus,
  type CoreCompanyNewsSourceStatus,
  type CoreCompanySector,
} from "@/lib/companyNewsCore";

/** 한 묶음에서 동시에 바깥 RSS를 부르는 회사 수 — Google/Bing에 몰아치지 않게 작게 둔다 */
export const CORE_NEWS_CONCURRENCY = 3;
/** 한 묶음이 싣는 최대 기사 수 (여러 회사 기사 합친 뒤 최신순) */
export const CORE_NEWS_MAX_ITEMS = 40;
/** 이 묶음 전체를 기다리는 상한 — 넘기면 남은 회사는 실패로 두고 이미 받은 것만 싣는다 */
export const CORE_NEWS_DEADLINE_MS = 25_000;
/** 라우트 메모리 캐시 수명 — 기존 `/api/company-news` 와 같은 30분 */
export const CORE_NEWS_CACHE_TTL_MS = 30 * 60_000;

export type CoreCompanyNewsFetchOptions = {
  fetchImpl?: typeof fetch;
  loader?: (ticker: string, name: string) => Promise<CompanyNewsResult>;
  concurrency?: number;
  limit?: number;
  deadlineMs?: number;
};

export type CoreCompanyNewsFetchResult = {
  ok: boolean;
  items: CoreCompanyNewsItem[];
  sectors: CoreCompanyNewsSectorStatus[];
  sources: CoreCompanyNewsSourceStatus[];
};

type Outcome = {
  company: CoreCompany;
  ok: boolean;
  items: CoreCompanyNewsItem[];
};

function mergeOutcomes(outcomes: readonly Outcome[], limit: number): CoreCompanyNewsItem[] {
  const merged: CoreCompanyNewsItem[] = [];
  const seen = new Set<string>();
  for (const outcome of outcomes) {
    for (const item of outcome.items) {
      const key = (item.link || item.title || item.id).trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }
  merged.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return merged.slice(0, Math.max(0, limit));
}

export async function fetchCoreCompanyNews(
  companies: readonly CoreCompany[] = CORE_SECTOR_COMPANIES,
  options: CoreCompanyNewsFetchOptions = {},
): Promise<CoreCompanyNewsFetchResult> {
  const fetchImpl = options.fetchImpl;
  const loader =
    options.loader ??
    ((ticker: string, name: string) => loadCompanyNews(ticker, name, { fetchImpl }));
  const total = companies.length;
  const concurrency = Math.max(1, Math.min(options.concurrency ?? CORE_NEWS_CONCURRENCY, total || 1));
  const deadlineAt = Date.now() + (options.deadlineMs ?? CORE_NEWS_DEADLINE_MS);
  const outcomes = new Array<Outcome | undefined>(total);
  let cursor = 0;

  const worker = async () => {
    while (cursor < total) {
      const index = cursor;
      cursor += 1;
      const company = companies[index]!;
      // 시간이 다 되면 새 회사는 부르지 않는다 — 아래에서 실패로 채운다
      if (Date.now() >= deadlineAt) continue;
      try {
        const result = await loader(company.ticker, company.name);
        outcomes[index] = {
          company,
          ok: true,
          items: result.items.map((item) => ({
            ...item,
            ticker: company.ticker,
            companyName: company.name,
            sector: company.sector,
          })),
        };
      } catch {
        outcomes[index] = { company, ok: false, items: [] };
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const resolved: Outcome[] = companies.map(
    (company, index) => outcomes[index] ?? { company, ok: false, items: [] },
  );
  const items = mergeOutcomes(resolved, options.limit ?? CORE_NEWS_MAX_ITEMS);

  const countBySector = new Map<CoreCompanySector, number>();
  for (const item of items) {
    countBySector.set(item.sector, (countBySector.get(item.sector) ?? 0) + 1);
  }

  const sectors: CoreCompanyNewsSectorStatus[] = CORE_SECTOR_ORDER.map((id) => {
    const list = resolved.filter((outcome) => outcome.company.sector === id);
    return {
      id,
      companies: list.length,
      ok: list.filter((outcome) => outcome.ok).length,
      failed: list.filter((outcome) => !outcome.ok).length,
      count: countBySector.get(id) ?? 0,
    };
  });

  const sources: CoreCompanyNewsSourceStatus[] = resolved.map((outcome) => ({
    ticker: outcome.company.ticker,
    sector: outcome.company.sector,
    ok: outcome.ok,
    count: outcome.ok ? outcome.items.length : 0,
  }));

  return {
    ok: resolved.some((outcome) => outcome.ok),
    items,
    sectors,
    sources,
  };
}
