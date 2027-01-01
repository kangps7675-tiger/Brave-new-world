import { describe, expect, it } from "vitest";
import {
  buildTrafficTailFeatures,
  collectTrafficTails,
  destinationPoint,
  type FxTrafficTail,
} from "./trafficTails";

describe("항공기·선박 꼬리", () => {
  it("침로 반대쪽으로 실제 속도에 비례한 꼬리를 뻗는다", () => {
    const [lat, lng] = destinationPoint(37, 127, 90, 10);
    expect(lng).toBeGreaterThan(127);
    expect(Math.abs(lat - 37)).toBeLessThan(0.2);
  });

  it("방위·속도가 없거나 정지한 선박·지상 항공기는 꼬리를 만들지 않는다", () => {
    const tails = collectTrafficTails(
      [
        { hex: "abc", lat: 37, lng: 127, track: 90, groundSpeed: 420, onGround: false },
        { hex: "ground", lat: 37, lng: 127, track: 90, groundSpeed: 10, onGround: true },
        { hex: "slow", lat: 37, lng: 127, track: 90, groundSpeed: 5 },
        { hex: "nohead", lat: 37, lng: 127, groundSpeed: 420 },
      ],
      [
        { id: "v1", lat: 26.5, lng: 56.2, courseOverGround: 45, speedOverGround: 12 },
        { id: "v2", lat: 26.5, lng: 56.2, courseOverGround: null, trueHeading: null, speedOverGround: 12 },
        { id: "v3", lat: 26.5, lng: 56.2, courseOverGround: 45, speedOverGround: 0 },
      ],
    );
    expect(tails.map((t) => t.id)).toEqual(["air:abc", "ship:v1"]);
    expect(tails[0]!.kind).toBe("air");
    expect(tails[1]!.kind).toBe("ship");
  });

  it("꼬리는 밝은 가까운 마디와 옅은 먼 마디 두 선분이다", () => {
    const tails: FxTrafficTail[] = [
      { id: "air:1", kind: "air", lat: 37, lng: 127, headingDeg: 90, speedKn: 450 },
      { id: "ship:1", kind: "ship", lat: 26.5, lng: 56.2, headingDeg: 0, speedKn: 12 },
    ];
    const fc = buildTrafficTailFeatures(tails);
    expect(fc.features).toHaveLength(4);
    const near = fc.features[0]!;
    const far = fc.features[1]!;
    expect(near.properties.a).toBeGreaterThan(far.properties.a);
    expect(near.properties.w).toBeGreaterThan(far.properties.w);
    // heading 90(동쪽)이면 꼬리는 서쪽으로 뻗는다
    expect(near.geometry.coordinates[1][0]).toBeLessThan(near.geometry.coordinates[0][0]);
  });

  it("약한 기기에서는 비운다", () => {
    const tails: FxTrafficTail[] = [{ id: "air:1", kind: "air", lat: 37, lng: 127, headingDeg: 90, speedKn: 450 }];
    expect(buildTrafficTailFeatures(tails, { lite: true }).features).toHaveLength(0);
  });
});
