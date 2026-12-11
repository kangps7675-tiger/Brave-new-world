import { describe, expect, it } from "vitest";
import type { DisguisedVessel } from "@/data/disguisedVessels";
import type { FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { AirspaceAlert } from "@/lib/notam";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import {
  PHYSICAL_RADIUS_KM,
  PHYSICAL_WINDOW_HOURS,
  firmsObservedAt,
  matchAirspace,
  matchDisguisedVessels,
  matchEmergency,
  matchFires,
  matchMilitary,
  matchQuakes,
} from "@/lib/physicalCorroboration/match";

const EVENT_AT = Date.parse("2026-12-10T21:00:00Z");
/** 사건 지점 — 제주 동쪽 해상 */
const LAT = 33.5;
const LNG = 126.9;

function fire(over: Partial<FirmsFire> = {}): FirmsFire {
  return {
    id: "fire-1",
    lat: LAT + 0.2,
    lng: LNG + 0.2,
    frp: 42.4,
    brightness: 331,
    confidence: "n",
    acqDate: "2026-12-10",
    acqTime: "2030",
    satellite: "N20",
    daynight: "D",
    ...over,
  };
}

function alert(over: Partial<AirspaceAlert> = {}): AirspaceAlert {
  return {
    id: "faa-tfr-6-1403",
    kind: "tfr",
    category: "HAZARDS",
    categoryLabel: "위험구역",
    title: "FLIGHT RESTRICTIONS PYEONGTAEK, SOUTH KOREA",
    summary: null,
    area: { name: "PYEONGTAEK", state: null, center: null, lat: LAT + 0.3, lng: LNG + 0.3, radiusNm: 20 },
    geometry: null,
    effectiveAt: "2026-12-10T18:00:00Z",
    expiresAt: "2026-12-11T06:00:00Z",
    timePrecision: "minute",
    status: "active",
    notamId: "6/1403",
    facility: "ZDC",
    source: "faa-tfr",
    sourceUrl: "https://tfr.faa.gov/tfr3/?page=detail_6_1403",
    updatedAt: null,
    ...over,
  };
}

function plane(over: Partial<MilitaryAircraft> = {}): MilitaryAircraft {
  return {
    id: "ae1234",
    hex: "ae1234",
    callsign: "RCH451",
    registration: "05-5141",
    originCountry: "United States",
    onGround: false,
    positionSource: 0,
    lat: LAT - 0.4,
    lng: LNG + 0.4,
    altitude: 31000,
    altitudeGeom: 31600,
    groundSpeed: 441,
    indicatedAirspeed: null,
    trueAirspeed: null,
    mach: null,
    track: 90,
    trackRate: null,
    roll: null,
    magHeading: null,
    trueHeading: 88,
    baroRate: 0,
    geomRate: 0,
    squawk: "1200",
    emergency: "none",
    type: "C17",
    category: "A5",
    dbFlags: 0,
    windDirection: null,
    windSpeed: null,
    navAltitudeMcp: null,
    navHeading: null,
    navModes: null,
    seen: 3,
    seenPos: 3,
    rssi: null,
    acasAdvisory: null,
    timestamp: "2026-12-10T20:50:00Z",
    ...over,
  };
}

function quake(over: Partial<UsgsQuakeRow> = {}): UsgsQuakeRow {
  return {
    id: "us7000abcd",
    mag: 3.1,
    depthKm: 8.2,
    at: EVENT_AT - 2 * 3_600_000,
    lat: LAT + 0.1,
    lng: LNG - 0.1,
    place: "12 km E of somewhere",
    url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000abcd",
    type: "earthquake",
    title: "M 3.1 - 12 km E of somewhere",
    ...over,
  };
}

function vessel(over: Partial<DisguisedVessel> = {}): DisguisedVessel {
  return {
    id: "ais-tracker-zhong-da-79",
    shipName: "ZHONG DA 79",
    aliases: [],
    mmsi: "413000000",
    imo: null,
    flagState: "China",
    vesselType: "Container Feeder",
    kind: "arsenal-ship",
    classification: "confirmed",
    threatLevel: "critical",
    region: "china",
    lat: LAT + 0.2,
    lng: LNG + 0.2,
    heading: 0,
    intelNotes: "seed",
    keywords: [],
    source: "https://github.com/arandomguyhere/AIS_Tracker.git",
    ...over,
  };
}

describe("firmsObservedAt", () => {
  it("acq_date와 acq_time(HHMM)을 UTC 시각으로 합친다", () => {
    expect(firmsObservedAt({ acqDate: "2026-12-10", acqTime: "2030" })).toBe(
      Date.parse("2026-12-10T20:30:00Z"),
    );
  });

  it("시각이 없으면 그날 00:00Z로 두고 지어내지 않는다", () => {
    expect(firmsObservedAt({ acqDate: "2026-12-10", acqTime: null })).toBe(
      Date.parse("2026-12-10T00:00:00Z"),
    );
  });

  it("날짜가 없으면 null이다", () => {
    expect(firmsObservedAt({ acqDate: null, acqTime: "2030" })).toBeNull();
  });
});

describe("matchFires", () => {
  it(`반경 ${PHYSICAL_RADIUS_KM.firms}km·±${PHYSICAL_WINDOW_HOURS.firms}시간 안 열점을 센다`, () => {
    const hits = matchFires([fire()], LAT, LNG, EVENT_AT);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.sensor).toBe("firms");
    expect(hits[0]!.distanceKm).toBeGreaterThan(0);
    expect(hits[0]!.distanceKm).toBeLessThan(PHYSICAL_RADIUS_KM.firms);
    expect(hits[0]!.observedAt).toBe(Date.parse("2026-12-10T20:30:00Z"));
    expect(hits[0]!.title.ko).toContain("42MW");
    expect(hits[0]!.source).toBe("N20");
    // 응답에 주소가 없으니 주소를 만들지 않는다
    expect(hits[0]!.href).toBeNull();
  });

  it("반경 밖 열점은 세지 않는다", () => {
    expect(matchFires([fire({ lat: LAT + 2 })], LAT, LNG, EVENT_AT)).toHaveLength(0);
  });

  it("시간 창 밖 열점은 세지 않는다", () => {
    expect(matchFires([fire({ acqDate: "2026-12-13", acqTime: "2030" })], LAT, LNG, EVENT_AT)).toHaveLength(0);
  });

  it("응답이 비면 빈 배열이다 — 없는 것을 만들지 않는다", () => {
    expect(matchFires([], LAT, LNG, EVENT_AT)).toEqual([]);
    expect(matchFires(null, LAT, LNG, EVENT_AT)).toEqual([]);
  });

  it("가까운 열점이 앞에 온다", () => {
    const near = fire({ id: "near", lat: LAT + 0.05, lng: LNG });
    const far = fire({ id: "far", lat: LAT + 0.8, lng: LNG });
    const hits = matchFires([far, near], LAT, LNG, EVENT_AT);
    expect(hits.map((hit) => hit.id)).toEqual(["near", "far"]);
  });
});

describe("matchAirspace", () => {
  it("사건 시각에 발효 중이던 경보를 반경 안에서 센다", () => {
    const hits = matchAirspace([alert()], LAT, LNG, EVENT_AT);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.sensor).toBe("notam");
    // 중심 33km 남짓에서 반경 37km(20NM)를 뺀 거리 — 0 이상, 반경 안
    expect(hits[0]!.distanceKm).toBeGreaterThanOrEqual(0);
    expect(hits[0]!.distanceKm).toBeLessThan(PHYSICAL_RADIUS_KM.notam);
    expect(hits[0]!.title.ko).toContain("위험구역");
    expect(hits[0]!.href).toBe("https://tfr.faa.gov/tfr3/?page=detail_6_1403");
  });

  it("사건 뒤에 시작하는 경보는 세지 않는다", () => {
    const upcoming = alert({
      status: "upcoming",
      effectiveAt: "2026-12-11T18:00:00Z",
      expiresAt: "2026-12-12T06:00:00Z",
    });
    expect(matchAirspace([upcoming], LAT, LNG, EVENT_AT)).toHaveLength(0);
  });

  it("사건 전에 만료된 경보는 세지 않는다", () => {
    const stale = alert({ effectiveAt: "2026-12-08T00:00:00Z", expiresAt: "2026-12-09T00:00:00Z" });
    expect(matchAirspace([stale], LAT, LNG, EVENT_AT)).toHaveLength(0);
  });

  it("만료 표시가 붙은 경보는 창이 겹쳐도 세지 않는다", () => {
    expect(matchAirspace([alert({ status: "expired" })], LAT, LNG, EVENT_AT)).toHaveLength(0);
  });

  it("중심 좌표가 없는 경보는 거리를 잴 수 없으니 세지 않는다", () => {
    const noPoint = alert({ area: { ...alert().area, lat: null, lng: null } });
    expect(matchAirspace([noPoint], LAT, LNG, EVENT_AT)).toHaveLength(0);
  });
});

describe("matchMilitary", () => {
  it("창 안 스냅샷이면 반경 안 군용기를 센다", () => {
    const snapshotAt = Date.parse("2026-12-10T20:55:00Z");
    const hits = matchMilitary([plane()], LAT, LNG, EVENT_AT, snapshotAt);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.title.ko).toBe("RCH451");
    expect(hits[0]!.minutesFromEvent).toBe(-10);
    expect(hits[0]!.source).toBe("ADS-B");
  });

  it("스냅샷 시각이 창(±2시간) 밖이면 세지 않는다", () => {
    const snapshotAt = Date.parse("2026-12-11T06:00:00Z");
    expect(matchMilitary([plane({ timestamp: null })], LAT, LNG, EVENT_AT, snapshotAt)).toHaveLength(0);
  });

  it("반경 밖 기체는 세지 않는다", () => {
    const snapshotAt = Date.parse("2026-12-10T20:55:00Z");
    expect(matchMilitary([plane({ lat: LAT + 3 })], LAT, LNG, EVENT_AT, snapshotAt)).toHaveLength(0);
  });
});

describe("matchEmergency", () => {
  it("긴급 스쿼크를 사건 시각 창 안에서 센다", () => {
    const snapshotAt = Date.parse("2026-12-10T20:58:00Z");
    const hits = matchEmergency(
      [plane({ squawk: "7700", emergency: "general", timestamp: null })],
      LAT,
      LNG,
      EVENT_AT,
      snapshotAt,
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]!.title.ko).toContain("7700");
  });

  it("창 밖이면 빈 배열이다", () => {
    const snapshotAt = Date.parse("2026-12-12T00:00:00Z");
    expect(matchEmergency([plane({ squawk: "7500", timestamp: null })], LAT, LNG, EVENT_AT, snapshotAt)).toEqual(
      [],
    );
  });
});

describe("matchDisguisedVessels", () => {
  it("반경 안 시드 좌표를 세고, 시각은 지어내지 않는다", () => {
    const hits = matchDisguisedVessels([vessel()], LAT, LNG);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.observedAt).toBeNull();
    expect(hits[0]!.minutesFromEvent).toBeNull();
    expect(hits[0]!.title.ko).toContain("무기고 개조선");
    expect(hits[0]!.href).toBe("https://github.com/arandomguyhere/AIS_Tracker.git");
  });

  it("반경 밖 시드는 세지 않는다", () => {
    expect(matchDisguisedVessels([vessel({ lat: 31.2456, lng: 121.489 })], LAT, LNG)).toEqual([]);
  });
});

describe("matchQuakes", () => {
  it("반경 안 규모 2.0 이상 지진을 깊이·시각과 함께 센다", () => {
    const hits = matchQuakes([quake()], LAT, LNG, EVENT_AT);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.title.ko).toBe("규모 3.1 · 깊이 8.2km");
    expect(hits[0]!.href).toBe("https://earthquake.usgs.gov/earthquakes/eventpage/us7000abcd");
    expect(hits[0]!.minutesFromEvent).toBe(-120);
  });

  it("규모 2.0 미만은 세지 않는다", () => {
    expect(matchQuakes([quake({ mag: 1.2 })], LAT, LNG, EVENT_AT)).toHaveLength(0);
  });

  it("창 밖 지진은 세지 않는다", () => {
    expect(matchQuakes([quake({ at: EVENT_AT - 30 * 3_600_000 })], LAT, LNG, EVENT_AT)).toHaveLength(0);
  });
});
