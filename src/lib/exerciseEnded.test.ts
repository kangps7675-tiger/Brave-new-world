import { describe, expect, it } from "vitest";
import {
  dropEndedExercises,
  dropEndedWarningZones,
  exerciseEndMs,
  isExerciseEnded,
  isWarningZoneEnded,
} from "./exerciseEnded";
import type { MilitaryWarningZone } from "./militaryZonePolygons";

const at = (iso: string) => Date.parse(iso);

describe("끝난 훈련 판별", () => {
  it("날짜만 적힌 끝은 그 날 끝까지 진행 중이다", () => {
    expect(isExerciseEnded({ endsAt: "2026-12-24" }, at("2026-12-24T23:00:00Z"))).toBe(false);
    expect(isExerciseEnded({ endsAt: "2026-12-24" }, at("2026-12-25T00:00:01Z"))).toBe(true);
  });

  it("시각이 적힌 끝은 그 시각이 지나면 끝났다", () => {
    expect(isExerciseEnded({ endsAt: "2026-12-24T06:00:00Z" }, at("2026-12-24T05:59:00Z"))).toBe(false);
    expect(isExerciseEnded({ endsAt: "2026-12-24T06:00:00Z" }, at("2026-12-24T06:01:00Z"))).toBe(true);
  });

  it("끝나는 날을 모르거나 읽을 수 없으면 끝났다고 보지 않는다", () => {
    expect(isExerciseEnded({ endsAt: null }, at("2030-01-01T00:00:00Z"))).toBe(false);
    expect(isExerciseEnded({ endsAt: "곧 끝남" }, at("2030-01-01T00:00:00Z"))).toBe(false);
    expect(exerciseEndMs(undefined)).toBeNull();
  });

  it("끝난 것만 빼고, 빠지는 게 없으면 같은 배열을 돌려준다", () => {
    const list = [
      { id: "a", endsAt: "2026-09-11" },
      { id: "b", endsAt: "2027-01-01" },
      { id: "c", endsAt: null },
    ];
    const now = at("2026-12-25T00:00:00Z");
    expect(dropEndedExercises(list, now).map((x) => x.id)).toEqual(["b", "c"]);
    const live = [list[1]!, list[2]!];
    expect(dropEndedExercises(live, now)).toBe(live);
  });
});

function zone(schedule: Partial<MilitaryWarningZone["schedule"]>): Pick<MilitaryWarningZone, "schedule"> {
  return { schedule: { fromIso: null, toIso: null, cancelIso: null, raw: "", note: null, ...schedule } };
}

describe("끝난 훈련 통제구역 판별", () => {
  const now = at("2026-12-25T00:00:00Z");
  it("취소 시각이 지났으면 끝났다", () => {
    expect(isWarningZoneEnded(zone({ cancelIso: "2026-12-20T00:00:00Z" }), now)).toBe(true);
  });
  it("종료 시각이 지났고 반복 일정이 없으면 끝났다", () => {
    expect(isWarningZoneEnded(zone({ toIso: "2026-12-24T12:00:00Z" }), now)).toBe(true);
    expect(isWarningZoneEnded(zone({ toIso: "2026-12-26T12:00:00Z" }), now)).toBe(false);
  });
  it("반복 일정이 있으면 종료 시각만으로 내리지 않는다", () => {
    expect(isWarningZoneEnded(zone({ toIso: "2026-12-24T12:00:00Z", note: "매일" }), now)).toBe(false);
  });
  it("시각을 못 읽은 구역은 그대로 둔다", () => {
    expect(isWarningZoneEnded(zone({}), now)).toBe(false);
    const zs = [zone({}) as MilitaryWarningZone];
    expect(dropEndedWarningZones(zs, now)).toBe(zs);
  });
});
