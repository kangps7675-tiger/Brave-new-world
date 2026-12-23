import { describe, expect, it } from "vitest";
import type { TransportPath } from "@/data/geoTypes";
import {
  GROUND_WIRING_ALERT_COLORS,
  GROUND_WIRING_AXIS_COLOR,
  GROUND_WIRING_COLORS,
  GROUND_WIRING_DISCLAIMER_EN,
  GROUND_WIRING_DISCLAIMER_KO,
  GROUND_WIRING_NEARBY_KM,
  GROUND_WIRING_ON_SITE_KM,
  buildAttachedWiringFeatureCollection,
  buildHighlightWiringFeatureCollection,
  isWiringPath,
  matchFacilityWiring,
  matchFacilityWiringPaths,
  osmInfraLineToTransportPath,
  pathDistanceToFacilityKm,
  pointToSegmentKm,
  summarizeOsmWiringAxes,
  wiringAxisOfKind,
  wiringKindOfPath,
  wiringSourceOfPath,
} from "@/lib/groundWiring";

function path(
  id: string,
  kind: TransportPath["kind"],
  pts: [number, number][],
  meta?: Record<string, string | number | null>,
): TransportPath {
  const lngs = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  return {
    id,
    kind,
    name: id,
    scalerank: 2,
    lengthKm: null,
    bbox: { minLat: Math.min(...lats), minLng: Math.min(...lngs), maxLat: Math.max(...lats), maxLng: Math.max(...lngs) },
    points: pts.map(([lng, lat]) => ({ lat, lng })),
    meta,
  };
}

describe("wiringKindOfPath", () => {
  it("GEM 파이프라인과 CRINK 인프라 분류", () => {
    expect(wiringKindOfPath(path("o", "oil-pipeline", [[0, 0], [1, 0]]))).toBe("oil");
    expect(wiringKindOfPath(path("g", "gas-pipeline", [[0, 0], [1, 0]]))).toBe("gas");
    expect(wiringKindOfPath(path("s", "subsea-pipeline", [[0, 0], [1, 0]]))).toBe("subsea");
    expect(
      wiringKindOfPath(path("pl", "crink-infra", [[0, 0], [1, 0]], { crinkCategory: "power-line" })),
    ).toBe("power");
    expect(
      wiringKindOfPath(path("pp", "crink-infra", [[0, 0], [1, 0]], { crinkCategory: "pipeline" })),
    ).toBe("pipeline");
    expect(wiringKindOfPath(path("pw", "crink-infra", [[0, 0]], { crinkCategory: "power" }))).toBe("power");
    expect(
      wiringKindOfPath(path("tc", "crink-infra", [[0, 0], [1, 0]], { crinkCategory: "telecom" })),
    ).toBe("telecom");
    // 철도는 OSM Overpass 인입선만 축으로 센다
    expect(
      wiringKindOfPath(
        path("rl", "crink-infra", [[0, 0], [1, 0]], { crinkCategory: "rail", source: "osm-overpass" }),
      ),
    ).toBe("rail");
    // 해저케이블 경로는 통신·데이터 축
    expect(wiringKindOfPath(path("sc", "submarine-cable", [[0, 0], [1, 0]]))).toBe("telecom");
  });

  it("배선이 아닌 경로는 null", () => {
    expect(wiringKindOfPath(path("r", "road", [[0, 0], [1, 0]]))).toBeNull();
    // CRINK 일반 철도망(OSM Overpass 인입선이 아님)은 배선 축으로 세지 않는다
    expect(wiringKindOfPath(path("x", "crink-infra", [[0, 0], [1, 0]], { crinkCategory: "rail" }))).toBeNull();
    expect(isWiringPath(path("r", "road", [[0, 0], [1, 0]]))).toBe(false);
    expect(isWiringPath(null)).toBe(false);
  });

  it("4축 색상·축 매핑이 요구 색과 같다", () => {
    expect(GROUND_WIRING_AXIS_COLOR).toEqual({
      power: "#f59e0b",
      pipeline: "#22d3ee",
      telecom: "#a78bfa",
      rail: "#94a3b8",
    });
    expect(wiringAxisOfKind("oil")).toBe("pipeline");
    expect(wiringAxisOfKind("gas")).toBe("pipeline");
    expect(wiringAxisOfKind("subsea")).toBe("pipeline");
    expect(wiringAxisOfKind("pipeline")).toBe("pipeline");
    expect(wiringAxisOfKind("power")).toBe("power");
    expect(wiringAxisOfKind("telecom")).toBe("telecom");
    expect(wiringAxisOfKind("rail")).toBe("rail");
  });
});

describe("거리 계산", () => {
  it("점이 선분 위에 있으면 0, 1° 위도는 약 111km", () => {
    expect(pointToSegmentKm(0, 0, 0, -1, 0, 1)).toBeCloseTo(0, 5);
    const km = pointToSegmentKm(1, 0, 0, 0, 0, 0);
    expect(km).toBeGreaterThan(110);
    expect(km).toBeLessThan(112);
  });

  it("선분 밖 점은 끝점까지 거리로 잰다", () => {
    const km = pointToSegmentKm(0, 2, 0, 0, 0, 1);
    expect(km).toBeCloseTo(111.3, 0);
  });

  it("path 최단거리 — 점 1개짜리 변전소도 처리", () => {
    const p = path("sub", "crink-infra", [[0.1, 0]], { crinkCategory: "power" });
    expect(pathDistanceToFacilityKm(p, { lat: 0, lng: 0 })).toBeCloseTo(11.13, 0);
    const line = path("l", "oil-pipeline", [[0.05, 0], [0.2, 0]]);
    expect(pathDistanceToFacilityKm(line, { lat: 0, lng: 0 })).toBeCloseTo(5.56, 0);
  });
});

describe("matchFacilityWiring — 시설↔배선 매칭", () => {
  const facility = { lat: 0, lng: 0 };
  const near = path("near", "oil-pipeline", [[0, 0.02], [0.5, 0.02]]);
  const onSite = path("onsite", "gas-pipeline", [[-0.5, 0], [0.5, 0]]);
  const nearby = path("nearby", "gas-pipeline", [[-0.5, 0.15], [0.5, 0.15]]); // ~16.7km
  const justOutside = path("outside", "oil-pipeline", [[-0.5, 0.3], [0.5, 0.3]]); // ~33.4km (25km 밖)
  const far = path("far", "oil-pipeline", [[-0.5, 1.5], [0.5, 1.5]]); // ~167km
  const notWiring = path("road", "road", [[-0.5, 0], [0.5, 0]]);
  const paths = [near, onSite, nearby, justOutside, far, notWiring];

  it("10km 안은 on-site, 25km 안은 nearby, 그 밖·비배선은 제외", () => {
    const m = matchFacilityWiring(facility, paths);
    expect(m.map((x) => x.pathId)).toEqual(["onsite", "near", "nearby"]);
    expect(m.find((x) => x.pathId === "onsite")?.attachment).toBe("on-site");
    expect(m.find((x) => x.pathId === "near")?.attachment).toBe("on-site");
    expect(m.find((x) => x.pathId === "nearby")?.attachment).toBe("nearby");
    expect(m.find((x) => x.pathId === "nearby")?.distanceKm).toBeGreaterThan(GROUND_WIRING_ON_SITE_KM);
    expect(m.find((x) => x.pathId === "nearby")?.distanceKm).toBeLessThan(GROUND_WIRING_NEARBY_KM);
  });

  it("가까운 순 정렬 + 개수 상한", () => {
    const m = matchFacilityWiring(facility, paths, { max: 2 });
    expect(m.length).toBe(2);
    expect(m[0].distanceKm).toBeLessThanOrEqual(m[1].distanceKm);
  });

  it("원본 path까지 함께 돌려준다 + 출처 분류", () => {
    const paired = matchFacilityWiringPaths(facility, paths);
    expect(paired.map((p) => p.path.id)).toEqual(["onsite", "near", "nearby"]);
    expect(paired[0].match.kind).toBe("gas");
    expect(paired[0].match.source).toBe("GEM");

    const osmPipe = path("osm-pipe-77", "gas-pipeline", [[0, 0.01], [0.2, 0.01]]);
    const crink = path("crk", "crink-infra", [[0, 0.02], [0.2, 0.02]], { crinkCategory: "power-line" });
    const ovp = {
      ...path("osm-infra-way/1", "crink-infra", [[0, 0.03], [0.2, 0.03]], { crinkCategory: "pipeline", source: "osm-overpass" }),
    };
    const srcs = matchFacilityWiring(facility, [osmPipe, crink, ovp]).map((m) => m.source);
    expect(srcs).toEqual(["OSM-Overpass", "CRINK-OSM", "OSM-Overpass"]);
  });

  it("먼 시설은 어떤 배선에도 붙지 않는다", () => {
    expect(matchFacilityWiring({ lat: 40, lng: 40 }, paths)).toEqual([]);
  });
});

describe("배선 GeoJSON", () => {
  const facilities = [
    { id: "f1", lat: 0, lng: 0 },
    { id: "f2", lat: 10, lng: 10 },
  ];
  const paths = [
    path("p1", "oil-pipeline", [[0, 0.02], [0.4, 0.02]]),
    path("p2", "gas-pipeline", [[10, 10], [10.4, 10]]),
    path("p3", "gas-pipeline", [[-50, -50], [-49, -50]]),
  ];

  it("시설에 붙은 배선만 담고 경고 시설에 붙은 선에는 alert를 단다", () => {
    const fc = buildAttachedWiringFeatureCollection(
      facilities,
      paths,
      new Map([["f2", "warning" as const]]),
    );
    expect(fc.features.length).toBe(2);
    const byId = new Map(fc.features.map((f) => [f.properties?.pathId, f.properties]));
    expect(byId.get("p1")?.alert).toBe("");
    expect(byId.get("p1")?.color).toBe(GROUND_WIRING_COLORS.oil);
    expect(byId.get("p2")?.alert).toBe("warning");
    expect(byId.get("p2")?.color).toBe(GROUND_WIRING_ALERT_COLORS.warning);
    expect(byId.has("p3")).toBe(false);
  });

  it("경고가 가장 센 쪽(critical)이 이긴다", () => {
    const two = [path("p4", "oil-pipeline", [[0, 0.02], [0.4, 0.02]])];
    const fc = buildAttachedWiringFeatureCollection(
      [{ id: "a", lat: 0, lng: 0 }, { id: "b", lat: 0, lng: 0.2 }],
      two,
      new Map([["a", "warning" as const], ["b", "critical" as const]]),
    );
    expect(fc.features[0].properties?.alert).toBe("critical");
    expect(fc.features[0].properties?.color).toBe(GROUND_WIRING_ALERT_COLORS.critical);
  });

  it("선택 하이라이트 — 경고 시설이면 경고색, 아니면 종류색", () => {
    const connected = matchFacilityWiringPaths({ lat: 0, lng: 0 }, paths);
    const normal = buildHighlightWiringFeatureCollection(connected, null);
    expect(normal.features.length).toBe(1);
    expect(normal.features[0].properties?.color).toBe(GROUND_WIRING_COLORS.oil);
    const warned = buildHighlightWiringFeatureCollection(connected, "critical");
    expect(warned.features[0].properties?.color).toBe(GROUND_WIRING_ALERT_COLORS.critical);
    expect(warned.features[0].properties?.alert).toBe("critical");
  });

  it("날짜변경선을 넘는 선은 조각으로 나뉜다", () => {
    const cross = [path("pac", "subsea-pipeline", [[179, 0], [-179, 0]])];
    const fc = buildHighlightWiringFeatureCollection(
      matchFacilityWiringPaths({ lat: 0, lng: 179.9 }, cross),
      null,
    );
    expect(fc.features.length).toBeGreaterThanOrEqual(2);
  });
});

describe("OSM 인프라 → TransportPath 변환", () => {
  it("송전선·배관이 wiringKindOfPath로 분류되고 bbox가 채워진다", () => {
    const line = osmInfraLineToTransportPath({
      id: "way/1",
      kind: "power-line",
      name: "Test Line",
      voltage: 380,
      points: [{ lat: 37, lng: 127 }, { lat: 37.1, lng: 127.1 }],
    });
    expect(line.kind).toBe("crink-infra");
    expect(line.meta?.crinkCategory).toBe("power-line");
    expect(wiringKindOfPath(line)).toBe("power");
    expect(line.bbox.minLat).toBe(37);
    expect(line.bbox.maxLng).toBe(127.1);

    const pipe = osmInfraLineToTransportPath({
      id: "way/2",
      kind: "pipeline",
      substance: "gas",
      points: [{ lat: 1, lng: 2 }, { lat: 1.1, lng: 2.1 }],
    });
    expect(wiringKindOfPath(pipe)).toBe("pipeline");
    expect(pipe.meta?.substance).toBe("gas");

    const telecom = osmInfraLineToTransportPath({
      id: "way/3",
      kind: "telecom-line",
      points: [{ lat: 1, lng: 2 }, { lat: 1.1, lng: 2.1 }],
    });
    expect(telecom.meta?.crinkCategory).toBe("telecom");
    expect(wiringKindOfPath(telecom)).toBe("telecom");
    expect(wiringSourceOfPath(telecom)).toBe("OSM-Overpass");

    const rail = osmInfraLineToTransportPath({
      id: "way/4",
      kind: "rail",
      points: [{ lat: 1, lng: 2 }, { lat: 1.1, lng: 2.1 }],
    });
    expect(rail.meta?.crinkCategory).toBe("rail");
    expect(wiringKindOfPath(rail)).toBe("rail");
    expect(wiringSourceOfPath(rail)).toBe("OSM-Overpass");

    const minor = osmInfraLineToTransportPath({
      id: "way/5",
      kind: "power-minor-line",
      points: [{ lat: 1, lng: 2 }, { lat: 1.1, lng: 2.1 }],
    });
    expect(minor.meta?.crinkCategory).toBe("power-line");
    expect(wiringKindOfPath(minor)).toBe("power");
  });

  it("해저케이블 경로는 SubmarineCable 출처·통신 축으로 분류된다", () => {
    const cable = path("c1", "submarine-cable", [[0, 0], [0.1, 0]]);
    expect(wiringKindOfPath(cable)).toBe("telecom");
    expect(wiringSourceOfPath(cable)).toBe("SubmarineCable");
    const m = matchFacilityWiring({ lat: 0, lng: 0 }, [cable]);
    expect(m).toHaveLength(1);
    expect(m[0].kind).toBe("telecom");
    expect(m[0].source).toBe("SubmarineCable");
  });

  it("summarizeOsmWiringAxes는 OSM Overpass 배선만 4축으로 센다", () => {
    const matches = matchFacilityWiring(
      { lat: 0, lng: 0 },
      [
        path("p1", "crink-infra", [[0, 0.01], [0.3, 0.01]], { crinkCategory: "power-line", source: "osm-overpass" }),
        path("p2", "crink-infra", [[0, 0.02], [0.3, 0.02]], { crinkCategory: "power-line", source: "osm-overpass" }),
        path("g1", "crink-infra", [[0, 0.03], [0.3, 0.03]], { crinkCategory: "pipeline", source: "osm-overpass" }),
        path("t1", "crink-infra", [[0, 0.04], [0.3, 0.04]], { crinkCategory: "telecom", source: "osm-overpass" }),
        path("r1", "crink-infra", [[0, 0.05], [0.3, 0.05]], { crinkCategory: "rail", source: "osm-overpass" }),
        // 다른 출처는 세지 않는다
        path("gem", "gas-pipeline", [[0, 0.02], [0.3, 0.02]]),
        path("sub", "submarine-cable", [[0, 0.02], [0.3, 0.02]]),
      ],
    );
    expect(summarizeOsmWiringAxes(matches)).toEqual({ power: 2, pipeline: 1, telecom: 1, rail: 1 });
    expect(summarizeOsmWiringAxes([])).toEqual({ power: 0, pipeline: 0, telecom: 0, rail: 0 });
  });

  it("면책 문구는 '실시간 유량 센서 아님' 취지를 담는다", () => {
    expect(GROUND_WIRING_DISCLAIMER_KO).toContain("유량");
    expect(GROUND_WIRING_DISCLAIMER_KO).toContain("센서 아님");
    expect(GROUND_WIRING_DISCLAIMER_EN.toLowerCase()).toContain("not live flow");
  });
});
