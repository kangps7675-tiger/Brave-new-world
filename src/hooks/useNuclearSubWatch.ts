"use client";

import { useEffect, useMemo, useState } from "react";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { NewsStreamItem } from "@/lib/news/types";
import { collectNuclearSubWatch, type NuclearSubWatchItem } from "@/lib/nuclearSubWatch";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 미·중·러 3대 핵잠 공개 확인 감시 — 기존 공개 API 두 곳만 읽는다.
 *  - `/api/official-docs?days=7&limit=200` : 국방부·해군·통합막료감부 등 공식 문서
 *  - `/api/news-stream` : 확인 매체 보도(공식 발표·공개 위성 근거가 있는 글만 규칙이 고른다)
 * 추가 유료 API 호출 0. 두 요청은 모듈 캐시(5분)로 공유한다.
 * 지구본 마커와 상태 칩이 각각 이 훅을 불러도 네트워크 요청은 한 번이다.
 */

const TTL_MS = 5 * 60_000;
const FAILURE_TTL_MS = 60_000;
const TICK_MS = 30_000;

type FeedSnapshot = {
  at: number;
  docs: PolledDoc[];
  news: NewsStreamItem[];
  docsOk: boolean;
  newsOk: boolean;
};

let cache: FeedSnapshot | null = null;
let inflight: Promise<FeedSnapshot> | null = null;

async function fetchJson(url: string): Promise<unknown> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

function docsFromPayload(raw: unknown): PolledDoc[] {
  if (!raw || typeof raw !== "object") return [];
  const docs = (raw as { docs?: unknown }).docs;
  if (!Array.isArray(docs)) return [];
  const out: PolledDoc[] = [];
  for (const row of docs) {
    if (!row || typeof row !== "object") continue;
    const doc = row as Partial<PolledDoc>;
    if (typeof doc.id !== "string" || typeof doc.url !== "string" || typeof doc.title !== "string") continue;
    out.push(doc as PolledDoc);
  }
  return out;
}

function newsFromPayload(raw: unknown): NewsStreamItem[] {
  if (!raw || typeof raw !== "object") return [];
  const payload = raw as Record<string, unknown>;
  const rows: unknown[] = [];
  for (const key of ["verified", "stateMedia", "hero", "flashHeroes"]) {
    const value = payload[key];
    if (Array.isArray(value)) rows.push(...value);
    else if (value && typeof value === "object") rows.push(value);
  }
  const seen = new Set<string>();
  const out: NewsStreamItem[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Partial<NewsStreamItem>;
    if (
      typeof item.id !== "string" ||
      typeof item.title !== "string" ||
      typeof item.link !== "string" ||
      typeof item.pubDate !== "string" ||
      typeof item.source !== "string"
    ) {
      continue;
    }
    const key = `${item.id}|${item.link}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item as NewsStreamItem);
  }
  return out;
}

function loadFeeds(): Promise<FeedSnapshot> {
  if (cache && Date.now() - cache.at < (cache.docsOk || cache.newsOk ? TTL_MS : FAILURE_TTL_MS)) {
    return Promise.resolve(cache);
  }
  if (inflight) return inflight;
  inflight = Promise.all([
    fetchJson("/api/official-docs?days=7&limit=200"),
    fetchJson("/api/news-stream"),
  ])
    .then(([docsRaw, newsRaw]) => {
      const docs = docsFromPayload(docsRaw);
      const news = newsFromPayload(newsRaw);
      const snap: FeedSnapshot = {
        at: Date.now(),
        docs,
        news,
        docsOk: docsRaw !== null && Array.isArray((docsRaw as { docs?: unknown }).docs),
        newsOk: newsRaw !== null && news.length > 0,
      };
      cache = snap;
      return snap;
    })
    .catch(() => {
      const snap: FeedSnapshot = { at: Date.now(), docs: [], news: [], docsOk: false, newsOk: false };
      cache = snap;
      return snap;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export type UseNuclearSubWatchResult = {
  loaded: boolean;
  complete: boolean;
  records: NuclearSubWatchItem[];
  visible: NuclearSubWatchItem[];
  expiredCount: number;
  now: number;
};

export function useNuclearSubWatch(enabled = true): UseNuclearSubWatchResult {
  const [snapshot, setSnapshot] = useState<FeedSnapshot | null>(() => cache);
  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void loadFeeds().then((snap) => {
      if (!alive) return;
      setSnapshot(snap);
      setNow(Date.now());
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    return visibleInterval(() => setNow(Date.now()), TICK_MS);
  }, [enabled]);

  return useMemo(() => {
    if (!enabled || !snapshot) {
      return { loaded: false, complete: false, records: [], visible: [], expiredCount: 0, now };
    }
    const clock = now > 0 ? now : snapshot.at;
    const collected = collectNuclearSubWatch({ docs: snapshot.docs, news: snapshot.news, now: clock });
    return {
      loaded: true,
      complete: snapshot.docsOk && snapshot.newsOk,
      records: collected.records,
      visible: collected.visible,
      expiredCount: collected.expiredCount,
      now: clock,
    };
  }, [enabled, snapshot, now]);
}
