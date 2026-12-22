import { describe, expect, it } from "vitest";
import type { AisVessel } from "@/data/geoTypes";
import { filterGlobeAisVessels } from "@/components/globe/hooks/useLiveOverlayMarkers";

const vessel = (overrides: Partial<AisVessel> = {}): AisVessel => ({
  id: overrides.mmsi ?? "1",
  mmsi: "1",
  shipName: "TEST SHIP",
  lat: 10,
  lng: 20,
  speedOverGround: 12,
  courseOverGround: 90,
  trueHeading: null,
  timestamp: null,
  shipType: 70,
  shipTypeLabel: "Cargo",
  category: "commercial",
  militaryKind: null,
  disguised: false,
  disguisedKind: null,
  ...overrides,
});

describe("filterGlobeAisVessels — 지구본에는 미·중·러 3대 핵잠만 노출", () => {
  it("비-미중러 AIS 잠수함은 지구본 표시 후보에서 제외한다", () => {
    const out = filterGlobeAisVessels(
      [
        vessel({
          mmsi: "431000001",
          shipName: "JS TAIGEI SUBMARINE",
          category: "military",
          militaryKind: "submarine",
        }),
        vessel({
          mmsi: "440000002",
          shipName: "ROKS SUBMARINE",
          category: "military",
          militaryKind: "submarine",
        }),
        vessel({ mmsi: "477000002" }),
      ],
      new Set(),
    );
    expect(out.map((v) => v.mmsi)).toEqual(["477000002"]);
  });

  it("잠수함이 아닌 군함·항모와 항모 AIS 병합분은 그대로 거른다", () => {
    const out = filterGlobeAisVessels(
      [
        vessel({ mmsi: "ddg", category: "military", militaryKind: "destroyer" }),
        vessel({ mmsi: "cvn", category: "military", militaryKind: "carrier" }),
        vessel({ mmsi: "merged", category: "military", militaryKind: "destroyer" }),
      ],
      new Set(["merged"]),
    );
    expect(out.map((v) => v.mmsi)).toEqual(["ddg", "cvn"]);
  });
});
