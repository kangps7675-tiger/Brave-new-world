import { describe, expect, it } from "vitest";
import { flamesFromUkmto } from "@/lib/strikeFlames";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

const NOW = Date.parse("2026-08-01T12:00:00Z");

function inc(over: Partial<UkmtoIncidentPoint>): UkmtoIncidentPoint {
  return {
    id: "1",
    incidentNumber: 101,
    incidentTypeName: "Attack",
    pinColour: null,
    lat: 25.1,
    lng: 56.9,
    region: "Gulf of Oman",
    place: "Lima, Oman",
    vesselName: null,
    vesselType: "Tanker",
    detail: "The CSO of a tanker reports the vessel has been struck by an unknown projectile which has caused damage to the engine room.",
    utcDateOfIncident: "2026-08-01T08:00:00Z",
    ...over,
  };
}

describe("flamesFromUkmto", () => {
  it("unknown projectile 피격 문구를 불꽃으로 만든다", () => {
    const [f] = flamesFromUkmto([inc({})], NOW);
    expect(f.origin).toBe("ukmto");
    expect(f.source).toBe("UKMTO");
    expect(f.kind).toBe("missile");
    expect(f.id).toBe("ukmto:1");
  });
  it("드론이 적혀 있으면 drone", () => {
    const [f] = flamesFromUkmto([inc({ detail: "Vessel was hit by a drone, causing a fire." })], NOW);
    expect(f.kind).toBe("drone");
  });
  it("Attack이 아니거나 맞았다는 말이 없으면 거른다", () => {
    expect(flamesFromUkmto([inc({ incidentTypeName: "Suspicious Activity" })], NOW)).toHaveLength(0);
    expect(flamesFromUkmto([inc({ detail: "Vessel reports an explosion heard nearby." })], NOW)).toHaveLength(0);
    expect(flamesFromUkmto([inc({ detail: "Master reports a projectile hit the sea, no damage." })], NOW)).toHaveLength(0);
    expect(flamesFromUkmto([inc({ detail: "Projectile was intercepted before it struck the vessel." })], NOW)).toHaveLength(0);
  });
  it("48시간이 지났거나 좌표가 없으면 거른다", () => {
    expect(flamesFromUkmto([inc({ utcDateOfIncident: "2026-07-29T08:00:00Z" })], NOW)).toHaveLength(0);
    expect(flamesFromUkmto([inc({ lat: Number.NaN })], NOW)).toHaveLength(0);
  });
});
