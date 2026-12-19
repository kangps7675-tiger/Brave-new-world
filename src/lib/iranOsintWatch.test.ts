import { describe, expect, it } from "vitest";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { StackItem } from "@/lib/incidentStack/build";
import type { DossierSignalSet, IodaSignal } from "@/lib/dossierSignals";
import { buildCrossVerify } from "./dossierCrossVerify";
import {
  buildIranWatch,
  iranBriefingLine,
  iranInternetDrop,
  iranNuclearShallowQuake,
  iranOilAisWatch,
  iranOsintPlaceCount,
  iranReconAircraftWatch,
  iranShadowFleetWatch,
  iranUkmtoWatch,
  isIranCyberText,
  isIranInternalText,
} from "./iranOsintWatch";

const T0 = Date.parse("2026-12-20T00:00:00Z");

function vessel(patch: Partial<AisVessel> = {}): AisVessel {
  return {
    id: "v-1",
    mmsi: "422123456",
    shipName: "IRAN STAR",
    lat: 29.25,
    lng: 50.32,
    speedOverGround: 10,
    courseOverGround: 180,
    trueHeading: 180,
    timestamp: null,
    shipType: 80,
    shipTypeLabel: "Tanker",
    category: "commercial",
    ...patch,
  };
}

function milPlane(patch: Partial<MilitaryAircraft> = {}): MilitaryAircraft {
  return {
    id: "m-1",
    hex: "ae1234",
    callsign: "KC135",
    registration: null,
    lat: 25.15,
    lng: 51.35,
    altitude: 25000,
    altitudeGeom: 25000,
    groundSpeed: 400,
    indicatedAirspeed: null,
    trueAirspeed: null,
    mach: null,
    track: null,
    trackRate: null,
    roll: null,
    magHeading: null,
    trueHeading: null,
    baroRate: null,
    geomRate: null,
    squawk: null,
    emergency: null,
    type: "KC135",
    category: null,
    dbFlags: null,
    windDirection: null,
    windSpeed: null,
    navAltitudeMcp: null,
    navHeading: null,
    navModes: null,
    seen: null,
    seenPos: null,
    rssi: null,
    acasAdvisory: null,
    timestamp: null,
    ...patch,
  };
}

function ukmto(patch: Partial<UkmtoIncidentPoint> = {}): UkmtoIncidentPoint {
  return {
    id: "ukmto-1",
    incidentNumber: 321,
    incidentTypeName: "Attack",
    pinColour: null,
    lat: 26.55,
    lng: 56.25,
    region: "Strait of Hormuz",
    place: null,
    vesselName: "TANKER A",
    vesselType: "Tanker",
    detail: "Vessel attacked",
    utcDateOfIncident: "2026-12-19T18:00:00Z",
    ...patch,
  };
}

function outage(patch: Partial<IodaSignal> = {}): IodaSignal {
  return {
    id: "ioda-IR-1",
    countryCode: "IR",
    countryLabel: "Iran",
    severity: "critical",
    startTime: "2026-12-19T20:00:00Z",
    lastSeenTime: "2026-12-19T23:00:00Z",
    sources: ["bgp", "ping-slash24"],
    condition: "< 0.25",
    url: "https://ioda.inetintel.cc.gatech.edu/",
    ...patch,
  };
}

function item(patch: Partial<StackItem> = {}): StackItem {
  return {
    id: "liveua:iran-test",
    source: "liveua",
    at: T0,
    title: "Airstrike hits Natanz enrichment site",
    place: "iran",
    lat: 33.73,
    lng: 51.73,
    sea: null,
    ...patch,
  };
}

function signalSet(patch: Partial<DossierSignalSet> = {}): DossierSignalSet {
  return {
    heat: null,
    navarea: [],
    outages: [],
    matched: false,
    loaded: { fires: true, navarea: true, outages: true },
    ...patch,
  };
}

describe("iranOsintWatch — 거점 맥락", () => {
  it("거점 수가 20곳 이상이다", () => {
    expect(iranOsintPlaceCount()).toBeGreaterThanOrEqual(20);
  });

  it("나탄즈 타격 제목에서 이란 맥락 블록을 만든다", () => {
    const block = buildIranWatch({ text: "Airstrike hits Natanz enrichment site", lat: 33.73, lng: 51.73, lang: "ko" });
    expect(block).not.toBeNull();
    expect(block!.contexts[0]?.place.id).toBe("ir-natanz");
    expect(block!.headline.ko).toContain("나탄즈");
    expect(block!.detail.ko).toContain("직접 인과는 미확인");
    expect(iranBriefingLine({ text: "Strike near Fordow", lang: "en" })).toContain("Fordow");
  });

  it("이란과 무관한 사건에는 아무것도 만들지 않는다", () => {
    expect(buildIranWatch({ text: "Minor road closure in Oslo", lat: 59.9, lng: 10.7, lang: "ko" })).toBeNull();
    expect(iranBriefingLine({ text: "Weather warning in Tokyo", lang: "ko" })).toBeNull();
  });
});

describe("iranOsintWatch — 물리·통신·해상 센서", () => {
  it("나탄즈 반경의 얕은 지진(깊이 5km 이하)을 잡는다", () => {
    const hit = iranNuclearShallowQuake(
      [{ id: "q1", mag: 3.1, depthKm: 3, at: T0, lat: 33.73, lng: 51.75, place: "near Natanz" }],
      { text: "Natanz", lat: 33.73, lng: 51.73 },
    );
    expect(hit?.place.id).toBe("ir-natanz");
    expect(hit?.line.ko).toContain("M3.1");
    // 깊이가 깊으면 지하폭발 맥락으로 보지 않는다
    expect(
      iranNuclearShallowQuake([{ id: "q2", mag: 3.1, depthKm: 12, at: T0, lat: 33.73, lng: 51.75 }], { text: "Natanz" }),
    ).toBeNull();
  });

  it("하르그 주변 AIS 유조선·다크·저속 선박을 센다", () => {
    const ais = [
      vessel(),
      vessel({ id: "v-2", mmsi: "422999999", shipName: "", speedOverGround: 0.5, disguised: true }),
      vessel({ id: "v-3", lat: 10.0, lng: 10.0 }),
    ];
    const hits = iranOilAisWatch(ais, { text: "Kharg Island loading", lat: 29.25, lng: 50.32 });
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0]!.placeId).toBe("ir-kharg");
    expect(hits[0]!.total).toBe(2);
    expect(hits[0]!.tankers).toBe(2);
    expect(hits[0]!.dark).toBe(1);
    expect(hits[0]!.slow).toBe(1);
  });

  it("UKMTO 경보를 호르무즈 반경·시간창 안에서 잡는다", () => {
    const hit = iranUkmtoWatch([ukmto()], { at: T0, text: "Hormuz tanker attack" });
    expect(hit?.count).toBe(1);
    expect(hit?.anchor.id).toBe("ir-hormuz");
    expect(hit?.line.ko).toContain("UKMTO");
    // 7일 밖이면 잡지 않는다
    expect(iranUkmtoWatch([ukmto()], { at: T0 + 20 * 86_400_000 })).toBeNull();
  });

  it("이란 전역 인터넷·BGP 장애 신호를 잡는다", () => {
    const hit = iranInternetDrop([outage()]);
    expect(hit?.count).toBe(1);
    expect(hit?.line.ko).toContain("BGP");
    expect(iranInternetDrop([outage({ countryCode: "DE" })])).toBeNull();
  });

  it("걸프 거점 주변 정찰기·공중급유기 집결을 잡는다", () => {
    const aircraft = [milPlane(), milPlane({ id: "m-2", callsign: "RC135", type: "RC135", lat: 25.2, lng: 51.4 })];
    const hits = iranReconAircraftWatch(aircraft, { text: "Persian Gulf" });
    expect(hits.some((h) => h.place.id === "ir-qa-aludeid")).toBe(true);
    const aludeid = hits.find((h) => h.place.id === "ir-qa-aludeid")!;
    expect(aludeid.tankers).toBe(1);
    expect(aludeid.recon).toBe(1);
  });

  it("그림자 유조선단 STS 경로와 말레이시아 동부·산둥 반경 AIS를 본다", () => {
    const ais = [
      vessel({ id: "s1", lat: 5.0, lng: 103.6, shipName: "", disguisedKind: "dark-fleet", speedOverGround: 0.2 }),
      vessel({ id: "s2", lat: 37.43, lng: 118.68 }),
    ];
    const hits = iranShadowFleetWatch(ais, { text: "Iran crude STS Malaysia to Shandong teapot refineries" });
    expect(hits.some((h) => h.placeId === "ir-my-sts-east")).toBe(true);
    expect(hits.some((h) => h.placeId === "ir-cn-dongying")).toBe(true);
  });

  it("문구 신호(사이버·내부 균열·공작·밀수·제재·NOTAM)를 잡는다", () => {
    expect(isIranCyberText("CISA advisory: IRGC CyberAv3ngers hacked water system PLC")).toBe(true);
    expect(isIranInternalText("Iran rial collapses to record low as protests spread")).toBe(true);
    expect(isIranInternalText("Iran faces power outage and gas shortage in Tehran winter")).toBe(true);
    expect(isIranInternalText("Iran strikes target military depot")).toBe(false);
    const cyber = buildIranWatch({
      text: "CISA and FBI warn Iran IRGC APT34 hacked power grid",
      lang: "ko",
      lat: 35.7,
      lng: 51.4,
    });
    expect(cyber?.axes.some((a) => a.id === "cyber")).toBe(true);
    const covert = buildIranWatch({
      text: "MI5 and police charge Iranian agent over assassination plot in London",
      lang: "en",
    });
    expect(covert?.axes.some((a) => a.id === "covert")).toBe(true);
    const sanctions = buildIranWatch({
      text: "OFAC designates Iran shadow fleet tankers over ship-to-ship oil transfers near Malaysia",
      lang: "en",
    });
    expect(sanctions?.axes.some((a) => a.id === "sanctions")).toBe(true);
    const notam = buildIranWatch({
      text: "Iraq airspace closed by NOTAM, civilian flights diverted as strikes continue",
      lang: "en",
    });
    expect(notam?.axes.some((a) => a.id === "notam")).toBe(true);
  });
});

describe("buildCrossVerify — 이란 블록 연결", () => {
  it("이란 사건이면 교차검증 결과에 iran 블록이 붙는다", () => {
    const result = buildCrossVerify({
      item: item(),
      signals: signalSet({ outages: [outage()] }),
      quakes: [{ id: "q9", mag: 2.8, depthKm: 2, at: T0, lat: 33.72, lng: 51.73, place: "Natanz", url: null, type: null, title: null }],
      ais: [vessel()],
      lang: "ko",
    });
    expect(result.iran?.id).toBe("iran");
    const block = result.blocks.find((b) => b.id === "iran");
    expect(block).toBeTruthy();
    const axisIds = block!.axes.map((a) => a.id);
    expect(axisIds).toContain("usgs");
    expect(axisIds).toContain("ioda");
  });

  it("이란과 무관한 사건에서는 iran 블록이 없다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Minor road closure in Oslo", lat: 59.9, lng: 10.7, place: "norway" }),
      signals: signalSet(),
      lang: "ko",
    });
    expect(result.iran).toBeNull();
    expect(result.blocks.some((b) => b.id === "iran")).toBe(false);
  });
});
