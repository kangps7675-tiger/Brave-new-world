import { describe, expect, it } from "vitest";
import {
  dayOfAttack,
  parseMapaAttacks,
  parseWarTrackerEvents,
  summarizeDroneNights,
} from "@/lib/droneAttacks";

const sample = {
  attacks: [
    {
      id: 2364,
      started_at: 1_796_709_770,
      ended_at: null,
      status: "active",
      title: "2026-12-08-08_2026-12-08-08",
      total_objects: 419,
      total_drones: 613,
      total_missiles: 43,
      total_bombs: 18,
      official_drones: null,
      official_missiles: null,
      official_bombs: null,
      official_launched_total: null,
      official_shot_total: null,
    },
    {
      id: 2343,
      started_at: 1_795_017_600,
      ended_at: 1_795_068_000,
      status: "ended",
      title: "2026-11-18-08_2026-11-18-08",
      total_objects: 523,
      total_drones: 497,
      total_missiles: 13,
      total_bombs: 28,
      official_drones: 98,
      official_missiles: null,
      official_bombs: null,
      official_launched_total: 98,
      official_shot_total: 69,
    },
    {
      id: 2341,
      started_at: 1_794_844_800,
      ended_at: 1_794_909_600,
      status: "ended",
      title: "2026-11-16-08_2026-11-16-08",
      total_objects: 1140,
      total_drones: 1023,
      total_missiles: 140,
      total_bombs: 46,
      official_drones: 306,
      official_missiles: null,
      official_bombs: null,
      official_launched_total: 306,
      official_shot_total: 211,
    },
  ],
};

describe("dayOfAttack", () => {
  it("제목의 날짜를 먼저 쓴다", () => {
    expect(dayOfAttack({ title: "2026-12-08-08_2026-12-08-08" })).toBe("2026-12-08");
  });
  it("제목이 없으면 시작 시각(UTC)으로", () => {
    expect(dayOfAttack({ started_at: 1_796_709_770 })).toBe("2026-12-08");
  });
  it("둘 다 없으면 null", () => {
    expect(dayOfAttack({})).toBeNull();
  });
});

describe("parseMapaAttacks", () => {
  it("공식 발표와 사이트 집계를 섞지 않고 담는다", () => {
    const nights = parseMapaAttacks(sample);
    expect(nights).toHaveLength(3);
    expect(nights[0].day).toBe("2026-11-16");
    const latest = nights[nights.length - 1];
    expect(latest.day).toBe("2026-12-08");
    expect(latest.launched).toBeNull();
    expect(latest.drones).toBe(613);
    const nov18 = nights.find((n) => n.day === "2026-11-18");
    expect(nov18).toMatchObject({ launched: 98, shotDown: 69, missiles: 13 });
  });

  it("같은 날이 두 번 오면 공식 수치가 있는 쪽을 남긴다", () => {
    const dup = {
      attacks: [
        { title: "2026-10-31-08_2026-10-31-08", total_drones: 338, official_launched_total: null },
        { title: "2026-10-31-08_2026-10-31-08", total_drones: 134, official_launched_total: 134, official_shot_total: 105 },
      ],
    };
    const nights = parseMapaAttacks(dup);
    expect(nights).toHaveLength(1);
    expect(nights[0]).toMatchObject({ day: "2026-10-31", launched: 134, shotDown: 105 });
  });

  it("형식이 다르면 빈 배열", () => {
    expect(parseMapaAttacks(null)).toEqual([]);
    expect(parseMapaAttacks({ attacks: "nope" })).toEqual([]);
  });
});

describe("summarizeDroneNights", () => {
  it("공식 발표가 있는 밤만 합산하고 격추율을 낸다", () => {
    const nights = parseMapaAttacks(sample);
    const sum = summarizeDroneNights(nights);
    expect(sum.nightsWithOfficial).toBe(2);
    expect(sum.officialLaunched).toBe(404);
    expect(sum.officialShotDown).toBe(280);
    expect(sum.shootDownPct).toBe(69.3);
    expect(sum.nights).toBe(3);
    expect(sum.lastDay).toBe("2026-12-08");
    expect(sum.latest?.drones).toBe(613);
  });

  it("공식 발표가 없으면 격추율은 null", () => {
    const sum = summarizeDroneNights([
      { day: "2026-12-08", status: "active", launched: null, shotDown: null, totalObjects: 1, drones: 5, missiles: 0, bombs: 0 },
    ]);
    expect(sum.nightsWithOfficial).toBe(0);
    expect(sum.shootDownPct).toBeNull();
  });

  it("빈 목록", () => {
    const sum = summarizeDroneNights([]);
    expect(sum.latest).toBeNull();
    expect(sum.officialLaunched).toBe(0);
  });
});

describe("parseWarTrackerEvents", () => {
  it("events 배열에 날짜가 있으면 날짜별로 센다", () => {
    const out = parseWarTrackerEvents({
      events: [
        { id: "a", date: "2026-12-01T05:00:00Z" },
        { id: "b", date: "2026-12-01T09:00:00Z" },
        { id: "c", occurred_at: "2026-12-02" },
      ],
    });
    expect(out.kind).toBe("ok");
    if (out.kind === "ok") {
      expect(out.total).toBe(3);
      expect(out.days).toEqual([
        { day: "2026-12-01", events: 2 },
        { day: "2026-12-02", events: 1 },
      ]);
    }
  });

  it("형식을 모르면 숫자를 만들지 않고 unavailable", () => {
    const out = parseWarTrackerEvents({ items: [] });
    expect(out.kind).toBe("unavailable");
  });

  it("날짜가 빠진 항목이 섞이면 추측하지 않는다", () => {
    const out = parseWarTrackerEvents({ events: [{ id: "a" }] });
    expect(out.kind).toBe("unavailable");
  });
});
