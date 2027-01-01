import { describe, expect, it } from "vitest";
import {
  AIRCRAFT_DR_PRESET,
  VESSEL_DR_PRESET,
  aircraftFixFromAdsb,
  aircraftHeadingDeg,
  buildDrMotionFeatures,
  deadReckonPosition,
  greatCircleDestination,
  normalizeCourseDeg,
  parseFixTimeMs,
  vesselFixFromAis,
  type DeadReckonInput,
  type DrMovedTrack,
} from "@/lib/realtime/deadReckoning";

const NOW = Date.UTC(2027, 0, 2, 0, 0, 0);
const FIX = NOW - 600_000; // 10분 전

function vessel(over: Partial<DeadReckonInput> = {}): DeadReckonInput {
  return {
    lat: 0,
    lng: 0,
    speedKnots: 20,
    courseDeg: 90,
    fixTimeMs: FIX,
    ...over,
  };
}

describe("대권 이동 — greatCircleDestination", () => {
  it("적도에서 동쪽 1°(약 111.19km)는 같은 위도·경도 +1°다", () => {
    const kmPerDeg = (Math.PI / 180) * 6371.0088;
    const p = greatCircleDestination(0, 0, 90, kmPerDeg);
    expect(p.lat).toBeCloseTo(0, 6);
    expect(p.lng).toBeCloseTo(1, 5);
  });

  it("적도에서 북쪽 1°는 위도 +1°, 경도 그대로다", () => {
    const kmPerDeg = (Math.PI / 180) * 6371.0088;
    const p = greatCircleDestination(0, 10, 0, kmPerDeg);
    expect(p.lat).toBeCloseTo(1, 5);
    expect(p.lng).toBeCloseTo(10, 5);
  });

  it("날짜변경선을 넘으면 경도를 [-180, 180)로 접는다", () => {
    const p = greatCircleDestination(0, 179.9, 90, 50);
    expect(p.lng).toBeLessThan(0);
    expect(p.lng).toBeGreaterThanOrEqual(-180);
  });

  it("이동 거리 0이면 원점 그대로다", () => {
    expect(greatCircleDestination(35.1, 129.1, 90, 0)).toEqual({ lat: 35.1, lng: 129.1 });
  });
});

describe("deadReckonPosition — 정상 외삽", () => {
  it("20kn·동쪽·10분 전 수신 → 적도에서 동쪽으로 3.33해리(6.17km) 외삽한다", () => {
    const pos = deadReckonPosition(vessel(), { nowMs: NOW, preset: VESSEL_DR_PRESET });
    expect(pos.isExtrapolated).toBe(true);
    expect(pos.reason).toBe("none");
    expect(pos.appliedMs).toBe(600_000);
    expect(pos.elapsedMs).toBe(600_000);
    expect(pos.speedKnots).toBe(20);
    expect(pos.courseDeg).toBe(90);
    expect(pos.distanceKm).toBeCloseTo(20 * 1.852 * (600_000 / 3_600_000), 6);
    expect(pos.reportedLat).toBe(0);
    expect(pos.reportedLng).toBe(0);
    expect(pos.lat).toBeCloseTo(0, 6);
    expect(pos.lng).toBeCloseTo(0.0555, 3);
  });

  it("수신 좌표는 그대로 reported에 남는다 — 입력을 바꾸지 않는다", () => {
    const input = vessel({ lat: 26.5, lng: 56.2 });
    const pos = deadReckonPosition(input, { nowMs: NOW });
    expect(pos.reportedLat).toBe(26.5);
    expect(pos.reportedLng).toBe(56.2);
    expect(input.lat).toBe(26.5);
    expect(pos.lat).not.toBe(26.5);
  });
});

describe("과도 외삽 차단 — 클램프", () => {
  it("10분을 넘은 좌표는 10분으로 잘라 외삽한다 (max-extrapolation)", () => {
    const old = deadReckonPosition(vessel({ fixTimeMs: NOW - 30 * 60_000 }), { nowMs: NOW });
    const ten = deadReckonPosition(vessel({ fixTimeMs: NOW - 10 * 60_000 }), { nowMs: NOW });
    expect(old.appliedMs).toBe(600_000);
    expect(old.elapsedMs).toBe(600_000);
    expect(old.reason).toBe("max-extrapolation");
    expect(old.lng).toBeCloseTo(ten.lng, 9);
  });

  it("비현실 속도는 상한으로 클램프하고 speed-clamped로 표시한다 (선박 60kn)", () => {
    const pos = deadReckonPosition(vessel({ speedKnots: 900 }), { nowMs: NOW, preset: VESSEL_DR_PRESET });
    expect(pos.isExtrapolated).toBe(true);
    expect(pos.speedClamped).toBe(true);
    expect(pos.speedKnots).toBe(60);
    expect(pos.reason).toBe("speed-clamped");
    expect(pos.distanceKm).toBeCloseTo(60 * 1.852 * (600_000 / 3_600_000), 6);
  });

  it("항공기는 1500kn 상한을 쓴다", () => {
    const pos = deadReckonPosition(vessel({ speedKnots: 4000 }), { nowMs: NOW, preset: AIRCRAFT_DR_PRESET });
    expect(pos.speedKnots).toBe(1500);
    expect(pos.speedClamped).toBe(true);
    const slowJet = deadReckonPosition(vessel({ speedKnots: 480 }), { nowMs: NOW, preset: AIRCRAFT_DR_PRESET });
    expect(slowJet.speedClamped).toBe(false);
    expect(slowJet.reason).toBe("none");
  });

  it("정지 표적(속도 0·null·최소 미만)은 움직이지 않는다 (not-moving)", () => {
    for (const speedKnots of [0, null, undefined, 0.5]) {
      const pos = deadReckonPosition(vessel({ speedKnots }), { nowMs: NOW });
      expect(pos.isExtrapolated).toBe(false);
      expect(pos.reason).toBe("not-moving");
      expect(pos.lat).toBe(0);
      expect(pos.lng).toBe(0);
      expect(pos.distanceKm).toBe(0);
    }
  });

  it("침로가 없으면 방향을 만들지 않는다 (no-course)", () => {
    const pos = deadReckonPosition(vessel({ courseDeg: null }), { nowMs: NOW });
    expect(pos.isExtrapolated).toBe(false);
    expect(pos.reason).toBe("no-course");
    expect(pos.lng).toBe(0);
  });

  it("수신 시각이 없으면 외삽하지 않는다 (no-fix-time)", () => {
    const pos = deadReckonPosition(vessel({ fixTimeMs: null }), { nowMs: NOW });
    expect(pos.isExtrapolated).toBe(false);
    expect(pos.reason).toBe("no-fix-time");
  });

  it("수신 시각이 미래면 외삽하지 않는다 (future-fix)", () => {
    const pos = deadReckonPosition(vessel({ fixTimeMs: NOW + 5_000 }), { nowMs: NOW });
    expect(pos.isExtrapolated).toBe(false);
    expect(pos.reason).toBe("future-fix");
    expect(pos.appliedMs).toBe(0);
  });

  it("좌표가 깨졌으면 외삽하지 않는다 (invalid-position)", () => {
    for (const over of [{ lat: Number.NaN }, { lng: 181 }, { lat: 95 }]) {
      const pos = deadReckonPosition(vessel(over), { nowMs: NOW });
      expect(pos.isExtrapolated).toBe(false);
      expect(pos.reason).toBe("invalid-position");
    }
  });
});

describe("정규화·파싱·어댑터", () => {
  it("침로 0(북)은 유효값이고 360·-90을 [0,360)으로 접는다", () => {
    expect(normalizeCourseDeg(0)).toBe(0);
    expect(normalizeCourseDeg(360)).toBe(0);
    expect(normalizeCourseDeg(-90)).toBe(270);
    expect(normalizeCourseDeg(725)).toBe(5);
    expect(normalizeCourseDeg(null)).toBeNull();
    expect(normalizeCourseDeg(Number.NaN)).toBeNull();
  });

  it("타임스탬프 ISO 문자열과 epoch ms를 읽고 깨진 값은 null이다", () => {
    expect(parseFixTimeMs("2027-01-02T00:00:00.000Z")).toBe(NOW);
    expect(parseFixTimeMs(NOW)).toBe(NOW);
    expect(parseFixTimeMs("")).toBeNull();
    expect(parseFixTimeMs("not-a-date")).toBeNull();
    expect(parseFixTimeMs(null)).toBeNull();
    expect(parseFixTimeMs(123)).toBeNull();
  });

  it("AIS 레코드는 SOG·COG(없으면 trueHeading)·timestamp만 쓴다", () => {
    const fix = vesselFixFromAis({
      lat: 1,
      lng: 2,
      speedOverGround: 12.5,
      courseOverGround: null,
      trueHeading: 45,
      timestamp: "2027-01-02T00:00:00.000Z",
    });
    expect(fix).toEqual({ lat: 1, lng: 2, speedKnots: 12.5, courseDeg: 45, fixTimeMs: NOW });
  });

  it("ADS-B 레코드는 track 우선, timestamp가 없으면 seen(초)으로 수신 시각을 복원한다", () => {
    const fix = aircraftFixFromAdsb(
      { lat: 35, lng: 129, groundSpeed: 450, track: 270, trueHeading: 260, magHeading: 250, timestamp: null, seen: 30 },
      NOW,
    );
    expect(fix.courseDeg).toBe(270);
    expect(fix.speedKnots).toBe(450);
    expect(fix.fixTimeMs).toBe(NOW - 30_000);
    expect(aircraftHeadingDeg({ track: null, trueHeading: 260 })).toBe(260);
    expect(aircraftHeadingDeg({ track: null, trueHeading: null })).toBeNull();
    const noTime = aircraftFixFromAdsb({ lat: 0, lng: 0, groundSpeed: 100, track: 0, seen: null }, NOW);
    expect(noTime.fixTimeMs).toBeNull();
  });
});

describe("꼬리선·속도 벡터 GeoJSON", () => {
  const movedPos = deadReckonPosition(vessel({ lat: 26, lng: 56, speedKnots: 18 }), {
    nowMs: NOW,
    preset: VESSEL_DR_PRESET,
  });
  const track: DrMovedTrack = { id: "mmsi-1", kind: "vessel", position: movedPos };

  it("움직이는 개체마다 꼬리선(trail)과 속도 벡터(vector) 두 선을 만든다", () => {
    const fc = buildDrMotionFeatures([track]);
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features).toHaveLength(2);
    const kinds = fc.features.map((f) => (f.properties as { kind: string }).kind).sort();
    expect(kinds).toEqual(["trail", "vector"]);
    for (const f of fc.features) {
      expect(f.geometry.type).toBe("LineString");
      const props = f.properties as { isExtrapolated: boolean; color: string };
      expect(props.isExtrapolated).toBe(true);
      expect(props.color).toBe("#5eead4");
      const coords = (f.geometry as GeoJSON.LineString).coordinates;
      expect(coords).toHaveLength(2);
      for (const [lng, lat] of coords) {
        expect(Number.isFinite(lng)).toBe(true);
        expect(Number.isFinite(lat)).toBe(true);
      }
    }
  });

  it("외삽되지 않았거나 침로·속도가 없으면 선을 만들지 않는다", () => {
    const still = deadReckonPosition(vessel({ speedKnots: 0 }), { nowMs: NOW });
    expect(buildDrMotionFeatures([{ id: "x", kind: "vessel", position: still }]).features).toHaveLength(0);
  });

  it("maxTracks를 넘는 개체는 선을 생략한다", () => {
    const tracks = Array.from({ length: 5 }, (_, i) => ({ ...track, id: `v-${i}` }));
    const fc = buildDrMotionFeatures(tracks, { maxTracks: 2 });
    expect(fc.features.length).toBeLessThanOrEqual(4);
  });

  it("항공기 선은 항공기 색을 쓴다", () => {
    const airPos = deadReckonPosition(vessel({ speedKnots: 450, courseDeg: 10 }), {
      nowMs: NOW,
      preset: AIRCRAFT_DR_PRESET,
    });
    const fc = buildDrMotionFeatures([{ id: "abc123", kind: "aircraft", position: airPos }]);
    expect(fc.features).toHaveLength(2);
    expect((fc.features[0]!.properties as { color: string }).color).toBe("#fbbf24");
  });
});
