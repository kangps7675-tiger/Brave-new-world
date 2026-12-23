"use client";

import { useEffect, useState } from "react";
import type { OfficialRecord } from "@/lib/officialRecords";

/**
 * 1등급 공식 원문(`/api/official-records?tier=1`)을 한 번 받아 사건 파일 여러 곳이 나눠 쓴다.
 * 사건마다 요청하지 않도록 모듈 안에 15분 캐시를 둔다.
 * 실패하면 빈 목록이다 — 화면은 「공식 원문 A4」 단추를 그리지 않는다.
 *
 * `useOfficialRecordsState`는 같은 캐시를 쓰면서 로딩·성공·실패를 구분한다(연결 요약판이
 * 실패를 0건으로 오인하지 않게). 기존 `useOfficialRecords`는 목록만 돌려준다.
 */
const TTL_MS = 15 * 60_000;
const FAIL_TTL_MS = 60_000;
let cache: { at: number; records: OfficialRecord[] } | null = null;
let failedAt = 0;
let inflight: Promise<{ records: OfficialRecord[]; ok: boolean }> | null = null;

export type OfficialRecordsLoadStatus = "loading" | "ok" | "unavailable";

function load(): Promise<{ records: OfficialRecord[]; ok: boolean }> {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve({ records: cache.records, ok: true });
  if (Date.now() - failedAt < FAIL_TTL_MS) return Promise.resolve({ records: [], ok: false });
  inflight ??= fetch("/api/official-records?tier=1")
    .then((res) => (res.ok ? (res.json() as Promise<{ ok?: boolean; records?: OfficialRecord[] }>) : null))
    .then((json) => {
      if (!json || json.ok === false || !Array.isArray(json.records)) {
        failedAt = Date.now();
        return { records: [] as OfficialRecord[], ok: false };
      }
      cache = { at: Date.now(), records: json.records };
      return { records: json.records, ok: true };
    })
    .catch(() => {
      failedAt = Date.now();
      return { records: [] as OfficialRecord[], ok: false };
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useOfficialRecordsState(enabled = true): {
  records: OfficialRecord[];
  status: OfficialRecordsLoadStatus;
} {
  const [state, setState] = useState<{ records: OfficialRecord[]; status: OfficialRecordsLoadStatus }>(() =>
    cache ? { records: cache.records, status: "ok" } : { records: [], status: "loading" },
  );
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    void load().then((outcome) => {
      if (alive) setState({ records: outcome.records, status: outcome.ok ? "ok" : "unavailable" });
    });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return state;
}

export function useOfficialRecords(enabled = true): OfficialRecord[] {
  return useOfficialRecordsState(enabled).records;
}
