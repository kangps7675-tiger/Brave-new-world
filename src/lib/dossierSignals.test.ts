import { describe, expect, it } from "vitest";
import type { CountryFeature, FirmsFire } from "@/data/geoTypes";
import type { StackItem } from "@/lib/incidentStack/build";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import {
  buildDossierSignals,
  countryIso2AtPoint,
  firmsFireAt,
  iso2ForCountryName,
  matchFirmsHeat,
  matchIodaOutages,
  matchNavareaWarnings,
  signalsEmptyLine,
  signalsSummaryLine,
} from "./dossierSignals";

const T0 = Date.parse("2026-12-06T12:00:00Z");

function item(patch: Partial<StackItem> = {}): StackItem {
  return {
    id: "liveua:test-1",
    source: "liveua",
    at: T0,
    title: "Missile strike on power plant",
    place: "ukraine",
    lat: 50,
    lng: 30,
    sea: null,
    ...patch,
  };
}

function fire(patch: Partial<FirmsFire> = {}): FirmsFire {
  return {
    id: `firms-${Math.random()}`,
    lat: 50.05,
    lng: 30.05,
    frp: 5,
    brightness: null,
    confidence: "h",
    acqDate: "2026-12-06",
    acqTime: "1200",
    satellite: "VIIRS",
    daynight: "D",
    ...patch,
  };
}

function square(iso: string, name: string, nameLong: string, half = 1): CountryFeature {
  const [lng, lat] = [30, 50];
  return {
    id: iso,
    kind: "country",
    name,
    nameLong,
    isoA3: iso,
    continent: "Europe",
    population: null,
    center: { lat, lng },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lng - half, lat - half],
          [lng + half, lat - half],
          [lng + half, lat + half],
          [lng - half, lat + half],
          [lng - half, lat - half],
        ],
      ],
    },
  };
}

const UKRAINE = square("UKR", "Ukraine", "Ukraine");

function navFeature(patch: Partial<NavareaFeaturePoint> = {}): NavareaFeaturePoint {
  return {
    id: `nav-${Math.random()}`,
    region: "XI",
    source: "JHOD",
    date: "2026-12-05",
    areaHint: "BLACK SEA",
    description: "GUNNERY EXERCISES IN AREA BOUNDED BY",
    geometryType: "Polygon",
    radiusNm: null,
    lat: 50,
    lng: 30,
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [29, 49],
          [31, 49],
          [31, 51],
          [29, 51],
          [29, 49],
        ],
      ],
    },
    ...patch,
  };
}

function alert(patch: Partial<InternetOutageAlert> = {}): InternetOutageAlert {
  return {
    id: "ioda-UA-1",
    countryCode: "UA",
    countryName: "Ukraine",
    severity: "critical",
    level: "critical",
    startTime: "2026-12-06T09:00:00.000Z",
    lastSeenTime: "2026-12-06T11:50:00.000Z",
    sources: ["bgp", "ping-slash24"],
    condition: "< 0.25",
    observedValue: 12,
    baselineValue: 90,
    url: "https://ioda.inetintel.cc.gatech.edu/country/UA",
    ...patch,
  };
}

describe("firmsFireAt", () => {
  it("acq_date + acq_time(UTC HHMM)을 epoch로 읽는다", () => {
    expect(firmsFireAt({ acqDate: "2026-12-06", acqTime: "0342" })).toBe(
      Date.parse("2026-12-06T03:42:00Z"),
    );
  });

  it("시각이 없으면 그 날 00:00 UTC, 날짜가 없으면 null", () => {
    expect(firmsFireAt({ acqDate: "2026-12-06", acqTime: null })).toBe(
      Date.parse("2026-12-06T00:00:00Z"),
    );
    expect(firmsFireAt({ acqDate: null, acqTime: "0342" })).toBeNull();
  });
});

describe("matchFirmsHeat", () => {
  it("반경 30km · ±24시간 안의 열원만 세고 최대 FRP·가장 가까운 거리를 낸다", () => {
    const fires = [
      fire({ lat: 50.05, lng: 30.05, frp: 5 }), // ~7km, 안
      fire({ lat: 50.2, lng: 30.2, frp: 42 }), // ~26km, 안
      fire({ lat: 50.5, lng: 30.5, frp: 99 }), // ~65km, 반경 밖
      fire({ lat: 50.02, lng: 30.02, frp: 7, acqDate: "2026-12-04" }), // 48시간 전, 창 밖
    ];
    const heat = matchFirmsHeat({ item: item(), fires });
    expect(heat).not.toBeNull();
    expect(heat!.count).toBe(2);
    expect(heat!.maxFrp).toBe(42);
    expect(heat!.nearestKm).toBeCloseTo(7, 0);
    expect(heat!.items).toHaveLength(2);
    expect(heat!.items[0]!.km).toBeLessThan(heat!.items[1]!.km);
  });

  it("창을 넓히면 이틀 전 열원도 들어온다", () => {
    const fires = [fire({ lat: 50.02, lng: 30.02, frp: 7, acqDate: "2026-12-04" })];
    expect(matchFirmsHeat({ item: item(), fires })).toBeNull();
    const heat = matchFirmsHeat({ item: item(), fires, windowHours: 72 });
    expect(heat?.count).toBe(1);
  });

  it("자료가 없거나 좌표·시각이 없으면 null — 없는 신호를 만들지 않는다", () => {
    expect(matchFirmsHeat({ item: item(), fires: null })).toBeNull();
    expect(matchFirmsHeat({ item: item(), fires: [] })).toBeNull();
    expect(matchFirmsHeat({ item: item({ lat: Number.NaN }), fires: [fire()] })).toBeNull();
    expect(matchFirmsHeat({ item: item({ at: Number.NaN }), fires: [fire()] })).toBeNull();
  });

  it("FRP가 비어 있어도 건수·거리는 센다", () => {
    const heat = matchFirmsHeat({ item: item(), fires: [fire({ frp: null })] });
    expect(heat?.count).toBe(1);
    expect(heat?.maxFrp).toBeNull();
  });
});

describe("matchNavareaWarnings", () => {
  it("경보 면 안이면 거리 0, inside로 표시한다", () => {
    const out = matchNavareaWarnings({ item: item(), features: [navFeature()] });
    expect(out).toHaveLength(1);
    expect(out[0]!.inside).toBe(true);
    expect(out[0]!.km).toBe(0);
    expect(out[0]!.description).toContain("GUNNERY");
  });

  it("150km 안의 지점 경보를 거리순으로 잇고, 먼 경보는 버린다", () => {
    const near = navFeature({
      id: "near",
      geometry: { type: "Point", coordinates: [30.5, 50] }, // ~36km
      lat: 50,
      lng: 30.5,
      geometryType: "Point",
    });
    const farther = navFeature({
      id: "farther",
      geometry: { type: "Point", coordinates: [31.5, 50] }, // ~107km
      lat: 50,
      lng: 31.5,
      geometryType: "Point",
    });
    const far = navFeature({
      id: "far",
      geometry: { type: "Point", coordinates: [40, 50] }, // ~700km
      lat: 50,
      lng: 40,
      geometryType: "Point",
    });
    const out = matchNavareaWarnings({ item: item(), features: [far, farther, near] });
    expect(out.map((w) => w.id)).toEqual(["near", "farther"]);
    expect(out[0]!.km).toBeLessThan(out[1]!.km);
  });

  it("경보가 밝힌 반경(10해리=18.5km)이 있으면 그 원 + 여유까지만 본다", () => {
    const small = navFeature({
      geometry: { type: "Point", coordinates: [31.2, 50] }, // ~77km
      lat: 50,
      lng: 31.2,
      radiusNm: 10,
      geometryType: "Point",
    });
    // 반경을 밝힌 경보는 18.5km + 여유(25km) 밖이면 붙이지 않는다
    expect(matchNavareaWarnings({ item: item(), features: [small] })).toHaveLength(0);
    // 반경을 밝히지 않은 같은 위치 경보는 해역 한 칸(150km) 안이므로 붙는다
    const noRadius = navFeature({
      geometry: { type: "Point", coordinates: [31.2, 50] },
      lat: 50,
      lng: 31.2,
      radiusNm: null,
      geometryType: "Point",
    });
    expect(matchNavareaWarnings({ item: item(), features: [noRadius] })).toHaveLength(1);
  });

  it("좌표가 없거나 목록이 비면 빈 배열", () => {
    expect(matchNavareaWarnings({ item: item({ lng: Number.NaN }), features: [navFeature()] })).toEqual([]);
    expect(matchNavareaWarnings({ item: item(), features: null })).toEqual([]);
  });
});

describe("countryIso2AtPoint", () => {
  it("점이 든 나라를 ISO2로 돌려준다(영문 이름 → Intl 표기)", () => {
    const at = countryIso2AtPoint(50, 30, [UKRAINE]);
    expect(at?.name).toBe("Ukraine");
    expect(at?.iso2).toBe("UA");
  });

  it("밖이면 null, 목록이 없으면 null", () => {
    expect(countryIso2AtPoint(10, 10, [UKRAINE])).toBeNull();
    expect(countryIso2AtPoint(50, 30, [])).toBeNull();
  });

  it("겹치는 폴리곤이 있으면 좁은 쪽(실제 나라)을 고른다", () => {
    const big = square("RUS", "Russia", "Russian Federation", 6);
    const at = countryIso2AtPoint(50, 30, [big, UKRAINE]);
    expect(at?.name).toBe("Ukraine");
    expect(at?.iso2).toBe("UA");
  });

  it("countries.json 표기와 Intl 표기가 달라도 별칭으로 잇는다", () => {
    const us = square("USA", "United States of America", "United States");
    expect(countryIso2AtPoint(50, 30, [us])?.iso2).toBe("US");
    expect(iso2ForCountryName("Russian Federation")).toBe("RU");
    expect(iso2ForCountryName("Republic of Korea")).toBe("KR");
    expect(iso2ForCountryName("Türkiye")).toBe("TR");
    expect(iso2ForCountryName("Atlantis")).toBeNull();
  });
});

describe("matchIodaOutages", () => {
  it("사건이 속한 나라의 최근 IODA 신호를 잇는다", () => {
    const out = matchIodaOutages({
      item: item(),
      alerts: [alert()],
      countries: [UKRAINE],
      lang: "ko",
    });
    expect(out).toHaveLength(1);
    expect(out[0]!.countryCode).toBe("UA");
    expect(out[0]!.countryLabel).toBe("우크라이나");
    expect(out[0]!.severity).toBe("critical");
  });

  it("다른 나라 신호와, 사건보다 오래된 신호는 붙이지 않는다", () => {
    const other = alert({ id: "ioda-RU", countryCode: "RU", countryName: "Russia" });
    const old = alert({ id: "ioda-old", lastSeenTime: "2026-12-05T00:00:00.000Z" }); // 36시간 전
    const out = matchIodaOutages({
      item: item(),
      alerts: [other, old],
      countries: [UKRAINE],
      lang: "ko",
    });
    expect(out).toEqual([]);
  });

  it("나라를 모르면(폴리곤 없음) 아무 신호도 붙이지 않는다", () => {
    expect(
      matchIodaOutages({ item: item(), alerts: [alert()], countries: null, lang: "ko" }),
    ).toEqual([]);
  });

  it("critical을 warning보다 먼저 놓는다", () => {
    const warning = alert({
      id: "ioda-warning",
      severity: "warning",
      lastSeenTime: "2026-12-06T11:59:00.000Z",
    });
    const out = matchIodaOutages({
      item: item(),
      alerts: [warning, alert()],
      countries: [UKRAINE],
      lang: "ko",
    });
    expect(out.map((a) => a.severity)).toEqual(["critical", "warning"]);
  });
});

describe("buildDossierSignals · 문장", () => {
  it("겹치는 신호를 모으고 요약 한 줄을 만든다", () => {
    const signals = buildDossierSignals({
      item: item(),
      fires: [fire({ frp: 12 })],
      navarea: [navFeature()],
      outages: [alert()],
      countries: [UKRAINE],
      lang: "ko",
    });
    expect(signals.matched).toBe(true);
    expect(signalsSummaryLine(signals, "ko")).toBe(
      "반경 30km 내 열원 1건 · 인접 항행경보 1건 · 조지아텍 인터넷 차단 감시(IODA) 장애 신호 1건",
    );
    expect(signalsSummaryLine(signals, "en")).toBe(
      "1 heat detection within 30 km · 1 nearby navigational warning · 1 Georgia Tech IODA outage signal",
    );
  });

  it("0건이면 받아 온 자료만 이름을 대는 한 줄을 만든다", () => {
    const signals = buildDossierSignals({
      item: item(),
      fires: [],
      navarea: [],
      outages: null,
      countries: [UKRAINE],
      lang: "ko",
    });
    expect(signals.matched).toBe(false);
    expect(signalsSummaryLine(signals, "ko")).toBe("");
    expect(signalsEmptyLine(signals, "ko")).toBe("반경 30km 내 열원 없음 · 인접 항행경보 없음");
    expect(signalsEmptyLine(signals, "en")).toBe(
      "no heat within 30 km · no nearby navigational warning",
    );
  });
});
