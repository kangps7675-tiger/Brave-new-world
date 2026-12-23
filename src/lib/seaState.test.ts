import { describe, expect, it } from "vitest";
import {
  beaufortFromMs,
  formatPointQuery,
  mergeSeaState,
  parseMarineCurrent,
  parsePointQuery,
  parseWindCurrent,
  seaStateBand,
  windRisk,
} from "@/lib/seaState";

describe("해상 상태 (Open-Meteo Marine)", () => {
  it("여러 지점 응답을 순서대로 읽는다", () => {
    const marine = parseMarineCurrent([
      { current: { time: "2026-12-09T01:45", wave_height: 2.54, wave_period: 10, swell_wave_height: 1.6 } },
      { current: { time: "2026-12-09T01:45", wave_height: null, wave_period: null, swell_wave_height: null } },
    ]);
    expect(marine).toHaveLength(2);
    expect(marine[0]!.hsM).toBe(2.54);
    expect(marine[0]!.at).toBe("2026-12-09T01:45:00.000Z");
    expect(marine[1]!.hsM).toBeNull();
  });

  it("한 지점 응답(객체)도 받는다", () => {
    const wind = parseWindCurrent({
      current: { wind_speed_10m: 8.42, wind_gusts_10m: 11.1, wind_direction_10m: 127 },
    });
    expect(wind).toHaveLength(1);
    expect(wind[0]!.windMs).toBeCloseTo(8.42);
  });

  it("파고와 바람을 좌표에 합친다", () => {
    const merged = mergeSeaState(
      [{ lat: -36.5, lng: 20 }],
      [{ hsM: 2.5, periodS: 10, swellM: 1.6, at: null }],
      [{ windMs: 8.4, gustMs: 11.1, windDirDeg: 127 }],
    );
    expect(merged[0]).toMatchObject({ lat: -36.5, lng: 20, hsM: 2.5, windMs: 8.4 });
  });

  it("파고 구간과 강풍 판단", () => {
    expect(seaStateBand(1.0)).toBe("calm");
    expect(seaStateBand(2.0)).toBe("moderate");
    expect(seaStateBand(3.2)).toBe("rough");
    expect(seaStateBand(5.5)).toBe("very-rough");
    expect(seaStateBand(null)).toBeNull();

    expect(windRisk({ windMs: 8, gustMs: 12 })).toBeNull();
    expect(windRisk({ windMs: 14.5, gustMs: 18 })).toBe("strong");
    expect(windRisk({ windMs: 18, gustMs: 24 })).toBe("gale");
  });

  it("보퍼트 계급", () => {
    expect(beaufortFromMs(0.2)).toBe(0);
    expect(beaufortFromMs(8.5)).toBe(5);
    expect(beaufortFromMs(17.5)).toBe(8);
    expect(beaufortFromMs(null)).toBeNull();
  });

  it("좌표 쿼리를 읽고 범위 밖은 거부한다", () => {
    const ok = parsePointQuery("25.2,57.0;13.0,43.0");
    expect(ok.invalid).toBe(false);
    expect(ok.points).toHaveLength(2);
    expect(formatPointQuery(ok.points)).toBe("25.20,57.00;13.00,43.00");

    expect(parsePointQuery("25.2").invalid).toBe(true);
    expect(parsePointQuery("95.0,57.0").invalid).toBe(true);
    expect(parsePointQuery(null).invalid).toBe(true);
  });

  it("지점 수 상한을 지킨다", () => {
    const many = Array.from({ length: 20 }, (_, i) => `10,${i}`).join(";");
    expect(parsePointQuery(many, 12).points).toHaveLength(12);
  });
});
