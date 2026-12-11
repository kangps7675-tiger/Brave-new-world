"use client";

/**
 * 장기 사안 자료 받기 — 모바일(`MobileIssueDossier`, `MobileDeepReportView`)이 쓴다.
 * 웹 `IssueDossier` 안에 같은 받기 코드가 따로 있다. 둘은 같은 API를 같은 방식으로 읽으니, 고칠 때는 함께 맞춘다.
 *
 *  - `/api/issues`: 이번 달 목록(`lineup`)과 사안마다 쌓인 자료 수
 *  - `/api/issues?id=…&since=…`: 사안 하나의 보고서 재료. since는 이 기기에서 그 사안을 마지막으로 본 시각
 *  - `/api/issues/summary?id=…&lang=…`: 짧은 AI 요약. 없으면 null(화면은 칸을 숨긴다)
 */

import { useEffect, useState } from "react";
import { DEFAULT_LINEUP, issueById, type IssueDef } from "@/lib/issues/registry";
import type { Lineup } from "@/lib/issues/lineup";
import type { IssueReport, IssueSummaryRow } from "@/lib/issues/report";
import type { IssueSummary } from "@/lib/issues/summary";
import { lastSeenOf, markSeen } from "@/lib/issues/seen";

export type IssueReportLoad =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "error" }
  | { state: "ok"; report: IssueReport; seenBefore: string | null };

/** 사안 하나의 보고서. 받으면 이 사안을 본 시각을 기기에 남긴다(다음 「지난번 이후」의 기준) */
export function useIssueReport(issueId: string): IssueReportLoad {
  const [loaded, setLoaded] = useState<IssueReportLoad>({ state: "loading" });
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const seenBefore = lastSeenOf(issueId);
    setLoaded({ state: "loading" });
    const q = new URLSearchParams({ id: issueId });
    if (seenBefore) q.set("since", seenBefore);
    fetch(`/api/issues?${q.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Partial<IssueReport> & { missing?: boolean }>) : null))
      .then((json) => {
        if (!alive) return;
        if (!json) return setLoaded({ state: "error" });
        if (json.missing || !Array.isArray(json.timeline)) return setLoaded({ state: "missing" });
        setLoaded({ state: "ok", report: json as IssueReport, seenBefore });
        markSeen(issueId, new Date().toISOString());
      })
      .catch(() => {
        if (alive) setLoaded({ state: "error" });
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [issueId]);
  return loaded;
}

export type IssueIndex = {
  /** 이번 달 목록. 받기 전이나 실패하면 null(화면은 `DEFAULT_LINEUP`을 쓴다) */
  lineup: Lineup | null;
  /** 사안마다 쌓인 자료 수. 받기 전이나 실패하면 빈 배열 */
  issues: IssueSummaryRow[];
  /** 자료 표가 아직 없어 빈 값을 받았는지 */
  missing: boolean;
};

/** 이번 달 장기 사안 목록과 사안별 자료 수 */
export function useIssueIndex(): IssueIndex {
  const [index, setIndex] = useState<IssueIndex>({ lineup: null, issues: [], missing: false });
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    fetch("/api/issues", { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ lineup?: Lineup | null; issues?: IssueSummaryRow[]; missing?: boolean }>) : null))
      .then((json) => {
        if (!alive || !json) return;
        setIndex({
          lineup: json.lineup && Array.isArray(json.lineup.entries) ? json.lineup : null,
          issues: Array.isArray(json.issues) ? json.issues : [],
          missing: Boolean(json.missing),
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
      controller.abort();
    };
  }, []);
  return index;
}

/** 이번 달 장기 사안 목록만. 받기 전이나 실패하면 null */
export function useIssueLineup(): Lineup | null {
  return useIssueIndex().lineup;
}

/** 목록 순서의 사안들(받기 전에는 기본 목록) */
export function lineupIssues(lineup: Lineup | null): IssueDef[] {
  if (!lineup) return [...DEFAULT_LINEUP];
  return lineup.entries.map((entry) => issueById(entry.id)).filter((row): row is IssueDef => row !== null);
}

/** 짧은 AI 요약. 키 없음·자료 부족·실패면 null */
export function useIssueSummary(issueId: string, en: boolean): IssueSummary | null {
  const [summary, setSummary] = useState<IssueSummary | null>(null);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setSummary(null);
    const q = new URLSearchParams({ id: issueId, lang: en ? "en" : "ko" });
    fetch(`/api/issues/summary?${q.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ ok?: boolean; summary?: IssueSummary }>) : null))
      .then((json) => {
        if (alive && json?.ok && json.summary && Array.isArray(json.summary.sentences)) setSummary(json.summary);
      })
      .catch(() => {});
    return () => {
      alive = false;
      controller.abort();
    };
  }, [issueId, en]);
  return summary;
}
