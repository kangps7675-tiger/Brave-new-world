import { describe, expect, it } from "vitest";
import {
  bearingDeg,
  detectRacetrackPatterns,
  greatCircleKm,
  unwrapDelta,
  type RacetrackPoint,
} from "./racetrackDetector";

const CENTER = { lat: 35, lng: 127 };
const KM_PER_DEG_LAT = 111.32;
const START_MS = Date.UTC(2026, 11, 26, 0, 0, 0);

type CircleOpts = {
  center?: { lat: number; lng: number };
  radiusKm?: number;
  count?: number;
  /** 점 전체를 도는 총 회전 수. 1이면 한 바퀴(360°), 2면 두 바퀴(720°) */
  loops?: number;
  stepMinutes?: number;
  altitude?: number | null;
  callsign?: string | null;
  type?: string | null;
  dropAltitudeAt?: number;
};

function circleTrack(opts: CircleOpts = {}): RacetrackPoint[] {
  const center = opts.center ?? CENTER;
  const radiusKm = opts.radiusKm ?? 25;
  const count = opts.count ?? 13;
  const loops = opts.loops ?? 2;
  const stepMinutes = opts.stepMinutes ?? 15;
  const altitude = opts.altitude === undefined ? 24_000 : opts.altitude;
  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((center.lat * Math.PI) / 180);
  const points: RacetrackPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const theta = (i / (count - 1)) * loops * 360;
    const rad = (theta * Math.PI) / 180;
    const lat = center.lat + (radiusKm / KM_PER_DEG_LAT) * Math.cos(rad);
    const lng = center.lng + (radiusKm / kmPerDegLng) * Math.sin(rad);
    points.push({
      lat,
      lng,
      timestamp: new Date(START_MS + i * stepMinutes * 60_000).toISOString(),
      altitude: i === opts.dropAltitudeAt ? null : altitude,
      callsign: opts.callsign ?? "TANKER01",
      type: opts.type ?? "KC-135",
    });
  }
  return points;
}

function straightTrack(count = 12, stepKm = 10, headingDeg = 90): RacetrackPoint[] {
  const points: RacetrackPoint[] = [];
  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((CENTER.lat * Math.PI) / 180);
  const h = (headingDeg * Math.PI) / 180;
  for (let i = 0; i < count; i += 1) {
    const d = (i - (count - 1) / 2) * stepKm;
    points.push({
      lat: CENTER.lat + (d * Math.cos(h)) / KM_PER_DEG_LAT,
      lng: CENTER.lng + (d * Math.sin(h)) / kmPerDegLng,
      timestamp: new Date(START_MS + i * 10 * 60_000).toISOString(),
      altitude: 30_000,
      callsign: "CIVIL01",
      type: "A320",
    });
  }
  return points;
}

describe("detectRacetrackPatterns", () => {
  it("두 바퀴 원형 궤적을 observed_orbit으로 감지한다", () => {
    const patterns = detectRacetrackPatterns({ AE0001: circleTrack() });
    expect(patterns).toHaveLength(1);
    const p = patterns[0]!;
    expect(p.aircraftId).toBe("AE0001");
    expect(p.callsign).toBe("TANKER01");
    expect(p.type).toBe("KC-135");
    expect(p.confidence).toBe("observed_orbit");
    expect(p.cumulativeTurnDeg).toBeGreaterThanOrEqual(700);
    expect(p.cumulativeTurnDeg).toBeLessThanOrEqual(740);
    expect(p.loops).toBeGreaterThanOrEqual(1.9);
    expect(p.pointCount).toBe(13);
    expect(p.durationMinutes).toBe(180);
    expect(p.radiusKm).toBeGreaterThan(20);
    expect(p.radiusKm).toBeLessThan(35);
    expect(p.center.lat).toBeGreaterThan(34.7);
    expect(p.center.lat).toBeLessThan(35.3);
    expect(p.center.lng).toBeGreaterThan(126.7);
    expect(p.center.lng).toBeLessThan(127.3);
    expect(p.minAltitudeFt).toBe(24_000);
    expect(p.maxAltitudeFt).toBe(24_000);
    expect(p.altitudeVerified).toBe(true);
    expect(p.startAt).toBe(new Date(START_MS).toISOString());
    expect(p.id).toBe(`AE0001:${p.startAt}`);
  });

  it("한 바퀴(360~540°)는 possible_orbit으로 낮춰 판정한다", () => {
    const patterns = detectRacetrackPatterns({ AE0002: circleTrack({ loops: 1 }) });
    expect(patterns).toHaveLength(1);
    const p = patterns[0]!;
    expect(p.confidence).toBe("possible_orbit");
    expect(p.cumulativeTurnDeg).toBeGreaterThanOrEqual(350);
    expect(p.cumulativeTurnDeg).toBeLessThan(540);
  });

  it("직선 비행은 제외한다", () => {
    expect(detectRacetrackPatterns({ CIV1: straightTrack() })).toHaveLength(0);
    // 남북 직선도 같다
    expect(detectRacetrackPatterns({ CIV2: straightTrack(12, 10, 0) })).toHaveLength(0);
  });

  it("저고도(8,000ft 미만) 공항 장주 선회는 제외한다", () => {
    expect(detectRacetrackPatterns({ AE0003: circleTrack({ altitude: 2_500 }) })).toHaveLength(0);
  });

  it("점이 6개 미만이면 가짜 선회로 판정하지 않는다", () => {
    // 5점으로 2바퀴를 그려도 점 수 조건에서 빠진다
    expect(detectRacetrackPatterns({ AE0004: circleTrack({ count: 5, loops: 2 }) })).toHaveLength(0);
  });

  it("관측 시간이 20분 미만이면 판정하지 않는다", () => {
    const fast = circleTrack({ count: 10, loops: 2, stepMinutes: 1 }); // 9분
    expect(detectRacetrackPatterns({ AE0005: fast })).toHaveLength(0);
  });

  it("반경이 150km를 넘으면(직선 통과·대권) 제외한다", () => {
    expect(detectRacetrackPatterns({ AE0006: circleTrack({ radiusKm: 200 }) })).toHaveLength(0);
  });

  it("반경이 3km 미만이면(GPS 흔들림) 제외한다", () => {
    expect(detectRacetrackPatterns({ AE0007: circleTrack({ radiusKm: 1 }) })).toHaveLength(0);
  });

  it("고도가 확인되지 않으면 판정하지 않고, 일부만 비어 있으면 possible_orbit으로 낮춘다", () => {
    expect(detectRacetrackPatterns({ AE0008: circleTrack({ altitude: null }) })).toHaveLength(0);

    const partial = detectRacetrackPatterns(
      { AE0009: circleTrack({ dropAltitudeAt: 5 }) },
    );
    expect(partial).toHaveLength(1);
    expect(partial[0]!.confidence).toBe("possible_orbit");
    expect(partial[0]!.altitudeVerified).toBe(false);

    // requireAltitude:false면 고도 미확인 궤적도 possible_orbit으로 본다
    const relaxed = detectRacetrackPatterns(
      { AE0010: circleTrack({ altitude: null }) },
      { requireAltitude: false },
    );
    expect(relaxed).toHaveLength(1);
    expect(relaxed[0]!.confidence).toBe("possible_orbit");
    expect(relaxed[0]!.altitudeVerified).toBe(false);
  });

  it("시간 간격이 maxGapMinutes보다 크면 구간을 끊어 각각 판정한다", () => {
    // 한 바퀴(360°)를 두 구간으로 쪼갠다 — 끊지 않으면 한 바퀴로 판정됐을 궤적이다
    const pts = circleTrack({ count: 13, loops: 1, stepMinutes: 15 });
    const gapMs = 4 * 60 * 60_000;
    for (let i = 7; i < pts.length; i += 1) {
      pts[i] = {
        ...pts[i]!,
        timestamp: new Date(Date.parse(pts[i]!.timestamp as string) + gapMs).toISOString(),
      };
    }
    // 앞 구간 7점(회전 <360°), 뒤 구간 6점(회전 <360°) → 감지 없음
    expect(detectRacetrackPatterns({ AE0011: pts })).toHaveLength(0);
    // 끊지 않고 한 궤적으로 보면 한 바퀴라 possible_orbit이 된다
    expect(detectRacetrackPatterns({ AE0012: pts }, { maxGapMinutes: 600 })).toHaveLength(1);
  });

  it("observed_orbit을 먼저, 같은 등급이면 회전량이 큰 순으로 세운다", () => {
    const patterns = detectRacetrackPatterns({
      AE0020: circleTrack({ loops: 1 }),
      AE0021: circleTrack({ loops: 2 }),
      AE0022: circleTrack({ loops: 1.2, callsign: "TANKER02" }),
    });
    expect(patterns.map((p) => p.aircraftId)).toEqual(["AE0021", "AE0022", "AE0020"]);
    expect(patterns[0]!.confidence).toBe("observed_orbit");
    expect(patterns[1]!.confidence).toBe("possible_orbit");
  });

  it("배열 입력({ aircraftId, points })도 받는다", () => {
    const patterns = detectRacetrackPatterns([
      { aircraftId: "AE0030", points: circleTrack() },
    ]);
    expect(patterns).toHaveLength(1);
    expect(patterns[0]!.aircraftId).toBe("AE0030");
  });

  it("heading이 궤적을 돌면 unwrap 누적 회전량을 함께 본다", () => {
    // 위치는 살짝 비틀었지만 heading이 720°를 도는 경우
    const pts = circleTrack();
    pts.forEach((p, i) => {
      p.heading = (i / (pts.length - 1)) * 720;
    });
    const patterns = detectRacetrackPatterns({ AE0040: pts });
    expect(patterns).toHaveLength(1);
    expect(patterns[0]!.cumulativeTurnDeg).toBeGreaterThanOrEqual(700);
  });
});

describe("racetrack geometry helpers", () => {
  it("greatCircleKm는 1° 위도가 약 111km다", () => {
    const d = greatCircleKm({ lat: 35, lng: 127 }, { lat: 36, lng: 127 });
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112);
  });

  it("bearingDeg는 동쪽이 90°, 북쪽이 0°다", () => {
    expect(Math.round(bearingDeg({ lat: 35, lng: 127 }, { lat: 35, lng: 128 }))).toBe(90);
    expect(Math.round(bearingDeg({ lat: 35, lng: 127 }, { lat: 36, lng: 127 }))).toBe(0);
  });

  it("unwrapDelta는 날짜변경선을 넘는 각도 차이를 (-180, 180]으로 접는다", () => {
    expect(unwrapDelta(350)).toBe(-10);
    expect(unwrapDelta(-350)).toBe(10);
    expect(unwrapDelta(180)).toBe(180);
    expect(unwrapDelta(-180)).toBe(180);
    expect(unwrapDelta(90)).toBe(90);
  });
});
