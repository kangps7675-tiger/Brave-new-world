"use client";

import { useEffect, useState } from "react";
import type { OfficialRecord } from "@/lib/officialRecords";

/**
 * 1등급 공식 원문(`/api/official-records?tier=1`)을 한 번 받아 사건 파일 여러 곳이 나눠 쓴다.
 * 사건마다 요청하지 않도록 모듈 안에 15분 캐시를 둔다.
 * 실패하면 빈 목록이다 — 화면은 「공식 원문 A4」 단추를 그리지 않는다.
 */
const TTL_MS = 15 * 60_000;
const FAIL_TTL_MS = 60_000;
let cache: { at: number; records: OfficialRecord[] } | null = null;
let failedAt = 0;
let inflight: Promise<OfficialRecord[]> | null = null;

function load(): Promise<OfficialRecord[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.records);
  if (Date.now() - failedAt < FAIL_TTL_MS) return Promise.resolve([]);
  inflight ??= fetch("/api/official-records?tier=1")
    .then((res) => (res.ok ? (res.json() as Promise<{ ok?: boolean; records?: OfficialRecord[] }>) : null))
    .then((json) => {
      if (!json || json.ok === false || !Array.isArray(json.records)) {
        failedAt = Date.now();
        return [] as OfficialRecord[];
      }
      cache = { at: Date.now(), records: json.records };
      return json.records;
    })
    .catch(() => {
      failedAt = Date.now();
      return [] as OfficialRecord[];
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useOfficialRecords(enabled = true): OfficialRecord[] {
  const [records, setRecords] = useState<OfficialRecord[]>(() => cache?.records ?? []);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    void load().then((rows) => {
      if (alive) setRecords(rows);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return records;
}
