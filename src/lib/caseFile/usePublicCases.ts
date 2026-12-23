"use client";

import { useEffect, useState } from "react";
import type { PublicCaseListItem } from "@/lib/caseFile/publicCaseSearch";

const CACHE_MS = 60_000;
let cache: { at: number; items: PublicCaseListItem[] } | null = null;
let inflight: Promise<PublicCaseListItem[]> | null = null;

async function loadPublicCases(): Promise<PublicCaseListItem[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.items;
  if (inflight) return inflight;
  inflight = fetch("/api/cases/public")
    .then((res) => (res.ok ? res.json() : { items: [] }))
    .then((body: { items?: PublicCaseListItem[] }) => {
      const items = Array.isArray(body.items) ? body.items : [];
      cache = { at: Date.now(), items };
      return items;
    })
    .catch(() => [] as PublicCaseListItem[])
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** 검색어가 있을 때만 공개 사건 목록을 받는다(1분 기억). 못 받으면 빈 목록이다. */
export function usePublicCases(active: boolean): PublicCaseListItem[] {
  const [items, setItems] = useState<PublicCaseListItem[]>(() => cache?.items ?? []);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    void loadPublicCases().then((next) => {
      if (alive) setItems(next);
    });
    return () => {
      alive = false;
    };
  }, [active]);
  return items;
}
