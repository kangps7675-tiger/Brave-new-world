import { describe, expect, it } from "vitest";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import {
  aircraftSnapshotKey,
  aisVesselSnapshotKey,
  sameAircraftList,
  sameAisVesselList,
} from "@/lib/liveSnapshotDedupe";

const vessel = (over: Partial<AisVessel> = {}): AisVessel => ({
  id: "v1",
  mmsi: "123456789",
  shipName: "TEST",
  lat: 35.1,
  lng: 129.1,
  speedOverGround: 12,
  courseOverGround: 90,
  trueHeading: 91,
  timestamp: "2026-12-18T00:00:00.000Z",
  shipType: 70,
  shipTypeLabel: "Cargo",
  category: "commercial",
  ...over,
});

const aircraft = (over: Partial<MilitaryAircraft> = {}): MilitaryAircraft => ({
  id: "a1",
  hex: "abc123",
  callsign: "TEST1",
  registration: null,
  originCountry: null,
  onGround: false,
  positionSource: 0,
  lat: 35.1,
  lng: 129.1,
  altitude: 30000,
  altitudeGeom: 30500,
  groundSpeed: 450,
  indicatedAirspeed: null,
  trueAirspeed: null,
  mach: null,
  track: 90,
  trackRate: null,
  roll: null,
  magHeading: null,
  trueHeading: 90,
  baroRate: null,
  geomRate: null,
  squawk: "1234",
  emergency: null,
  type: "C17",
  category: "A5",
  dbFlags: 0,
  windDirection: null,
  windSpeed: null,
  navAltitudeMcp: null,
  navHeading: null,
  navModes: null,
  seen: 1,
  seenPos: 1,
  rssi: -20,
  acasAdvisory: null,
  timestamp: "2026-12-18T00:00:00.000Z",
  ...over,
});

describe("라이브 폴링 스냅샷 비교", () => {
  it("같은 선박 목록이면 수신 시각만 달라도 같다고 본다", () => {
    const prev = [vessel()];
    const next = [vessel({ timestamp: "2026-12-18T00:01:30.000Z" })];
    expect(sameAisVesselList(prev, next)).toBe(true);
    expect(aisVesselSnapshotKey(prev[0])).toBe(aisVesselSnapshotKey(next[0]));
  });

  it("선박 위치·식별자·상태가 달라지면 다르다고 본다", () => {
    expect(sameAisVesselList([vessel()], [vessel({ lat: 35.2 })])).toBe(false);
    expect(sameAisVesselList([vessel()], [vessel({ mmsi: "999" })])).toBe(false);
    expect(sameAisVesselList([vessel()], [vessel({ category: "military" })])).toBe(false);
    expect(sameAisVesselList([vessel()], [vessel({ disguised: true })])).toBe(false);
    expect(sameAisVesselList([vessel()], [vessel(), vessel({ id: "v2" })])).toBe(false);
  });

  it("같은 항공기 목록이면 seen/rssi/timestamp가 달라도 같다고 본다", () => {
    const prev = [aircraft()];
    const next = [
      aircraft({
        seen: 9,
        seenPos: 8,
        rssi: -11,
        timestamp: "2026-12-18T00:05:00.000Z",
      }),
    ];
    expect(sameAircraftList(prev, next)).toBe(true);
    expect(aircraftSnapshotKey(prev[0])).toBe(aircraftSnapshotKey(next[0]));
  });

  it("항공기 위치·식별자·상태가 달라지면 다르다고 본다", () => {
    expect(sameAircraftList([aircraft()], [aircraft({ lng: 130 })])).toBe(false);
    expect(sameAircraftList([aircraft()], [aircraft({ hex: "fff999" })])).toBe(false);
    expect(sameAircraftList([aircraft()], [aircraft({ emergency: "7700" })])).toBe(false);
    expect(sameAircraftList([aircraft()], [aircraft({ callsign: "OTHER" })])).toBe(false);
    expect(sameAircraftList([aircraft()], [aircraft(), aircraft({ id: "a2" })])).toBe(false);
  });
});
