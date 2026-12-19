import { describe, expect, it } from "vitest";
import { gridDisk, latLngToCell } from "h3-js";
import type { FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { FreightIndex } from "@/lib/freightIndicesFetch";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { AirspaceAlert } from "@/lib/notam";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { WarRiskQuote } from "@/lib/warRiskQuotes";
import type { StackItem } from "@/lib/incidentStack/build";
import type { DossierSignalSet, IodaSignal } from "@/lib/dossierSignals";
import {
  aisAxis,
  buildCrossVerify,
  buildMaritimeCheck,
  buildStatementCheck,
  buildStrikeCheck,
  calmingPhrase,
  crackdownPhrase,
  emergencySquawkAxis,
  escalatingPhrase,
  explosionPhrase,
  gpsJamAxis,
  iodaAxis,
  inFaaScope,
  maritimePhrase,
  marketAxis,
  milAircraftAxis,
  notamAxis,
  quickCrossAxisStates,
  quickCrossBadges,
  strikePhrase,
  ukmtoAxis,
  usgsAxis,
  warRiskRegionFor,
  type UsgsQuakeRow,
} from "./dossierCrossVerify";

const T0 = Date.parse("2026-12-06T12:00:00Z");
const HOUR = 3_600_000;

function item(patch: Partial<StackItem> = {}): StackItem {
  return {
    id: "liveua:test-1",
    source: "liveua",
    at: T0,
    title: "Airstrike hits ammunition depot near Homs",
    place: "syria",
    lat: 34.73,
    lng: 36.72,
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

function heatSignal(patch: Partial<NonNullable<DossierSignalSet["heat"]>> = {}): NonNullable<DossierSignalSet["heat"]> {
  return {
    count: 3,
    maxFrp: 12.4,
    nearestKm: 3.2,
    nearestAt: T0 - HOUR,
    items: [{ lat: 34.74, lng: 36.73, km: 3.2, frp: 12.4, confidence: "h", at: T0 - HOUR, satellite: "VIIRS" }],
    radiusKm: 30,
    windowHours: 24,
    ...patch,
  };
}

function fire(patch: Partial<FirmsFire> = {}): FirmsFire {
  return {
    id: "firms-1",
    lat: 34.74,
    lng: 36.73,
    frp: 12.4,
    brightness: null,
    confidence: "h",
    acqDate: "2026-12-06",
    acqTime: "1100",
    satellite: "VIIRS",
    daynight: "D",
    ...patch,
  };
}

function jamming(cell: string, ratio = 0.24, total = 41): GpsJamCell {
  return { hex: cell, ratio, level: ratio > 0.1 ? "high" : "medium", total };
}

function ukmtoRow(patch: Partial<UkmtoIncidentPoint> = {}): UkmtoIncidentPoint {
  return {
    id: "ukmto-1",
    incidentNumber: 12,
    incidentTypeName: "Attack",
    pinColour: null,
    lat: 34.9,
    lng: 36.9,
    region: "Indian Ocean",
    place: "Hormuz",
    vesselName: "M/T Test",
    vesselType: "Tanker",
    detail: "Vessel reported a missile near the stern.",
    utcDateOfIncident: "2026-12-06T09:00:00Z",
    ...patch,
  };
}

function tfr(lat: number, lng: number, patch: Partial<AirspaceAlert> = {}): AirspaceAlert {
  const d = 0.05;
  return {
    id: "faa-tfr-6-1403",
    kind: "tfr",
    category: "SECURITY",
    categoryLabel: "안보 구역",
    title: "TFR over test area",
    summary: null,
    area: { name: "Test", state: "VA", center: "ZDC", lat, lng, radiusNm: null },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lng - d, lat - d],
          [lng + d, lat - d],
          [lng + d, lat + d],
          [lng - d, lat + d],
          [lng - d, lat - d],
        ],
      ],
    },
    effectiveAt: "2026-12-06T00:00:00Z",
    expiresAt: "2026-12-07T00:00:00Z",
    timePrecision: "minute",
    status: "active",
    notamId: "6/1403",
    facility: "ZDC",
    source: "faa-tfr",
    sourceUrl: "https://tfr.faa.gov/tfr3/",
    updatedAt: null,
    ...patch,
  };
}

function outage(patch: Partial<IodaSignal> = {}): IodaSignal {
  return {
    id: "ioda-SY-1",
    countryCode: "SY",
    countryLabel: "시리아",
    severity: "critical",
    startTime: "2026-12-06T10:00:00Z",
    lastSeenTime: "2026-12-06T11:30:00Z",
    sources: ["bgp", "ping-slash24"],
    condition: "< 0.25",
    url: "https://ioda.inetintel.cc.gatech.edu/country/SY",
    ...patch,
  };
}

function quake(patch: Partial<UsgsQuakeRow> = {}): UsgsQuakeRow {
  return {
    id: "us7000test",
    mag: 3.1,
    depthKm: 8.2,
    at: T0 - 2 * HOUR,
    lat: 34.75,
    lng: 36.74,
    place: "12 km NE of Homs, Syria",
    url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test",
    type: "explosion",
    title: "M 3.1 - 12 km NE of Homs, Syria",
    ...patch,
  };
}

function riskQuote(patch: Partial<WarRiskQuote> = {}): WarRiskQuote {
  return {
    id: "wr-1",
    region: "hormuz",
    ratePct: 0.7,
    rateHighPct: null,
    ratePrevPct: 0.5,
    usdPerVoyage: null,
    direction: "up",
    confidence: "strong",
    headline: "War-risk premiums rise in Hormuz",
    url: "https://example.com/war-risk",
    outlet: "Reuters",
    publishedAt: "2026-12-05T06:00:00Z",
    ...patch,
  };
}

function stock(symbol: string, changePercent: number, patch: Partial<StockTickerItem> = {}): StockTickerItem {
  return {
    symbol,
    label: symbol === "CL=F" ? "WTI 원유" : symbol,
    price: 78.1,
    changePercent,
    asOf: "2026-12-06",
    sparkline: [],
    ...patch,
  };
}

function freight(symbol: string, changePercent: number): FreightIndex {
  return {
    symbol,
    name: symbol,
    value: 12.4,
    change: 0.4,
    changePercent,
    unit: "USD",
    updatedAt: "2026-12-06",
  };
}

function milPlane(patch: Partial<MilitaryAircraft> = {}): MilitaryAircraft {
  return {
    id: "p1", hex: "abc123", callsign: "KAL123", registration: null,
    lat: 34.9, lng: 36.9, altitude: 31000, altitudeGeom: null, groundSpeed: 420,
    indicatedAirspeed: null, trueAirspeed: null, mach: null, track: null, trackRate: null,
    roll: null, magHeading: null, trueHeading: null, baroRate: null, geomRate: null,
    squawk: "7700", emergency: "general", type: "B77W", category: null, dbFlags: null,
    windDirection: null, windSpeed: null, navAltitudeMcp: null, navHeading: null,
    navModes: null, seen: null, seenPos: null, rssi: null, acasAdvisory: null,
    timestamp: null, role: "transport",
    ...patch,
  };
}

/* ── 문장 읽기 ───────────────────────────────────────────────── */

describe("문장에서 읽는 신호", () => {
  it("완화 발언을 잡는다", () => {
    expect(calmingPhrase("양측이 휴전에 합의했다")).toBe("휴전");
    expect(calmingPhrase("Iran says it will lift the blockade and reopen the strait")).toBeTruthy();
    expect(calmingPhrase("러시아가 병력을 철수한다고 밝혔다")).toBe("철수");
  });

  it("휴전 결렬은 완화가 아니라 고조다", () => {
    expect(calmingPhrase("휴전이 결렬됐다")).toBeNull();
    expect(escalatingPhrase("휴전이 결렬됐다")).toBeTruthy();
  });

  it("타격·폭발·계엄·해상 낱말을 가른다", () => {
    expect(strikePhrase("Airstrike hits power plant")).toBeTruthy();
    expect(explosionPhrase("Airstrike hits ammunition depot")).toBe("ammunition");
    expect(crackdownPhrase("Curfew imposed after protest crackdown")).toBeTruthy();
    expect(maritimePhrase("Hormuz blockade threatens tanker traffic")).toBeTruthy();
  });
});

/* ── 센서 축 ─────────────────────────────────────────────────── */

describe("gpsJamAxis", () => {
  const cell = latLngToCell(34.73, 36.72, 4);

  it("사건 격자의 교란 셀을 확인한다", () => {
    const axis = gpsJamAxis(item(), { date: "2026-12-06", cells: [jamming(cell)] }, "ko");
    expect(axis.state).toBe("hit");
    expect(axis.raw).toContain(cell);
    expect(axis.href).toBeNull();
  });

  it("이웃 한 칸도 같은 구역으로 본다", () => {
    const neighbor = gridDisk(cell, 1).find((hex) => hex !== cell)!;
    const axis = gpsJamAxis(item(), { date: "2026-12-06", cells: [jamming(neighbor)] }, "en");
    expect(axis.state).toBe("hit");
  });

  it("자료 날짜가 사건과 벌어지면 미확인", () => {
    const axis = gpsJamAxis(item(), { date: "2026-12-01", cells: [jamming(cell)] }, "ko");
    expect(axis.state).toBe("unknown");
    expect(axis.detail.ko).toContain("2026-12-01");
  });

  it("자료가 없으면 미확인, 셀이 없으면 없음", () => {
    expect(gpsJamAxis(item(), null, "ko").state).toBe("unknown");
    expect(gpsJamAxis(item(), { date: "2026-12-06", cells: [] }, "ko").state).toBe("clear");
  });
});

describe("notamAxis", () => {
  it("미국 공역 밖이면 대조하지 않고 미확인", () => {
    expect(inFaaScope(34.73, 36.72)).toBe(false);
    const axis = notamAxis(item(), [tfr(34.73, 36.72)], "ko");
    expect(axis.state).toBe("unknown");
    expect(axis.detail.ko).toContain("미국 공역");
    expect(axis.outOfScope).toBe(true);
  });

  it("미국 공역 밖에 자료가 없어도 범위 밖으로 표시한다", () => {
    const axis = notamAxis(item(), null, "ko");
    expect(axis.state).toBe("unknown");
    expect(axis.outOfScope).toBe(true);
    expect(axis.detail.ko).not.toContain("받지 못했습니다");
  });

  it("미국 안에서 가까운 발효 경보를 확인한다", () => {
    const axis = notamAxis(item({ lat: 38.95, lng: -77.45 }), [tfr(38.95, -77.45)], "en");
    expect(axis.state).toBe("hit");
    expect(axis.raw).toContain("6/1403");
    expect(axis.outOfScope).toBeUndefined();
  });

  it("가까운 경보가 없으면 없음, 자료가 없으면 미확인", () => {
    expect(notamAxis(item({ lat: 38.95, lng: -77.45 }), [], "ko").state).toBe("clear");
    expect(notamAxis(item({ lat: 38.95, lng: -77.45 }), null, "ko").state).toBe("unknown");
  });
});

describe("emergencySquawkAxis", () => {
  it("7700 비상신호를 반경 안에서 잡는다", () => {
    const axis = emergencySquawkAxis(item(), [milPlane()], "ko");
    expect(axis.state).toBe("hit");
    expect(axis.detail.ko).toContain("7700");
    expect(axis.detail.ko).toContain("KAL123");
    expect(axis.detail.ko).toContain("B77W");
    expect(axis.detail.ko).toContain("km");
    expect(axis.raw).toContain("abc123");
    expect(axis.raw).toContain("squawk 7700");
  });

  it("7600 통신두절·7500 납치도 같은 축으로 잡는다", () => {
    const radio = emergencySquawkAxis(item(), [milPlane({ squawk: "7600", emergency: "radio", callsign: "REACH01", type: "C17" })], "en");
    expect(radio.state).toBe("hit");
    expect(radio.detail.en).toContain("7600");
    expect(radio.detail.en).toContain("REACH01");
    const hijack = emergencySquawkAxis(item(), [milPlane({ squawk: "7500", emergency: "hijack" })], "ko");
    expect(hijack.state).toBe("hit");
    expect(hijack.detail.ko).toContain("7500");
  });

  it("반경 안에 비상신호가 없으면 없음", () => {
    const far = milPlane({ lat: 10, lng: 10 });
    const axis = emergencySquawkAxis(item(), [far], "ko");
    expect(axis.state).toBe("clear");
    expect(axis.detail.ko).toContain("항공기 비상신호(7700·7600·7500) 없음");
    expect(emergencySquawkAxis(item(), [], "ko").state).toBe("clear");
    expect(emergencySquawkAxis(item(), [milPlane({ squawk: "1200", emergency: null })], "ko").state).toBe("clear");
  });

  it("자료가 없거나 좌표가 없으면 미확인", () => {
    expect(emergencySquawkAxis(item(), null, "ko").state).toBe("unknown");
    expect(emergencySquawkAxis(item({ lat: NaN, lng: NaN }), [milPlane()], "ko").state).toBe("unknown");
  });
});

describe("공역 통제 축 범위", () => {
  it("미국 밖 사건에는 공역 통제 줄을 넣지 않는다", () => {
    const check = buildStatementCheck({
      item: item({ title: "휴전 합의", lat: 34.73, lng: 36.72 }),
      signals: signalSet(),
      notam: [tfr(34.73, 36.72)],
      lang: "ko",
    });
    expect(check?.block.axes.some((axis) => axis.id === "notam")).toBe(false);
    expect(check?.block.axes.every((axis) => !axis.outOfScope)).toBe(true);

    const nullNotam = buildStatementCheck({
      item: item({ title: "휴전 합의", lat: 34.73, lng: 36.72 }),
      signals: signalSet(),
      notam: null,
      lang: "ko",
    });
    expect(nullNotam?.block.axes.some((axis) => axis.id === "notam")).toBe(false);
  });

  it("미국 안 사건에는 공역 통제 줄이 보인다", () => {
    const check = buildStatementCheck({
      item: item({ title: "휴전 합의", lat: 38.95, lng: -77.45 }),
      signals: signalSet(),
      notam: [tfr(38.95, -77.45)],
      lang: "ko",
    });
    const notam = check?.block.axes.find((axis) => axis.id === "notam");
    expect(notam?.state).toBe("hit");
    expect(notam?.outOfScope).toBeUndefined();

    const clear = buildStatementCheck({
      item: item({ title: "휴전 합의", lat: 38.95, lng: -77.45 }),
      signals: signalSet(),
      notam: [],
      lang: "ko",
    });
    expect(clear?.block.axes.find((axis) => axis.id === "notam")?.state).toBe("clear");
  });
});

describe("해상·통신·지진 축", () => {
  it("UKMTO는 반경과 시간창을 함께 본다", () => {
    const hit = ukmtoAxis(item({ lat: 34.9, lng: 36.9 }), [ukmtoRow()], "ko");
    expect(hit.state).toBe("hit");
    expect(hit.raw).toContain("Attack");
    const old = ukmtoAxis(item({ at: T0 + 20 * 24 * HOUR, lat: 34.9, lng: 36.9 }), [ukmtoRow()], "ko");
    expect(old.state).toBe("clear");
    expect(ukmtoAxis(item(), null, "ko").state).toBe("unknown");
  });

  it("AIS는 위장·제재 표시 선박만 확인으로 센다", () => {
    const base = { mmsi: "123456789", shipName: "DARK ONE", speedOverGround: 0, courseOverGround: 0, trueHeading: 0, timestamp: null, shipType: 80, shipTypeLabel: null, category: "commercial" as const, lat: 34.9, lng: 36.9 };
    expect(aisAxis(item({ lat: 34.9, lng: 36.9 }), [{ ...base, id: "a", disguised: true }], "ko").state).toBe("hit");
    expect(aisAxis(item({ lat: 34.9, lng: 36.9 }), [{ ...base, id: "b" }], "ko").state).toBe("clear");
    expect(aisAxis(item(), null, "ko").state).toBe("unknown");
  });

  it("IODA는 나라를 모르면 미확인으로 둔다", () => {
    const signals = signalSet({ outages: [outage()] });
    const hit = iodaAxis(item(), signals, true, "ko");
    expect(hit.state).toBe("hit");
    expect(hit.href).toBe("https://ioda.inetintel.cc.gatech.edu/country/SY");
    expect(iodaAxis(item(), signals, false, "ko").state).toBe("unknown");
    expect(iodaAxis(item(), signalSet({ loaded: { fires: true, navarea: true, outages: false } }), true, "ko").state).toBe("unknown");
    expect(iodaAxis(item(), signalSet(), true, "ko").state).toBe("clear");
  });

  it("USGS는 천층·규모 하한만 확인으로 센다", () => {
    const hit = usgsAxis(item(), [quake()], "ko");
    expect(hit.state).toBe("hit");
    expect(hit.href).toContain("earthquake.usgs.gov");
    expect(hit.raw).toContain("깊이 8.2km");
    expect(usgsAxis(item(), [quake({ depthKm: 22 })], "ko").state).toBe("clear");
    expect(usgsAxis(item(), [quake({ mag: 1.2 })], "ko").state).toBe("clear");
    expect(usgsAxis(item(), null, "ko").state).toBe("unknown");
  });

  it("군용기 스냅샷은 반경 안에서만 센다", () => {
    const plane: MilitaryAircraft = {
      id: "p1", hex: "abc123", callsign: "REACH01", registration: null,
      lat: 34.9, lng: 36.9, altitude: 31000, altitudeGeom: null, groundSpeed: 420,
      indicatedAirspeed: null, trueAirspeed: null, mach: null, track: null, trackRate: null,
      roll: null, magHeading: null, trueHeading: null, baroRate: null, geomRate: null,
      squawk: null, emergency: null, type: null, category: null, dbFlags: null,
      windDirection: null, windSpeed: null, navAltitudeMcp: null, navHeading: null,
      navModes: null, seen: null, seenPos: null, rssi: null, acasAdvisory: null,
      timestamp: null, role: "transport",
    };
    expect(milAircraftAxis(item(), [plane], "ko").state).toBe("hit");
    expect(milAircraftAxis(item(), [], "ko").state).toBe("unknown");
    expect(milAircraftAxis(item(), [{ ...plane, lat: 10, lng: 10 }], "ko").state).toBe("clear");
    expect(milAircraftAxis(item(), null, "ko").state).toBe("unknown");
  });
});

describe("marketAxis", () => {
  it("유가·해운지수·전쟁위험이 함께 뛰면 확인", () => {
    const axis = marketAxis(
      item({ sea: "hormuz", place: "hormuz" }),
      { stocks: [stock("CL=F", 2.4)], freight: [freight("BDRY", 3.1)], warRisk: [riskQuote()] },
      "ko",
    );
    expect(axis.state).toBe("hit");
    expect(axis.href).toBe("https://example.com/war-risk");
    expect(axis.detail.ko).toContain("WTI");
  });

  it("움직임이 작으면 없음", () => {
    const axis = marketAxis(item({ sea: "hormuz" }), { stocks: [stock("CL=F", 0.2)], freight: [], warRisk: [] }, "ko");
    expect(axis.state).toBe("clear");
  });

  it("자료가 없으면 미확인", () => {
    expect(marketAxis(item({ sea: "hormuz" }), null, "ko").state).toBe("unknown");
    expect(marketAxis(item({ sea: "hormuz" }), { stocks: null, freight: null, warRisk: null }, "ko").state).toBe("unknown");
  });

  it("해역을 이어 붙인다", () => {
    expect(warRiskRegionFor(item({ sea: "gulf_of_aden" }))).toBe("red-sea");
    expect(warRiskRegionFor(item({ sea: "black_sea" }))).toBe("black-sea");
    expect(warRiskRegionFor(item({ sea: null, place: "taiwan-strait" }))).toBe("taiwan-strait");
  });
});

/* ── 블록 ────────────────────────────────────────────────────── */

describe("발언·현장 엇박자", () => {
  it("완화 발언 + 위성 열점이면 엇박자", () => {
    const check = buildStatementCheck({
      item: item({ title: "양측이 휴전에 합의했다", lat: 34.73, lng: 36.72 }),
      signals: signalSet({ heat: heatSignal() }),
      lang: "ko",
    });
    expect(check?.verdict).toBe("mismatch");
    expect(check?.block.headline.ko).toContain("현장은 다릅니다");
    expect(check?.block.axes.some((axis) => axis.id === "firms" && axis.state === "hit")).toBe(true);
  });

  it("확인한 센서가 조용하면 조용으로 남긴다", () => {
    const check = buildStatementCheck({
      item: item({ title: "양측이 휴전에 합의했다" }),
      signals: signalSet(),
      lang: "ko",
    });
    expect(check?.verdict).toBe("quiet");
    expect(check?.block.tone).toBe("muted");
  });

  it("센서를 하나도 못 보면 미확인", () => {
    const check = buildStatementCheck({
      item: item({ title: "휴전 합의" }),
      signals: signalSet({ loaded: { fires: false, navarea: false, outages: false } }),
      lang: "ko",
    });
    expect(check?.verdict).toBe("unknown");
  });

  it("고조 발언 + 현장 신호는 같은 방향", () => {
    const check = buildStatementCheck({
      item: item({ title: "이란이 호르무즈 봉쇄를 선언했다", sea: null }),
      signals: signalSet({ heat: heatSignal() }),
      lang: "ko",
    });
    expect(check?.verdict).toBe("aligned");
  });
});

describe("공습 대 위성 열점", () => {
  it("열점이 있으면 동반 확인", () => {
    const check = buildStrikeCheck({ item: item(), signals: signalSet({ heat: heatSignal() }), lang: "ko" });
    expect(check?.verdict).toBe("heat");
    expect(check?.block.axes[0]?.id).toBe("firms");
  });

  it("확인했는데 없으면 정직하게 없음", () => {
    const check = buildStrikeCheck({ item: item(), signals: signalSet(), lang: "ko" });
    expect(check?.verdict).toBe("none");
    expect(check?.block.headline.ko).toContain("없음");
  });

  it("자료를 못 받으면 미확인", () => {
    const check = buildStrikeCheck({
      item: item(),
      signals: signalSet({ loaded: { fires: false, navarea: false, outages: false } }),
      lang: "ko",
    });
    expect(check?.verdict).toBe("unknown");
  });
});

describe("해상 네 축", () => {
  it("세 축이 확인되면 3/4으로 센다", () => {
    const check = buildMaritimeCheck({
      item: item({ sea: "hormuz", place: "hormuz", lat: 26.5, lng: 56.2, title: "Tanker attacked near Hormuz" }),
      signals: signalSet(),
      ukmto: [ukmtoRow({ lat: 26.6, lng: 56.3 })],
      ais: [
        {
          id: "a", mmsi: "123456789", shipName: "DARK ONE", speedOverGround: 0, courseOverGround: 0,
          trueHeading: 0, timestamp: null, shipType: 80, shipTypeLabel: null, category: "commercial",
          lat: 26.55, lng: 56.25, disguised: true,
        },
      ],
      gpsJam: { date: "2026-12-06", cells: [jamming(latLngToCell(26.5, 56.2, 4))] },
      market: { stocks: [stock("CL=F", 0.1)], freight: [], warRisk: [] },
      lang: "ko",
    });
    expect(check?.confirmed).toBe(3);
    expect(check?.block.headline.ko).toContain("3/4축");
  });

  it("시장만 뛰고 현장이 잠잠하면 시장 과민", () => {
    const check = buildMaritimeCheck({
      item: item({ sea: "hormuz", place: "hormuz", title: "Hormuz blockade fears" }),
      signals: signalSet(),
      ukmto: [],
      ais: [],
      gpsJam: { date: "2026-12-06", cells: [] },
      market: { stocks: [stock("CL=F", 3.2)], freight: [freight("BDRY", 4.1)], warRisk: [] },
      lang: "ko",
    });
    expect(check?.marketNervous).toBe(true);
    expect(check?.block.headline.ko).toContain("시장 과민");
    expect(check?.block.tone).toBe("alert");
  });

  it("비상신호 자료가 붙으면 분모가 5축으로 늘어난다", () => {
    const check = buildMaritimeCheck({
      item: item({ sea: "hormuz", place: "hormuz", lat: 26.5, lng: 56.2, title: "Tanker attacked near Hormuz" }),
      signals: signalSet(),
      ukmto: [],
      ais: [],
      gpsJam: { date: "2026-12-06", cells: [] },
      market: { stocks: [stock("CL=F", 0.1)], freight: [], warRisk: [] },
      emergencyAircraft: [milPlane({ lat: 26.55, lng: 56.25, squawk: "7700" })],
      lang: "ko",
    });
    expect(check?.axisCount).toBe(5);
    expect(check?.confirmed).toBe(1);
    expect(check?.block.headline.ko).toContain("1/5축");
  });
});

describe("묶음과 딱지", () => {
  it("딱지는 두 개를 넘지 않는다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Airstrike hits ammunition depot; 양측이 휴전에 합의했다" }),
      signals: signalSet({ heat: heatSignal(), outages: [outage()] }),
      quakes: [quake()],
      countriesKnown: true,
      lang: "ko",
    });
    expect(result.badges.length).toBeLessThanOrEqual(2);
    expect(result.badges[0]?.id).toBe("statement-mismatch");
    expect(result.blocks.some((block) => block.id === "statement")).toBe(true);
    expect(result.blocks.some((block) => block.id === "strike")).toBe(true);
  });

  it("목록 점등 상태는 받지 못한 자료를 미확인으로 남긴다", () => {
    const strikeItem = item({ title: "Airstrike hits depot" });
    // 빈 배열은 아직 받지 못한 상태다 — "열점 없음"으로 세지 않는다.
    expect(quickCrossAxisStates({ item: strikeItem, fires: [], outages: [], lang: "ko" })).toEqual({});
    // 좌표가 없으면 열점을 대조할 수 없다.
    expect(
      quickCrossAxisStates({ item: item({ title: "Airstrike hits depot", lat: NaN, lng: NaN }), fires: [fire()], lang: "ko" }),
    ).toEqual({});
    // 자료가 있고 반경 안에 열점이 없으면 그때는 "없음"이다.
    const farFire = fire({ lat: 10, lng: 10 });
    expect(quickCrossAxisStates({ item: strikeItem, fires: [farFire], lang: "ko" }).heat).toBe("clear");
    // 나라를 못 찾으면 IODA 빈 배열은 "없음"이 아니라 미확인이다.
    expect(quickCrossAxisStates({ item: strikeItem, outages: [], lang: "ko" }).network).toBeUndefined();
  });

  it("목록 딱지는 위성 열점과 통신 차단만 단다", () => {
    const strikeItem = item({ title: "Airstrike hits depot" });
    const badges = quickCrossBadges({ item: strikeItem, fires: [fire()], outages: [], lang: "ko" });
    expect(badges.map((badge) => badge.id)).toContain("satellite-heat");

    const calmItem = item({ title: "휴전에 합의했다", lat: 34.74, lng: 36.73 });
    const calmBadges = quickCrossBadges({ item: calmItem, fires: [fire()], outages: [], lang: "ko" });
    expect(calmBadges.map((badge) => badge.id)).toContain("statement-mismatch");

    expect(quickCrossBadges({ item: item({ title: "Minor road closure" }), fires: [fire()], lang: "ko" })).toEqual([]);
  });

  it("비상신호 항공기가 사건 근처에 있으면 교차검증에 축이 붙는다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Airstrike hits ammunition depot near Homs" }),
      signals: signalSet(),
      emergencyAircraft: [milPlane()],
      lang: "ko",
    });
    const axes = result.blocks.flatMap((block) => block.axes);
    const squawk = axes.find((axis) => axis.id === "squawk");
    expect(squawk?.state).toBe("hit");
    expect(axes.some((axis) => axis.id === "notam")).toBe(false);
  });
});
