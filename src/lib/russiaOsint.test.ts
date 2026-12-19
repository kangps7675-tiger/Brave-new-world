import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import type { AisVessel, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import type { HeatSignal } from "@/lib/dossierSignals";
import {
  BALTIC_INFRA_SEGMENTS,
  RUSSIA_OSINT_DISCLAIMER,
  buildRussiaOsintBlock,
  classifyRussiaCyber,
  detectAfricaCorps,
  detectArcticSignals,
  detectAsatSignals,
  detectHybridSabotage,
  detectRussiaThermalHotspots,
  detectShadowFleetAnomalies,
  detectWartimeEconomySignals,
  extractKosmosSatellites,
  gpsSpoofingZoneHits,
  gpsZoneAt,
  isNovayaZemlyaShallowQuake,
  needsRussiaContext,
  nearestBalticInfra,
  novayaZemlyaShallowQuakes,
  parseKosmosName,
  reconAircraftSnapshot,
} from "./russiaOsint";

function vessel(partial: Partial<AisVessel> = {}): AisVessel {
  return {
    id: "v1",
    mmsi: "123456789",
    shipName: "TEST TANKER",
    lat: 59.62,
    lng: 25.05,
    speedOverGround: 1.5,
    courseOverGround: 90,
    trueHeading: 160,
    timestamp: null,
    shipType: 80,
    shipTypeLabel: "Tanker",
    category: "commercial",
    ...partial,
  };
}

function aircraft(partial: Partial<MilitaryAircraft> = {}): MilitaryAircraft {
  return {
    id: "a1",
    hex: "abc123",
    callsign: "RRR7201",
    registration: null,
    lat: 57.2,
    lng: 22.0,
    altitude: 30000,
    groundSpeed: 420,
    track: 90,
    type: "RC135",
    category: "A3",
    onGround: false,
    role: "recon",
    ...partial,
  } as MilitaryAircraft;
}

function quake(partial: Partial<UsgsQuakeRow> = {}): UsgsQuakeRow {
  return {
    id: "q1",
    mag: 3.1,
    depthKm: 3,
    at: Date.parse("2026-12-19T10:00:00Z"),
    lat: 73.64,
    lng: 54.58,
    place: "Novaya Zemlya",
    url: "https://earthquake.usgs.gov/event/q1",
    type: "earthquake",
    title: "M 3.1 - Novaya Zemlya",
    ...partial,
  };
}

function fire(partial: Partial<FirmsFire> = {}): FirmsFire {
  return {
    id: "f1",
    lat: 55.8214,
    lng: 52.0482,
    frp: 80,
    brightness: 350,
    confidence: "h",
    acqDate: "2026-12-19",
    acqTime: "1010",
    satellite: "NOAA-20",
    daynight: "D",
    ...partial,
  };
}

function cell(lat: number, lng: number, ratio = 0.2): GpsJamCell {
  return { hex: latLngToCell(lat, lng, 4), ratio, level: "high", total: 20 };
}

describe("russiaOsint · 거점·맥락", () => {
  it("러시아 권역·주제에서만 맥락을 연다", () => {
    expect(needsRussiaContext({ text: "Drone strike on refinery in Russia", lat: 44.7, lng: 37.8 })).toBe(true);
    expect(needsRussiaContext({ text: "Alabuga drone plant explosion", lat: 55.82, lng: 52.05 })).toBe(true);
    expect(needsRussiaContext({ text: "Undersea cable cut in the Baltic", lat: 59.6, lng: 24.8 })).toBe(true);
    expect(needsRussiaContext({ text: "Brazil election runoff", lat: -15.79, lng: -47.88 })).toBe(false);
    expect(needsRussiaContext({ text: "Local festival", lat: null, lng: null })).toBe(false);
  });
});

describe("russiaOsint · GPS 스푸핑 권역", () => {
  it("칼리닌그라드·핀란드만 셀만 권역으로 센다", () => {
    const hits = gpsSpoofingZoneHits([
      cell(54.7, 20.5, 0.3),
      cell(59.95, 30.3, 0.12),
      cell(37.56, 126.97, 0.5),
    ]);
    const ids = hits.map((h) => h.zone.id).sort();
    expect(ids).toContain("kaliningrad");
    expect(ids).toContain("spb-finland-gulf");
    expect(hits.find((h) => h.zone.id === "kaliningrad")?.count).toBe(1);
    expect(gpsZoneAt(54.7, 20.5)?.id).toBe("kaliningrad");
    expect(gpsZoneAt(37.56, 126.97)).toBeNull();
  });

  it("문턱 아래 이상 비율은 세지 않는다", () => {
    expect(gpsSpoofingZoneHits([cell(54.7, 20.5, 0.005)])).toEqual([]);
    expect(gpsSpoofingZoneHits(null)).toEqual([]);
  });
});

describe("russiaOsint · 발트 인프라·그림자 유조선단", () => {
  it("발트 해저 인프라 6곳이 있고 손상 지점을 찾는다", () => {
    expect(BALTIC_INFRA_SEGMENTS.length).toBeGreaterThanOrEqual(6);
    expect(nearestBalticInfra(59.62, 25.05)?.segment.id).toBe("estlink-2");
    expect(nearestBalticInfra(0, 0)).toBeNull();
  });

  it("저속·침로 불일치·급선회·다크 표식을 고른다", () => {
    const anomalies = detectShadowFleetAnomalies(
      [
        vessel(),
        vessel({ id: "v2", mmsi: "222", shipName: "DARK", disguised: true, disguisedKind: "dark-fleet", speedOverGround: 10 }),
        vessel({ id: "v3", mmsi: "333", category: "military", speedOverGround: 1 }),
      ],
      { previous: { "123456789": { lat: 59.61, lng: 25.0, courseOverGround: 10 } } },
    );
    const kinds = new Set(anomalies.map((a) => a.kind));
    expect(kinds.has("low-speed")).toBe(true);
    expect(kinds.has("heading-mismatch")).toBe(true);
    expect(kinds.has("turn")).toBe(true);
    expect(kinds.has("dark")).toBe(true);
    // 군함은 제외한다
    expect(anomalies.some((a) => a.vesselId === "v3")).toBe(false);
  });

  it("인프라에서 먼 배는 저속이어도 저속 이상으로 잡지 않는다", () => {
    const anomalies = detectShadowFleetAnomalies([vessel({ lat: 40.0, lng: 10.0 })]);
    expect(anomalies).toEqual([]);
  });

  it("제재 대조 결과가 붙으면 sanctioned로 표시한다", () => {
    const anomalies = detectShadowFleetAnomalies([
      vessel({
        disguised: true,
        sanctionsMatch: { entityName: "X TANKER", list: "OFAC SDN", asOf: "2026-12-01" },
      }),
    ]);
    expect(anomalies.some((a) => a.kind === "sanctioned")).toBe(true);
  });
});

describe("russiaOsint · 노바야젬랴 천층 진동", () => {
  it("깊이 0~5km·권역 안 지진만 고른다", () => {
    expect(isNovayaZemlyaShallowQuake({ lat: 73.64, lng: 54.58, depthKm: 3 })).toBe(true);
    expect(isNovayaZemlyaShallowQuake({ lat: 73.64, lng: 54.58, depthKm: 5 })).toBe(true);
    expect(isNovayaZemlyaShallowQuake({ lat: 73.64, lng: 54.58, depthKm: 6 })).toBe(false);
    expect(isNovayaZemlyaShallowQuake({ lat: 73.64, lng: 54.58, depthKm: null })).toBe(false);
    expect(isNovayaZemlyaShallowQuake({ lat: 60.0, lng: 54.58, depthKm: 3 })).toBe(false);
    const list = novayaZemlyaShallowQuakes([quake(), quake({ id: "q2", depthKm: 12 })]);
    expect(list.map((q) => q.id)).toEqual(["q1"]);
  });
});

describe("russiaOsint · 위성 열점·정찰기", () => {
  it("군수·정유 거점 반경 안 높은 FRP 열점만 고른다", () => {
    const hits = detectRussiaThermalHotspots([
      fire(),
      fire({ id: "f2", frp: 5 }),
      fire({ id: "f3", lat: 0, lng: 0 }),
    ]);
    expect(hits.length).toBe(1);
    expect(hits[0].place.id).toBe("ru-alabuga");
    expect(hits[0].fire.id).toBe("f1");
  });

  it("발트해 정찰기 스냅샷을 센다", () => {
    const snaps = reconAircraftSnapshot([
      aircraft(),
      aircraft({ id: "a2", callsign: "RRR7202" }),
      aircraft({ id: "a3", callsign: "RRR7203" }),
      aircraft({ id: "a4", lat: 50.0, lng: 30.0 }),
    ]);
    expect(snaps[0]?.box.id).toBe("baltic");
    expect(snaps[0]?.count).toBe(3);
    expect(reconAircraftSnapshot(null)).toEqual([]);
  });
});

describe("russiaOsint · 하이브리드 사보타주·사이버", () => {
  it("해저 케이블·방산 공장 방화·GPS 교란을 분류한다", () => {
    expect(detectHybridSabotage("Undersea cable severed in the Baltic Sea").categories).toContain("undersea-cable");
    expect(detectHybridSabotage("Arson at a drone factory in Estonia").categories).toContain("defense-industry");
    expect(detectHybridSabotage("GPS jamming reported near Kaliningrad").categories).toContain("gps-ew");
    expect(detectHybridSabotage("Weather is fine today").matched).toBe(false);
  });

  it("GRU·SVR 행위자와 표적을 읽는다", () => {
    const c1 = classifyRussiaCyber("CISA advisory: Sandworm GRU malware targets Ukraine power grid and telecom");
    expect(c1.matched).toBe(true);
    expect(c1.actors).toContain("sandworm");
    expect(c1.targets).toEqual(expect.arrayContaining(["energy", "telecom"]));

    const c2 = classifyRussiaCyber("APT29 SVR cloud espionage against government ministries");
    expect(c2.matched).toBe(true);
    expect(c2.actors).toContain("apt29");
    expect(c2.targets).toContain("government");

    const c3 = classifyRussiaCyber("Markets rally on rate cut hopes");
    expect(c3.matched).toBe(false);
  });
});

describe("russiaOsint · 아프리카 군단·시리아·전시경제·북극·ASAT", () => {
  it("아프리카 군단·시리아 병참선 징후를 읽는다", () => {
    const a = detectAfricaCorps("Wagner mercenaries expand gold mining in Mali");
    expect(a.matched).toBe(true);
    expect(a.mercenary).toBe(true);
    expect(a.resources).toBe(true);
    expect(a.places.some((p) => p.id === "ru-mali-bamako")).toBe(true);

    const b = detectAfricaCorps("Il-76 transport aircraft flew from Khmeimim to Libya");
    expect(b.matched).toBe(true);
    expect(b.transport).toBe(true);
    expect(b.places.map((p) => p.id)).toEqual(expect.arrayContaining(["ru-khmeimim", "ru-libya-benghazi"]));

    expect(detectAfricaCorps("Paris fashion week").matched).toBe(false);
  });

  it("전시 경제·우회 결제 신호를 읽는다", () => {
    const e1 = detectWartimeEconomySignals("CBR raises key rate as National Wealth Fund liquid assets fall");
    expect(e1).toEqual(expect.arrayContaining(["cbr-rate", "nwf"]));

    const e2 = detectWartimeEconomySignals(
      "Russia circumvents the oil price cap with shadow insurance via UAE and India rupee payments",
    );
    expect(e2).toEqual(
      expect.arrayContaining(["price-cap", "shadow-insurance", "circumvention-payments"]),
    );

    expect(detectWartimeEconomySignals("Refinery outage knocks refining capacity offline after strike")).toContain(
      "refinery-outage",
    );
    expect(detectWartimeEconomySignals("Local football results")).toEqual([]);
  });

  it("북극 NSR·원자력 쇄빙선·전진기지를 읽는다", () => {
    const a = detectArcticSignals("Nuclear icebreaker Arktika opens Northern Sea Route transit");
    expect(a.nsr).toBe(true);
    expect(a.icebreaker).toBe(true);
    expect(a.ships.map((s) => s.nameEn)).toContain("Arktika");

    const b = detectArcticSignals("Russia expands Nagurskoye air base on Alexandra Land");
    expect(b.base).toBe(true);
    expect(b.places.some((p) => p.id === "ru-nagurskoye")).toBe(true);

    const c = detectArcticSignals("Kotelny Island and Tiksi receive supplies");
    expect(c.places.map((p) => p.id)).toEqual(expect.arrayContaining(["ru-kotelny-temp", "ru-tiksi"]));
  });

  it("코스모스 위성·ASAT 문구를 읽는다", () => {
    expect(parseKosmosName("COSMOS 2553")?.number).toBe(2553);
    expect(parseKosmosName("NOAA 20")).toBeNull();
    expect(extractKosmosSatellites("Kosmos-2575 and Cosmos 2553 tracked").map((s) => s.number)).toEqual([2575, 2553]);

    const s = detectAsatSignals("Kosmos-2553 conducts close approach with a satellite");
    expect(s.kosmos).toBe(true);
    expect(s.satellites[0].label).toBe("Kosmos-2553");

    expect(detectAsatSignals("Anti-satellite test creates debris field in orbit").asat).toBe(true);
  });
});

describe("russiaOsint · 블록 조립", () => {
  const heat: HeatSignal = {
    count: 2,
    maxFrp: 80,
    nearestKm: 1.2,
    nearestAt: Date.parse("2026-12-19T10:10:00Z"),
    items: [],
    radiusKm: 60,
    windowHours: 24,
  };

  it("러시아와 무관한 사건은 null이다", () => {
    expect(
      buildRussiaOsintBlock({ text: "Brazil election", lat: -15.79, lng: -47.88, lang: "ko" }),
    ).toBeNull();
  });

  it("거점·열점이 잡히면 블록을 만들고 미확인을 0으로 채우지 않는다", () => {
    const block = buildRussiaOsintBlock({
      text: "Drone strike causes fire near Novorossiysk oil terminal",
      lat: 44.72,
      lng: 37.77,
      lang: "ko",
      heat,
      firesLoaded: true,
      gpsJam: null,
      aircraft: null,
      quakes: [],
      ais: null,
    });
    expect(block).toBeTruthy();
    const ids = block!.axes.map((a) => a.id);
    expect(ids).toContain("site");
    expect(ids).toContain("firms");
    const site = block!.axes.find((a) => a.id === "site")!;
    expect(site.state).toBe("hit");
    expect(site.detail.ko).toContain("미확인");
    expect(block!.detail.ko).toBe(RUSSIA_OSINT_DISCLAIMER.ko);
    expect(block!.confirmed).toBeGreaterThanOrEqual(2);
  });

  it("자료를 못 받은 축은 unknown으로 남는다", () => {
    const block = buildRussiaOsintBlock({
      text: "Shadow fleet tanker loiters near Estlink 2: undersea cable damage suspected",
      lat: 59.62,
      lng: 25.05,
      lang: "ko",
      heat: null,
      firesLoaded: false,
      gpsJam: null,
      aircraft: null,
      quakes: null,
      ais: null,
    });
    expect(block).toBeTruthy();
    const shadow = block!.axes.find((a) => a.id === "shadow");
    expect(shadow?.state).toBe("unknown");
    const hybrid = block!.axes.find((a) => a.id === "hybrid");
    expect(hybrid?.state).toBe("hit");
    expect(hybrid?.detail.ko).toContain("직접 배후는 미확인");
  });

  it("GPS·천층 진동·AIS·정찰기·사이버·아프리카·경제·북극·ASAT 축을 붙인다", () => {
    const block = buildRussiaOsintBlock({
      text:
        "Sandworm GRU cyberattack on power grid; Kosmos-2553 close approach; CBR key rate and National Wealth Fund; " +
        "Northern Sea Route icebreaker; Africa Corps gold mining in Mali; Novaya Zemlya shallow quake; undersea cable sabotage",
      lat: 54.7,
      lng: 20.5,
      lang: "en",
      heat: null,
      firesLoaded: false,
      gpsJam: { date: "2026-12-19", cells: [cell(54.7, 20.5, 0.25)] },
      aircraft: [aircraft(), aircraft({ id: "a2" }), aircraft({ id: "a3" })],
      quakes: [quake()],
      ais: [vessel({ lat: 54.7, lng: 20.5 })],
    });
    expect(block).toBeTruthy();
    const ids = new Set(block!.axes.map((a) => a.id));
    for (const id of ["gps", "quake", "recon", "cyber", "africa", "economy", "arctic", "asat", "hybrid"]) {
      expect(ids.has(id as never), id).toBe(true);
    }
    const gps = block!.axes.find((a) => a.id === "gps")!;
    expect(gps.state).toBe("hit");
    const quakeAxis = block!.axes.find((a) => a.id === "quake")!;
    expect(quakeAxis.state).toBe("hit");
    expect(quakeAxis.detail.en).toContain("unconfirmed");
  });
});
