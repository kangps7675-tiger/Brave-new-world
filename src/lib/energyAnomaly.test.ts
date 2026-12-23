import { describe, expect, it } from "vitest";
import {
  ENERGY_FACILITIES,
  MAJOR_QUAKE_MAGNITUDE,
  MIN_SEISMIC_MAGNITUDE,
  MIN_THERMAL_FRP,
  SEISMIC_RADIUS_KM,
  THERMAL_RADIUS_KM,
  buildMajorQuakes,
  detectEnergyAnomalies,
  firmsOccurredAt,
  haversineKm,
  parseFirmsCsv,
  parseUsgsFeed,
  type EnergyFacility,
  type FirmsFire,
  type UsgsQuake,
} from "@/lib/energyAnomaly";
import {
  EMPTY_ENERGY_ANOMALY_MARKERS,
  energyAnomalyMarkerTitle,
  energyAnomalySummary,
  energyAnomalyToHtmlMarkers,
  facilityTypeLabel,
} from "@/lib/energyAnomalyMarker";

const TEST_FACILITY: EnergyFacility = {
  id: "test-refinery",
  nameKo: "시험 정유",
  nameEn: "Test refinery",
  type: "refinery",
  countryCode: "SA",
  lat: 25.9355,
  lng: 49.6776,
};

/** 위도 1도 ≈ 111.195km. 시험 시설에서 북쪽으로 km만큼 떨어진 위도. */
function latNorthOfFacility(km: number): number {
  return TEST_FACILITY.lat + km / 111.195;
}

function quake(over: Partial<UsgsQuake> = {}): UsgsQuake {
  return {
    id: "us-test-1",
    mag: 5.2,
    place: "test place",
    timeMs: Date.parse("2026-12-18T09:00:00Z"),
    lat: TEST_FACILITY.lat,
    lng: TEST_FACILITY.lng,
    depthKm: 10,
    url: "https://earthquake.usgs.gov/earthquakes/eventpage/us-test-1",
    type: "earthquake",
    tsunami: false,
    ...over,
  };
}

function fire(over: Partial<FirmsFire> = {}): FirmsFire {
  return {
    id: "firms-2026-12-17-0011-25.936-49.678",
    lat: TEST_FACILITY.lat,
    lng: TEST_FACILITY.lng,
    frp: 120,
    confidence: "high",
    acqDate: "2026-12-17",
    acqTime: "0011",
    satellite: "N20",
    ...over,
  };
}

describe("haversineKm", () => {
  it("서울–부산 대권 거리를 약 325km로 잰다", () => {
    expect(haversineKm(37.5665, 126.978, 35.1796, 129.0756)).toBeCloseTo(325.1, 1);
  });

  it("같은 점은 0km이고 방향을 바꿔도 같다", () => {
    expect(haversineKm(25.9355, 49.6776, 25.9355, 49.6776)).toBe(0);
    expect(haversineKm(10, 20, -30, 140)).toBeCloseTo(haversineKm(-30, 140, 10, 20), 6);
  });

  it("날짜변경선을 건너도 짧은 쪽을 잰다", () => {
    expect(haversineKm(0, 179.9, 0, -179.9)).toBeCloseTo(22.24, 1);
  });
});

describe("parseUsgsFeed", () => {
  it("USGS FeatureCollection이 아니면 null을 돌려준다", () => {
    expect(parseUsgsFeed(null)).toBeNull();
    expect(parseUsgsFeed("nope")).toBeNull();
    expect(parseUsgsFeed({ type: "FeatureCollection" })).toBeNull();
    expect(parseUsgsFeed({ type: "FeatureCollection", features: "x" })).toBeNull();
  });

  it("실제 USGS Feature 모양을 읽고 깨진 줄은 버린다", () => {
    const raw = {
      type: "FeatureCollection",
      metadata: { count: 3 },
      features: [
        {
          type: "Feature",
          id: "us7000u6yx",
          properties: {
            mag: 5.9,
            place: "76 km SSW of Ende, Indonesia",
            time: 1797580000000,
            url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000u6yx",
            tsunami: 0,
            type: "earthquake",
          },
          geometry: { type: "Point", coordinates: [121.5, -9.3, 12.4] },
        },
        {
          type: "Feature",
          id: "us-broken",
          properties: { mag: null, time: 1797580000000 },
          geometry: { type: "Point", coordinates: [0, 0, 10] },
        },
        {
          type: "Feature",
          id: "us-tsunami",
          properties: {
            mag: 6.1,
            place: "offshore",
            time: 1797585000000,
            url: null,
            tsunami: 1,
            type: "earthquake",
          },
          geometry: { type: "Point", coordinates: [-70.1, 10.5, 30] },
        },
      ],
    };
    const quakes = parseUsgsFeed(raw);
    expect(quakes).not.toBeNull();
    expect(quakes).toHaveLength(2);
    expect(quakes![0]).toMatchObject({
      id: "us7000u6yx",
      mag: 5.9,
      place: "76 km SSW of Ende, Indonesia",
      timeMs: 1797580000000,
      lng: 121.5,
      lat: -9.3,
      depthKm: 12.4,
      url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000u6yx",
      type: "earthquake",
      tsunami: false,
    });
    expect(quakes![1]!.tsunami).toBe(true);
    expect(quakes![1]!.url).toBeNull();
  });
});

describe("parseFirmsCsv", () => {
  const csv = [
    "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight",
    "47.5123,34.5852,330.1,0.4,0.4,2026-12-17,0011,N20,high,2.0NRT,290.1,120.5,D",
    "25.94,49.68,300.0,0.4,0.4,2026-12-17,0020,N20,nominal,2.0NRT,280.0,4.2,D",
    "25.95,49.69,300.0,0.4,0.4,2026-12-17,0025,N20,low,2.0NRT,280.0,2.0,N",
    "10.0,10.0,300.0,0.4,0.4,2026-12-17,0030,N20,high,2.0NRT,280.0,0.5,N",
    "bad,row,1,2,3,4,5,6,7,8,9,10,11",
  ].join("\n");

  it("열점 CSV를 읽어 값과 신뢰도를 맞춘다", () => {
    const fires = parseFirmsCsv(csv);
    expect(fires).toHaveLength(4);
    expect(fires[0]).toMatchObject({
      lat: 47.5123,
      lng: 34.5852,
      frp: 120.5,
      confidence: "high",
      acqDate: "2026-12-17",
      acqTime: "0011",
      satellite: "N20",
    });
    expect(fires[1]!.confidence).toBe("nominal");
    expect(fires[2]!.confidence).toBe("low");
  });

  it("헤더가 없거나 비면 빈 목록", () => {
    expect(parseFirmsCsv("")).toEqual([]);
    expect(parseFirmsCsv("foo,bar\n1,2")).toEqual([]);
  });
});

describe("firmsOccurredAt", () => {
  it("acq_date·acq_time(UTC)을 ISO로 바꾼다", () => {
    expect(firmsOccurredAt({ acqDate: "2026-12-17", acqTime: "0011" })).toBe(
      "2026-12-17T00:11:00.000Z",
    );
    expect(firmsOccurredAt({ acqDate: "2026-12-17", acqTime: "2359" })).toBe(
      "2026-12-17T23:59:00.000Z",
    );
  });

  it("해석할 수 없는 값은 null", () => {
    expect(firmsOccurredAt({ acqDate: null, acqTime: "0011" })).toBeNull();
    expect(firmsOccurredAt({ acqDate: "2026-12-17", acqTime: null })).toBeNull();
    expect(firmsOccurredAt({ acqDate: "2026-12-17", acqTime: "2500" })).toBeNull();
  });
});

describe("detectEnergyAnomalies — 지진", () => {
  it("규모 5.0 미만 지진은 반경 안이어도 경보로 올리지 않는다", () => {
    const q = quake({ mag: 4.9, lat: latNorthOfFacility(5) });
    expect(detectEnergyAnomalies({ quakes: [q], fires: [] }, { facilities: [TEST_FACILITY] })).toEqual([]);
    expect(MIN_SEISMIC_MAGNITUDE).toBe(5.0);
  });

  it("반경 50km 안의 M5.0+ 지진은 시설 좌표와 거리·출처를 붙여 경보로 만든다", () => {
    const q = quake({ mag: 5.2, lat: latNorthOfFacility(20) });
    const out = detectEnergyAnomalies({ quakes: [q], fires: [] }, { facilities: [TEST_FACILITY] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: `seismic:${q.id}:${TEST_FACILITY.id}`,
      kind: "seismic",
      facilityId: TEST_FACILITY.id,
      facilityName: "Test refinery",
      facilityNameKo: "시험 정유",
      facilityType: "refinery",
      countryCode: "SA",
      severity: "warning",
      magnitudeOrFrp: 5.2,
      lat: TEST_FACILITY.lat,
      lng: TEST_FACILITY.lng,
      occurredAt: "2026-12-18T09:00:00.000Z",
      sourceUrl: q.url,
    });
    expect(out[0]!.eventLat).toBeCloseTo(q.lat, 3);
    expect(out[0]!.eventLng).toBeCloseTo(q.lng, 3);
    expect(out[0]!.distanceKm).toBeCloseTo(20, 0);
    expect(SEISMIC_RADIUS_KM).toBe(50);
  });

  it("반경 밖 지진은 버린다", () => {
    const q = quake({ mag: 6.4, lat: latNorthOfFacility(55) });
    expect(detectEnergyAnomalies({ quakes: [q], fires: [] }, { facilities: [TEST_FACILITY] })).toEqual([]);
  });

  it("규모 6.0 이상이나 가까운 5.5 이상은 critical", () => {
    const far = quake({ id: "a", mag: 6.1, lat: latNorthOfFacility(40) });
    const near = quake({ id: "b", mag: 5.6, lat: latNorthOfFacility(15) });
    const mild = quake({ id: "c", mag: 5.6, lat: latNorthOfFacility(40) });
    const out = detectEnergyAnomalies(
      { quakes: [mild, near, far], fires: [] },
      { facilities: [TEST_FACILITY] },
    );
    expect(out.map((o) => o.severity)).toEqual(["critical", "critical", "warning"]);
    expect(out.map((o) => o.magnitudeOrFrp)).toEqual([6.1, 5.6, 5.6]);
  });

  it("지진이 아닌 사건(채석장 발파 등)은 대형 지진으로 세지 않는다", () => {
    const blast = quake({ mag: 5.4, type: "quarry blast" });
    expect(detectEnergyAnomalies({ quakes: [blast], fires: [] }, { facilities: [TEST_FACILITY] })).toEqual([]);
    expect(buildMajorQuakes([quake({ mag: 6.5, type: "explosion" })])).toEqual([]);
  });
});

describe("detectEnergyAnomalies — 열점", () => {
  it("FRP 30MW 미만 열점은 평소 플레어로 보고 올리지 않는다", () => {
    const low = fire({ frp: MIN_THERMAL_FRP - 1 });
    expect(detectEnergyAnomalies({ quakes: [], fires: [low] }, { facilities: [TEST_FACILITY] })).toEqual([]);
  });

  it("반경 30km 안 FRP 30MW+ 열점은 thermal 경보가 된다", () => {
    const f = fire({ frp: 45, lat: latNorthOfFacility(12), confidence: "nominal" });
    const out = detectEnergyAnomalies({ quakes: [], fires: [f] }, { facilities: [TEST_FACILITY] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: `thermal:${TEST_FACILITY.id}:${f.id}`,
      kind: "thermal",
      facilityName: "Test refinery",
      facilityType: "refinery",
      severity: "warning",
      magnitudeOrFrp: 45,
      lat: TEST_FACILITY.lat,
      lng: TEST_FACILITY.lng,
      occurredAt: "2026-12-17T00:11:00.000Z",
      sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@49.678,26.043,8z",
    });
    expect(out[0]!.eventLat).toBeCloseTo(26.0434, 3);
    expect(out[0]!.eventLng).toBeCloseTo(49.6776, 3);
    expect(out[0]!.distanceKm).toBeCloseTo(12, 0);
    expect(THERMAL_RADIUS_KM).toBe(30);
  });

  it("FRP 100MW 이상은 critical, 신뢰도 low는 버린다", () => {
    const high = fire({ id: "high", frp: 120, confidence: "high" });
    const lowConf = fire({ id: "low-conf", frp: 300, confidence: "low" });
    const out = detectEnergyAnomalies({ quakes: [], fires: [high, lowConf] }, { facilities: [TEST_FACILITY] });
    expect(out).toHaveLength(1);
    expect(out[0]!.severity).toBe("critical");
    expect(out[0]!.magnitudeOrFrp).toBe(120);
  });

  it("열점 반경 30km 밖은 버린다", () => {
    const f = fire({ frp: 150, lat: latNorthOfFacility(35) });
    expect(detectEnergyAnomalies({ quakes: [], fires: [f] }, { facilities: [TEST_FACILITY] })).toEqual([]);
  });

  it("한 시설 반경에 화소가 여러 개면 가장 센 것 하나만 남긴다", () => {
    const weak = fire({ id: "w", frp: 40, lat: latNorthOfFacility(5) });
    const strong = fire({ id: "s", frp: 85, lat: latNorthOfFacility(8) });
    const out = detectEnergyAnomalies({ quakes: [], fires: [weak, strong] }, { facilities: [TEST_FACILITY] });
    expect(out).toHaveLength(1);
    expect(out[0]!.id).toBe(`thermal:${TEST_FACILITY.id}:s`);
    expect(out[0]!.magnitudeOrFrp).toBe(85);
  });
});

describe("buildMajorQuakes", () => {
  it("전 세계 M5.5+ 지진만 큰 것부터 돌려준다", () => {
    const quakes = [
      quake({ id: "m54", mag: 5.4 }),
      quake({ id: "m55", mag: 5.5, timeMs: Date.parse("2026-12-18T01:00:00Z") }),
      quake({ id: "m62-old", mag: 6.2, timeMs: Date.parse("2026-12-17T21:00:00Z") }),
      quake({ id: "m62-new", mag: 6.2, timeMs: Date.parse("2026-12-18T03:00:00Z"), tsunami: true }),
    ];
    const out = buildMajorQuakes(quakes);
    expect(MAJOR_QUAKE_MAGNITUDE).toBe(5.5);
    expect(out.map((q) => q.id)).toEqual(["m62-new", "m62-old", "m55"]);
    expect(out[0]).toMatchObject({
      magnitude: 6.2,
      place: "test place",
      lat: TEST_FACILITY.lat,
      lng: TEST_FACILITY.lng,
      depthKm: 10,
      occurredAt: "2026-12-18T03:00:00.000Z",
      tsunami: true,
      sourceUrl: "https://earthquake.usgs.gov/earthquakes/eventpage/us-test-1",
    });
  });
});

describe("에너지 시설 카탈로그", () => {
  it("검증된 핵심 시설과 모든 종류가 들어 있고 좌표·국가 코드가 올바르다", () => {
    expect(ENERGY_FACILITIES.length).toBeGreaterThanOrEqual(50);
    const ids = new Set(ENERGY_FACILITIES.map((f) => f.id));
    expect(ids.size).toBe(ENERGY_FACILITIES.length);
    for (const id of [
      "abqaiq",
      "ras-tanura",
      "kharg-island",
      "zaporizhzhia-npp",
      "kursk-npp",
      "fukushima-daiichi-npp",
      "ras-laffan",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
    for (const f of ENERGY_FACILITIES) {
      expect(Number.isFinite(f.lat) && Math.abs(f.lat) <= 90, f.id).toBe(true);
      expect(Number.isFinite(f.lng) && Math.abs(f.lng) <= 180, f.id).toBe(true);
      expect(f.countryCode, f.id).toMatch(/^[A-Z]{2}$/);
      expect(f.nameKo.length, f.id).toBeGreaterThan(0);
      expect(f.nameEn.length, f.id).toBeGreaterThan(0);
    }
    const types = new Set(ENERGY_FACILITIES.map((f) => f.type));
    expect(types).toEqual(
      new Set(["nuclear", "refinery", "lng-terminal", "oil-terminal", "export-port", "subsea-cable"]),
    );
  });
});

describe("에너지 이상 마커 재료", () => {
  const anomaly = {
    id: "seismic:q1:test-refinery",
    kind: "seismic" as const,
    facilityId: "test-refinery",
    facilityName: "Test refinery",
    facilityNameKo: "시험 정유",
    facilityType: "refinery" as const,
    countryCode: "SA",
    severity: "critical" as const,
    magnitudeOrFrp: 5.8,
    distanceKm: 18,
    lat: TEST_FACILITY.lat,
    lng: TEST_FACILITY.lng,
    eventLat: 26.1,
    eventLng: 49.7,
    occurredAt: "2026-12-18T09:00:00.000Z",
    sourceUrl: "https://earthquake.usgs.gov/earthquakes/eventpage/q1",
  };

  it("이상 설명을 시안 예시 문구대로 만든다", () => {
    expect(energyAnomalySummary(anomaly, "ko")).toBe("지진 M5.8 · 반경 18km");
    expect(energyAnomalySummary({ ...anomaly, kind: "thermal", magnitudeOrFrp: 120, distanceKm: 3 }, "ko")).toBe(
      "고열점 이상 · FRP 120MW · 반경 3km",
    );
    expect(energyAnomalySummary(anomaly, "en")).toBe("Earthquake M5.8 · 18 km away");
    expect(
      energyAnomalySummary({ ...anomaly, kind: "thermal", magnitudeOrFrp: 120, distanceKm: 3 }, "en"),
    ).toBe("Thermal anomaly · FRP 120 MW · 3 km away");
    expect(facilityTypeLabel("nuclear", "ko")).toBe("원전");
    expect(facilityTypeLabel("lng-terminal", "en")).toBe("LNG terminal");
  });

  it("이상이 없으면 고정 빈 배열을 돌려준다", () => {
    expect(energyAnomalyToHtmlMarkers([])).toBe(EMPTY_ENERGY_ANOMALY_MARKERS);
    expect(energyAnomalyToHtmlMarkers(null)).toBe(EMPTY_ENERGY_ANOMALY_MARKERS);
  });

  it("같은 시설의 여러 이상은 마커 하나로 묶고 대표 이상을 센다", () => {
    const thermal = {
      ...anomaly,
      id: "thermal:test-refinery:f1",
      kind: "thermal" as const,
      severity: "warning" as const,
      magnitudeOrFrp: 45,
      distanceKm: 4,
      sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@49.678,25.936,8z",
    };
    const markers = energyAnomalyToHtmlMarkers([anomaly, thermal]);
    expect(markers).toHaveLength(1);
    expect(markers[0]).toMatchObject({
      displayKind: "energy-anomaly-html",
      anomalyId: anomaly.id,
      kind: "seismic",
      facilityId: "test-refinery",
      lat: TEST_FACILITY.lat,
      lng: TEST_FACILITY.lng,
      magnitudeOrFrp: 5.8,
      extraCount: 1,
    });
    expect(markers[0]!.markerId).toMatch(/^energy-anomaly-test-refinery-/);
  });

  it("값이 바뀌면 markerId가 바뀌어 마커 DOM이 다시 그려지게 한다", () => {
    const a = energyAnomalyToHtmlMarkers([anomaly])[0]!;
    const b = energyAnomalyToHtmlMarkers([{ ...anomaly, magnitudeOrFrp: 6.1 }])[0]!;
    expect(a.markerId).not.toBe(b.markerId);
  });

  it("툴팁 한 줄에 시설·종류·이상·시각·출처가 들어간다", () => {
    const marker = energyAnomalyToHtmlMarkers([anomaly])[0]!;
    const title = energyAnomalyMarkerTitle(marker, "ko");
    expect(title).toContain("시험 정유");
    expect(title).toContain("정유·석유처리");
    expect(title).toContain("심각");
    expect(title).toContain("지진 M5.8 · 반경 18km");
    expect(title).toContain("12-18 09:00 UTC");
    expect(title).toContain("출처 미 지질조사국(USGS)");
  });
});
