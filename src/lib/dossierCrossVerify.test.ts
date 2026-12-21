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
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import { BGP_THRESHOLDS, type BgpCountrySnapshot, type BgpRoutingPayload } from "@/lib/bgpRouting";
import type { PowerGridMarket, PowerGridPayload } from "@/lib/powerGrid";
import type { SecFilingItem } from "@/lib/secFilings";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { CentralBankItem } from "@/lib/centralBankFeed";
import type { EuGasStoragePayload } from "@/lib/euGasStorage";
import {
  aisAxis,
  buildAlliedNuclearCheck,
  buildCrossVerify,
  buildMaritimeCheck,
  buildStatementCheck,
  buildStrikeCheck,
  calmingPhrase,
  crackdownPhrase,
  emergencySquawkAxis,
  energyAxis,
  escalatingPhrase,
  exerciseAxis,
  explosionPhrase,
  filingsAxis,
  gpsJamAxis,
  gridAxis,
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

/* ── 주변 맥락 4축 ───────────────────────────────────────────── */

function energyAnomaly(patch: Partial<EnergyAnomaly> = {}): EnergyAnomaly {
  return {
    id: "thermal:zaporizhzhia-npp:firms-1",
    kind: "thermal",
    facilityId: "zaporizhzhia-npp",
    facilityName: "Zaporizhzhia NPP",
    facilityNameKo: "자포리자 원전",
    facilityType: "nuclear",
    countryCode: "UA",
    severity: "warning",
    magnitudeOrFrp: 45.2,
    distanceKm: 4.1,
    lat: 47.512,
    lng: 34.585,
    eventLat: 47.55,
    eventLng: 34.6,
    occurredAt: new Date(T0 - HOUR).toISOString(),
    sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@34.600,47.550,8z",
    ...patch,
  };
}

function exercise(patch: Partial<MilitaryExercise> = {}): MilitaryExercise {
  return {
    id: "ex-korea-1",
    title: "한미 해상훈련",
    summary: null,
    performer: "MULTI",
    exerciseKind: "named_exercise",
    locationLabel: "제주 남방 해상",
    domain: "maritime",
    actors: ["rok", "us"],
    coalition: "rok-us",
    theater: "korea",
    lat: 32.6,
    lng: 128.3,
    geojson: {
      type: "Polygon",
      coordinates: [
        [
          [127.0, 31.5],
          [130.0, 31.5],
          [130.0, 34.0],
          [127.0, 34.0],
          [127.0, 31.5],
        ],
      ],
    },
    startsAt: "2026-12-05",
    endsAt: "2026-12-08",
    announcedAt: null,
    confidence: "announced",
    sources: [{ name: "합참", url: "https://example.com/exercise", official: true }],
    rfGapNote: null,
    active: true,
    ingestedAt: "2026-12-06T00:00:00Z",
    ...patch,
  };
}

function powerMarket(patch: Partial<PowerGridMarket> = {}): PowerGridMarket {
  return {
    id: "de",
    nameKo: "독일",
    nameEn: "Germany",
    currency: "EUR",
    price: 185.5,
    unit: "€/MWh",
    observedAt: new Date(T0).toISOString(),
    periodLabel: "Hour 12",
    change24h: 40,
    change24hPct: 27.5,
    high24h: 185.5,
    low24h: 120,
    alerts: ["spike"],
    sourceName: "SMARD",
    sourceUrl: "https://www.smard.de/home/marktdaten",
    attribution: "Bundesnetzagentur | SMARD.de · CC BY 4.0",
    ...patch,
  };
}

function powerGridPayload(patch: Partial<PowerGridPayload> = {}): PowerGridPayload {
  return {
    ok: true,
    fetchedAt: new Date(T0).toISOString(),
    thresholds: { ukSpikeGbp: 150, deSpikeEur: 150, change24hPct: 20 },
    markets: [powerMarket()],
    failures: [],
    ...patch,
  };
}

function bgpCountry(patch: Partial<BgpCountrySnapshot> = {}): BgpCountrySnapshot {
  return {
    code: "UA",
    nameKo: "우크라이나",
    nameEn: "Ukraine",
    lat: 50.45,
    lng: 30.52,
    observedAt: new Date(T0).toISOString(),
    stepHours: 1,
    v4: 12000,
    v6: 900,
    asns: 1800,
    v4Step: { delta: -400, pct: -3.2 },
    asnsStep: null,
    v4Change24h: { delta: -450, pct: -3.6 },
    v6Change24h: null,
    asnsChange24h: null,
    alerts: ["prefix-drop"],
    sourceUrl: "https://stat.ripe.net/data/country-resource-stats/data.json?resource=UA&resolution=1h",
    ...patch,
  };
}

function bgpPayload(patch: Partial<BgpRoutingPayload> = {}): BgpRoutingPayload {
  return {
    ok: true,
    fetchedAt: new Date(T0).toISOString(),
    countries: [bgpCountry()],
    failures: [],
    alertCount: 1,
    thresholds: BGP_THRESHOLDS,
    sourceUrl: "https://stat.ripe.net/",
    attribution: "RIPE NCC (RIPEstat)",
    commercialNote: "RIPEstat 데이터는 비상업 이용만 허용",
    ...patch,
  };
}

function secFiling(patch: Partial<SecFilingItem> = {}): SecFilingItem {
  return {
    id: "0000936468-26-000001",
    ticker: "LMT",
    company: "Lockheed Martin",
    sector: "defense",
    form: "8-K",
    filingDate: "2026-12-05",
    reportDate: "2026-12-04",
    acceptanceDateTime: "2026-12-05T10:00:00.000Z",
    accessionNumber: "0000936468-26-000001",
    items: ["1.01", "9.01"],
    primaryDocument: "lmt-8k.htm",
    documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000093646826000001/lmt-8k.htm",
    filingIndexUrl: "https://www.sec.gov/Archives/edgar/data/936468/000093646826000001/",
    ...patch,
  };
}

function dscaItem(patch: Partial<DscaFmsItem> = {}): DscaFmsItem {
  return {
    id: "2026-12345",
    documentNumber: "2026-12345",
    transmittalNo: "26-103",
    kind: "proposed",
    purchaser: "Government of Australia",
    country: "Australia",
    title: "Australia--Tomahawk Capability Development",
    system: "Tomahawk Capability Development",
    valueUsd: 300_000_000,
    valueText: "$300 million",
    congressNotified: "December 4, 2026",
    summary: "",
    publishedDate: "2026-12-05",
    sourceUrl: "https://www.federalregister.gov/documents/2026/12/05/2026-12345/arms-sales-notification",
    ...patch,
  };
}

function cbItem(patch: Partial<CentralBankItem> = {}): CentralBankItem {
  return {
    id: "fed-1",
    bank: "FED",
    bankName: "Federal Reserve",
    title: "Federal Reserve issues FOMC statement",
    summary: "",
    publishedAt: "2026-12-05T19:00:00Z",
    tier: "high",
    keywords: ["rate-decision", "fomc"],
    sourceUrl: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261205a.htm",
    lat: 38.8921,
    lng: -77.044,
    ...patch,
  };
}

function euGasPayload(patch: Partial<EuGasStoragePayload> = {}): EuGasStoragePayload {
  const snap = {
    ok: true,
    gasDay: "2026-12-05",
    fillPct: 62.4,
    fillChangePctPt: -0.3,
    previousGasDay: "2026-12-04",
    previousFillPct: 62.7,
    gasInStorageTwh: 700,
    workingGasVolumeTwh: 1100,
    injectionGwhD: 100,
    withdrawalGwhD: 900,
    netWithdrawalGwhD: 800,
    status: "C" as const,
    updatedAt: "2026-12-06T06:00:00Z",
  };
  return {
    ok: true,
    available: true,
    fetchedAt: new Date(T0).toISOString(),
    gasDay: "2026-12-05",
    eu: snap,
    countries: [
      { code: "DE", nameKo: "독일", nameEn: "Germany", ...snap },
      { code: "IT", nameKo: "이탈리아", nameEn: "Italy", ...snap },
      { code: "FR", nameKo: "프랑스", nameEn: "France", ...snap },
      { code: "NL", nameKo: "네덜란드", nameEn: "Netherlands", ...snap },
    ],
    notes: [],
    ...patch,
  };
}

describe("energyAxis", () => {
  it("반경 안 열점 이상이면 시설명·거리·FRP와 평시 가능성을 함께 적는다", () => {
    const axis = energyAxis(item({ lat: 47.55, lng: 34.62 }), [energyAnomaly()], "ko");
    expect(axis.state).toBe("hit");
    expect(axis.detail.ko).toContain("자포리자 원전");
    expect(axis.detail.ko).toContain("km");
    expect(axis.detail.ko).toContain("FRP 45.2MW");
    expect(axis.detail.ko).toContain("평시 가동·플레어링 가능성 있음");
    expect(axis.detail.ko).toContain("직접 인과는 미확인");
    expect(axis.href).toContain("firms.modaps.eosdis.nasa.gov");
    expect(axis.raw).toContain("heat");
  });

  it("멀리 있거나 시간창 밖이면 없음, 빈 목록은 없음, 자료가 없으면 미확인", () => {
    expect(energyAxis(item(), [energyAnomaly()], "ko").state).toBe("clear");
    expect(
      energyAxis(item({ at: T0 + 5 * 24 * HOUR, lat: 47.55, lng: 34.62 }), [energyAnomaly()], "ko").state,
    ).toBe("clear");
    expect(energyAxis(item({ lat: 47.55, lng: 34.62 }), [], "ko").state).toBe("clear");
    expect(energyAxis(item({ lat: 47.55, lng: 34.62 }), null, "ko").state).toBe("unknown");
    expect(energyAxis(item({ lat: NaN, lng: NaN }), [energyAnomaly()], "ko").state).toBe("unknown");
  });
});

describe("exerciseAxis", () => {
  it("구역 안이면 해상/육상 구분·훈련명·참여국과 대략 위치를 적는다", () => {
    const axis = exerciseAxis(item({ lat: 33.0, lng: 128.5 }), [exercise()], "ko");
    expect(axis.state).toBe("hit");
    expect(axis.detail.ko).toContain("해상 훈련");
    expect(axis.detail.ko).toContain("한미 해상훈련");
    expect(axis.detail.ko).toContain("한국, 미국");
    expect(axis.detail.ko).toContain("구역 안");
    expect(axis.detail.ko).toContain("지명 기준 대략 위치");
    expect(axis.detail.ko).toContain("직접 인과는 미확인");
    expect(axis.href).toBe("https://example.com/exercise");
  });

  it("다각형이 없어도 대표점 반경 안이면 확인이고 육상 구분도 적는다", () => {
    const land = exercise({
      geojson: null,
      domain: "land",
      actors: ["rok"],
      title: "육군 기갑 훈련",
      lat: 32.6,
      lng: 128.3,
    });
    const axis = exerciseAxis(item({ lat: 32.9, lng: 128.3 }), [land], "en");
    expect(axis.state).toBe("hit");
    expect(axis.detail.en).toContain("Land exercise");
    expect(axis.detail.en).toContain("km away");
    expect(axis.detail.en).toContain("Approximate location by place name");
  });

  it("멀거나 비활성이면 없음, 목록이 비었거나 자료가 없으면 미확인", () => {
    expect(exerciseAxis(item(), [exercise()], "ko").state).toBe("clear");
    expect(exerciseAxis(item({ lat: 33.0, lng: 128.5 }), [exercise({ active: false })], "ko").state).toBe("clear");
    expect(exerciseAxis(item({ lat: 33.0, lng: 128.5 }), [], "ko").state).toBe("unknown");
    expect(exerciseAxis(item({ lat: 33.0, lng: 128.5 }), null, "ko").state).toBe("unknown");
    expect(exerciseAxis(item({ lat: NaN, lng: NaN }), [exercise()], "ko").state).toBe("unknown");
  });
});

describe("gridAxis", () => {
  it("독일 전력 스파이크와 우크라이나 BGP 감소를 확인으로 센다", () => {
    const de = gridAxis(item({ lat: 51.16, lng: 10.45 }), { powerGrid: powerGridPayload(), countryIso2: "DE" }, "ko");
    expect(de.state).toBe("hit");
    expect(de.detail.ko).toContain("독일");
    expect(de.detail.ko).toContain("스파이크");
    expect(de.detail.ko).toContain("€185.50/MWh");
    expect(de.detail.ko).toContain("직접 인과는 미확인");
    expect(de.href).toContain("smard.de");

    const ua = gridAxis(
      item({ lat: 50.45, lng: 30.52 }),
      { bgpRouting: bgpPayload(), countryIso2: "UA" },
      "en",
    );
    expect(ua.state).toBe("hit");
    expect(ua.detail.en).toContain("Ukraine");
    expect(ua.detail.en).toContain("prefix drop");
    expect(ua.detail.en.toLowerCase()).toContain("no causal link confirmed");
    expect(ua.href).toContain("stat.ripe.net");
  });

  it("경보가 없으면 없음, 감시 범위 밖 나라는 범위 밖으로 둔다", () => {
    const quiet = gridAxis(
      item({ lat: 51.16, lng: 10.45 }),
      { powerGrid: powerGridPayload({ markets: [powerMarket({ alerts: [] })] }), countryIso2: "DE" },
      "ko",
    );
    expect(quiet.state).toBe("clear");
    expect(quiet.detail.ko).toContain("없습니다");

    const out = gridAxis(
      item(),
      { powerGrid: powerGridPayload(), bgpRouting: bgpPayload(), countryIso2: "SY" },
      "ko",
    );
    expect(out.state).toBe("unknown");
    expect(out.outOfScope).toBe(true);
  });

  it("자료가 없거나 좌표가 없으면 미확인, 독일 전력 자료만 빠져도 미확인", () => {
    expect(gridAxis(item({ lat: 51.16, lng: 10.45 }), null, "ko").state).toBe("unknown");
    expect(
      gridAxis(
        item({ lat: 51.16, lng: 10.45 }),
        { powerGrid: powerGridPayload({ ok: false }), countryIso2: "DE" },
        "ko",
      ).state,
    ).toBe("unknown");
    expect(
      gridAxis(item({ lat: NaN, lng: NaN }), { powerGrid: powerGridPayload(), countryIso2: "DE" }, "ko").state,
    ).toBe("unknown");
    expect(
      gridAxis(
        item({ lat: 51.16, lng: 10.45 }),
        { powerGrid: null, bgpRouting: bgpPayload(), countryIso2: "DE" },
        "ko",
      ).state,
    ).toBe("unknown");
  });
});

describe("filingsAxis", () => {
  const ctxUS = { countryIso2: "US", countryName: "United States" };

  it("미국 방산 사건의 최근 SEC 8-K를 원문 링크와 함께 확인으로 센다", () => {
    const us = item({ title: "Pentagon signs missile contract", place: "united-states" });
    const axis = filingsAxis(
      us,
      { sec: [secFiling()], dsca: [], centralBank: [], euGas: null },
      ctxUS,
      "ko",
    );
    expect(axis.state).toBe("hit");
    expect(axis.detail.ko).toContain("Lockheed Martin");
    expect(axis.detail.ko).toContain("8-K");
    expect(axis.detail.ko).toContain("직접 인과는 미확인");
    expect(axis.href).toContain("sec.gov");
  });

  it("호주 Tomahawk 사건은 DSCA FMS, Fed 금리 사건은 중앙은행 발표와 이어진다", () => {
    const au = item({ title: "Australia to buy Tomahawk missiles", place: "australia" });
    const dsca = filingsAxis(au, { dsca: [dscaItem()], sec: [] }, { countryIso2: "AU", countryName: "Australia" }, "ko");
    expect(dsca.state).toBe("hit");
    expect(dsca.detail.ko).toContain("Tomahawk");
    expect(dsca.detail.ko).toContain("$300M");
    expect(dsca.href).toContain("federalregister.gov");

    const us = item({ title: "Fed rate decision: central bank holds rates", place: "united-states" });
    const cb = filingsAxis(us, { centralBank: [cbItem()], sec: [], dsca: [] }, ctxUS, "en");
    expect(cb.state).toBe("hit");
    expect(cb.detail.en).toContain("FOMC");
    expect(cb.href).toContain("federalreserve.gov");
  });

  it("독일 에너지 사건은 EU 가스 저장고 충전율과 이어진다", () => {
    const de = item({ title: "Germany gas storage falls as energy demand rises", place: "germany" });
    const axis = filingsAxis(de, { euGas: euGasPayload() }, { countryIso2: "DE", countryName: "Germany" }, "ko");
    expect(axis.state).toBe("hit");
    expect(axis.detail.ko).toContain("독일");
    expect(axis.detail.ko).toContain("62.4%");
    expect(axis.href).toContain("agsi.gie.eu");
  });

  it("억지 매칭은 하지 않는다 — 시리아 사건에 미국 방산 공시를 붙이지 않는다", () => {
    const axis = filingsAxis(
      item(),
      { sec: [secFiling()], dsca: [dscaItem()], centralBank: [], euGas: null },
      { countryIso2: "SY", countryName: "Syria" },
      "ko",
    );
    expect(axis.state).toBe("clear");
    expect(axis.detail.ko).toContain("없습니다");
  });

  it("최근 창 밖 기록만 있으면 없음, 관련 자료를 못 받으면 미확인", () => {
    const us = item({ title: "Pentagon signs missile contract", place: "united-states" });
    const old = filingsAxis(
      us,
      { sec: [secFiling({ filingDate: "2026-01-01" })], dsca: [], centralBank: [] },
      ctxUS,
      "ko",
    );
    expect(old.state).toBe("clear");

    const missing = filingsAxis(us, { sec: [secFiling({ filingDate: "2026-01-01" })] }, ctxUS, "ko");
    expect(missing.state).toBe("unknown");
    expect(missing.detail.ko).toContain("DSCA FMS");

    expect(filingsAxis(us, null, ctxUS, "ko").state).toBe("unknown");
    expect(filingsAxis(us, { sec: [], dsca: [], centralBank: [], euGas: null }, ctxUS, "ko").state).toBe("clear");
  });
});

describe("주변 맥락 블록", () => {
  it("네 축을 context 블록 하나로 묶는다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Airstrike hits ammunition depot near Homs", lat: 47.55, lng: 34.62, at: T0 }),
      signals: signalSet(),
      energyAnomalies: [energyAnomaly()],
      exercises: [exercise({ geojson: null, lat: 47.5, lng: 34.6 })],
      powerGrid: powerGridPayload(),
      bgpRouting: bgpPayload(),
      filings: { sec: [secFiling()], dsca: [], centralBank: [], euGas: null },
      countryIso2: "UA",
      countryName: "Ukraine",
      lang: "ko",
    });
    expect(result.context?.confirmed).toBe(3);
    expect(result.context?.axisCount).toBe(4);
    const block = result.blocks.find((row) => row.id === "context");
    expect(block?.headline.ko).toContain("3/4축");
    expect(block?.axes.map((axis) => axis.id)).toEqual(["energy", "exercise", "grid", "filings"]);
    expect(block?.axes.find((axis) => axis.id === "energy")?.state).toBe("hit");
    expect(block?.axes.find((axis) => axis.id === "filings")?.state).toBe("clear");
  });

  it("아무 자료도 받지 못하면 context 블록을 만들지 않는다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Airstrike hits ammunition depot near Homs" }),
      signals: signalSet(),
      lang: "ko",
    });
    expect(result.context).toBeNull();
    expect(result.blocks.some((row) => row.id === "context")).toBe(false);
  });
});

describe("대북한 특화 교차감시", () => {
  const dprkItem = (patch: Partial<StackItem> = {}) =>
    item({
      title: "North Korea fires ballistic missile from Sunan toward the East Sea",
      place: "sunan",
      lat: 39.2,
      lng: 125.67,
      ...patch,
    });

  it("북한 사건에는 북한 특화 블록을, 다른 나라 사건에는 붙이지 않는다", () => {
    const kp = buildCrossVerify({
      item: dprkItem(),
      signals: signalSet({
        navarea: [{ id: "XI-26-0539", region: "XI", date: "2026-12-06", description: "BALLISTIC MISSILE LAUNCHING", areaHint: "East Sea", km: 40, inside: false }],
      }),
      lang: "ko",
    });
    expect(kp.dprk).toBeTruthy();
    expect(kp.blocks.some((block) => block.id === "dprk")).toBe(true);
    const nav = kp.dprk!.block.axes.find((axis) => axis.id === "navarea");
    expect(nav?.state).toBe("hit");
    expect(kp.dprk!.block.detail.ko).toContain("직접 인과는 미확인");

    const syria = buildCrossVerify({ item: item(), signals: signalSet(), lang: "ko" });
    expect(syria.dprk).toBeNull();
    expect(syria.blocks.some((block) => block.id === "dprk")).toBe(false);
  });

  it("서해 NLL GPS 교란 셀과 한반도 정찰기를 잡아 배지를 단다", () => {
    const cell = latLngToCell(37.7, 125.4, 4);
    const result = buildCrossVerify({
      item: dprkItem({ title: "North Korea jams GPS near Yeonpyeong", lat: 37.67, lng: 125.7 }),
      signals: signalSet(),
      gpsJam: { date: "2026-12-06", cells: [jamming(cell, 0.31, 44)] },
      aircraft: [
        milPlane({ hex: "ae01", callsign: "COBRA11", type: "RC135S", squawk: null, emergency: null, lat: 37.9, lng: 127.0, role: undefined }),
        milPlane({ hex: "ae02", callsign: "KAL123", type: "B77W", squawk: null, emergency: null, lat: 37.9, lng: 127.0, role: undefined }),
      ],
      lang: "ko",
    });
    const axes = result.dprk!.block.axes;
    expect(axes.find((axis) => axis.id === "gpsjam")?.state).toBe("hit");
    expect(axes.find((axis) => axis.id === "adsb")?.state).toBe("hit");
    expect(result.badges.map((badge) => badge.id)).toContain("dprk-signal");
  });
});

describe("동맹국 핵 임계·핵확산 도미노 블록", () => {
  it("CRINK 핵·미사일 도발 사건에 동맹국 핵 도미노 맥락과 검증 원문 링크를 붙인다", () => {
    const kr = item({
      title: "North Korea ICBM test raises doubts over US extended deterrence in South Korea",
      place: "south-korea",
      lat: 37.55,
      lng: 126.99,
    });
    const result = buildCrossVerify({ item: kr, signals: signalSet(), lang: "ko" });
    expect(result.alliedNuclear).not.toBeNull();
    const block = result.blocks.find((row) => row.id === "alliednuclear");
    expect(block).toBeTruthy();
    expect(block?.headline.ko).toContain("직접 인과는 미확인");
    const axis = block?.axes.find((row) => row.id === "alliednuclear");
    expect(axis?.state).toBe("hit");
    expect(axis?.detail.ko).toContain("확장억제 균열에 따른 동맹국 핵 논의 연동 가능성");
    expect(axis?.detail.ko).toContain("직접 인과는 미확인");
    expect(axis?.links?.length).toBeGreaterThanOrEqual(3);
    expect(axis?.links?.every((link) => link.url.startsWith("https://"))).toBe(true);
    expect(axis?.raw).toContain("https://");
    expect(result.badges.some((badge) => badge.id === "allied-nuclear-ripple")).toBe(true);
  });

  it("동맹국 핵과 무관한 사건에는 블록을 만들지 않는다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Airstrike hits ammunition depot near Homs", place: "syria" }),
      signals: signalSet(),
      lang: "ko",
    });
    expect(result.alliedNuclear).toBeNull();
    expect(result.blocks.some((row) => row.id === "alliednuclear")).toBe(false);
    expect(buildAlliedNuclearCheck({ item: item(), lang: "en" })).toBeNull();
  });

  it("영어 사건 글에는 영어로만 적는다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Poland asks for NATO nuclear sharing and a French nuclear umbrella", place: "poland" }),
      signals: signalSet(),
      lang: "en",
    });
    const block = result.blocks.find((row) => row.id === "alliednuclear");
    expect(block?.headline.en).toContain("no direct causal link confirmed");
    expect(block?.axes[0]?.detail.en).not.toMatch(/[가-힣]/);
  });
});

describe("좌표 없는 사건의 주변 맥락", () => {
  it("글에 이름으로 나온 나라 코드로 전력·BGP·공시를 대조한다", () => {
    const result = buildCrossVerify({
      item: item({ title: "이란, 사이버 공격으로 통신망 장애", lat: NaN, lng: NaN, place: "" }),
      signals: signalSet(),
      bgpRouting: bgpPayload({
        countries: [
          bgpCountry({ code: "IR", nameKo: "이란", nameEn: "Iran" }),
        ],
      }),
      filings: { sec: [], dsca: [], centralBank: [], euGas: null },
      countryIso2s: ["IR"],
      lang: "ko",
    });
    const block = result.context?.block;
    expect(block?.axes.find((axis) => axis.id === "grid")?.state).toBe("hit");
    expect(block?.axes.find((axis) => axis.id === "grid")?.detail.ko).toContain("이란");
    expect(block?.axes.find((axis) => axis.id === "filings")?.state).toBe("clear");
    expect(block?.detail.ko).toContain("좌표가 없는 사건");
  });

  it("좌표 없는 사건에서도 중앙은행 이름이 글에 있으면 그 발표를 확인으로 센다", () => {
    const result = buildCrossVerify({
      item: item({ title: "연준, 기준금리 25bp 인하", lat: NaN, lng: NaN, place: "" }),
      signals: signalSet(),
      filings: { sec: [], dsca: [], centralBank: [cbItem()], euGas: null },
      lang: "ko",
    });
    const filings = result.context?.block.axes.find((axis) => axis.id === "filings");
    expect(filings?.state).toBe("hit");
    expect(filings?.detail.ko).toContain("FOMC");
  });
});
