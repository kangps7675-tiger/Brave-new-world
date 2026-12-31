import { describe, expect, it } from "vitest";
import {
  EMPTY_CONVERGENCE_OBSERVATIONS,
  sameConvergenceObservations,
  stabilizeConvergenceObservations,
} from "@/components/globe/hooks/useExerciseConvergenceObservations";
import {
  buildConvergenceObservations,
  signalsFromExercises,
  signalsFromLiveItems,
  signalsFromNavarea,
  type ConvergenceObservation,
  type ConvergenceSignal,
} from "@/lib/exerciseConvergenceWatch";

/**
 * `useExerciseConvergenceObservations`는 15초 폴링마다 새 `aircraft`/`vessels`/`items` 참조를 받아
 * 같은 계산을 다시 한다. 결과 내용이 같으면 새 배열을 만들지 않고 직전 배열 참조를 그대로 돌려줘야
 * `IntelNewsSheet`의 memo가 풀리지 않는다. 반대로 시간창·연장 판정 경계나 실제 관측 변화는
 * 반드시 새 배열로 나와야 한다.
 */

const NOW = Date.parse("2026-12-25T12:00:00Z");
const HOUR = 3_600_000;

function threeAxisSignals(atMs: number): ConvergenceSignal[] {
  // 시간에 종속되지 않는 축(훈련·항행경고) + 창 경계에 둔 축(공식 경고)
  return [
    ...signalsFromExercises(
      [
        {
          id: "ex-1",
          titleKo: "해상 훈련",
          titleEn: "Maritime exercise",
          locationLabel: "East Sea sector A",
          lat: 35.5,
          lng: 129.5,
          active: true,
        },
      ],
      NOW,
    ),
    ...signalsFromNavarea([{ id: "nav-1", lat: 35.6, lng: 129.6, areaHint: "East Sea sector A", date: null }]),
    ...signalsFromLiveItems([
      {
        id: "warn-1",
        title: "Official warning: evacuate residents",
        lat: 35.4,
        lng: 129.4,
        place: "East Sea sector A",
        at: atMs,
      },
    ]),
  ];
}

describe("수렴 관측 결과 참조 안정화", () => {
  it("신호 배열을 새로 만들어 다시 계산해도 내용이 같으면 직전 배열 참조를 그대로 돌려준다", () => {
    const first = buildConvergenceObservations(threeAxisSignals(NOW - 3 * HOUR), { nowMs: NOW });
    // 폴링으로 새 배열이 들어온 상황 — 값은 같지만 참조는 모두 다르다
    const second = buildConvergenceObservations(threeAxisSignals(NOW - 3 * HOUR), { nowMs: NOW + 15_000 });
    expect(second).not.toBe(first);
    expect(sameConvergenceObservations(first, second)).toBe(true);

    const stable = stabilizeConvergenceObservations(first, second);
    expect(stable).toBe(first);
  });

  it("관측 내용이 바뀌면(축 추가) 새 배열을 돌려준다", () => {
    const base = threeAxisSignals(NOW - 3 * HOUR);
    const first = buildConvergenceObservations(base, { nowMs: NOW });
    // NOTAM(발사·탄착 위험) 축을 같은 권역에 추가 — 축 수는 3 → 4, 내용이 달라진다
    const withExtra: ConvergenceSignal[] = [
      ...base,
      ...signalsFromLiveItems([
        { id: "notam-1", title: "NOTAM: temporary danger area", lat: 35.45, lng: 129.45, at: NOW - 2 * HOUR },
      ]),
    ];
    const second = buildConvergenceObservations(withExtra, { nowMs: NOW });
    expect(second[0]!.axisCount).toBe(4);
    expect(sameConvergenceObservations(first, second)).toBe(false);
    expect(stabilizeConvergenceObservations(first, second)).toBe(second);
  });

  it("72시간 창 경계를 넘어 신호가 빠지면 같은 입력이라도 새 결과로 반영한다", () => {
    // 공식 경고 신호를 정확히 창 끝(now - 72h)에 둔다
    const signals = threeAxisSignals(NOW - 72 * HOUR);
    const inside = buildConvergenceObservations(signals, { nowMs: NOW });
    expect(inside).toHaveLength(1);
    expect(inside[0]!.axisCount).toBe(3);

    // 1ms만 지나도 그 신호는 창 밖 → 축이 2개로 줄어 관측 자체가 사라진다
    const past = buildConvergenceObservations(signals, { nowMs: NOW + 1 });
    expect(past).toHaveLength(0);
    expect(sameConvergenceObservations(inside, past)).toBe(false);
    expect(stabilizeConvergenceObservations(inside, past)).toBe(past);
    expect(stabilizeConvergenceObservations(EMPTY_CONVERGENCE_OBSERVATIONS, [])).toBe(
      EMPTY_CONVERGENCE_OBSERVATIONS,
    );
  });

  it("훈련 종료 예정일 경계가 지나면 연장 판정이 새 관측으로 선다", () => {
    const endsAt = new Date(NOW).toISOString();
    const signals = signalsFromExercises(
      [
        {
          id: "ex-boundary",
          titleKo: "기갑 훈련",
          titleEn: "Armoured exercise",
          locationLabel: "Central Asia range",
          lat: 45.0,
          lng: 65.0,
          endsAt,
          active: true,
        },
      ],
      NOW,
    );
    const before = buildConvergenceObservations(signals, { nowMs: NOW });
    expect(before).toHaveLength(0);

    const after = buildConvergenceObservations(
      signalsFromExercises(
        [
          {
            id: "ex-boundary",
            titleKo: "기갑 훈련",
            titleEn: "Armoured exercise",
            locationLabel: "Central Asia range",
            lat: 45.0,
            lng: 65.0,
            endsAt,
            active: true,
          },
        ],
        NOW + 1,
      ),
      { nowMs: NOW + 1 },
    );
    expect(after).toHaveLength(1);
    expect(after[0]!.exerciseExtended).toBe(true);
    expect(stabilizeConvergenceObservations(before, after)).toBe(after);
  });

  it("빈 결과가 이어지면 모듈 상수의 빈 배열을 그대로 쓴다", () => {
    const first: ConvergenceObservation[] = EMPTY_CONVERGENCE_OBSERVATIONS;
    expect(stabilizeConvergenceObservations(first, [])).toBe(first);
    expect(stabilizeConvergenceObservations(null, EMPTY_CONVERGENCE_OBSERVATIONS)).toBe(
      EMPTY_CONVERGENCE_OBSERVATIONS,
    );
  });
});
