import { describe, expect, it } from "vitest";
import {
  AIRCRAFT_TRAIL_MAX_SPEED_KN,
  MIL_TRAIL_AIRCRAFT_COLOR,
  MIL_TRAIL_MAX_GAP_MINUTES,
  MIL_TRAIL_WINDOW_MS,
  SHIP_TRAIL_MAX_SPEED_KN,
  MIL_STANDOFF_AIR_COLOR,
  MIL_STANDOFF_SEA_COLOR,
  buildEffectiveMilTracks,
  buildMilStandoffGeoJson,
  buildMilTrailSegments,
  buildMilTrailsGeoJson,
  canConnectTrailPoints,
  detectMilStandoffs,
  factionOfIso2,
  groupAircraftHistoryRows,
  groupShipHistoryRows,
  normalizeTrackPoints,
  pointFadeOpacity,
  type EffectiveMilTrack,
  type MilAircraftTrack,
  type MilShipTrack,
} from "./milTrackTrails";

const NOW = Date.parse("2026-12-27T12:00:00.000Z");
const HOUR = 3_600_000;
const MIN = 60_000;
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();

/** 위도 1° ≈ 111.19 km — lat 오프셋으로 거리를 만든다 */
const KM_PER_DEG = 111.19;
const latOffset = (km: number) => km / KM_PER_DEG;

function airTrack(
  hex: string,
  registration: string | null,
  points: { lat: number; lng: number; at: string }[],
  callsign: string | null = "TEST01",
): MilAircraftTrack {
  return { hex, callsign, registration, type: "F16", points };
}

function shipTrack(
  mmsi: string,
  shipName: string | null,
  points: { lat: number; lng: number; at: string }[],
): MilShipTrack {
  return { mmsi, shipName, points };
}

function effectiveAir(
  id: string,
  registration: string | null,
  points: { lat: number; lng: number; at: string }[],
): EffectiveMilTrack {
  return {
    id,
    kind: "aircraft",
    label: id,
    registration,
    points: points.map((p) => ({ lat: p.lat, lng: p.lng, atMs: Date.parse(p.at) })),
  };
}

function effectiveShip(
  id: string,
  points: { lat: number; lng: number; at: string }[],
): EffectiveMilTrack {
  return {
    id,
    kind: "ship",
    label: id,
    registration: null,
    points: points.map((p) => ({ lat: p.lat, lng: p.lng, atMs: Date.parse(p.at) })),
  };
}

describe("pointFadeOpacity — 시간 감쇠", () => {
  it("지금 관측은 1.0, 창 중간은 0.5, 창 끝과 그 밖은 0", () => {
    expect(pointFadeOpacity(NOW, NOW, MIL_TRAIL_WINDOW_MS)).toBe(1);
    expect(pointFadeOpacity(NOW - MIL_TRAIL_WINDOW_MS / 2, NOW, MIL_TRAIL_WINDOW_MS)).toBe(0.5);
    expect(pointFadeOpacity(NOW - MIL_TRAIL_WINDOW_MS, NOW, MIL_TRAIL_WINDOW_MS)).toBe(0);
    expect(pointFadeOpacity(NOW - MIL_TRAIL_WINDOW_MS * 2, NOW, MIL_TRAIL_WINDOW_MS)).toBe(0);
  });

  it("창 안에서는 오래될수록 단조롭게 옅어진다", () => {
    const young = pointFadeOpacity(NOW - 1 * HOUR, NOW);
    const mid = pointFadeOpacity(NOW - 12 * HOUR, NOW);
    const old = pointFadeOpacity(NOW - 23 * HOUR, NOW);
    expect(young).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(old);
    expect(old).toBeGreaterThan(0);
  });

  it("잘못된 입력은 0", () => {
    expect(pointFadeOpacity(Number.NaN, NOW)).toBe(0);
    expect(pointFadeOpacity(NOW, NOW, 0)).toBe(0);
  });
});

describe("normalizeTrackPoints — 창 밖 점 제거 · 정렬 · 이상 좌표 거르기", () => {
  it("24시간 창을 지난 점은 완전히 제거한다", () => {
    const points = normalizeTrackPoints(
      [
        { lat: 10, lng: 10, at: iso(25 * HOUR) }, // 창 밖
        { lat: 10.1, lng: 10.1, at: iso(23 * HOUR) }, // 창 안
        { lat: 10.2, lng: 10.2, at: iso(1 * HOUR) },
      ],
      { nowMs: NOW, windowMs: MIL_TRAIL_WINDOW_MS },
    );
    expect(points).toHaveLength(2);
    expect(points[0]!.lat).toBeCloseTo(10.1, 6);
    expect(points[1]!.lat).toBeCloseTo(10.2, 6);
  });

  it("시각이 없거나 좌표가 이상한 점(0,0 · NaN · 범위 밖)은 버린다", () => {
    const points = normalizeTrackPoints(
      [
        { lat: 0, lng: 0, at: iso(1 * HOUR) },
        { lat: Number.NaN, lng: 10, at: iso(1 * HOUR) },
        { lat: 95, lng: 10, at: iso(1 * HOUR) },
        { lat: 10, lng: 10, at: null },
        { lat: 10, lng: 10, at: "not-a-date" },
        { lat: 10, lng: 10, at: iso(2 * HOUR) },
      ],
      { nowMs: NOW },
    );
    expect(points).toHaveLength(1);
  });

  it("시간순으로 세우고 같은 시각 중복은 하나로 접는다", () => {
    const points = normalizeTrackPoints(
      [
        { lat: 20, lng: 20, at: iso(1 * HOUR) },
        { lat: 10, lng: 10, at: iso(3 * HOUR) },
        { lat: 15, lng: 15, at: iso(2 * HOUR) },
        { lat: 21, lng: 21, at: iso(1 * HOUR) }, // 같은 시각 중복(나중 값이 남는다)
      ],
      { nowMs: NOW },
    );
    expect(points.map((p) => p.lat)).toEqual([10, 15, 21]);
  });

  it("미래 과다 시각(시계 오차 허용 밖)은 버린다", () => {
    const points = normalizeTrackPoints(
      [{ lat: 10, lng: 10, at: new Date(NOW + 60 * MIN).toISOString() }],
      { nowMs: NOW },
    );
    expect(points).toHaveLength(0);
  });

  it("빈 데이터 · null 입력도 안전하다", () => {
    expect(normalizeTrackPoints([], { nowMs: NOW })).toEqual([]);
    expect(normalizeTrackPoints(null, { nowMs: NOW })).toEqual([]);
  });
});

describe("canConnectTrailPoints — 시간·거리 갭이면 선을 끊는다", () => {
  const a = { lat: 30, lng: 125, atMs: NOW - 60 * MIN };

  it("30분 버킷으로 이어지는 정상 항공기 이동은 연결한다", () => {
    const b = { lat: 30 + latOffset(200), lng: 125, atMs: NOW - 30 * MIN }; // 200 km / 30분 ≈ 216 kn
    expect(canConnectTrailPoints(a, b, "aircraft")).toBe(true);
  });

  it("시간 갭이 75분을 넘으면 연결하지 않는다", () => {
    const b = { lat: 30 + latOffset(50), lng: 125, atMs: a.atMs + (MIL_TRAIL_MAX_GAP_MINUTES + 1) * MIN };
    expect(canConnectTrailPoints(a, b, "aircraft")).toBe(false);
  });

  it("항공기 암시 속도가 900 kn 을 넘으면 좌표 오류로 보고 끊는다", () => {
    // 30분에 1200 km → 1296 kn
    const b = { lat: 30 + latOffset(1200), lng: 125, atMs: a.atMs + 30 * MIN };
    expect(canConnectTrailPoints(a, b, "aircraft")).toBe(false);
    // 900 kn 이하(30분에 400 km ≈ 432 kn)는 연결
    const ok = { lat: 30 + latOffset(400), lng: 125, atMs: a.atMs + 30 * MIN };
    expect(canConnectTrailPoints(a, ok, "aircraft")).toBe(true);
  });

  it("함정은 50 kn 을 넘으면 끊는다 (항공기보다 느린 문턱)", () => {
    // 30분에 400 km → 432 kn > 50 kn
    const fast = { lat: 30 + latOffset(400), lng: 125, atMs: a.atMs + 30 * MIN };
    expect(canConnectTrailPoints(a, fast, "ship")).toBe(false);
    // 30분에 20 km ≈ 21.6 kn → 연결
    const normal = { lat: 30 + latOffset(20), lng: 125, atMs: a.atMs + 30 * MIN };
    expect(canConnectTrailPoints(a, normal, "ship")).toBe(true);
    expect(AIRCRAFT_TRAIL_MAX_SPEED_KN).toBeGreaterThan(SHIP_TRAIL_MAX_SPEED_KN);
  });

  it("날짜변경선을 넘는 점프(경도 차 180 초과)는 끊는다", () => {
    const west = { lat: 35, lng: 179.9, atMs: NOW - 30 * MIN };
    const east = { lat: 35, lng: -179.9, atMs: NOW };
    expect(canConnectTrailPoints(west, east, "aircraft")).toBe(false);
  });

  it("시간이 같거나 거꾸로 가면 연결하지 않는다", () => {
    expect(canConnectTrailPoints(a, { ...a }, "aircraft")).toBe(false);
    expect(canConnectTrailPoints(a, { ...a, atMs: a.atMs - 1 }, "aircraft")).toBe(false);
  });

  it("임계값 상수는 문서화된 값이다", () => {
    expect(MIL_TRAIL_MAX_GAP_MINUTES).toBe(75);
    expect(AIRCRAFT_TRAIL_MAX_SPEED_KN).toBe(900);
    expect(SHIP_TRAIL_MAX_SPEED_KN).toBe(50);
    expect(MIL_TRAIL_WINDOW_MS).toBe(24 * HOUR);
  });
});

describe("buildEffectiveMilTracks — 이력 + 현재 스냅숏 위치", () => {
  it("같은 hex 의 현재 위치를 최신 점으로 붙인다", () => {
    const aircraft = [
      airTrack("ae0001", "N123AB", [
        { lat: 30, lng: 125, at: iso(60 * MIN) },
        { lat: 30.5, lng: 125, at: iso(30 * MIN) },
      ]),
    ];
    const { aircraft: out } = buildEffectiveMilTracks({
      aircraft,
      liveAircraft: [{ hex: "AE0001", lat: 30.8, lng: 125, timestamp: iso(0) }],
      nowMs: NOW,
    });
    expect(out).toHaveLength(1);
    expect(out[0]!.points).toHaveLength(3);
    expect(out[0]!.points[2]!.lat).toBeCloseTo(30.8, 6);
    expect(out[0]!.points[2]!.atMs).toBe(NOW);
  });

  it("현재 위치가 이력의 마지막 점과 같은 자리면 점을 늘리지 않고 시각만 새로 한다", () => {
    const aircraft = [
      airTrack("ae0002", null, [{ lat: 31, lng: 125, at: iso(30 * MIN) }]),
    ];
    const { aircraft: out } = buildEffectiveMilTracks({
      aircraft,
      liveAircraft: [{ hex: "ae0002", lat: 31, lng: 125, timestamp: iso(0) }],
      nowMs: NOW,
    });
    expect(out[0]!.points).toHaveLength(1);
    expect(out[0]!.points[0]!.atMs).toBe(NOW);
  });

  it("이력이 이미 더 새 관측이면 현재 위치를 붙이지 않는다", () => {
    const aircraft = [
      airTrack("ae0003", null, [{ lat: 31, lng: 125, at: iso(0) }]),
    ];
    const { aircraft: out } = buildEffectiveMilTracks({
      aircraft,
      liveAircraft: [{ hex: "ae0003", lat: 31.4, lng: 125, timestamp: iso(30 * MIN) }],
      nowMs: NOW,
    });
    expect(out[0]!.points).toHaveLength(1);
    expect(out[0]!.points[0]!.lat).toBeCloseTo(31, 6);
  });

  it("이력에 없는 개체의 현재 위치만으로는 트랙을 만들지 않는다", () => {
    const { aircraft, ships } = buildEffectiveMilTracks({
      aircraft: [],
      liveAircraft: [{ hex: "abcdef", lat: 10, lng: 10, timestamp: iso(0) }],
      liveShips: [{ mmsi: "369872000", lat: 10, lng: 10, timestamp: iso(0) }],
      nowMs: NOW,
    });
    expect(aircraft).toEqual([]);
    expect(ships).toEqual([]);
  });

  it("함정 트랙에 mmsi 로 현재 위치를 붙이고, 호출부호 잡음(@)은 라벨에서 버린다", () => {
    const { aircraft, ships } = buildEffectiveMilTracks({
      aircraft: [airTrack("ae0004", null, [{ lat: 10, lng: 10, at: iso(40 * MIN) }], "@@@@@@@@")],
      ships: [
        shipTrack("369872000", "USS TEST", [
          { lat: 20, lng: 130, at: iso(60 * MIN) },
          { lat: 20.1, lng: 130, at: iso(30 * MIN) },
        ]),
      ],
      liveShips: [{ mmsi: "369872000", lat: 20.15, lng: 130, timestamp: iso(0) }],
      nowMs: NOW,
    });
    expect(aircraft[0]!.label).toBe("AE0004");
    expect(ships[0]!.points).toHaveLength(3);
    expect(ships[0]!.label).toBe("USS TEST");
  });

  it("빈 입력 · null 입력도 안전하다", () => {
    expect(buildEffectiveMilTracks({ nowMs: NOW })).toEqual({ aircraft: [], ships: [] });
    expect(
      buildEffectiveMilTracks({ aircraft: null, ships: null, liveAircraft: null, nowMs: NOW }),
    ).toEqual({ aircraft: [], ships: [] });
  });
});

describe("buildMilTrailSegments / GeoJSON — 감쇠하는 얇은 선 · 창 만료 자동 제거", () => {
  const makeTrack = (): EffectiveMilTrack =>
    effectiveAir("ae0010", "N123AB", [
      { lat: 30, lng: 125, at: iso(90 * MIN) },
      { lat: 30.05, lng: 125, at: iso(60 * MIN) },
      { lat: 30.1, lng: 125, at: iso(30 * MIN) },
      { lat: 30.15, lng: 125, at: iso(0) },
    ]);

  it("연속된 점은 선분으로 잇고, 오래된 선분일수록 opacity 가 낮다", () => {
    const segs = buildMilTrailSegments([makeTrack()], NOW);
    expect(segs).toHaveLength(3);
    // 첫 선분(75분 전) < 중간 선분(45분 전) < 마지막 선분(지금)
    expect(segs[0]!.opacity).toBeLessThan(segs[1]!.opacity);
    expect(segs[1]!.opacity).toBeLessThan(segs[2]!.opacity);
    expect(segs[2]!.opacity).toBeGreaterThan(0.9);
    expect(segs.every((s) => s.opacity > 0 && s.opacity <= 1)).toBe(true);
  });

  it("시간 갭이 있으면 선을 끊고 별도 구간을 만들지 않는다 (워프 직선 금지)", () => {
    const track = effectiveAir("ae0011", "N123AB", [
      { lat: 30, lng: 125, at: iso(6 * HOUR) },
      { lat: 30.05, lng: 125, at: iso(5.5 * HOUR) },
      { lat: 33, lng: 125, at: iso(30 * MIN) }, // 5시간 갭 + 300 km 점프
      { lat: 33.05, lng: 125, at: iso(0) },
    ]);
    const segs = buildMilTrailSegments([track], NOW);
    // 각 구간 1개씩(총 2개), 30°대와 33°대를 잇는 선분은 없다
    expect(segs).toHaveLength(2);
    for (const s of segs) {
      const latA = s.coordinates[0]![1];
      const latB = s.coordinates[1]![1];
      expect(Math.abs(latA - latB)).toBeLessThan(1); // 한 선분이 300 km 를 가로지르지 않는다
    }
    expect(segs.filter((s) => s.coordinates[0]![1] > 32)).toHaveLength(1);
    expect(segs.filter((s) => s.coordinates[0]![1] < 31)).toHaveLength(1);
  });

  it("거리 갭(말도 안 되는 속도)이면 선을 긋지 않는다", () => {
    const track = effectiveAir("ae0012", "N123AB", [
      { lat: 30, lng: 125, at: iso(30 * MIN) },
      { lat: 40, lng: 125, at: iso(0) }, // 30분에 1,100 km → 1,180 kn
    ]);
    expect(buildMilTrailSegments([track], NOW)).toHaveLength(0);
  });

  it("창(24h)을 지난 점은 선분을 만들지 않는다", () => {
    const track = effectiveAir("ae0013", "N123AB", [
      { lat: 30, lng: 125, at: iso(26 * HOUR) },
      { lat: 30.05, lng: 125, at: iso(25 * HOUR) },
    ]);
    const fc = buildMilTrailsGeoJson([track], NOW);
    expect(fc.features).toHaveLength(0);
  });

  it("창 끝에 걸친 점은 감쇠 0 이라 그 선분이 사라지고, 최신 선분만 남는다", () => {
    // 23.9h 전 점(opacity≈0.004) → 23.5h 전 점(0.02) : 평균 < 0.03 → 제외
    // 23.5h 전 → 지금(불가: 갭) 이므로 23.5h→23h 두 점 + 30분 전→지금 두 점으로 구성
    const track = effectiveAir("ae0014", "N123AB", [
      { lat: 30, lng: 125, at: iso(23.9 * HOUR) },
      { lat: 30.01, lng: 125, at: iso(23.5 * HOUR) },
      { lat: 30.02, lng: 125, at: iso(30 * MIN) },
      { lat: 30.03, lng: 125, at: iso(0) },
    ]);
    const segs = buildMilTrailSegments([track], NOW);
    // 23.9h→23.5h 선분은 opacity 평균 < 0.03 이라 만들지 않는다
    expect(segs.every((s) => s.coordinates[0]![1] >= 30.02 - 1e-6 || s.coordinates[1]![1] >= 30.02 - 1e-6)).toBe(true);
    expect(segs).toHaveLength(1);
  });

  it("GeoJSON 피처는 trackKind · opacity 속성을 갖고 빈 입력은 빈 FeatureCollection", () => {
    const fc = buildMilTrailsGeoJson([makeTrack()], NOW);
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features).toHaveLength(3);
    const props = fc.features[0]!.properties as Record<string, unknown>;
    expect(props.trackKind).toBe("aircraft");
    expect(props.id).toBe("ae0010");
    expect(typeof props.opacity).toBe("number");
    expect((fc.features[0]!.geometry as GeoJSON.LineString).coordinates).toHaveLength(2);

    expect(buildMilTrailsGeoJson([], NOW).features).toEqual([]);
    expect(buildMilTrailsGeoJson(null, NOW).features).toEqual([]);
  });

  it("선분 피처 수 상한에서 멈춘다", () => {
    const track = makeTrack();
    expect(buildMilTrailSegments([track], NOW, MIL_TRAIL_WINDOW_MS, 2)).toHaveLength(2);
  });
});

describe("detectMilStandoffs — 진영 미상은 표시하지 않는다", () => {
  const base = { lat: 30, lng: 125 };
  const p = (latKm: number, msAgo: number) => ({
    lat: base.lat + latOffset(latKm),
    lng: base.lng,
    at: iso(msAgo),
  });

  it("서로 다른 진영(미국 항공기 ↔ 중국 항공기)이 같은 시각 창·근접 거리면 대치 지점 1개", () => {
    const us = effectiveAir("ae1", "N123AB", [p(0, 10 * MIN)]);
    const cn = effectiveAir("780abc", "B-1234", [p(40, 5 * MIN)]);
    const out = detectMilStandoffs([us, cn], { timeWindowMs: 45 * MIN });
    expect(out).toHaveLength(1);
    const s = out[0]!;
    expect(s.tone).toBe("air");
    expect(s.distanceKm).toBeCloseTo(40, 0);
    expect(s.a.countryCode).toBe("US");
    expect(s.b.countryCode).toBe("CN");
    expect(s.at).toBe(iso(5 * MIN));
    expect(s.lat).toBeCloseTo(base.lat + latOffset(20), 3);
  });

  it("같은 진영(미국 ↔ 영국)은 대치로 표시하지 않는다", () => {
    const us = effectiveAir("ae1", "N123AB", [p(0, 10 * MIN)]);
    const uk = effectiveAir("400001", "G-ABCD", [p(30, 5 * MIN)]);
    expect(detectMilStandoffs([us, uk])).toHaveLength(0);
  });

  it("진영을 모르는 개체(등록번호 미판독 군용 시리얼 · 미등재 MMSI)는 가깝고 동시여도 표시하지 않는다", () => {
    const us = effectiveAir("ae1", "N123AB", [p(0, 10 * MIN)]);
    const unknownSerial = effectiveAir("ae2", "62-3500", [p(20, 5 * MIN)]);
    const unknownReg = effectiveAir("ae3", null, [p(20, 5 * MIN)]);
    expect(detectMilStandoffs([us, unknownSerial])).toHaveLength(0);
    expect(detectMilStandoffs([us, unknownReg])).toHaveLength(0);
    // MMSI MID 미등재(200000000) 인 함정
    const unknownShip = effectiveShip("200000000", [p(10, 5 * MIN)]);
    expect(detectMilStandoffs([us, unknownShip])).toHaveLength(0);
  });

  it("시각 창(±45분) 밖이면 표시하지 않는다", () => {
    const us = effectiveAir("ae1", "N123AB", [p(0, 2 * HOUR)]);
    const cn = effectiveAir("780abc", "B-1234", [p(30, 0)]);
    expect(detectMilStandoffs([us, cn])).toHaveLength(0);
  });

  it("거리 문턱(항공 80 km · 함정 40 km) 밖이면 표시하지 않는다", () => {
    const usAir = effectiveAir("ae1", "N123AB", [p(0, 10 * MIN)]);
    const cnAir = effectiveAir("780abc", "B-1234", [p(120, 5 * MIN)]);
    expect(detectMilStandoffs([usAir, cnAir])).toHaveLength(0);

    const usShip = effectiveShip("369872000", [p(0, 10 * MIN)]); // 미국
    const cnShipFar = effectiveShip("412000001", [p(60, 5 * MIN)]); // 중국 — 함정 대 함정은 40 km 문턱 밖
    expect(detectMilStandoffs([usShip, cnShipFar])).toHaveLength(0);
    const cnShipNear = effectiveShip("412000001", [p(30, 5 * MIN)]);
    const sea = detectMilStandoffs([usShip, cnShipNear]);
    expect(sea).toHaveLength(1);
    expect(sea[0]!.tone).toBe("sea");
  });

  it("항공기 ↔ 함정이 80 km 이내면 대치로 표시하고 톤은 sea(앰버)", () => {
    const usAir = effectiveAir("ae1", "N123AB", [p(0, 10 * MIN)]);
    const cnShip = effectiveShip("412000001", [p(60, 5 * MIN)]);
    const out = detectMilStandoffs([usAir, cnShip]);
    expect(out).toHaveLength(1);
    expect(out[0]!.tone).toBe("sea");
  });

  it("가까운 여러 쌍은 80 km 안에서 하나의 링으로 묶고, 먼 곳은 따로 표시한다", () => {
    const us1 = effectiveAir("ae1", "N123AB", [p(0, 10 * MIN)]);
    const cn1 = effectiveAir("780abc", "B-1234", [p(30, 5 * MIN)]);
    const cn2 = effectiveAir("780abd", "B-5678", [p(32, 5 * MIN)]);
    // 다른 먼 해역 (300 km 북쪽)
    const us2 = effectiveAir("ae2", "N999ZZ", [p(300, 10 * MIN)]);
    const cn3 = effectiveAir("780abe", "B-9999", [p(330, 5 * MIN)]);

    const out = detectMilStandoffs([us1, cn1, cn2, us2, cn3]);
    expect(out).toHaveLength(2);
    // 최신 관측 순 정렬
    expect(out[0]!.at >= out[1]!.at).toBe(true);
  });

  it("빈 데이터 · 단일 트랙 · null 입력도 안전하다", () => {
    expect(detectMilStandoffs([])).toEqual([]);
    expect(detectMilStandoffs(null)).toEqual([]);
    expect(detectMilStandoffs([effectiveAir("ae1", "N123AB", [p(0, 10 * MIN)])])).toEqual([]);
  });

  it("factionOfIso2 — 목록 밖 국가는 null", () => {
    expect(factionOfIso2("US")).toBe("west");
    expect(factionOfIso2("kr")).toBe("west");
    expect(factionOfIso2("CN")).toBe("crink");
    expect(factionOfIso2("IR")).toBe("crink");
    expect(factionOfIso2("UA")).toBeNull();
    expect(factionOfIso2(null)).toBeNull();
  });

  it("대치 링 GeoJSON — index · tone · 색(스틸블루/앰버)", () => {
    const us = effectiveAir("ae1", "N123AB", [p(0, 10 * MIN)]);
    const cn = effectiveAir("780abc", "B-1234", [p(30, 5 * MIN)]);
    const usShip = effectiveShip("369872000", [p(0, 10 * MIN)]);
    const cnShip = effectiveShip("412000001", [p(20, 5 * MIN)]);
    const standoffs = detectMilStandoffs([us, cn, usShip, cnShip]);
    expect(standoffs.length).toBeGreaterThanOrEqual(1);
    const fc = buildMilStandoffGeoJson(standoffs);
    expect(fc.features).toHaveLength(standoffs.length);
    for (const [i, f] of fc.features.entries()) {
      const props = f.properties as Record<string, unknown>;
      expect(props.index).toBe(i);
      expect(props.id).toBe(standoffs[i]!.id);
      expect(props.color).toBe(
        standoffs[i]!.tone === "air" ? MIL_STANDOFF_AIR_COLOR : MIL_STANDOFF_SEA_COLOR,
      );
    }
    expect(MIL_STANDOFF_AIR_COLOR).not.toBe(MIL_STANDOFF_SEA_COLOR);
    expect(buildMilStandoffGeoJson(null).features).toEqual([]);
  });
});

describe("groupAircraftHistoryRows / groupShipHistoryRows — D1 행 묶기", () => {
  it("hex 별로 묶어 시간순으로 세우고 최신 식별 정보를 남긴다", () => {
    const tracks = groupAircraftHistoryRows([
      { hex: "AE01", callsign: "OLD01", registration: null, type: "KC-135", lat: 30, lng: 125, sampledAt: iso(2 * HOUR) },
      { hex: "ae01", callsign: "NEW01", registration: "N123AB", type: "KC-135", lat: 30.1, lng: 125, sampledAt: iso(1 * HOUR) },
      { hex: "ae02", callsign: null, registration: null, type: null, lat: 10, lng: 10, sampledAt: iso(1 * HOUR) },
    ]);
    expect(tracks).toHaveLength(2);
    const a = tracks.find((t) => t.hex === "ae01")!;
    expect(a.points).toHaveLength(2);
    expect(a.points[0]!.at < a.points[1]!.at).toBe(true);
    expect(a.callsign).toBe("NEW01");
    expect(a.registration).toBe("N123AB");
    // 최신 관측 순 정렬 — ae01(1h 전) 이 ae02(1h 전) 앞 또는 동률
    expect(tracks.every((t) => t.points.length > 0)).toBe(true);
  });

  it("점 상한(30분 버킷 × 48)을 넘으면 오래된 점부터 버린다", () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({
      hex: "ae99",
      lat: 30 + i * 0.001,
      lng: 125,
      sampledAt: new Date(NOW - (60 - i) * 30 * MIN).toISOString(),
    }));
    const [track] = groupAircraftHistoryRows(rows, 48);
    expect(track!.points).toHaveLength(48);
    expect(track!.points[47]!.lat).toBeCloseTo(30 + 59 * 0.001, 5);
  });

  it("이상 좌표(0,0 · NaN) 행과 잘못된 시각 행은 버린다", () => {
    const tracks = groupAircraftHistoryRows([
      { hex: "ae01", lat: 0, lng: 0, sampledAt: iso(1 * HOUR) },
      { hex: "ae01", lat: Number.NaN, lng: 125, sampledAt: iso(1 * HOUR) },
      { hex: "ae01", lat: 30, lng: 125, sampledAt: "nope" },
      { hex: "ae01", lat: 30, lng: 125, sampledAt: iso(2 * HOUR) },
    ]);
    expect(tracks).toHaveLength(1);
    expect(tracks[0]!.points).toHaveLength(1);
  });

  it("함정 이력 행은 mmsi 별로 묶고 선명을 최신 행 값으로 남긴다", () => {
    const tracks = groupShipHistoryRows([
      { mmsi: "369872000", shipName: "OLD NAME", lat: 20, lng: 130, sampledAt: iso(2 * HOUR) },
      { mmsi: "369872000", shipName: "NEW NAME", lat: 20.05, lng: 130, sampledAt: iso(1 * HOUR) },
      { mmsi: "412000001", shipName: null, lat: 5, lng: 110, sampledAt: iso(1 * HOUR) },
    ]);
    expect(tracks).toHaveLength(2);
    const us = tracks.find((t) => t.mmsi === "369872000")!;
    expect(us.shipName).toBe("NEW NAME");
    expect(us.points).toHaveLength(2);
  });

  it("빈 입력 · null 입력도 안전하다", () => {
    expect(groupAircraftHistoryRows([])).toEqual([]);
    expect(groupAircraftHistoryRows(null)).toEqual([]);
    expect(groupShipHistoryRows([])).toEqual([]);
    expect(groupShipHistoryRows(null)).toEqual([]);
  });
});

describe("색 상수 — 꼬리선은 스틸블루 계열 · 함정은 앰버 계열", () => {
  it("빈 데이터에서도 상수는 유효한 hex 다", () => {
    expect(MIL_TRAIL_AIRCRAFT_COLOR).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
