import { describe, expect, it } from "vitest";
import {
  AIRSPACE_EMPTYING_DEFAULTS,
  airspaceBaselineRowsFromSnapshot,
  airspaceCellCenter,
  airspaceCellId,
  countAircraftByCell,
  detectAirspaceEmptying,
  resolveAirspaceEmptyingOptions,
  summarizeAirspaceBaselineRows,
  type AirspaceBaseline,
  type AirspaceCurrentCell,
} from "./airspaceEmptying";

function cell(cellId: string, currentCount: number, lat = 0, lng = 0): AirspaceCurrentCell {
  return { cellId, lat, lng, currentCount };
}

function baseline(
  cellId: string,
  baselineMean: number,
  sampleCount: number,
  extra: Partial<AirspaceBaseline> = {},
): AirspaceBaseline {
  return { cellId, baselineMean, sampleCount, ...extra };
}

describe("detectAirspaceEmptying", () => {
  it("평시 평균 40대 → 현재 3대(-92.5%)를 alert로 잡고 급감률 큰 순으로 세운다", () => {
    const rows = detectAirspaceEmptying(
      [cell("watch", 16), cell("alert", 3), cell("calm", 38)],
      [
        baseline("alert", 40, 30),
        baseline("watch", 40, 30),
        baseline("calm", 40, 30),
      ],
    );

    expect(rows[0]!.cellId).toBe("alert");
    expect(rows[0]!.dropPct).toBe(-92.5);
    expect(rows[0]!.absoluteDrop).toBe(37);
    expect(rows[0]!.severity).toBe("alert");
    expect(rows[0]!.status).toBe("empty_alert");
    expect(rows[0]!.baselineSource).toBe("overall");

    expect(rows[1]!.cellId).toBe("watch");
    expect(rows[1]!.dropPct).toBe(-60);
    expect(rows[1]!.severity).toBe("watch");
    expect(rows[1]!.status).toBe("empty_watch");

    const calm = rows.find((r) => r.cellId === "calm")!;
    expect(calm.severity).toBeNull();
    expect(calm.status).toBe("normal");
    expect(calm.dropPct).toBe(-5);
  });

  it("평시 원래 한산한 공역(바다·사막)은 기준선 평균이 작아 제외된다", () => {
    const rows = detectAirspaceEmptying(
      [cell("ocean", 0)],
      [baseline("ocean", 2.5, 30)],
    );
    const row = rows[0]!;
    expect(row.status).toBe("quiet_baseline");
    expect(row.severity).toBeNull();
    expect(row.dropPct).toBe(-100);
  });

  it("과거 표본이 부족하면 오탐을 막고 insufficient_history로 남긴다", () => {
    const rows = detectAirspaceEmptying(
      [cell("thin", 0)],
      [baseline("thin", 40, 5)],
    );
    const row = rows[0]!;
    expect(row.status).toBe("insufficient_history");
    expect(row.severity).toBeNull();
    expect(row.sampleCount).toBe(5);
    // 표본 부족은 dropPct를 계산하더라도 절대 판정하지 않는다
    expect(row.dropPct).toBe(-100);
  });

  it("기준선이 0이면 나눗셈을 하지 않는다 — NaN·Infinity 없음", () => {
    const rows = detectAirspaceEmptying(
      [cell("zero", 3), cell("bad", 1)],
      [baseline("zero", 0, 30), baseline("bad", Number.NaN, 30)],
    );
    for (const row of rows) {
      expect(row.dropPct).toBeNull();
      expect(row.absoluteDrop).toBeNull();
      expect(row.severity).toBeNull();
      expect(row.status).toBe("quiet_baseline");
      expect(Number.isFinite(row.baselineMean ?? 0)).toBe(true);
    }
    const zero = rows.find((r) => r.cellId === "zero")!;
    expect(zero.baselineMean).toBe(0);
    expect(Number.isNaN(zero.dropPct as number)).toBe(false);
    expect(rows.find((r) => r.cellId === "bad")!.baselineMean).toBeNull();
  });

  it("UTC 동시간대 기준선이 충분하면 전체 평균 대신 그 시각 기준선과 비교한다", () => {
    const hourly: AirspaceBaseline = baseline("night", 30, 30, {
      hourlyMeans: Array.from({ length: 24 }, (_, h) => (h === 3 ? 3 : h === 4 ? null : 30)),
      hourlySampleCounts: Array.from({ length: 24 }, () => 20),
    });
    // 03시 UTC: 시간별 기준선 3대 → 현재 2대(-33.3%)로 판정 안 함
    const atHour3 = detectAirspaceEmptying([cell("night", 2)], [hourly], { utcHour: 3 })[0]!;
    expect(atHour3.baselineSource).toBe("utc_hour");
    expect(atHour3.baselineMean).toBe(3);
    expect(atHour3.dropPct).toBe(-33.3);
    expect(atHour3.severity).toBeNull();
    expect(atHour3.status).toBe("normal");

    // 다른 시각(04시 UTC)에는 시간별 값이 없어 전체 평균 30대와 비교한다 → alert
    const atHour4 = detectAirspaceEmptying([cell("night", 2)], [hourly], { utcHour: 4 })[0]!;
    expect(atHour4.baselineSource).toBe("overall");
    expect(atHour4.baselineMean).toBe(30);
    expect(atHour4.severity).toBe("alert");
  });

  it("시간별 표본이 부족하면 전체 평균으로 내려간다", () => {
    const hourly: AirspaceBaseline = baseline("thin-hour", 30, 30, {
      hourlyMeans: Array.from({ length: 24 }, () => 3),
      hourlySampleCounts: Array.from({ length: 24 }, (_, h) => (h === 3 ? 5 : 20)),
    });
    const row = detectAirspaceEmptying([cell("thin-hour", 2)], [hourly], { utcHour: 3 })[0]!;
    expect(row.baselineSource).toBe("overall");
    expect(row.baselineMean).toBe(30);
    expect(row.severity).toBe("alert");
  });

  it("기준선이 없는 격자는 no_baseline, 감소가 작은 격자는 normal이다", () => {
    const rows = detectAirspaceEmptying([cell("unknown", 5)], []);
    expect(rows[0]!.status).toBe("no_baseline");
    expect(rows[0]!.baselineMean).toBeNull();
    expect(rows[0]!.severity).toBeNull();
    expect(rows[0]!.baselineSource).toBeNull();
  });

  it("급감률이 커도 실제 감소 대수가 minAbsoluteDrop 미만이면 판정하지 않는다", () => {
    const opts = { alertDropPct: 60, watchDropPct: 20, minAbsoluteDrop: 5 };
    // 9대 → 7대: -22.2%지만 2대 감소뿐
    const small = detectAirspaceEmptying([cell("small", 7)], [baseline("small", 9, 20)], opts)[0]!;
    expect(small.dropPct).toBe(-22.2);
    expect(small.severity).toBeNull();
    expect(small.status).toBe("normal");

    // 9대 → 4대: -55.6%, 5대 감소 → watch (alert 기준 -60%에는 못 미침)
    const enough = detectAirspaceEmptying(
      [cell("enough", 4)],
      [baseline("enough", 9, 20)],
      { ...opts, minAbsoluteDrop: 4 },
    )[0]!;
    expect(enough.severity).toBe("watch");
  });

  it("cellId로 묶은 레코드와 객체 입력도 받고, 임계는 양수 70을 70% 감소로 읽는다", () => {
    const rows = detectAirspaceEmptying(
      { grid: { lat: 35, lng: 127, currentCount: 1 } },
      { grid: { baselineMean: 20, sampleCount: 30 } },
      { alertDropPct: 70 },
    );
    expect(rows[0]!.cellId).toBe("grid");
    expect(rows[0]!.center).toEqual({ lat: 35, lng: 127 });
    expect(rows[0]!.dropPct).toBe(-95);
    expect(rows[0]!.severity).toBe("alert");
    expect(resolveAirspaceEmptyingOptions({ alertDropPct: 70 }).alertDropPct).toBe(-70);
  });

  it("기본 임계값은 시작값 그대로다", () => {
    expect(AIRSPACE_EMPTYING_DEFAULTS.minSamples).toBe(14);
    expect(AIRSPACE_EMPTYING_DEFAULTS.minBaselineCount).toBe(8);
    expect(AIRSPACE_EMPTYING_DEFAULTS.alertDropPct).toBe(-70);
    expect(AIRSPACE_EMPTYING_DEFAULTS.watchDropPct).toBe(-50);
  });
});

describe("격자·기준선 도우미", () => {
  it("airspaceCellId는 위도를 내림하고 airspaceCellCenter는 그 중심을 돌려준다", () => {
    const id = airspaceCellId(35.12, 127.43, 2);
    expect(id).toBe("17:63");
    expect(airspaceCellCenter(id, 2)).toEqual({ lat: 35, lng: 127 });
    // 음수 좌표도 내림으로 일관된다
    const south = airspaceCellId(-33.9, -70.6, 2);
    expect(south).toBe("-17:-36");
    expect(airspaceCellCenter(south, 2)).toEqual({ lat: -33, lng: -71 });
    expect(airspaceCellCenter("not-a-cell", 2)).toBeNull();
  });

  it("countAircraftByCell은 좌표를 격자로 세고 잘못된 좌표는 버린다", () => {
    const cells = countAircraftByCell(
      [
        { lat: 35.1, lng: 127.1 },
        { lat: 35.9, lng: 127.9 },
        { lat: 35.2, lng: 127.2 },
        { lat: 51.5, lng: -0.1 },
        { lat: null, lng: 10 },
        { lat: 95, lng: 10 },
      ],
      2,
    );
    expect(cells).toEqual([
      { cellId: "17:63", lat: 35, lng: 127, currentCount: 3 },
      { cellId: "25:-1", lat: 51, lng: -1, currentCount: 1 },
    ]);
  });

  it("summarizeAirspaceBaselineRows는 전체 평균·일수·UTC 시별 평균을 만든다", () => {
    const rows = [
      { cell_id: "17:63", utc_hour: 3, day: "2026-12-01", count: 4 },
      { cell_id: "17:63", utc_hour: 3, day: "2026-12-02", count: 6 },
      { cell_id: "17:63", utc_hour: 4, day: "2026-12-01", count: 30 },
      { cell_id: "17:63", utc_hour: 4, day: "2026-12-02", count: 30 },
      // 잘못된 시각·날짜는 무시
      { cell_id: "17:63", utc_hour: 99, day: "2026-12-02", count: 500 },
      { cell_id: "17:63", utc_hour: 3, day: "bad", count: 500 },
    ];
    const out = summarizeAirspaceBaselineRows(rows);
    expect(out).toHaveLength(1);
    const b = out[0]!;
    expect(b.cellId).toBe("17:63");
    expect(b.baselineMean).toBe(17.5);
    expect(b.sampleCount).toBe(2);
    expect(b.hourlyMeans?.[3]).toBe(5);
    expect(b.hourlyMeans?.[4]).toBe(30);
    expect(b.hourlyMeans?.[5]).toBeNull();
    expect(b.hourlySampleCounts?.[3]).toBe(2);
  });

  it("airspaceBaselineRowsFromSnapshot은 현재 격자 수를 오늘 UTC 시 행으로 바꾼다", () => {
    const now = Date.UTC(2026, 11, 26, 19, 48, 0);
    const rows = airspaceBaselineRowsFromSnapshot([cell("17:63", 12, 35, 127)], now);
    expect(rows).toEqual([
      { cell_id: "17:63", lat: 35, lng: 127, utc_hour: 19, day: "2026-12-26", count: 12 },
    ]);
  });
});
