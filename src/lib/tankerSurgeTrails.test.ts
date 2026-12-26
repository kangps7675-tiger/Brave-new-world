import { describe, expect, it } from "vitest";
import {
  TANKER_CLUSTER_PLACES,
  formatCoordinateLabel,
  nearestTankerClusterPlace,
} from "@/lib/tankerGlobalPlaces";
import {
  TANKER_SURGE_TRAIL_COLOR,
  TANKER_SURGE_TRAIL_GLOW_COLOR,
  attachSurgeTrailsFromHistory,
  buildTankerSurgeTrailGeoJson,
  combineTrailPoints,
  contactTrailPoints,
  mergeObservedSurgeTrails,
  normalizeTrailPoints,
  tankerSurgeTrailStatus,
  type TankerTrailHistoryRow,
} from "@/lib/tankerSurgeTrails";
import type {
  TankerVipContact,
  TankerVipSurge,
  TankerVipTrailPoint,
} from "@/lib/tankerVipSurge";

function contact(overrides: Partial<TankerVipContact> = {}): TankerVipContact {
  return {
    id: "ae0001",
    hex: "ae0001",
    callsign: "DECOR73",
    registration: null,
    type: "KC135",
    kind: "tanker",
    lat: 30.5,
    lng: -84.5,
    altitude: 30000,
    headingDeg: 90,
    ...overrides,
  };
}

function surge(aircraft: TankerVipContact[]): TankerVipSurge {
  return {
    regionId: "global:us-southeast",
    regionName: { ko: "미국 남동부·플로리다", en: "US Southeast / Florida" },
    center: { lat: 31.0, lng: -84.5 },
    tankerCount: aircraft.filter((ac) => ac.kind === "tanker").length,
    vipCount: aircraft.filter((ac) => ac.kind === "vip").length,
    totalCount: aircraft.length,
    triggers: ["tankers"],
    aircraft,
    detectionMode: "global_cluster",
    observedRadiusKm: 320,
    dominantHeadingDeg: 90,
    headingConvergedCount: aircraft.length,
    headingObservedCount: aircraft.length,
    headingConvergenceRatio: 1,
  };
}

function featureTypes(fc: GeoJSON.FeatureCollection): string[] {
  return fc.features.map((f) => `${f.properties?.kind}:${f.geometry?.type}`);
}

describe("buildTankerSurgeTrailGeoJson — 보라색 궤적과 라벨", () => {
  it("트레일 색은 보라색 계열이다", () => {
    expect(TANKER_SURGE_TRAIL_COLOR).toBe("#a855f7");
    expect(TANKER_SURGE_TRAIL_GLOW_COLOR).toBe("#c084fc");
  });

  it("궤적이 없으면 선을 만들지 않고 점·라벨 하나만 둔다", () => {
    const fc = buildTankerSurgeTrailGeoJson([surge([contact()])]);
    expect(featureTypes(fc)).toEqual(["aircraft:Point"]);
    const props = fc.features[0]!.properties!;
    expect(props.label).toBe("DECOR73");
    expect(props.points).toBe(1);
    expect(props.trailSingle).toBe(1);
    expect((fc.features[0]!.geometry as GeoJSON.Point).coordinates).toEqual([-84.5, 30.5]);
    expect(tankerSurgeTrailStatus(contact())).toEqual({ points: 1, hasLine: false });
  });

  it("등록번호만 있는 기체는 reg: 등록번호로 라벨을 붙인다", () => {
    const fc = buildTankerSurgeTrailGeoJson([
      surge([contact({ callsign: null, registration: "59-1476", hex: "ae0002" })]),
    ]);
    expect(fc.features[0]!.properties!.label).toBe("reg: 59-1476");
  });

  it("관측 점이 1개뿐인 궤적은 선을 긋지 않는다", () => {
    const fc = buildTankerSurgeTrailGeoJson([
      surge([contact({ trail: [{ lat: 30.5, lng: -84.5, at: "2026-12-25T10:00:00Z" }] })]),
    ]);
    expect(featureTypes(fc)).toEqual(["aircraft:Point"]);
    expect(fc.features[0]!.properties!.trailSingle).toBe(1);
    expect(tankerSurgeTrailStatus(contact())).toEqual({ points: 1, hasLine: false });
  });

  it("관측 점이 2개 이상이면 오래된 점 → 현재 순 LineString을 만든다", () => {
    const trail: TankerVipTrailPoint[] = [
      { lat: 29.0, lng: -86.0, at: "2026-12-25T10:00:00Z" },
      { lat: 30.5, lng: -84.5, at: "2026-12-25T11:00:00Z" },
    ];
    const fc = buildTankerSurgeTrailGeoJson([surge([contact({ trail })])]);
    expect(featureTypes(fc)).toEqual(["trail:LineString", "aircraft:Point"]);
    const line = fc.features[0]!.geometry as GeoJSON.LineString;
    expect(line.coordinates).toEqual([
      [-86.0, 29.0],
      [-84.5, 30.5],
    ]);
    expect(fc.features[0]!.properties!.points).toBe(2);
    expect(fc.features[1]!.properties!.trailSingle).toBe(0);
    expect(tankerSurgeTrailStatus(contact({ trail }))).toEqual({ points: 2, hasLine: true });
  });

  it("이력 끝점이 현재 위치와 떨어져 있으면 현재 위치까지 선을 잇는다", () => {
    const trail: TankerVipTrailPoint[] = [{ lat: 28.0, lng: -88.0, at: "2026-12-25T10:00:00Z" }];
    const points = contactTrailPoints(contact({ trail }));
    expect(points).toHaveLength(2);
    expect(points[1]!.lat).toBe(30.5);
    expect(points[1]!.lng).toBe(-84.5);
  });

  it("날짜변경선을 넘는 궤적은 선을 끊는다", () => {
    const trail: TankerVipTrailPoint[] = [
      { lat: 30, lng: 178, at: "2026-12-25T08:00:00Z" },
      { lat: 30, lng: 179.5, at: "2026-12-25T09:00:00Z" },
      { lat: 30, lng: -179.5, at: "2026-12-25T10:00:00Z" },
      { lat: 30, lng: -178, at: "2026-12-25T11:00:00Z" },
    ];
    const fc = buildTankerSurgeTrailGeoJson([
      surge([contact({ lat: 30, lng: -178, trail })]),
    ]);
    const lines = fc.features.filter((f) => f.properties?.kind === "trail");
    expect(lines).toHaveLength(2);
    expect((lines[0]!.geometry as GeoJSON.LineString).coordinates).toEqual([
      [178, 30],
      [179.5, 30],
    ]);
    expect((lines[1]!.geometry as GeoJSON.LineString).coordinates).toEqual([
      [-179.5, 30],
      [-178, 30],
    ]);
  });

  it("집결이 없으면 빈 FeatureCollection이다", () => {
    expect(buildTankerSurgeTrailGeoJson([]).features).toEqual([]);
  });
});

describe("궤적 점 처리 — 지어낸 점은 넣지 않는다", () => {
  it("잘못된 좌표(0,0·NaN)는 버린다", () => {
    expect(
      normalizeTrailPoints([
        { lat: 0, lng: 0, at: "2026-12-25T10:00:00Z" },
        { lat: Number.NaN, lng: 10 },
        { lat: 30, lng: -84, at: "2026-12-25T10:00:00Z" },
      ]),
    ).toEqual([{ lat: 30, lng: -84, at: "2026-12-25T10:00:00Z" }]);
  });

  it("시각이 있으면 시간순으로 세운다", () => {
    const sorted = normalizeTrailPoints([
      { lat: 30.5, lng: -84.5, at: "2026-12-25T11:00:00Z" },
      { lat: 29.0, lng: -86.0, at: "2026-12-25T10:00:00Z" },
    ]);
    expect(sorted.map((p) => p.at)).toEqual([
      "2026-12-25T10:00:00Z",
      "2026-12-25T11:00:00Z",
    ]);
  });

  it("같은 자리 관측은 한 점으로 접는다", () => {
    const combined = combineTrailPoints(
      [{ lat: 30.5, lng: -84.5, at: "2026-12-25T10:00:00Z" }],
      [{ lat: 30.5001, lng: -84.5001, at: "2026-12-25T10:30:00Z" }],
    );
    expect(combined).toHaveLength(1);
  });

  it("세션 링버퍼는 폴링마다 실제 관측만 쌓고 같은 시각은 한 번만 센다", () => {
    const buffer = new Map<string, TankerVipTrailPoint[]>();
    const first = mergeObservedSurgeTrails(
      [surge([contact()])],
      buffer,
      "2026-12-25T10:00:00Z",
    );
    expect(first[0]!.aircraft[0]!.trail).toHaveLength(1);

    // 같은 시각·같은 자리로 다시 오면 점이 늘지 않는다
    mergeObservedSurgeTrails([surge([contact()])], buffer, "2026-12-25T10:00:00Z");
    expect(buffer.get("ae0001")).toHaveLength(1);

    // 다음 폴링에서 기체가 50 km 넘게 움직였다
    const moved = mergeObservedSurgeTrails(
      [surge([contact({ lat: 31.0, lng: -84.0 })])],
      buffer,
      "2026-12-25T10:05:00Z",
    );
    expect(buffer.get("ae0001")).toHaveLength(2);
    expect(moved[0]!.aircraft[0]!.trail).toHaveLength(2);
    const fc = buildTankerSurgeTrailGeoJson(moved);
    expect(featureTypes(fc)).toContain("trail:LineString");
  });

  it("집결에서 빠진 기체의 버퍼는 지운다", () => {
    const buffer = new Map<string, TankerVipTrailPoint[]>();
    mergeObservedSurgeTrails([surge([contact()])], buffer, "2026-12-25T10:00:00Z");
    expect(buffer.size).toBe(1);
    mergeObservedSurgeTrails([], buffer, "2026-12-25T10:05:00Z");
    expect(buffer.size).toBe(0);
  });
});

describe("attachSurgeTrailsFromHistory — D1 이력 연결", () => {
  const rows: TankerTrailHistoryRow[] = [
    { hex: "AE0001", lat: 30.5, lng: -84.5, sampledAt: "2026-12-25T11:00:00.000Z" },
    { hex: "ae0001", lat: 29.0, lng: -86.5, sampledAt: "2026-12-25T10:30:00.000Z" },
    { hex: "ae0001", lat: 28.0, lng: -88.0, sampledAt: "2026-12-25T10:00:00.000Z" },
    { hex: "ae9999", lat: 35.0, lng: -80.0, sampledAt: "2026-12-25T10:00:00.000Z" },
  ];

  it("집결 기체 hex의 행만 시간순으로 붙이고 남의 행은 버린다", () => {
    const [out] = attachSurgeTrailsFromHistory([surge([contact()])], rows);
    const trail = out!.aircraft[0]!.trail!;
    expect(trail).toHaveLength(3);
    expect(trail.map((p) => p.at)).toEqual([
      "2026-12-25T10:00:00.000Z",
      "2026-12-25T10:30:00.000Z",
      "2026-12-25T11:00:00.000Z",
    ]);
    expect(trail[0]).toMatchObject({ lat: 28.0, lng: -88.0 });
  });

  it("점 상한을 넘으면 최근 점만 남긴다", () => {
    const [out] = attachSurgeTrailsFromHistory([surge([contact()])], rows, 2);
    expect(out!.aircraft[0]!.trail).toHaveLength(2);
    expect(out!.aircraft[0]!.trail![1]!.at).toBe("2026-12-25T11:00:00.000Z");
  });

  it("이력이 1점뿐이면 선 없이 점만 남는다", () => {
    const [out] = attachSurgeTrailsFromHistory(
      [surge([contact({ lat: 30.5, lng: -84.5 })])],
      [{ hex: "ae0001", lat: 30.5, lng: -84.5, sampledAt: "2026-12-25T11:00:00.000Z" }],
    );
    const fc = buildTankerSurgeTrailGeoJson(out ? [out] : []);
    expect(featureTypes(fc)).toEqual(["aircraft:Point"]);
  });

  it("행이 없거나 비면 원래 집결을 그대로 돌려준다", () => {
    const input = [surge([contact()])];
    expect(attachSurgeTrailsFromHistory(input, [])).toEqual(input);
    expect(attachSurgeTrailsFromHistory(input, null)).toEqual(input);
    expect(attachSurgeTrailsFromHistory([], rows)).toEqual([]);
  });
});

describe("좌표에서 결정적으로 고르는 지명", () => {
  it("플로리다·조지아 부근은 미국 남동부·플로리다로 부른다", () => {
    expect(nearestTankerClusterPlace(30.5, -84.5)?.id).toBe("us-southeast");
    expect(nearestTankerClusterPlace(26.5, -80.5)?.id).toBe("us-southeast");
  });

  it("지명표 id는 겹치지 않는다", () => {
    const ids = TANKER_CLUSTER_PLACES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("잘못된 좌표는 null이다", () => {
    expect(nearestTankerClusterPlace(Number.NaN, 10)).toBeNull();
  });

  it("위경도 표기는 한글·영문 모두 읽히게 적는다", () => {
    expect(formatCoordinateLabel(-33.9, 18.4, false)).toBe("남위 33.9° · 동경 18.4°");
    expect(formatCoordinateLabel(-33.9, 18.4, true)).toBe("33.9°S, 18.4°E");
    expect(formatCoordinateLabel(30.5, -84.5, false)).toBe("북위 30.5° · 서경 84.5°");
    expect(formatCoordinateLabel(30.5, -84.5, true)).toBe("30.5°N, 84.5°W");
  });
});
