import { describe, expect, it } from "vitest";
import {
  AIRDEF_FIRST_NIGHT,
  bucketPoints,
  buildDroneDays,
  buildDroneWarPayload,
  hourKeyOf,
  hourPoints,
  hoursFromMapa,
  isStrikeDrone,
  kstHourLabel,
  parseAirDefCsv,
  parseCsvRows,
  parseMapaWarNights,
  parseRussianWarshipRecords,
  readUavKillsSeed,
  warDayOf,
  type DroneDay,
} from "@/lib/droneWarStats";

const HEADER =
  "time_start,time_end,model,launch_place,target,target_main,status_data,launched,destroyed,not_reach_goal,still_attacking,num_hit_location,num_fall_fragment_location,is_shahed,border_crossing,carrier,affected region,destroyed_types,destroyed_details,launched_details,launch_place_details,source";

function csv(...lines: string[]) {
  return [HEADER, ...lines].join("\n");
}

describe("parseCsvRows", () => {
  it("따옴표 안의 쉼표를 필드 하나로 지킨다", () => {
    const rows = parseCsvRows('a,b\n"x, y",2\n');
    expect(rows[1]).toEqual(["x, y", "2"]);
  });

  it("따옴표 안의 줄바꿈을 필드로 읽는다", () => {
    const rows = parseCsvRows('a,b\n"one\ntwo",2\n');
    expect(rows[1][0]).toBe("one\ntwo");
  });
});

describe("isStrikeDrone", () => {
  it("샤헤드·게란 계열만 공격 드론으로 본다", () => {
    expect(isStrikeDrone("Shahed-136/131")).toBe(true);
    expect(isStrikeDrone("Geran-4 and Geran-5")).toBe(true);
    expect(isStrikeDrone("Unknown UAV")).toBe(true);
    expect(isStrikeDrone("Mohajer-6")).toBe(true);
  });

  it("미사일과 전술·정찰 드론은 뺀다", () => {
    expect(isStrikeDrone("Iskander-M")).toBe(false);
    expect(isStrikeDrone("X-101/X-555")).toBe(false);
    expect(isStrikeDrone("Lancet")).toBe(false);
    expect(isStrikeDrone("Orlan-10")).toBe(false);
    expect(isStrikeDrone("Reconnaissance UAV")).toBe(false);
    expect(isStrikeDrone("")).toBe(false);
  });
});

describe("parseAirDefCsv", () => {
  it("끝난 날로 묶고, 한 밤의 두 창을 더한다", () => {
    const text = csv(
      '2026-10-30 18:00,2026-10-31 09:00,Shahed-136/131,,Ukraine,,,433,371,,,16,,,,,,,,,,a',
      '2026-10-31 06:30,2026-10-31 09:00,Shahed-136/131,,Ukraine,,,168,122,,,,,,,,,,,,b',
      '2026-10-30 18:00,2026-10-31 09:00,Iskander-M,,Ukraine,,,4,4,,,,,,,,,,,,c',
    );
    const { days, firstNight, lastNight } = parseAirDefCsv(text);
    expect(firstNight).toBe("2026-10-31");
    expect(lastNight).toBe("2026-10-31");
    expect(days.get("2026-10-31")).toEqual({
      launched: 601,
      destroyed: 493,
      hitLocations: 16,
      rows: 2,
    });
  });

  it("기종이 비었거나 날짜가 깨진 행은 버린다", () => {
    const text = csv(
      "2026-10-31 18:00,2026-10-31 09:00,,,,,,10,9,,,,,,,,,,,,x",
      "bad-row,not-a-date,Shahed-136/131,,Ukraine,,,10,9,,,,,,,,,,,,y",
    );
    expect(parseAirDefCsv(text).days.size).toBe(0);
  });
});

describe("parseRussianWarshipRecords", () => {
  it("목록과 낱개 응답을 모두 읽는다", () => {
    const list = parseRussianWarshipRecords({
      data: {
        records: [
          { date: "2026-12-08", stats: { uav_systems: 637927 }, increase: { uav_systems: 1306 } },
        ],
      },
    });
    expect(list).toEqual([{ date: "2026-12-08", inc: 1306, total: 637927 }]);

    const one = parseRussianWarshipRecords({
      data: { date: "2026-12-08", stats: { uav_systems: 637927 }, increase: { uav_systems: 1306 } },
    });
    expect(one).toHaveLength(1);
  });

  it("날짜가 없으면 빈 배열", () => {
    expect(parseRussianWarshipRecords({ data: { records: [{ stats: {} }] } })).toEqual([]);
    expect(parseRussianWarshipRecords(null)).toEqual([]);
  });
});

describe("parseMapaWarNights", () => {
  it("공식 발표가 있으면 그 값을, 없으면 사이트 집계를 쓴다", () => {
    const nights = parseMapaWarNights({
      attacks: [
        {
          title: "2026-12-08-08_2026-12-08-08",
          started_at: 1796796074,
          official_launched_total: 269,
          official_shot_total: 247,
          total_drones: 644,
        },
        {
          title: "2026-12-09-08_2026-12-09-08",
          started_at: 1796882474,
          official_launched_total: null,
          official_shot_total: null,
          total_drones: 537,
        },
      ],
    });
    expect(nights[0]).toMatchObject({ day: "2026-12-08", launched: 269, source: "mapa" });
    expect(nights[1]).toMatchObject({ day: "2026-12-09", launched: 537, source: "mapa-site" });
  });

  it("같은 날 공습 두 건은 더한다", () => {
    const nights = parseMapaWarNights({
      attacks: [
        { title: "2026-12-01-08", started_at: 1796000000, total_drones: 372 },
        { title: "2026-12-01-15", started_at: 1796100000, total_drones: 312 },
      ],
    });
    expect(nights).toHaveLength(1);
    expect(nights[0].launched).toBe(684);
  });

  it("아직 진행 중인 공습은 밤 합계로 세지 않는다", () => {
    const nights = parseMapaWarNights({
      attacks: [
        { title: "2026-12-09-08", started_at: 1796796074, total_drones: 3, status: "active" },
        { title: "2026-12-08-08", started_at: 1796709674, total_drones: 644, status: "ended" },
      ],
    });
    expect(nights.map((n) => n.day)).toEqual(["2026-12-08"]);
  });
});

describe("buildDroneDays", () => {
  it("CSV가 덮은 밤에는 mapa 수치를 덮어쓰지 않는다", () => {
    const days = buildDroneDays({
      airdef: new Map([
        ["2026-11-06", { launched: 219, destroyed: 196, hitLocations: 24, rows: 3 }],
      ]),
      mapa: [
        {
          day: "2026-11-06",
          startedAt: 1,
          officialLaunched: null,
          officialShot: null,
          drones: 900,
          launched: 900,
          source: "mapa-site",
        },
        {
          day: "2026-11-08",
          startedAt: 2,
          officialLaunched: null,
          officialShot: null,
          drones: 644,
          launched: 644,
          source: "mapa-site",
        },
      ],
      kills: new Map([
        ["2026-11-06", 1306],
        ["2026-11-08", 1500],
      ]),
    });
    expect(days.get("2026-11-06")).toMatchObject({
      launched: 219,
      launchSource: "airdef",
      uavKills: 1306,
    });
    expect(days.get("2026-11-08")).toMatchObject({ launched: 644, launchSource: "mapa-site" });
  });
});

describe("bucketPoints", () => {
  const day = (d: string, launched: number | null, kills: number | null): DroneDay => ({
    day: d,
    warDay: warDayOf(d),
    launched,
    launchedDestroyed: launched == null ? null : launched,
    hitLocations: launched == null ? null : 1,
    launchSource: launched == null ? null : "airdef",
    uavKills: kills,
  });

  it("연·월 단위로 더하고 빈 구간은 null로 둔다", () => {
    const days = new Map<string, DroneDay>([
      ["2022-12-30", day("2022-12-30", 10, 5)],
      ["2022-12-31", day("2022-12-31", 20, 6)],
      ["2023-01-01", day("2023-01-01", 7, 8)],
    ]);
    const years = bucketPoints(days, "year", { fromDay: "2022-02-24", toDay: "2023-01-01" });
    expect(years.find((y) => y.bucket === "2022")).toMatchObject({ launched: 30, uavKills: 11 });
    expect(years.find((y) => y.bucket === "2023")).toMatchObject({ launched: 7, uavKills: 8 });
    const months = bucketPoints(days, "month", { fromDay: "2022-02-24", toDay: "2023-01-01" });
    expect(months.find((m) => m.bucket === "2022-02")?.launched).toBeNull();
    expect(months.find((m) => m.bucket === "2022-12")?.launched).toBe(30);
  });

  it("버킷 안에 발표가 없는 날이 있으면 partial을 세운다", () => {
    const days = new Map<string, DroneDay>([
      ["2026-12-07", day("2026-12-07", 100, 10)],
      ["2026-12-09", day("2026-12-09", null, 12)],
    ]);
    const dec = bucketPoints(days, "month", { fromDay: "2026-12-01", toDay: "2026-12-09" });
    expect(dec[0]).toMatchObject({ bucket: "2026-12", launched: 100, partial: true });
  });

  it("샤헤드 이전 구간은 발사 누락으로 세지 않는다", () => {
    const days = new Map<string, DroneDay>([
      ["2022-03-01", { ...day("2022-03-01", null, 40), warDay: 6 }],
    ]);
    const y2022 = bucketPoints(days, "year", { fromDay: "2022-02-24", toDay: "2022-12-31" });
    expect(y2022[0].launched).toBeNull();
    expect(y2022[0].partial).toBeUndefined();
  });
});

describe("hourPoints", () => {
  it("비어 있는 시간도 자리를 지켜 48칸을 만든다", () => {
    const now = Date.UTC(2026, 11, 9, 15, 2, 0);
    const key = hourKeyOf(Date.UTC(2026, 11, 9, 6, 0, 0));
    const hours = new Map([
      [
        key,
        {
          hour: key,
          startedAttacks: 1,
          launched: 644,
          launchedDestroyed: null,
          hitLocations: null,
          uavKills: null,
          source: "mapa-site" as const,
        },
      ],
    ]);
    const points = hourPoints(hours, 48, now);
    expect(points).toHaveLength(48);
    expect(points.find((p) => p.hour === key)?.launched).toBe(644);
    expect(points[0].launched).toBeNull();
    expect(points[47].hour).toBe("2026-12-09T15:00Z");
  });

  it("mapa 시작 시각을 그 시간 칸으로 모은다", () => {
    const nights = parseMapaWarNights({
      attacks: [{ title: "2026-12-09-08", started_at: 1796796074, total_drones: 100 }],
    });
    const since = 1796796074 * 1000 - 3_600_000;
    const hours = hoursFromMapa(nights, since);
    const point = [...hours.values()][0];
    expect(point.startedAttacks).toBe(1);
    expect(point.launched).toBe(100);
  });

  it("UTC 정시를 한국 시각으로 옮겨 적는다", () => {
    expect(kstHourLabel("2026-12-09T06:00Z")).toBe("12/09 15시");
    expect(kstHourLabel("2026-12-09T15:00Z")).toBe("12/10 00시");
  });
});

describe("warDayOf", () => {
  it("개전일을 1일로 센다", () => {
    expect(warDayOf("2022-02-24")).toBe(1);
    expect(warDayOf("2022-02-25")).toBe(2);
    expect(warDayOf("2026-12-08")).toBe(1749);
  });
});

describe("readUavKillsSeed", () => {
  it("씨앗값이 전쟁 첫날 다음 날부터 이어진다", () => {
    const seed = readUavKillsSeed();
    expect(seed.get("2022-02-25")).toBe(0);
    expect(seed.size).toBeGreaterThan(1_700);
    expect(seed.has("2022-02-26")).toBe(false);
  });
});

describe("buildDroneWarPayload", () => {
  it("네 단위와 출처를 함께 돌려준다", () => {
    const days = buildDroneDays({
      airdef: new Map([
        ["2022-09-29", { launched: 7, destroyed: 5, hitLocations: 0, rows: 1 }],
        ["2026-12-08", { launched: 644, destroyed: 600, hitLocations: 20, rows: 4 }],
      ]),
      kills: new Map([["2022-09-29", 3], ["2026-12-08", 1306]]),
    });
    const payload = buildDroneWarPayload({
      days,
      airdefLastNight: "2026-12-08",
      nowMs: Date.UTC(2026, 11, 9, 15, 0, 0),
    });
    expect(payload.available).toBe(true);
    expect(payload.warStartDate).toBe("2022-02-24");
    expect(payload.launchFirstNight).toBe(AIRDEF_FIRST_NIGHT);
    expect(payload.yearly.map((y) => y.bucket)).toEqual(["2022", "2023", "2024", "2025", "2026"]);
    expect(payload.monthly.find((m) => m.bucket === "2022-09")?.launched).toBe(7);
    expect(payload.daily.at(-1)).toMatchObject({ bucket: "2026-12-08", launched: 644 });
    expect(payload.hourly).toHaveLength(48);
    // 중간 연도는 자료가 없으니 null (0으로 꾸미지 않는다)
    expect(payload.yearly.find((y) => y.bucket === "2023")?.launched).toBeNull();
  });
});
