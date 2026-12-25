"use client";

import { useEffect, useMemo, useState } from "react";
import { MAJOR_SCHEDULES } from "@/data/majorSchedules";
import type { StackItem } from "@/lib/incidentStack/build";
import { assessEscalation } from "@/lib/intel/escalationAssessment";
import {
  summarizeSituations,
  theaterChangesSince,
  verdictChangesSince,
  type SituationCase,
  type SituationSummary,
  type TheaterChangeSince,
  type VerdictChange,
} from "@/lib/intel/situationSummary";
import { assessTheaters, WARNING_LOOKBACK_MS, type TheaterWarning, type WarningSignal } from "@/lib/intel/theaterWarnings";
import { buildWatchSignals, buildWeekAgenda, type AgendaRow, type WatchSignal } from "@/lib/intel/watchAgenda";
import type { NavalActivityItem } from "@/lib/maritime/navalActivity";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import { newsTheaterFromCoords } from "@/lib/news/theaterMap";
import type { NewsStreamItem } from "@/lib/news/types";
import { rememberVerdicts, useVisitBaseline } from "@/components/intel/visitSession";
import { fetchClientJson } from "@/lib/clientJsonCache";

/** 평가에 넣는 사건 수 상한 — 판정 계산이 사건마다 기사 풀을 훑기 때문이다 */
export const INTEL_WATCH_CASE_LIMIT = 80;
/** 항행경보·훈련 자료를 다시 받는 간격 — 10분 */
const REFRESH_MS = 10 * 60_000;

type FeedState<T> = { rows: T[]; failed: boolean; loaded: boolean };

function useJsonFeed<T>(url: string, pick: (payload: unknown) => T[] | null): FeedState<T> {
  const [state, setState] = useState<FeedState<T>>({ rows: [], failed: false, loaded: false });
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        // 지구본 지오피드 폴러와 같은 주소(훈련) — 15초 안의 같은 요청은 공유 캐시에서 쓴다
        const json = await fetchClientJson<unknown>(url, { ttlMs: 15_000 });
        if (!json) throw new Error("unavailable");
        const rows = pick(json);
        if (!rows) throw new Error("shape");
        if (alive) setState({ rows, failed: false, loaded: true });
      } catch {
        // 못 받았으면 지난 값을 지우지 않고 「못 받음」만 표시한다
        if (alive) setState((prev) => ({ ...prev, failed: true, loaded: true }));
      }
    };
    void load();
    const t = window.setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
    // pick은 호출하는 쪽에서 고정 함수로 넘긴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return state;
}

function pickNaval(payload: unknown): NavalActivityItem[] | null {
  const items = (payload as { items?: unknown })?.items;
  return Array.isArray(items) ? (items as NavalActivityItem[]) : null;
}

function pickExercises(payload: unknown): MilitaryExercise[] | null {
  const rows = (payload as { exercises?: unknown })?.exercises;
  return Array.isArray(rows) ? (rows as MilitaryExercise[]) : null;
}

export type IntelCase = SituationCase & { theater: WarningSignal["theater"] };

export type IntelWatch = {
  cases: IntelCase[];
  theaters: TheaterWarning[];
  summary: SituationSummary;
  watchSignals: WatchSignal[];
  agenda: AgendaRow[];
  /** 지난 확인 시각. 첫 방문이면 null, 아직 못 읽었으면 undefined */
  baseline: number | null | undefined;
  verdictChanges: VerdictChange[];
  theaterChanges: TheaterChangeSince[];
  /** 항행경보·함대 이동을 이번에 못 받았나 */
  navalFailed: boolean;
  /** 훈련 일정을 이번에 못 받았나 */
  exercisesFailed: boolean;
  now: number;
};

/**
 * 징후 평가·주시 신호·이번 주 일정·상황 요약에 필요한 값을 한 번에 만든다.
 * 웹 상단 요약 바와 폰 사건 탭이 같은 값을 쓴다.
 *
 * 사건 계단은 제목·본문만으로 매긴다. 사건 카드에서 위성 열점·통신 축으로 올린 계단과는
 * 다를 수 있다 — 이 평가는 그 축을 미확인으로 두고 낮게 잡는다.
 */
export function useIntelWatch(items: readonly StackItem[], newsPool: readonly NewsStreamItem[]): IntelWatch {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const naval = useJsonFeed("/api/naval-activity?lang=ko&limit=400", pickNaval);
  const exercises = useJsonFeed("/api/military-exercises", pickExercises);
  const visit = useVisitBaseline();

  const physical = useFlashPhysical(items);

  const { cases, signals } = useMemo(() => {
    const cutoff = Date.now() - WARNING_LOOKBACK_MS;
    const newest = items
      .filter((item) => Number.isFinite(item.at) && item.at >= cutoff)
      .slice()
      .sort((a, b) => b.at - a.at)
      .slice(0, INTEL_WATCH_CASE_LIMIT);
    const caseRows: IntelCase[] = [];
    const signalRows: WarningSignal[] = [];
    for (const item of newest) {
      const verdict = flashVerdictFor(item, newsPool, undefined, physical);
      const grade = assessEscalation({
        title: [item.title, item.titleEn].filter(Boolean).join(" "),
        body: item.detail ?? item.detailEn ?? item.liveua?.bodyKo ?? item.liveua?.body ?? null,
      });
      const theater =
        Number.isFinite(item.lat) && Number.isFinite(item.lng) && !(item.lat === 0 && item.lng === 0)
          ? newsTheaterFromCoords(item.lat, item.lng)
          : "global";
      caseRows.push({
        id: item.id,
        title: item.title,
        at: item.at,
        verdict: verdict.info.verdict,
        kind: grade.kind,
        level: grade.level,
        theater,
      });
      signalRows.push({
        id: item.id,
        theater,
        at: item.at,
        title: item.title,
        kind: grade.kind,
        level: grade.level,
        label: grade.label,
        independentCount: verdict.info.independentCount,
        sources: verdict.info.sources,
        docs: verdict.docs.map((d) => ({ title: d.title, url: d.sourceUrl })),
      });
    }
    return { cases: caseRows, signals: signalRows };
  }, [items, newsPool, physical]);

  useEffect(() => {
    rememberVerdicts(cases);
  }, [cases]);

  const theaters = useMemo(() => assessTheaters(signals, now), [signals, now]);
  const baseline = visit?.baseline;
  const summary = useMemo(
    () => summarizeSituations(cases, baseline ?? null, visit?.verdicts ?? null),
    [cases, baseline, visit],
  );
  const verdictChanges = useMemo(() => verdictChangesSince(visit?.verdicts ?? null, cases), [visit, cases]);
  const theaterChanges = useMemo(() => theaterChangesSince(theaters, baseline ?? null), [theaters, baseline]);
  const watchSignals = useMemo(
    () => buildWatchSignals({ now, schedules: MAJOR_SCHEDULES, exercises: exercises.rows, naval: naval.rows }),
    [now, exercises.rows, naval.rows],
  );
  const agenda = useMemo(
    () => buildWeekAgenda({ now, schedules: MAJOR_SCHEDULES, exercises: exercises.rows, cases }),
    [now, exercises.rows, cases],
  );

  return {
    cases,
    theaters,
    summary,
    watchSignals,
    agenda,
    baseline: visit === undefined ? undefined : visit.baseline,
    verdictChanges,
    theaterChanges,
    navalFailed: naval.failed,
    exercisesFailed: exercises.failed,
    now,
  };
}
