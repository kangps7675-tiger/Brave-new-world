"use client";

import { useEffect, useState } from "react";
import type { ResearchItem } from "@/lib/mobileApp/deepReport";
import type { DeepReportCategoryId } from "@/lib/deepReportCategories";
import type { Citation } from "@/lib/deepReport/quotes";

/**
 * 심층 보고서의 연구기관 근거(`/api/deep-report-sources`).
 *
 * 서버가 최근 30일 글과, 그 글에서 그대로 따온 인용 문장을 돌려준다. 우리는 고르기만 한다.
 *  - 일부 기관이 막혀 글을 못 준 경우 `failedSources`에 그 수를 남긴다 — 조용히 적게 보이지 않게.
 *  - 하나도 못 받았으면 `state: "failed"`다. 화면은 "못 받음"이라고 적는다(빈 목록을 "근거 없음"으로 읽히게 하지 않는다).
 */

const TTL_MS = 15 * 60_000;

type RawRow = {
  id?: unknown;
  source?: unknown;
  title?: unknown;
  url?: unknown;
  at?: unknown;
  categories?: unknown;
  citations?: unknown;
};

type Payload = {
  items?: RawRow[];
  sources?: { id?: unknown; ok?: unknown }[];
};

export type DeepSourcesState = {
  items: ResearchItem[];
  state: "loading" | "ready" | "failed";
  /** 글을 못 준 기관 수 */
  failedSources: number;
};

const caches = new Map<number, { at: number; value: DeepSourcesState }>();
const inflights = new Map<number, Promise<DeepSourcesState>>();

function toItem(row: RawRow): ResearchItem | null {
  const url = typeof row.url === "string" ? row.url.trim() : "";
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (!url || !title) return null;
  const categories = Array.isArray(row.categories)
    ? (row.categories.filter((c): c is DeepReportCategoryId => typeof c === "string") as DeepReportCategoryId[])
    : [];
  const citations = Array.isArray(row.citations)
    ? (row.citations.filter((c): c is Citation => Boolean(c) && typeof c === "object" && typeof (c as Citation).quote === "string"))
    : [];
  return {
    id: typeof row.id === "string" && row.id ? row.id : url,
    source: typeof row.source === "string" && row.source ? row.source : "",
    title,
    url,
    at: typeof row.at === "string" ? row.at : "",
    categories,
    citations,
  };
}

function load(days: number): Promise<DeepSourcesState> {
  const cache = caches.get(days);
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.value);
  const pending = inflights.get(days);
  if (pending) return pending;
  const request = fetch(`/api/deep-report-sources?days=${days}`, { cache: "no-store" })
    .then((res) => (res.ok ? (res.json() as Promise<Payload>) : null))
    .then((json): DeepSourcesState => {
      const items = (json?.items ?? []).map(toItem).filter((item): item is ResearchItem => Boolean(item));
      const sources = json?.sources ?? [];
      const failedSources = sources.filter((s) => s && typeof s === "object" && s.ok === false).length;
      const state: DeepSourcesState = {
        items,
        state: sources.length > 0 && failedSources === sources.length ? "failed" : "ready",
        failedSources,
      };
      // 못 받은 결과는 기억하지 않는다 — 다음에 열면 바로 다시 시도한다
      if (state.state === "ready") caches.set(days, { at: Date.now(), value: state });
      return state;
    })
    .catch((): DeepSourcesState => ({ items: [], state: "failed", failedSources: 0 }))
    .finally(() => {
      inflights.delete(days);
    });
  inflights.set(days, request);
  return request;
}

export function useDeepReportSources(enabled = true, days = 30): DeepSourcesState {
  const [value, setValue] = useState<DeepSourcesState>(
    () => caches.get(days)?.value ?? { items: [], state: "loading", failedSources: 0 },
  );
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void load(days).then((next) => {
      if (alive) setValue(next);
    });
    return () => {
      alive = false;
    };
  }, [enabled, days]);
  return value;
}
