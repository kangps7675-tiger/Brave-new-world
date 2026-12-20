import { describe, expect, it } from "vitest";
import {
  INFRA_OSM_FOCUS_HALF_DEG,
  INFRA_OSM_MAX_LAT_SPAN,
  INFRA_OSM_MAX_LINES,
  INFRA_OSM_MAX_LINES_PER_AXIS,
  INFRA_OSM_MAX_LNG_SPAN,
  buildInfraOsmQuery,
  clampInfraOsmBbox,
  estimateViewBbox,
  focusInfraOsmBbox,
  infraOsmAxisOfKind,
  infraOsmCacheKey,
  parseInfraOsmBbox,
  parseInfraOsmElements,
  parseVoltageKv,
  type InfraOsmElement,
} from "@/lib/groundOsmInfra";

describe("parseInfraOsmBbox — 넓은 요청 거부", () => {
  const bbox = { south: 37.3, west: 126.8, north: 37.7, east: 127.3 };

  it("줌 9~11 화면 정도의 bbox는 통과한다", () => {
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

describe("buildInfraOsmQuery — 4축(전력·배관·통신·철도) 질의", () => {
  it("전력: line·minor_line·cable·substation을 모두 담는다", () => {
    const q = buildInfraOsmQuery({ south: 37.3, west: 126.8, north: 37.7, east: 127.3 });
    expect(q).toContain('way["power"="line"](37.3,126.8,37.7,127.3)');
    expect(q).toContain('way["power"="minor_line"]');
    expect(q).toContain('way["power"="cable"]');
    expect(q).toContain('way["power"="substation"]');
    expect(q).toContain('node["power"="substation"]');
    expect(q).toContain('relation["power"="substation"]');
    expect(q).toContain("out geom;");
  });

  it("배관·통신·철도 인입선 태그를 모두 담는다", () => {
    const q = buildInfraOsmQuery({ south: 37.3, west: 126.8, north: 37.7, east: 127.3 });
    expect(q).toContain('way["man_made"="pipeline"]');
    expect(q).toContain('relation["man_made"="pipeline"]');
    expect(q).toContain('way["communication"="line"]');
    expect(q).toContain('way["telecom"="line"]');
    expect(q).toContain('node["man_made"="telecom_exchange"]');
    expect(q).toContain('way["man_made"="telecom_exchange"]');
    expect(q).toContain('node["telecom"="data_center"]');
    expect(q).toContain('way["telecom"="data_center"]');
    expect(q).toContain('way["railway"="rail"]["service"~"^(spur|siding|industrial)$"]');
    expect(q).toContain('way["railway"="rail"]["usage"~"^(industrial|freight)$"]');
    expect(q).toContain('way["railway"="rail"]["railway:traffic_mode"="freight"]');
  });

  it("여객 본선 철도는 질의하지 않는다", () => {
    const q = buildInfraOsmQuery({ south: 37.3, west: 126.8, north: 37.7, east: 127.3 });
    expect(q).not.toMatch(/way\["railway"="rail"\]\(/);
    expect(q).not.toContain('service"!~');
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

describe("infraOsmAxisOfKind — 4축 분류", () => {
  it("선 종류를 power·pipeline·telecom·rail로 나눈다", () => {
    expect(infraOsmAxisOfKind("power-line")).toBe("power");
    expect(infraOsmAxisOfKind("power-minor-line")).toBe("power");
    expect(infraOsmAxisOfKind("power-cable")).toBe("power");
    expect(infraOsmAxisOfKind("pipeline")).toBe("pipeline");
    expect(infraOsmAxisOfKind("telecom-line")).toBe("telecom");
    expect(infraOsmAxisOfKind("rail")).toBe("rail");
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

  it("선·변전소를 분류하고 이름·전압·축·substance를 채운다", () => {
    const p = parseInfraOsmElements(elements);
    expect(p.truncated).toBe(false);
    const lines = p.lines;
    expect(lines.map((l) => l.id)).toEqual(["way/1", "way/2", "way/3", "relation/6/m0", "relation/6/m1"]);
    expect(lines[0]).toMatchObject({ kind: "power-line", axis: "power", name: "Test 345kV line", voltage: 345 });
    expect(lines[1].kind).toBe("power-cable");
    expect(lines[1].axis).toBe("power");
    expect(lines[2]).toMatchObject({ kind: "pipeline", axis: "pipeline", substance: "gas" });
    expect(lines[2].name).toBeNull();
    expect(lines[3]).toMatchObject({ kind: "pipeline", axis: "pipeline", name: "Rel pipeline" });
    expect(lines[3].substance).toBeNull();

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
    expect(p.telecomSites).toEqual([]);
  });

  it("통신·데이터 축(communication/telecom line·교환국·데이터센터)을 읽는다", () => {
    const p = parseInfraOsmElements([
      {
        type: "way",
        id: 20,
        tags: { communication: "line", name: "Fiber trunk" },
        geometry: [{ lat: 37.5, lon: 127.0 }, { lat: 37.51, lon: 127.01 }],
      },
      {
        type: "way",
        id: 21,
        tags: { telecom: "line" },
        geometry: [{ lat: 37.52, lon: 127.02 }, { lat: 37.53, lon: 127.03 }],
      },
      {
        type: "node",
        id: 22,
        lat: 37.55,
        lon: 127.05,
        tags: { man_made: "telecom_exchange", name: "KT 교환국" },
      },
      {
        type: "way",
        id: 23,
        tags: { telecom: "data_center", name: "IDC" },
        geometry: [
          { lat: 37.56, lon: 127.06 },
          { lat: 37.562, lon: 127.06 },
          { lat: 37.562, lon: 127.062 },
          { lat: 37.56, lon: 127.06 },
        ],
      },
    ]);
    expect(p.lines.map((l) => [l.kind, l.axis])).toEqual([
      ["telecom-line", "telecom"],
      ["telecom-line", "telecom"],
    ]);
    expect(p.lines[0].name).toBe("Fiber trunk");
    expect(p.telecomSites.map((s) => [s.kind, s.name])).toEqual([
      ["telecom-exchange", "KT 교환국"],
      ["data-center", "IDC"],
    ]);
    expect(p.telecomSites[0]).toMatchObject({ id: "node/22", lat: 37.55, lng: 127.05 });
  });

  it("철도는 인입선(spur·siding·industrial)과 화물선만 축으로 넣고 여객 본선은 버린다", () => {
    const railGeom = [{ lat: 37.5, lon: 127.0 }, { lat: 37.51, lon: 127.01 }];
    const p = parseInfraOsmElements([
      { type: "way", id: 30, tags: { railway: "rail", service: "spur" }, geometry: railGeom },
      { type: "way", id: 31, tags: { railway: "rail", service: "siding" }, geometry: railGeom },
      { type: "way", id: 32, tags: { railway: "rail", service: "industrial" }, geometry: railGeom },
      { type: "way", id: 33, tags: { railway: "rail", usage: "industrial" }, geometry: railGeom },
      { type: "way", id: 34, tags: { railway: "rail", "railway:traffic_mode": "freight" }, geometry: railGeom },
      { type: "way", id: 35, tags: { railway: "rail", usage: "main" }, geometry: railGeom },
      { type: "way", id: 36, tags: { railway: "rail", service: "yard" }, geometry: railGeom },
      { type: "way", id: 37, tags: { railway: "subway" }, geometry: railGeom },
    ]);
    expect(p.lines.map((l) => l.id)).toEqual(["way/30", "way/31", "way/32", "way/33", "way/34"]);
    for (const l of p.lines) {
      expect(l.kind).toBe("rail");
      expect(l.axis).toBe("rail");
    }
  });

  it("전력 minor_line도 전력 축으로 읽는다", () => {
    const p = parseInfraOsmElements([
      {
        type: "way",
        id: 40,
        tags: { power: "minor_line", voltage: "22000" },
        geometry: [{ lat: 37.5, lon: 127.0 }, { lat: 37.51, lon: 127.01 }],
      },
    ]);
    expect(p.lines[0]).toMatchObject({ kind: "power-minor-line", axis: "power", voltage: 22 });
  });

  it("요소가 많으면 축별 상한을 두고, 전력은 전압 높은 선을 먼저 남긴다", () => {
    const many: InfraOsmElement[] = [];
    for (let i = 0; i < INFRA_OSM_MAX_LINES_PER_AXIS + 15; i += 1) {
      many.push({
        type: "way",
        id: 1000 + i,
        tags: { power: "line", voltage: String((i % 7) * 100000 + 10000) },
        geometry: [{ lat: 37 + i * 0.0001, lon: 127 }, { lat: 37.001 + i * 0.0001, lon: 127.001 }],
      });
    }
    const p = parseInfraOsmElements(many);
    expect(p.truncated).toBe(true);
    expect(p.lines.length).toBe(INFRA_OSM_MAX_LINES_PER_AXIS);
    // 가장 높은 전압이 앞에
    expect(p.lines[0].voltage).toBe(610);
  });

  it("한 축이 넘쳐도 다른 축의 선은 잘리지 않는다(축별 상한, 4축 합 480)", () => {
    const many: InfraOsmElement[] = [];
    const geom = [{ lat: 37.5, lon: 127.0 }, { lat: 37.51, lon: 127.01 }];
    for (let i = 0; i < INFRA_OSM_MAX_LINES_PER_AXIS + 30; i += 1) {
      many.push({ type: "way", id: 5000 + i, tags: { power: "line" }, geometry: geom });
    }
    many.push(
      { type: "way", id: 6001, tags: { man_made: "pipeline", substance: "oil" }, geometry: geom },
      { type: "way", id: 6002, tags: { communication: "line" }, geometry: geom },
      { type: "way", id: 6003, tags: { railway: "rail", service: "spur" }, geometry: geom },
    );
    const p = parseInfraOsmElements(many);
    expect(p.truncated).toBe(true);
    expect(p.lines.length).toBe(INFRA_OSM_MAX_LINES_PER_AXIS + 3);
    expect(p.lines.length).toBeLessThanOrEqual(INFRA_OSM_MAX_LINES);
    expect(p.lines.filter((l) => l.axis === "pipeline")).toHaveLength(1);
    expect(p.lines.filter((l) => l.axis === "telecom")).toHaveLength(1);
    expect(p.lines.filter((l) => l.axis === "rail")).toHaveLength(1);
  });

  it("긴 선은 좌표를 표본화해 64점 이하로 줄인다", () => {
    const pts = Array.from({ length: 200 }, (_, i) => ({ lat: 37 + i * 0.0001, lon: 127 + i * 0.0001 }));
    const p = parseInfraOsmElements([{ type: "way", id: 1, tags: { power: "line" }, geometry: pts }]);
    expect(p.lines[0].points.length).toBeLessThanOrEqual(65);
    expect(p.lines[0].points[0]).toEqual({ lat: 37, lng: 127 });
    expect(p.lines[0].points[p.lines[0].points.length - 1].lat).toBeCloseTo(37.0199, 4);
  });
});

describe("bbox 클램프 · 시설 초점 bbox", () => {
  it("상한보다 넓은 bbox는 중심을 유지한 채 상한 크기로 줄인다", () => {
    const c = clampInfraOsmBbox({ south: 20, west: 100, north: 30, east: 115 });
    expect(c).not.toBeNull();
    if (!c) return;
    expect(c.north - c.south).toBeCloseTo(INFRA_OSM_MAX_LAT_SPAN, 4);
    expect(c.east - c.west).toBeCloseTo(INFRA_OSM_MAX_LNG_SPAN, 4);
    expect((c.north + c.south) / 2).toBeCloseTo(25, 4);
    expect((c.east + c.west) / 2).toBeCloseTo(107.5, 4);
  });

  it("극지·날짜변경선 밖으로 넘치지 않게 안쪽으로 민다", () => {
    const polar = clampInfraOsmBbox({ south: 84, west: 0, north: 86, east: 1 });
    expect(polar).not.toBeNull();
    if (polar) {
      expect(polar.north).toBeLessThanOrEqual(85);
      expect(polar.south).toBeGreaterThanOrEqual(-85);
    }
    const date = clampInfraOsmBbox({ south: 0, west: 179.5, north: 1, east: 181 });
    expect(date).not.toBeNull();
    if (date) {
      expect(date.east).toBeLessThanOrEqual(180);
      expect(date.west).toBeGreaterThanOrEqual(-180);
    }
  });

  it("시설 중심 bbox는 ±0.18°(≈20km)이고 요청 반경을 상한 안으로 클램프한다", () => {
    const b = focusInfraOsmBbox(37.5, 127.0);
    expect(b).not.toBeNull();
    if (!b) return;
    expect(b.south).toBeCloseTo(37.5 - INFRA_OSM_FOCUS_HALF_DEG, 4);
    expect(b.north).toBeCloseTo(37.5 + INFRA_OSM_FOCUS_HALF_DEG, 4);
    expect(b.west).toBeCloseTo(127.0 - INFRA_OSM_FOCUS_HALF_DEG, 4);
    expect(b.east).toBeCloseTo(127.0 + INFRA_OSM_FOCUS_HALF_DEG, 4);
    expect(parseInfraOsmBbox(b.south, b.west, b.north, b.east).ok).toBe(true);
    // 반경이 너무 크면 상한 안으로 줄인다
    const huge = focusInfraOsmBbox(37.5, 127.0, 10);
    expect(huge).not.toBeNull();
    if (huge) {
      expect(huge.north - huge.south).toBeLessThanOrEqual(INFRA_OSM_MAX_LAT_SPAN + 1e-6);
      expect(huge.east - huge.west).toBeLessThanOrEqual(INFRA_OSM_MAX_LNG_SPAN + 1e-6);
    }
    expect(focusInfraOsmBbox(NaN, 127)).toBeNull();
    expect(focusInfraOsmBbox(88, 0)).toBeNull();
  });
});

describe("estimateViewBbox · cache key", () => {
  it("줌 9와 줌 11의 화면 bbox는 상한 안이고, 줌 8보다 좁다", () => {
    const z9 = estimateViewBbox(37.5, 127.0, 9);
    const z11 = estimateViewBbox(37.5, 127.0, 11);
    const z8 = estimateViewBbox(37.5, 127.0, 8);
    expect(z9).not.toBeNull();
    expect(z11).not.toBeNull();
    expect(z8).not.toBeNull();
    if (!z9 || !z11 || !z8) return;
    const span9 = z9.north - z9.south;
    const span11 = z11.north - z11.south;
    const span8 = z8.north - z8.south;
    expect(span11).toBeGreaterThan(0.05);
    expect(span11).toBeLessThan(2.5);
    expect(span9).toBeGreaterThan(span11);
    // 줌 9 화면은 상한 안에서 그대로, 줌 8은 상한으로 클램프된다
    expect(span9).toBeLessThanOrEqual(INFRA_OSM_MAX_LAT_SPAN + 1e-6);
    expect(z9.east - z9.west).toBeLessThanOrEqual(INFRA_OSM_MAX_LNG_SPAN + 1e-6);
    expect(span8).toBeLessThanOrEqual(INFRA_OSM_MAX_LAT_SPAN + 1e-6);
    expect(span8).toBeGreaterThanOrEqual(span9);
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
