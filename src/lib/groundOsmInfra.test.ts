import { describe, expect, it } from "vitest";
import {
  INFRA_OSM_MAX_LAT_SPAN,
  INFRA_OSM_MAX_LINES,
  buildInfraOsmQuery,
  estimateViewBbox,
  infraOsmCacheKey,
  parseInfraOsmBbox,
  parseInfraOsmElements,
  parseVoltageKv,
  type InfraOsmElement,
} from "@/lib/groundOsmInfra";

describe("parseInfraOsmBbox — 넓은 요청 거부", () => {
  const bbox = { south: 37.3, west: 126.8, north: 37.7, east: 127.3 };

  it("줌 11 화면 정도의 bbox는 통과한다", () => {
    const r = parseInfraOsmBbox(bbox.south, bbox.west, bbox.north, bbox.east);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.bbox).toEqual(bbox);
  });

  it("값 누락·역순·범위 밖은 거부", () => {
    expect(parseInfraOsmBbox(NaN, 126.8, 37.7, 127.3).ok).toBe(false);
    expect(parseInfraOsmBbox(37.7, 126.8, 37.3, 127.3).ok).toBe(false);
    expect(parseInfraOsmBbox(37.3, 127.3, 37.7, 126.8).ok).toBe(false);
    expect(parseInfraOsmBbox(-95, 0, -94, 1).ok).toBe(false);
  });

  it("너무 넓은 bbox(대륙 단위)는 거부", () => {
    const r = parseInfraOsmBbox(20, 100, 20 + INFRA_OSM_MAX_LAT_SPAN + 0.1, 110);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("bbox too large");
  });
});

describe("buildInfraOsmQuery", () => {
  it("송전선·지중선·변전소·배관과 bbox를 모두 담는다", () => {
    const q = buildInfraOsmQuery({ south: 37.3, west: 126.8, north: 37.7, east: 127.3 });
    expect(q).toContain('way["power"="line"](37.3,126.8,37.7,127.3)');
    expect(q).toContain('way["power"="cable"]');
    expect(q).toContain('way["power"="substation"]');
    expect(q).toContain('node["power"="substation"]');
    expect(q).toContain('way["man_made"="pipeline"]');
    expect(q).toContain("out geom;");
  });
});

describe("parseVoltageKv", () => {
  it("볼트·세미콜론·kV를 모두 kV로 바꾼다", () => {
    expect(parseVoltageKv("380000")).toBe(380);
    expect(parseVoltageKv("220000;154000")).toBe(220);
    expect(parseVoltageKv("380")).toBe(380);
    expect(parseVoltageKv("")).toBeNull();
    expect(parseVoltageKv(undefined)).toBeNull();
    expect(parseVoltageKv("abc")).toBeNull();
  });
});

describe("parseInfraOsmElements", () => {
  const elements: InfraOsmElement[] = [
    {
      type: "way",
      id: 1,
      tags: { power: "line", name: "Test 345kV line", voltage: "345000" },
      geometry: [
        { lat: 37.5, lon: 127.0 },
        { lat: 37.51, lon: 127.01 },
      ],
    },
    {
      type: "way",
      id: 2,
      tags: { power: "cable" },
      geometry: [
        { lat: 37.5, lon: 127.0 },
        { lat: 37.5001, lon: 127.0001 },
        { lat: 37.5002, lon: 127.0002 },
      ],
    },
    {
      type: "way",
      id: 3,
      tags: { man_made: "pipeline", substance: "gas" },
      geometry: [
        { lat: 37.4, lon: 126.9 },
        { lat: 37.41, lon: 126.91 },
      ],
    },
    {
      type: "way",
      id: 4,
      tags: { power: "substation", name: "Test Substation", voltage: "154000" },
      geometry: [
        { lat: 37.5, lon: 127.0 },
        { lat: 37.502, lon: 127.0 },
        { lat: 37.502, lon: 127.002 },
        { lat: 37.5, lon: 127.002 },
        { lat: 37.5, lon: 127.0 },
      ],
    },
    {
      type: "node",
      id: 5,
      lat: 37.6,
      lon: 127.1,
      tags: { power: "substation", voltage: "765000" },
    },
    {
      type: "relation",
      id: 6,
      tags: { man_made: "pipeline", name: "Rel pipeline" },
      members: [
        { type: "way", ref: 11, geometry: [{ lat: 37.2, lon: 126.8 }, { lat: 37.21, lon: 126.81 }] },
        { type: "way", ref: 12, geometry: [{ lat: 37.21, lon: 126.81 }, { lat: 37.22, lon: 126.82 }] },
      ],
    },
    {
      type: "way",
      id: 7,
      tags: { highway: "residential" },
      geometry: [{ lat: 37.5, lon: 127.0 }, { lat: 37.51, lon: 127.01 }],
    },
    {
      type: "way",
      id: 8,
      tags: { power: "line" },
    },
    {
      type: "node",
      id: 9,
      lat: 10,
      lon: 10,
      tags: { power: "tower" },
    },
  ];

  it("선·변전소를 분류하고 이름·전압을 채운다", () => {
    const p = parseInfraOsmElements(elements);
    expect(p.truncated).toBe(false);
    const lines = p.lines;
    expect(lines.map((l) => l.id)).toEqual(["way/1", "way/2", "way/3", "relation/6/m0", "relation/6/m1"]);
    expect(lines[0]).toMatchObject({ kind: "power-line", name: "Test 345kV line", voltage: 345 });
    expect(lines[1].kind).toBe("power-cable");
    expect(lines[2].kind).toBe("pipeline");
    expect(lines[2].name).toBeNull();
    expect(lines[3].kind).toBe("pipeline");
    expect(lines[3].name).toBe("Rel pipeline");

    expect(p.substations.length).toBe(2);
    expect(p.substations[0].id).toBe("way/4");
    expect(p.substations[0].name).toBe("Test Substation");
    expect(p.substations[0].voltage).toBe(154);
    // way 폴리곤 중심 (평균)
    expect(p.substations[0].lat).toBeCloseTo(37.5008, 3);
    expect(p.substations[1]).toMatchObject({ id: "node/5", lat: 37.6, lng: 127.1, voltage: 765 });
    for (const l of lines) {
      expect(l.bbox.maxLat).toBeGreaterThanOrEqual(l.bbox.minLat);
      expect(l.points.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("요소가 많으면 전압 높은 선을 남기고 truncated=true", () => {
    const many: InfraOsmElement[] = [];
    for (let i = 0; i < INFRA_OSM_MAX_LINES + 15; i += 1) {
      many.push({
        type: "way",
        id: 1000 + i,
        tags: { power: "line", voltage: String((i % 7) * 100000 + 10000) },
        geometry: [{ lat: 37 + i * 0.0001, lon: 127 }, { lat: 37.001 + i * 0.0001, lon: 127.001 }],
      });
    }
    const p = parseInfraOsmElements(many);
    expect(p.truncated).toBe(true);
    expect(p.lines.length).toBe(INFRA_OSM_MAX_LINES);
    // 가장 높은 전압이 앞에
    expect(p.lines[0].voltage).toBe(610);
  });

  it("긴 선은 좌표를 표본화해 64점 이하로 줄인다", () => {
    const pts = Array.from({ length: 200 }, (_, i) => ({ lat: 37 + i * 0.0001, lon: 127 + i * 0.0001 }));
    const p = parseInfraOsmElements([{ type: "way", id: 1, tags: { power: "line" }, geometry: pts }]);
    expect(p.lines[0].points.length).toBeLessThanOrEqual(65);
    expect(p.lines[0].points[0]).toEqual({ lat: 37, lng: 127 });
    expect(p.lines[0].points[p.lines[0].points.length - 1].lat).toBeCloseTo(37.0199, 4);
  });
});

describe("estimateViewBbox · cache key", () => {
  it("줌 11의 화면 bbox는 작고, 줌 8보다 좁다", () => {
    const z11 = estimateViewBbox(37.5, 127.0, 11);
    const z8 = estimateViewBbox(37.5, 127.0, 8);
    expect(z11).not.toBeNull();
    expect(z8).not.toBeNull();
    if (!z11 || !z8) return;
    const span11 = z11.north - z11.south;
    const span8 = z8.north - z8.south;
    expect(span11).toBeGreaterThan(0.05);
    expect(span11).toBeLessThan(2.5);
    expect(span11).toBeLessThan(span8);
    expect(z11.south).toBeLessThan(37.5);
    expect(z11.north).toBeGreaterThan(37.5);
    expect(z11.west).toBeLessThan(127);
    expect(z11.east).toBeGreaterThan(127);
  });

  it("잘못된 입력은 null, 경도는 -180..180으로 자른다", () => {
    expect(estimateViewBbox(NaN, 127, 11)).toBeNull();
    const edge = estimateViewBbox(0, 179.99, 8);
    expect(edge).not.toBeNull();
    if (edge) expect(edge.east).toBeLessThanOrEqual(180);
  });

  it("캐시 키는 0.02° 격자로 양자화된다", () => {
    const a = infraOsmCacheKey({ south: 37.301, west: 126.801, north: 37.701, east: 127.301 });
    const b = infraOsmCacheKey({ south: 37.302, west: 126.802, north: 37.702, east: 127.302 });
    const c = infraOsmCacheKey({ south: 37.5, west: 126.8, north: 37.9, east: 127.3 });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
