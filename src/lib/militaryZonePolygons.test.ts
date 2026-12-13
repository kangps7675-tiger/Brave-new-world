import { describe, expect, it } from "vitest";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import {
  buildMilitaryWarningZones,
  findMilitaryZone,
  generalNavareaFeatures,
  militaryZoneBaseId,
  militaryZoneHoverRows,
  militaryZoneWindowLabel,
  parseNavareaCoords,
  parseZoneSchedule,
  reassembleVertexShapes,
  shapesFromDescription,
} from "@/lib/militaryZonePolygons";
import { militaryZoneToPaths } from "@/lib/navareaHatch";

function feature(
  id: string,
  description: string,
  geometry: NavareaFeaturePoint["geometry"],
  extra?: Partial<NavareaFeaturePoint>,
): NavareaFeaturePoint {
  return {
    id,
    region: "HYDROPAC",
    source: "nga",
    date: "2026-11-30T17:29:00.000Z",
    areaHint: "",
    description,
    geometryType: geometry.type,
    radiusNm: null,
    lat: null,
    lng: null,
    geometry,
    ...extra,
  };
}

/** 실제 /api/navarea 응답에서 가져온 방글라데시 벵골만 위험작전 경보 (5개 소구역, 꼭짓점 20개) */
const BAY_OF_BENGAL = `BAY OF BENGAL.
BANGLADESH.
1. HAZARDOUS OPERATIONS 0001Z TO 1600Z DAILY
   01 THRU 31 DEC EXCEPT FRIDAYS AND SATURDAYS 
   IN AREAS BOUND BY:
   A. 21-20.83N 090-34.00E, 21-41.00N 091-14.00E,
      21-20.83N 091-28.00E, 21-00.00N 090-47.83E.
   B. 20-07.00N 090-52.00E, 20-22.00N 091-06.00E,
      20-00.00N 091-36.00E, 19-44.00N 091-21.00E.
   C. 20-22.00N 091-06.00E, 20-46.50N 091-31.00E,
      20-24.00N 091-59.00E, 20-00.00N 091-36.00E.
   D. 21-18.00N 089-31.00E, 21-18.00N 089-50.00E,
      21-04.00N 089-54.00E, 21-04.00N 089-34.00E.
   E. 20-58.00N 089-34.00E, 20-58.00N 089-54.00E,
      20-34.00N 089-54.00E, 20-34.00N 089-34.00E.
2. CANCEL THIS MSG 311700Z DEC 26.`;

/** 같은 경보의 꼭짓점 피처 — #소구역.순번 */
const BENGAL_VERTICES: [number, number][] = [
  [90.56667, 21.34717],
  [91.23333, 21.68333],
  [91.46667, 21.34717],
  [90.79717, 21.0],
  [90.86667, 20.11667],
  [91.1, 20.36667],
  [91.6, 20.0],
  [91.35, 19.73333],
  [91.1, 20.36667],
  [91.51667, 20.775],
  [91.98333, 20.4],
  [91.6, 20.0],
  [89.51667, 21.3],
  [89.83333, 21.3],
  [89.9, 21.06667],
  [89.56667, 21.06667],
  [89.56667, 20.96667],
  [89.9, 20.96667],
  [89.9, 20.56667],
  [89.56667, 20.56667],
];

function bengalVertexFeatures(): NavareaFeaturePoint[] {
  return BENGAL_VERTICES.map(([lng, lat], index) =>
    feature(
      `HYDROPAC-26-3555#${Math.floor(index / 4)}.${index % 4}`,
      BAY_OF_BENGAL,
      { type: "Point", coordinates: [lng, lat] },
    ),
  );
}

describe("militaryZoneBaseId", () => {
  it("꼭짓점 접미사만 떼고 경보 번호는 남긴다", () => {
    expect(militaryZoneBaseId("HYDROPAC-26-3555#4.0")).toBe("HYDROPAC-26-3555");
    expect(militaryZoneBaseId("IV-26-1161#0.12")).toBe("IV-26-1161");
    expect(militaryZoneBaseId("XII-26-0851")).toBe("XII-26-0851");
  });
});

describe("parseNavareaCoords", () => {
  it("도-분 표기를 소수 도로 바꾼다", () => {
    expect(parseNavareaCoords("21-20.83N 090-34.00E")).toEqual([[90.56667, 21.34717]]);
    expect(parseNavareaCoords("20-07.00S 052-30.00W")).toEqual([[-52.5, -20.11667]]);
  });

  it("도-분-초 표기도 읽는다", () => {
    const [[lng, lat]] = parseNavareaCoords("21-20-30N 090-34-15E");
    expect(lat).toBeCloseTo(21.3417, 3);
    expect(lng).toBeCloseTo(90.5708, 3);
  });
});

describe("shapesFromDescription", () => {
  it("A~E 소구역을 각각 닫힌 링으로 만든다", () => {
    const shapes = shapesFromDescription(BAY_OF_BENGAL);
    expect(shapes).toHaveLength(5);
    expect(shapes.every((s) => s.type === "ring")).toBe(true);
    expect(shapes.map((s) => (s as { label: string | null }).label)).toEqual([
      "A",
      "B",
      "C",
      "D",
      "E",
    ]);
    const first = shapes[0] as { coords: [number, number][] };
    expect(first.coords).toHaveLength(5); // 네 꼭짓점 + 닫는 점
    expect(first.coords[0]).toEqual(first.coords[4]);
  });

  it("소구역 표기가 'IN AREA BOUND BY' 앞에 와도 읽는다", () => {
    const text = `NORTH ATLANTIC.
FRENCH GUIANA.
1. HAZARDOUS OPERATIONS 300800Z NOV TO 041800Z DEC
   A. IN AREA BOUND BY
      05-27.41N 052-39.99W, 05-27.40N 052-32.71W,
      05-20.01N 052-32.70W, 05-20.02N 052-35.43W,
      05-24.40N 052-40.49W.
   B. IN AREA WITHIN 15 MILES OF
      06-00.00N 052-30.00W.
2. CANCEL NAVAREA IV 1142/26.`;
    const shapes = shapesFromDescription(text);
    expect(shapes.map((s) => s.type)).toEqual(["ring", "circle"]);
    const circle = shapes[1] as { radiusNm: number; lat: number; lng: number };
    expect(circle.radiusNm).toBe(15);
    expect(circle.lat).toBeCloseTo(6, 5);
    expect(circle.lng).toBeCloseTo(-52.5, 5);
  });

  it("'WITHIN 25 MILES OF'는 반경 원으로 그린다", () => {
    const text = `NORTH PACIFIC.
1. HAZARDOUS OPERATIONS, ROCKET LAUNCHING 
   052100Z TO 060800Z DEC, ALTERNATE 
   2100Z TO 0800Z DAILY 03 AND 04 DEC
   IN AREA WITHIN 25 MILES OF 31-14.14N 144-26.48E.
2. CANCEL THIS MSG 060900Z DEC 26.`;
    const shapes = shapesFromDescription(text, null);
    expect(shapes).toHaveLength(1);
    const [circle] = shapes as { type: string; radiusNm: number }[];
    expect(circle!.type).toBe("circle");
    expect(circle!.radiusNm).toBe(25);
  });

  it("좌표가 없으면 빈 배열 — 구역을 지어내지 않는다", () => {
    expect(shapesFromDescription("SOUTH CHINA SEA.\n1. HAZARDOUS OPERATIONS 01 THRU 31 DEC.")).toEqual(
      [],
    );
  });
});

describe("reassembleVertexShapes", () => {
  it("같은 소구역의 꼭짓점 4개를 순번대로 이어 링으로 되돌린다", () => {
    const shapes = reassembleVertexShapes(bengalVertexFeatures());
    expect(shapes).toHaveLength(5);
    expect(shapes.every((s) => s.type === "ring")).toBe(true);
    const first = shapes[0] as { coords: [number, number][] };
    expect(first.coords).toEqual([
      [90.56667, 21.34717],
      [91.23333, 21.68333],
      [91.46667, 21.34717],
      [90.79717, 21.0],
      [90.56667, 21.34717],
    ]);
  });

  it("2점은 선, 1점은 반경 원", () => {
    const two = reassembleVertexShapes([
      feature("XI-26-0001#0.1", "", { type: "Point", coordinates: [120, 20] }),
      feature("XI-26-0001#0.0", "", { type: "Point", coordinates: [121, 21] }),
    ]);
    expect(two).toEqual([
      {
        type: "line",
        label: "A",
        coords: [
          [121, 21],
          [120, 20],
        ],
      },
    ]);

    const one = reassembleVertexShapes(
      [feature("XI-26-0002#0.3", "", { type: "Point", coordinates: [120, 20] })],
      null,
    );
    expect(one[0]).toMatchObject({ type: "circle", lat: 20, lng: 120, radiusNm: 8 });
  });
});

describe("buildMilitaryWarningZones", () => {
  it("방글라데시 벵골만 경보를 구역 하나로 묶고 국가·일정을 채운다", () => {
    const zones = buildMilitaryWarningZones(bengalVertexFeatures());
    expect(zones).toHaveLength(1);
    const zone = zones[0]!;
    expect(zone.id).toBe("HYDROPAC-26-3555");
    expect(zone.memberIds).toHaveLength(20);
    expect(zone.country).toBe("BD");
    expect(zone.attribution).toBe("stated-country");
    expect(zone.statedName).toBe("BANGLADESH");
    expect(zone.kind).toBe("hazardous-operations");
    expect(zone.waters).toBe("BAY OF BENGAL");
    expect(zone.shapes).toHaveLength(5);
    expect(zone.schedule.fromIso).toBe("2026-12-01T00:01:00.000Z");
    expect(zone.schedule.toIso).toBe("2026-12-31T16:00:00.000Z");
    expect(zone.schedule.cancelIso).toBe("2026-12-31T17:00:00.000Z");
    expect(zone.schedule.note).toBe("매일 · 금·토 제외");
    expect(zone.center).not.toBeNull();
  });

  it("꼭짓점이 일부만 남아도 원문 좌표로 완전한 구역을 복원한다", () => {
    const partial = bengalVertexFeatures().slice(10, 13);
    const [zone] = buildMilitaryWarningZones(partial);
    expect(zone!.shapes).toHaveLength(5);
    expect(zone!.rebuiltFromVertices).toBe(false);
  });

  it("원문 좌표가 없을 때만 꼭짓점 재조립으로 넘어간다", () => {
    const text = `SOUTH CHINA SEA.
CHINA.
1. HAZARDOUS OPERATIONS 01 THRU 31 DEC.
2. CANCEL THIS MSG 311700Z DEC 26.`;
    const vertices = [
      feature("XI-26-0100#0.0", text, { type: "Point", coordinates: [114, 15] }),
      feature("XI-26-0100#0.1", text, { type: "Point", coordinates: [115, 15] }),
      feature("XI-26-0100#0.2", text, { type: "Point", coordinates: [115, 16] }),
      feature("XI-26-0100#0.3", text, { type: "Point", coordinates: [114, 16] }),
    ];
    const [zone] = buildMilitaryWarningZones(vertices);
    expect(zone!.rebuiltFromVertices).toBe(true);
    expect(zone!.shapes).toHaveLength(1);
    expect(zone!.shapes[0]!.type).toBe("ring");
    expect(zone!.country).toBe("CN");
  });

  it("등대·빙산 같은 일반 항행경보는 구역에 넣지 않는다", () => {
    const ice = `SOUTH ATLANTIC.
SCOTIA SEA.
1. ICEBERGS REPORTED IN: 
   A. A81,  53-36.00S 036-23.00W.
   B. D33B, 55-21.00S 035-54.00W.`;
    const zones = buildMilitaryWarningZones([
      feature("HYDROLANT-26-2430#0.0", ice, { type: "Point", coordinates: [-66.45, -64.35] }),
      feature("HYDROLANT-26-2430#0.1", ice, { type: "Point", coordinates: [-43.85, -60.85] }),
    ]);
    expect(zones).toEqual([]);
  });

  it("해군 주체가 적혀 있으면 그 나라로 붙인다", () => {
    const text = `GULF OF ADEN.
1. FIRING EXERCISES BY USS MASON (DDG 87) 0600Z TO 1200Z DAILY 10 AND 11 DEC
   IN AREA BOUND BY 12-00.00N 045-00.00E, 12-00.00N 045-20.00E,
   11-40.00N 045-20.00E, 11-40.00N 045-00.00E.
2. CANCEL THIS MSG 111300Z DEC 26.`;
    const [zone] = buildMilitaryWarningZones([
      feature("HYDROPAC-26-9900", text, {
        type: "Polygon",
        coordinates: [
          [
            [45, 12],
            [45.3333, 12],
            [45.3333, 11.6667],
            [45, 11.6667],
            [45, 12],
          ],
        ],
      }),
    ]);
    expect(zone!.country).toBe("US");
    expect(zone!.attribution).toBe("named-actor");
    expect(zone!.kind).toBe("live-firing");
  });

  it("발행 시각이 다르면 최근 경보가 앞에 온다", () => {
    const older = feature("HYDROPAC-26-3500", BAY_OF_BENGAL, {
      type: "Point",
      coordinates: [90.5, 21.3],
    });
    const newer = {
      ...feature("HYDROPAC-26-3555", BAY_OF_BENGAL, {
        type: "Point",
        coordinates: [90.5, 21.3],
      }),
      date: "2026-12-01T00:00:00.000Z",
    };
    const zones = buildMilitaryWarningZones([older, newer]);
    expect(zones.map((z) => z.id)).toEqual(["HYDROPAC-26-3555", "HYDROPAC-26-3500"]);
  });
});

describe("generalNavareaFeatures", () => {
  it("군사 구역에 묶인 피처는 보라색 항행경보에서 뺀다", () => {
    const bengal = bengalVertexFeatures();
    const ice = feature("HYDROLANT-26-2430#0.0", "ICEBERG", {
      type: "Point",
      coordinates: [-66.45, -64.35],
    });
    const zones = buildMilitaryWarningZones(bengal);
    const general = generalNavareaFeatures([...bengal, ice], zones);
    expect(general.map((f) => f.id)).toEqual(["HYDROLANT-26-2430#0.0"]);
  });
});

describe("militaryZoneToPaths", () => {
  it("소구역마다 외곽선과 빗금을 만들고 구역 id를 meta에 싣는다", () => {
    const [zone] = buildMilitaryWarningZones(bengalVertexFeatures());
    const paths = militaryZoneToPaths(zone!);
    const outlines = paths.filter((p) => p.kind === "dispute-zone");
    const hatches = paths.filter((p) => p.kind === "conflict-hatch");
    expect(outlines).toHaveLength(5);
    expect(hatches.length).toBeGreaterThan(0);
    expect(paths.every((p) => p.meta?.militaryZoneId === "HYDROPAC-26-3555")).toBe(true);
    expect(paths.every((p) => p.id.includes("military-zone"))).toBe(true);
    expect(outlines[0]!.accentColor).toContain("251, 191, 36");
  });

  it("경로 meta로 구역을 되찾는다", () => {
    const zones = buildMilitaryWarningZones(bengalVertexFeatures());
    const [path] = militaryZoneToPaths(zones[0]!);
    expect(findMilitaryZone(zones, path!)?.id).toBe("HYDROPAC-26-3555");
    expect(findMilitaryZone(zones, { id: "x", meta: {} })).toBeNull();
  });
});

describe("호버 카드 행", () => {
  it("국가·경보·내용·발효 네 줄을 채운다", () => {
    const [zone] = buildMilitaryWarningZones(bengalVertexFeatures());
    const rows = militaryZoneHoverRows(zone!, "ko");
    expect(rows.map((r) => r.label)).toEqual(["국가", "경보", "내용", "발효"]);
    expect(rows[0]!.value).toContain("방글라데시");
    expect(rows[0]!.value).toContain("원문 표기");
    expect(rows[1]!.value).toBe("NAVAREA HYDROPAC · HYDROPAC-26-3555");
    expect(rows[2]!.value).toContain("구역 5곳 A–E");
    expect(rows[3]!.value).toContain("2026-12-01 00:01Z");
    expect(rows[3]!.value).toContain("금·토 제외");
    expect(militaryZoneWindowLabel(zone!, "ko")).toBe(
      "2026-12-01 00:01Z ~ 2026-12-31 16:00Z",
    );
  });
});

describe("parseZoneSchedule", () => {
  it("월까지 적힌 구간을 그대로 읽는다", () => {
    const s = parseZoneSchedule(
      "SOUTH ATLANTIC. 1. HAZARDOUS OPERATIONS 290259Z NOV TO 120259Z DEC IN AREA BOUND BY 02-16.36S 044-23.00W.",
      "2026-11-28T07:45:00.000Z",
    );
    expect(s.fromIso).toBe("2026-11-29T02:59:00.000Z");
    expect(s.toIso).toBe("2026-12-12T02:59:00.000Z");
  });

  it("읽지 못한 일정은 null로 두고 원문만 남긴다", () => {
    const s = parseZoneSchedule("1. HAZARDOUS OPERATIONS IN AREA BOUND BY", "2026-12-01T00:00:00Z");
    expect(s.fromIso).toBeNull();
    expect(s.toIso).toBeNull();
    expect(s.raw).toBe("");
  });

  it("월 없는 날짜·시각은 취소 예정을 기준으로 달을 잡는다", () => {
    const text = `EASTERN INDIAN OCEAN.
INDIA.
1. HAZARDOUS OPERATIONS 030630Z TO 031330Z
   IN AREA BOUND BY:
   10-07.00N 075-26.00E, 10-07.00N 075-36.00E,
   10-16.00N 075-36.00E, 10-16.00N 075-26.00E.
2. CANCEL THIS MSG 031430Z DEC 26.`;
    const s = parseZoneSchedule(text, "2026-11-30T10:00:00.000Z");
    expect(s.fromIso).toBe("2026-12-03T06:30:00.000Z");
    expect(s.toIso).toBe("2026-12-03T13:30:00.000Z");
  });

  it("'DAILY 02 AND 04 DEC'는 마지막 날까지로 읽고, 취소 시각을 끝으로 쓰지 않는다", () => {
    const text = `ANDAMAN SEA.
INDIA.
1. HAZARDOUS OPERATIONS 0830Z TO 1030Z DAILY
   02 AND 04 DEC IN AREA BOUND BY:
   12-50.00N 093-40.00E, 12-50.00N 094-10.00E,
   13-00.00N 094-10.00E, 13-00.00N 093-40.00E.
2. CANCEL HYDROPAC 3522/26.
3. CANCEL THIS MSG 041130Z DEC 26.`;
    const s = parseZoneSchedule(text, "2026-11-29T10:00:00.000Z");
    expect(s.fromIso).toBe("2026-12-02T08:30:00.000Z");
    expect(s.toIso).toBe("2026-12-04T10:30:00.000Z");
    expect(s.cancelIso).toBe("2026-12-04T11:30:00.000Z");
  });

  it("시간대가 여러 번 적혀 있으면 구간 여러 개로 남긴다", () => {
    const text = `SOUTH PACIFIC.
CHILE.
1. HAZARDOUS OPERATIONS 032000Z TO
   032300Z AND 041030Z TO 041400Z DEC
   IN AREA BOUND BY
   33-07.00S 072-31.50W, 33-07.00S 072-08.00W,
   33-27.00S 072-12.40W, 33-27.00S 072-31.50W.
2. CANCEL THIS MSG 041500Z DEC 26.`;
    const s = parseZoneSchedule(text, "2026-11-30T10:00:00.000Z");
    expect(s.fromIso).toBe("2026-12-03T20:00:00.000Z");
    expect(s.toIso).toBe("2026-12-04T14:00:00.000Z");
    expect(s.note).toBe("구간 여러 개");
  });
});
