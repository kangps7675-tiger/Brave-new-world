"use client";

import { useEffect, useState } from "react";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { mergeDocLists, recentDocsQuery, standingDocsQuery } from "@/lib/officialDocs/docWindows";

/**
 * 워커가 모은 공식 문서(`/api/official-docs`)를 한 번 받아 모든 속보 카드가 나눠 쓴다.
 * 최근 30일 문서와 함께, 몇 해 전 조약·협정(서 있는 규범)을 따로 받아 합친다 — 오래된 조약이 오늘 사건의 배경으로 붙을 수 있게.
 * 속보 카드마다 요청하지 않도록 모듈 안에 15분 캐시를 둔다. 실패하면 빈 목록(화면은 그 칸만 안 보인다).
 * 서 있는 규범 요청만 실패하면 최근 목록으로 계속한다.
 */
const TTL_MS = 15 * 60_000;
let cache: { at: number; docs: PolledDoc[] } | null = null;
let inflight: Promise<PolledDoc[]> | null = null;

const getDocs = (path: string): Promise<PolledDoc[]> =>
  fetch(path)
    .then((res) => (res.ok ? (res.json() as Promise<{ docs?: PolledDoc[] }>) : { docs: [] }))
    .then((json) => (Array.isArray(json.docs) ? json.docs : []))
    .catch(() => [] as PolledDoc[]);

function load(): Promise<PolledDoc[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.docs);
  inflight ??= Promise.all([getDocs(recentDocsQuery(30)), getDocs(standingDocsQuery())])
    .then(([recent, standing]) => {
      const docs = mergeDocLists(recent, standing);
      cache = { at: Date.now(), docs };
      return docs;
    })
    .catch(() => [] as PolledDoc[])
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function usePolledOfficialDocs(enabled = true): PolledDoc[] {
  const [docs, setDocs] = useState<PolledDoc[]>(() => cache?.docs ?? []);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void load().then((rows) => {
      if (alive) setDocs(rows);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return docs;
}
