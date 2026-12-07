"use client";

import { useCallback, useEffect, useState } from "react";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { mergeDocLists, recentDocsQuery, standingDocsQuery } from "@/lib/officialDocs/docWindows";

const REFRESH_MS = 5 * 60_000;

export type BriefData = {
  news: NewsStreamItem[];
  docs: PolledDoc[];
  /** 마지막으로 받은 시각. 아직 못 받았으면 null */
  fetchedAt: number | null;
  loading: boolean;
  /** 뉴스·문서 중 못 받은 쪽(있으면 화면에 그대로 알린다) */
  failed: { news: boolean; docs: boolean };
  /** 매분 갱신되는 지금 시각 — "몇 분 전" 표시를 계속 맞춘다 */
  now: number;
  refresh: () => void;
};

/**
 * 뉴스(/api/news-stream)와 공식 문서(/api/official-docs)를 5분마다, 그리고 탭으로 돌아올 때 다시 받는다.
 * 문서는 최근 180일과 함께 몇 해 전 조약·협정(서 있는 규범)을 따로 받아 합친다 — 관보·조약은 연관 근거라 과거 사례도 쓴다.
 * 실패한 쪽은 옛 값을 새 것처럼 보이지 않도록 비우지 않고 failed로 알린다(화면이 "갱신 실패"를 적는다).
 */
export function useKoreaBriefData(): BriefData {
  const [news, setNews] = useState<NewsStreamItem[]>([]);
  const [docs, setDocs] = useState<PolledDoc[]>([]);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState({ news: false, docs: false });
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    const [n, d, s] = await Promise.allSettled([
      fetch("/api/news-stream?lang=ko", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<NewsStreamPayload>) : Promise.reject(new Error(String(r.status))))),
      fetch(recentDocsQuery(180), { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<{ docs?: PolledDoc[] }>) : Promise.reject(new Error(String(r.status))))),
      fetch(standingDocsQuery(), { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<{ docs?: PolledDoc[] }>) : { docs: [] })),
    ]);
    if (n.status === "fulfilled") setNews([...(n.value.verified ?? []), ...(n.value.stateMedia ?? [])]);
    if (d.status === "fulfilled") {
      const recent = Array.isArray(d.value.docs) ? d.value.docs : [];
      const standing = s.status === "fulfilled" && Array.isArray(s.value.docs) ? s.value.docs : [];
      setDocs(mergeDocLists(recent, standing));
    }
    setFailed({ news: n.status === "rejected", docs: d.status === "rejected" });
    if (n.status === "fulfilled" || d.status === "fulfilled") setFetchedAt(Date.now());
    setNow(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const poll = setInterval(() => void load(), REFRESH_MS);
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  return { news, docs, fetchedAt, loading, failed, now, refresh: () => void load() };
}
