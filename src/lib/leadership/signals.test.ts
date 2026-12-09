import { describe, expect, it } from "vitest";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import {
  AIRSPACE_BOX,
  countAircraftInBox,
  exercisesForCountry,
  lastDroneNight,
  strikesForCountry,
  type StrikeLike,
} from "./signals";

/**
 * 물리 움직임 고르기.
 *
 * 여기서 틀리면 다른 나라 훈련이 이 사람 대조표에 앉는다.
 * 상자 밖 기체는 빼고, 최근 것이 아니면 빼고, 행위자가 다르면 빼는 것만 본다.
 */

const NOW = Date.parse("2026-12-09T09:00:00Z");

function exercise(overrides: Partial<MilitaryExercise>): MilitaryExercise {
  return {
    id: "ex-1",
    title: "훈련",
    summary: null,
    actors: ["us"],
    coalition: null,
    theater: null,
    lat: null,
    lng: null,
    geojson: null,
    startsAt: "2026-12-01",
    endsAt: null,
    announcedAt: null,
    confidence: "announced",
    sources: [],
    rfGapNote: null,
    active: true,
    ingestedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

function strike(overrides: Partial<StrikeLike["incident"]>): StrikeLike {
  return {
    incident: {
      id: "s1",
      occurredAt: "2026-12-08T08:49:00Z",
      place: "Strait of Hormuz",
      region: "IO",
      typeName: "Attack",
      ...overrides,
    },
  };
}

describe("군용기 상자", () => {
  it("상자 안 기체만 세고 핵심 작전 기종을 따로 센다", () => {
    const count = countAircraftInBox(
      [
        { lat: 37.5, lng: 127, role: "combat" },
        { lat: 35, lng: 129, role: "tanker" },
        { lat: 35, lng: 129, role: "other" },
        { lat: 51, lng: 0, role: "combat" },
      ],
      AIRSPACE_BOX.kr,
    );
    expect(count).toEqual({ total: 3, core: 2 });
  });

  it("상자가 없는 나라는 0대로 둔다", () => {
    expect(countAircraftInBox([{ lat: 0, lng: 0, role: "combat" }], undefined)).toEqual({ total: 0, core: 0 });
  });

  it("상자는 위도·경도 순서가 뒤집히지 않는다", () => {
    for (const [country, box] of Object.entries(AIRSPACE_BOX)) {
      expect(box!.s, country).toBeLessThan(box!.n);
      expect(box!.w, country).toBeLessThan(box!.e);
    }
  });
});

describe("군사훈련 고르기", () => {
  it("행위자가 이 나라인 훈련만 남긴다", () => {
    const rows = exercisesForCountry(
      [
        exercise({ id: "kr", actors: ["rok", "us"] }),
        exercise({ id: "cn", actors: ["cn"] }),
        exercise({ id: "nato", actors: ["nato"] }),
      ],
      "kr",
      { days: 30, now: NOW },
    );
    expect(rows.map((row) => row.id)).toEqual(["kr"]);
  });

  it("기간 밖 훈련은 뺀다", () => {
    const rows = exercisesForCountry(
      [exercise({ id: "old", startsAt: "2026-08-01" }), exercise({ id: "new", startsAt: "2026-12-05" })],
      "us",
      { days: 30, now: NOW },
    );
    expect(rows.map((row) => row.id)).toEqual(["new"]);
  });

  it("행위자 코드가 없는 나라는 빈 목록", () => {
    expect(exercisesForCountry([exercise({ actors: ["us"] })], "de", { days: 30, now: NOW })).toEqual([]);
  });
});

describe("해상 피격 고르기", () => {
  it("호르무즈 사건은 이란과 UAE 모두에 붙는다", () => {
    const rows = [strike({ id: "hormuz" })];
    expect(strikesForCountry(rows, "ir", { days: 90, now: NOW })).toHaveLength(1);
    expect(strikesForCountry(rows, "ae", { days: 90, now: NOW })).toHaveLength(1);
  });

  it("아덴만 사건은 걸프 국가에 붙이지 않는다", () => {
    const rows = [strike({ id: "aden", place: "Gulf of Aden" })];
    expect(strikesForCountry(rows, "ir", { days: 90, now: NOW })).toEqual([]);
    expect(strikesForCountry(rows, "ae", { days: 90, now: NOW })).toEqual([]);
  });

  it("바다가 없는 나라는 빈 목록", () => {
    expect(strikesForCountry([strike({})], "kr", { days: 90, now: NOW })).toEqual([]);
  });
});

describe("야간 공습", () => {
  it("가장 마지막 밤을 고른다", () => {
    const night = lastDroneNight({
      mapa: {
        nights: [
          { day: "2026-12-07", launched: 100, shotDown: 80 },
          { day: "2026-12-08", launched: 210, shotDown: 190, totalObjects: 400 },
        ],
      },
    });
    expect(night).toEqual({ day: "2026-12-08", launched: 210, shotDown: 190, totalObjects: 400 });
  });

  it("자료가 없으면 null", () => {
    expect(lastDroneNight(null)).toBeNull();
    expect(lastDroneNight({ mapa: { nights: [] } })).toBeNull();
  });
});
