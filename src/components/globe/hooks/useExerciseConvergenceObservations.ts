"use client";

/**
 * 훈련 연장 · 다중 축 수렴 관측 훅.
 *
 * 지구본·시그널 탭이 이미 쓰는 자료를 그대로 모아 순수 함수(`exerciseConvergenceWatch`)에 넘긴다.
 *  - `?all=1` 훈련 목록만 10분 TTL로 한 번 더 읽는다(무료 라우트). 종료 예정일이 지난 기록을
 *    봐야 "훈련 연장(철수 미확인)"을 판정할 수 있어서다. 기본 목록은 끝난 훈련을 이미 뺀다.
 *  - 군용기·군함·항행경고·속보는 부모가 이미 받아 둔 상태를 그대로 쓴다(추가 폴링 없음).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { StackItem } from "@/lib/incidentStack/build";
import {
  buildConvergenceObservations,
  signalsFromExercises,
  signalsFromForceConcentration,
  signalsFromLiveItems,
  signalsFromNavarea,
  type ConvergenceObservation,
} from "@/lib/exerciseConvergenceWatch";

const EXERCISES_ALL_TTL_MS = 10 * 60_000;

/** 비활성·결과 없음일 때 늘 같은 빈 배열을 돌려준다 */
export const EMPTY_CONVERGENCE_OBSERVATIONS: ConvergenceObservation[] = [];

let allExercisesCache: { at: number; list: MilitaryExercise[] } | null = null;

export function mergeExerciseRecords(
  current: readonly MilitaryExercise[],
  all: readonly MilitaryExercise[],
): MilitaryExercise[] {
  const byId = new Map<string, MilitaryExercise>();
  for (const ex of current) byId.set(ex.id, ex);
  for (const ex of all) if (!byId.has(ex.id)) byId.set(ex.id, ex);
  return [...byId.values()];
}

export function buildConvergenceFromState(args: {
  nowMs: number;
  exercises: readonly MilitaryExercise[];
  navarea: readonly NavareaFeaturePoint[];
  aircraft: readonly MilitaryAircraft[];
  vessels: readonly AisVessel[];
  items: readonly StackItem[];
}): ConvergenceObservation[] {
  const exerciseSignals = signalsFromExercises(
    args.exercises.map((ex) => ({
      id: ex.id,
      titleKo: ex.title,
      titleEn: ex.title,
      locationLabel: ex.locationLabel ?? ex.title ?? null,
      lat: ex.lat,
      lng: ex.lng,
      startsAt: ex.startsAt,
      endsAt: ex.endsAt,
      announcedAt: ex.announcedAt,
      active: ex.active,
    })),
    args.nowMs,
  );
  const navareaSignals = signalsFromNavarea(args.navarea);
  const forceSignals = signalsFromForceConcentration({
    aircraft: args.aircraft
      .filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng))
      .map((a) => ({ id: a.id, lat: a.lat, lng: a.lng })),
    vessels: args.vessels
      .filter((v) => v.category === "military" && Number.isFinite(v.lat) && Number.isFinite(v.lng))
      .map((v) => ({ id: v.id, lat: v.lat, lng: v.lng })),
  });
  const itemSignals = signalsFromLiveItems(
    args.items.map((it) => ({
      id: it.id,
      title: it.title,
      titleEn: it.titleEn ?? null,
      detail: it.detail ?? null,
      detailEn: it.detailEn ?? null,
      lat: it.lat,
      lng: it.lng,
      place: it.place,
      at: it.at,
    })),
  );
  return buildConvergenceObservations(
    [...exerciseSignals, ...navareaSignals, ...forceSignals, ...itemSignals],
    { nowMs: args.nowMs },
  );
}

/**
 * 두 관측 목록이 화면에 보여 줄 내용까지 같은가. `buildConvergenceFromState`는 폴링 때마다
 * 새 객체·새 배열을 만들기 때문에 참조 비교로는 같음을 알 수 없다.
 */
export function sameConvergenceObservations(
  a: readonly ConvergenceObservation[],
  b: readonly ConvergenceObservation[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.id !== y.id ||
      x.centerLat !== y.centerLat ||
      x.centerLng !== y.centerLng ||
      x.labelKo !== y.labelKo ||
      x.labelEn !== y.labelEn ||
      x.axisCount !== y.axisCount ||
      x.exerciseExtended !== y.exerciseExtended ||
      x.titleKo !== y.titleKo ||
      x.titleEn !== y.titleEn ||
      x.textKo !== y.textKo ||
      x.textEn !== y.textEn
    ) {
      return false;
    }
    if (x.axes.length !== y.axes.length) return false;
    for (let j = 0; j < x.axes.length; j += 1) {
      if (x.axes[j] !== y.axes[j]) return false;
    }
    if (x.extendedExercises.length !== y.extendedExercises.length) return false;
    for (let j = 0; j < x.extendedExercises.length; j += 1) {
      const p = x.extendedExercises[j]!;
      const q = y.extendedExercises[j]!;
      if (
        p.id !== q.id ||
        p.titleKo !== q.titleKo ||
        p.titleEn !== q.titleEn ||
        p.endsAt !== q.endsAt ||
        p.labelKo !== q.labelKo ||
        p.labelEn !== q.labelEn
      ) {
        return false;
      }
    }
    if (x.evidence.length !== y.evidence.length) return false;
    for (let j = 0; j < x.evidence.length; j += 1) {
      const p = x.evidence[j]!;
      const q = y.evidence[j]!;
      if (p.axis !== q.axis || p.titleKo !== q.titleKo || p.titleEn !== q.titleEn || p.at !== q.at) {
        return false;
      }
    }
  }
  return true;
}

/**
 * 내용이 같으면 직전 배열 참조를 그대로 돌려준다 — 하위 memo(`IntelNewsSheet` 등)가
 * 15초 폴링마다 헛되이 풀리지 않게 한다. 내용이 하나라도 다르면 새 배열을 쓴다.
 */
export function stabilizeConvergenceObservations(
  prev: readonly ConvergenceObservation[] | null | undefined,
  next: ConvergenceObservation[],
): ConvergenceObservation[] {
  if (prev && sameConvergenceObservations(prev, next)) return prev as ConvergenceObservation[];
  return next;
}

export function useExerciseConvergenceObservations(args: {
  enabled: boolean;
  exercises: readonly MilitaryExercise[];
  navarea: readonly NavareaFeaturePoint[];
  aircraft: readonly MilitaryAircraft[];
  vessels: readonly AisVessel[];
  items: readonly StackItem[];
}): ConvergenceObservation[] {
  const { enabled, exercises, navarea, aircraft, vessels, items } = args;
  const [allExercises, setAllExercises] = useState<MilitaryExercise[]>(
    () => allExercisesCache?.list ?? [],
  );

  useEffect(() => {
    if (!enabled) return undefined;
    if (allExercisesCache && Date.now() - allExercisesCache.at < EXERCISES_ALL_TTL_MS) {
      setAllExercises(allExercisesCache.list);
      return undefined;
    }
    let alive = true;
    fetch("/api/military-exercises?all=1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { exercises?: MilitaryExercise[] } | null) => {
        if (!alive || !data || !Array.isArray(data.exercises)) return;
        allExercisesCache = { at: Date.now(), list: data.exercises };
        setAllExercises(data.exercises);
      })
      .catch(() => {
        // 못 받으면 지금 가진 목록만으로 판정한다 — 지어내지 않는다
      });
    return () => {
      alive = false;
    };
  }, [enabled]);

  // 입력 배열 참조가 바뀔 때마다 지금 시각(Date.now())으로 다시 계산한다. 계산을 건너뛰지 않으므로
  // 신호가 72시간 창 밖으로 밀려나거나 훈련 종료 예정일이 지나 연장 판정이 바뀌는 경계도 놓치지 않는다.
  const next = useMemo(() => {
    if (!enabled) return EMPTY_CONVERGENCE_OBSERVATIONS;
    const merged = allExercises.length > 0 ? mergeExerciseRecords(exercises, allExercises) : [...exercises];
    return buildConvergenceFromState({
      nowMs: Date.now(),
      exercises: merged,
      navarea,
      aircraft,
      vessels,
      items,
    });
  }, [enabled, exercises, allExercises, navarea, aircraft, vessels, items]);

  const stableRef = useRef<ConvergenceObservation[] | null>(null);
  const stable = stabilizeConvergenceObservations(stableRef.current, next);
  stableRef.current = stable;
  return stable;
}
