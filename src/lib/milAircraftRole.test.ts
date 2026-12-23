import { describe, expect, it } from "vitest";
import type { MilitaryAircraft } from "@/data/geoTypes";
import {
  countMilitaryRoles,
  coreOperationalCount,
  filterCoreOperationalAircraft,
  isCoreOperationalRole,
  militaryOpRole,
  withMilitaryRoles,
} from "@/lib/milAircraftRole";

function aircraft(partial: Partial<MilitaryAircraft>): MilitaryAircraft {
  return {
    id: "abc123",
    hex: "abc123",
    callsign: null,
    registration: null,
    lat: 0,
    lng: 0,
    altitude: 30000,
    altitudeGeom: null,
    groundSpeed: 400,
    indicatedAirspeed: null,
    trueAirspeed: null,
    mach: null,
    track: null,
    trackRate: null,
    roll: null,
    magHeading: null,
    trueHeading: null,
    baroRate: null,
    geomRate: null,
    squawk: null,
    emergency: null,
    type: null,
    category: null,
    dbFlags: null,
    windDirection: null,
    windSpeed: null,
    navAltitudeMcp: null,
    navHeading: null,
    navModes: null,
    seen: null,
    seenPos: null,
    rssi: null,
    acasAdvisory: null,
    timestamp: null,
    ...partial,
  };
}

describe("militaryOpRole", () => {
  it("헬기는 핵심 작전 기체가 아니다", () => {
    const role = militaryOpRole(aircraft({ category: "A7", type: "UH60" }));
    expect(role).toBe("heli_light");
    expect(isCoreOperationalRole(role)).toBe(false);
  });

  it("A1 경량 고정익도 헬기 묶음으로 내린다", () => {
    expect(militaryOpRole(aircraft({ category: "A1", type: null }))).toBe("heli_light");
    expect(militaryOpRole(aircraft({ category: "A1", type: "C172" }))).toBe("heli_light");
  });

  it("급유기·수송기·전투기·정찰기는 핵심이다", () => {
    expect(militaryOpRole(aircraft({ type: "KC135" }))).toBe("tanker");
    expect(militaryOpRole(aircraft({ type: "C17" }))).toBe("transport");
    expect(militaryOpRole(aircraft({ type: "F16" }))).toBe("combat");
    expect(militaryOpRole(aircraft({ type: "RC135" }))).toBe("recon");
    expect(militaryOpRole(aircraft({ type: "E3" }))).toBe("recon");
    expect(militaryOpRole(aircraft({ type: "P8" }))).toBe("recon");
    for (const role of ["tanker", "transport", "combat", "recon"] as const) {
      expect(isCoreOperationalRole(role)).toBe(true);
    }
  });

  it("훈련기는 지원, 기종을 모르면 미분류", () => {
    expect(militaryOpRole(aircraft({ type: "T38" }))).toBe("support");
    expect(militaryOpRole(aircraft({ type: null }))).toBe("other");
  });
});

describe("필터·집계", () => {
  const fleet = [
    aircraft({ id: "1", type: "KC46" }),
    aircraft({ id: "2", type: "F35" }),
    aircraft({ id: "3", category: "A7" }),
    aircraft({ id: "4", category: "A7" }),
    aircraft({ id: "5", type: "C130", category: "A1" }),
  ];

  it("핵심 작전 기체만 남긴다", () => {
    const core = filterCoreOperationalAircraft(withMilitaryRoles(fleet));
    expect(core.map((ac) => ac.id)).toEqual(["1", "2", "5"]);
  });

  it("묶음별 대수를 센다", () => {
    const tagged = withMilitaryRoles(fleet);
    expect(countMilitaryRoles(tagged)).toMatchObject({
      tanker: 1,
      combat: 1,
      transport: 1,
      heli_light: 2,
      recon: 0,
    });
    expect(coreOperationalCount(tagged)).toBe(3);
  });

  it("이미 붙은 role은 그대로 둔다", () => {
    const tagged = withMilitaryRoles([aircraft({ id: "9", type: "F16", role: "recon" })]);
    expect(tagged[0].role).toBe("recon");
  });
});
