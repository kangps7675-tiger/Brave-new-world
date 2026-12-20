import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import {
  AIRLIFT_MIN_HEAVY_COUNT,
  AIS_MILITARY_MIN_COUNT,
  DSCA_WINDOW_DAYS,
  PREPOSITIONING_CONDITIONS,
  PREPOSITIONING_CONDITION_COUNT,
  UKMTO_WINDOW_HOURS,
  VOLATILITY_SPIKE_MIN_PCT,
  buildMilitaryPrepositioning,
  emptyPrepositioningSnapshot,
  flashpointHasCoast,
  isOfficialAdminText,
  prepositioningStatusLabel,
  warHistoryPresetForFlashpoint,
  type MilitaryPrepositioningRow,
  type PrepositioningSnapshot,
} from "@/lib/militaryPrepositioning";
import { MARKET_MOVE_MIN_PP } from "@/lib/preConflictConvergence";
import { matchWarHistoryAnalogs } from "@/lib/warHistoryAnalogs";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { PolymarketListPayload } from "@/lib/polymarket/types";
import type { KalshiPayload } from "@/lib/kalshi/types";
import type { AirspaceAlert } from "@/lib/notam";
import type { NewsStreamItem } from "@/lib/news/types";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

const NOW = Date.parse("2026-12-20T06:00:00Z");

function ac(lat: number, lng: number, callsign: string, extra: Partial<MilitaryAircraft> = {}): MilitaryAircraft {
  return { id: callsign, hex: `ae${callsign.length}`, callsign, lat, lng, ...extra } as unknown as MilitaryAircraft;
}

function exercise(
  lat: number | null,
  lng: number | null,
  title: string,
  over: Partial<MilitaryExercise> = {},
): MilitaryExercise {
  return {
    id: `ex-${title}`,
    title,
    summary: null,
    locationLabel: null,
    actors: ["cn"],
    coalition: null,
    theater: "china-taiwan",
    lat,
    lng,
    geojson: null,
    startsAt: "2026-12-19T00:00:00Z",
    endsAt: null,
    announcedAt: "2026-12-18T00:00:00Z",
    confidence: "announced",
    sources: [{ name: "공식 발표", url: "https://example.org/ex" }],
    rfGapNote: null,
    active: true,
    ingestedAt: "2026-12-19T00:00:00Z",
    ...over,
  } as unknown as MilitaryExercise;
}

function navarea(lat: number | null, lng: number | null, hint: string): NavareaFeaturePoint {
  return {
    id: `nav-${hint}`,
    region: "XI",
    source: "jhod",
    date: "2026-12-19",
    areaHint: hint,
    description: `NAVAREA warning ${hint}`,
    geometryType: "Point",
    radiusNm: 10,
    lat,
    lng,
    geometry: lat !== null && lng !== null ? { type: "Point", coordinates: [lng, lat] } : { type: "Point", coordinates: [0, 0] },
  } as unknown as NavareaFeaturePoint;
}

function polyMarket(id: string, question: string, change24h: number | null, probability = 0.4) {
  return {
    id,
    eventId: `ev-${id}`,
    eventSlug: `ev-${id}`,
    eventTitle: question,
    question,
    tags: "geopolitics",
    topic: "conflict",
    probability,
    change24h,
    change1w: null,
    volume24h: 100_000,
    liquidity: 50_000,
    endDate: "2027-06-30T00:00:00Z",
    daysToClose: 190,
    tokenId: `tok-${id}`,
    noTokenId: null,
    conditionId: null,
    url: `https://polymarket.com/event/${id}`,
    focus: null,
    theater: "china-taiwan",
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
  };
}

function polymarketPayload(markets: ReturnType<typeof polyMarket>[]): PolymarketListPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-20T05:30:00Z",
    source: "cache",
    markets,
    counts: {
      events: markets.length,
      liveMarkets: markets.length,
      shown: markets.length,
      byTopic: { maritime: 0, conflict: markets.length, leadership: 0, other: 0 },
    },
    notes: [],
  } as unknown as PolymarketListPayload;
}

function newsItem(over: Partial<NewsStreamItem> & { id: string; title: string }): NewsStreamItem {
  return {
    link: `https://example.org/${over.id}`,
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-19T20:00:00Z",
    theater: "china-taiwan",
    trustTier: 1,
    ...over,
  } as NewsStreamItem;
}

function notamAlert(lat: number, lng: number, over: Partial<AirspaceAlert> = {}): AirspaceAlert {
  return {
    id: "tfr-1",
    kind: "tfr",
    category: "SECURITY",
    categoryLabel: "안보 구역",
    title: "TFR over Taiwan Strait",
    summary: null,
    area: { name: null, state: null, center: null, lat, lng, radiusNm: 8 },
    geometry: null,
    effectiveAt: "2026-12-20T00:00:00Z",
    expiresAt: "2026-12-21T00:00:00Z",
    timePrecision: "minute",
    status: "active",
    notamId: "6/1403",
    facility: null,
    source: "faa-tfr",
    sourceUrl: "https://tfr.faa.gov/tfr3/",
    updatedAt: "2026-12-20T00:00:00Z",
    ...over,
  } as AirspaceAlert;
}

function dscaItem(over: Partial<DscaFmsItem> = {}): DscaFmsItem {
  return {
    id: "fr-1",
    documentNumber: "2026-31001",
    transmittalNo: "26-103",
    kind: "proposed",
    purchaser: "Government of Taiwan",
    country: "Taiwan",
    title: "Taiwan--Harpoon Coastal Defense",
    system: "Harpoon",
    valueUsd: 300_000_000,
    valueText: "$300 million",
    congressNotified: "December 10, 2026",
    summary: "",
    publishedDate: "2026-12-10",
    sourceUrl: "https://www.federalregister.gov/d/2026-31001",
    ...over,
  } as DscaFmsItem;
}

function stock(symbol: string, changePercent: number | null): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: 20,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-19",
    quoteSource: "yahoo",
    sparkline: [],
  } as StockTickerItem;
}

function usDoc(over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "doc-1",
    issuerId: "us",
    kind: "statement",
    weight: "high",
    title: "Executive order on Taiwan security assistance",
    url: "https://www.federalregister.gov/d/2026-99999",
    publishedAt: "2026-12-19",
    summary: "Taiwan security assistance and force posture",
    tags: "",
    feed: "federal-register",
    agency: "Executive Office of the President",
    ...over,
  } as PolledDoc;
}

function ukmtoIncident(lat: number, lng: number, over: Partial<UkmtoIncidentPoint> = {}): UkmtoIncidentPoint {
  return {
    id: "ukmto-1",
    incidentNumber: 301,
    incidentTypeName: "Advisory",
    pinColour: "yellow",
    lat,
    lng,
    region: "Red Sea",
    place: "South of Taiwan",
    vesselName: null,
    vesselType: null,
    detail: "Advisory warning",
    utcDateOfIncident: "2026-12-19T22:00:00Z",
    utcDateCreated: "2026-12-19T22:30:00Z",
    ...over,
  } as UkmtoIncidentPoint;
}

function aisVessel(lat: number, lng: number, over: Partial<AisVessel> = {}): AisVessel {
  return {
    id: `m-${lat}-${lng}`,
    mmsi: "412000001",
    shipName: "PLA Destroyer",
    lat,
    lng,
    speedOverGround: 12,
    courseOverGround: 90,
    trueHeading: 90,
    timestamp: "2026-12-20T05:00:00Z",
    shipType: 35,
    shipTypeLabel: "Military",
    category: "military",
    ...over,
  } as AisVessel;
}

function fullSnapshot(over: Partial<PrepositioningSnapshot> = {}): PrepositioningSnapshot {
  const hex = latLngToCell(24.3, 119.7, 4);
  const bgp: BgpRoutingPayload = {
    ok: true,
    fetchedAt: "2026-12-20T05:00:00Z",
    alertCount: 1,
    thresholds: {} as BgpRoutingPayload["thresholds"],
    sourceUrl: "https://stat.ripe.net/",
    attribution: "RIPE NCC (RIPEstat)",
    failures: [],
    countries: [
      {
        code: "TW",
        nameKo: "대만",
        nameEn: "Taiwan",
        lat: 25.03,
        lng: 121.56,
        observedAt: "2026-12-20T04:00:00Z",
        stepHours: 1,
        v4: 9000,
        v6: 2000,
        asns: 300,
        v4Step: null,
        asnsStep: null,
        v4Change24h: null,
        v6Change24h: null,
        asnsChange24h: null,
        alerts: ["prefix-drop"],
        sourceUrl: "https://stat.ripe.net/data/country-resource-stats/data.json?resource=TW",
      },
    ],
  } as unknown as BgpRoutingPayload;

  const energy: EnergyAnomaly = {
    id: "ea-1",
    kind: "seismic",
    facilityId: "f1",
    facilityName: "Test plant",
    facilityNameKo: "시험 발전소",
    facilityType: "nuclear",
    countryCode: "TW",
    severity: "warning",
    magnitudeOrFrp: 5.4,
    distanceKm: 12.5,
    lat: 24.4,
    lng: 120.2,
    eventLat: 24.3,
    eventLng: 120.1,
    occurredAt: "2026-12-20T01:00:00Z",
    sourceUrl: "https://earthquake.usgs.gov/quake/x",
  } as unknown as EnergyAnomaly;

  return {
    ...emptyPrepositioningSnapshot(NOW),
    adsbMil: {
      aircraft: [
        ac(24.6, 119.8, "RCH101", { type: "C17" }),
        ac(24.7, 119.9, "RCH102", { type: "C5M" }),
        ac(24.4, 119.6, "TANKER1", { type: "KC135" }),
        ac(24.3, 119.5, "TANKER2", { type: "KC46" }),
        ac(35.0, 135.0, "OUT1", { type: "C17" }),
      ],
      observedAt: "2026-12-20T05:40:00Z",
    },
    adsbEmergency: {
      aircraft: [ac(24.2, 119.1, "EMG1", { squawk: "7700" })],
      observedAt: "2026-12-20T05:40:00Z",
    },
    gpsJam: { date: "2026-12-19", cells: [{ hex, ratio: 0.18, level: "high", total: 20 }] },
    exercises: [
      exercise(24.5, 119.5, "PLA joint blockade drill", { domain: "maritime" }),
      exercise(24.5, 119.5, "Old cancelled drill", { active: false }),
      exercise(24.5, 119.5, "PLA land artillery drill", { domain: "land", title: "PLA land artillery drill" }),
    ],
    navarea: [navarea(24.6, 119.4, "TAIWAN STRAIT firing")],
    bgpRouting: bgp,
    energyAnomalies: [energy],
    polymarket: polymarketPayload([
      polyMarket("tw-1", "Will China blockade Taiwan in 2027?", 0.08),
      polyMarket("tw-2", "Will Taiwan and China meet before 2027?", 0.01),
    ]),
    kalshi: {
      ok: true,
      fetchedAt: "2026-12-20T05:30:00Z",
      source: "cache",
      markets: [{ ticker: "K-TW", question: "Taiwan blockade before 2027?", eventTitle: "Taiwan", probability: 0.3, volume24h: 50_000 }],
      counts: { events: 1, liveMarkets: 1, shown: 1, matched: 0, byTopic: { maritime: 0, conflict: 1, leadership: 0, other: 0 } },
      notes: [],
      matches: [],
    } as unknown as KalshiPayload,
    notam: [notamAlert(24.5, 119.5)],
    news: [
      newsItem({
        id: "n1",
        title: "US embassy urges citizens to leave Taiwan as travel advisory raised",
        publisher: "Reuters",
        trustTier: 1,
      }),
    ],
    dscaFms: [dscaItem()],
    stocks: [stock("^VIX", 9.2), stock("^OVX", 5.4)],
    ukmto: [ukmtoIncident(24.4, 119.6)],
    usDocs: [usDoc()],
    ais: {
      "fp-taiwan-strait": [aisVessel(24.4, 119.6), aisVessel(24.6, 119.8), aisVessel(24.2, 119.3)],
    },
    ...over,
  };
}

function taiwanRow(snapshot: PrepositioningSnapshot): MilitaryPrepositioningRow {
  return buildMilitaryPrepositioning(snapshot).rows.find((r) => r.id === "fp-taiwan-strait")!;
}

function conditionOf(row: MilitaryPrepositioningRow, id: string) {
  return row.conditions.find((c) => c.id === id)!;
}

describe("militaryPrepositioning — 군사행동·침공 사전 준비 조건 대조 엔진", () => {
  it("5대 조건과 21개 화약고를 정의하고, 예측 점수·확률 문구를 만들지 않는다", () => {
    expect(PREPOSITIONING_CONDITION_COUNT).toBe(5);
    expect(PREPOSITIONING_CONDITIONS).toHaveLength(5);
    expect(PREPOSITIONING_CONDITIONS.map((c) => c.id)).toEqual([
      "airlift-logistics",
      "maritime-chokepoint",
      "airspace-ew",
      "official-admin",
      "market-lead",
    ]);
    for (const def of PREPOSITIONING_CONDITIONS) {
      expect(def.labelKo.length).toBeGreaterThan(0);
      expect(def.labelEn.length).toBeGreaterThan(0);
    }
    expect(prepositioningStatusLabel("observed", "ko")).toBe("관측");
    expect(prepositioningStatusLabel("clear", "ko")).toBe("관측 없음");
    expect(prepositioningStatusLabel("unknown", "ko")).toBe("미관측");
    expect(prepositioningStatusLabel("unknown", "en")).toBe("No data");

    const board = buildMilitaryPrepositioning(fullSnapshot());
    expect(board.rows).toHaveLength(21);
    const allText = board.rows
      .flatMap((r) => r.conditions)
      .flatMap((c) => [c.detailKo, c.detailEn])
      .join(" ");
    for (const banned of ["침공 확률", "전쟁 임박", "확률 ", "가능성", "예측 점수"]) {
      expect(allText).not.toContain(banned);
    }
  });

  it("자료가 하나도 없으면 0이 아니라 5조건 모두 미관측(unknown)으로 적는다", () => {
    const board = buildMilitaryPrepositioning(emptyPrepositioningSnapshot(NOW));
    expect(board.rows).toHaveLength(21);
    for (const row of board.rows) {
      expect(row.observedCount).toBe(0);
      expect(row.unknownCount).toBe(5);
      expect(row.clearCount).toBe(0);
      for (const c of row.conditions) {
        expect(c.observed).toBe(false);
        expect(c.status).toBe("unknown");
        expect(c.detailKo.startsWith("미관측")).toBe(true);
        expect(c.detailEn.startsWith("Not observed")).toBe(true);
        expect(c.source.length).toBeGreaterThan(0);
      }
    }
  });

  it("대만해협에 5조건 실측 자료가 모두 있으면 5/5 관측으로 세고, 근거·출처를 단다", () => {
    const row = buildMilitaryPrepositioning(fullSnapshot()).rows[0]!;
    expect(row.id).toBe("fp-taiwan-strait");
    expect(row.observedCount).toBe(5);
    expect(row.unknownCount).toBe(0);
    expect(row.clearCount).toBe(0);
    for (const c of row.conditions) {
      expect(c.observed, c.id).toBe(true);
      expect(c.status, c.id).toBe("observed");
    }

    // 1) 항공·군수 물류 — 구역 밖 OUT1은 세지 않고, 임계 이상 4대(급유 2·수송 2) + 비상 스쿽 1대
    const air = conditionOf(row, "airlift-logistics");
    expect(air.detailKo).toContain("급유기 2대·수송기 2대");
    expect(air.detailKo).toContain("비상 스쿽 1대");
    expect(air.detailKo).toContain("임계 3대 이상");
    expect(air.detailKo).toContain("TANKER1 KC135");
    expect(air.detailKo).toContain("RCH101 C17");
    expect(air.detailKo).not.toContain("OUT1");
    expect(air.source).toContain("ADS-B");

    // 2) 해상·초크포인트 — 해상 훈련 1건(육상 훈련·비활성 제외), NAVAREA 1, UKMTO 1, 군함 3척
    const sea = conditionOf(row, "maritime-chokepoint");
    expect(sea.detailKo).toContain("해상 훈련 1건");
    expect(sea.detailKo).toContain("NAVAREA 1건");
    expect(sea.detailKo).toContain("UKMTO 1건");
    expect(sea.detailKo).toContain("군함 3척");
    expect(sea.detailKo).not.toContain("land artillery");
    expect(sea.detailKo).not.toContain("Old cancelled");
    expect(sea.source).toContain("UKMTO");

    // 3) 공역·전자전 — NOTAM 1건(반경 8해리), GPS 재밍 1개(18%), BGP 경보 1국, 에너지 시설 이상 1건
    const airspace = conditionOf(row, "airspace-ew");
    expect(airspace.detailKo).toContain("NOTAM 1건");
    expect(airspace.detailKo).toContain("8해리");
    expect(airspace.detailKo).toContain("GPS 재밍 셀 1개");
    expect(airspace.detailKo).toContain("18%");
    expect(airspace.detailKo).toContain("BGP 경보 1국");
    expect(airspace.detailKo).toContain("에너지 시설 이상 1건");
    expect(airspace.source).toContain("GPSJam");

    // 4) 행정·외교·동원 — Tier 1 대피·여행경보 보도 1건, 미 연방관보·공식문서 1건, DSCA FMS 1건
    const admin = conditionOf(row, "official-admin");
    expect(admin.detailKo).toContain("행정·동원 보도 1건");
    expect(admin.detailKo).toContain("미 연방관보·공식문서 1건");
    expect(admin.detailKo).toContain("DSCA FMS 통보 1건");
    expect(admin.detailKo).toContain("Taiwan");
    expect(admin.source).toContain("DSCA");

    // 5) 시장 선행 — 24h +8%p 마켓 1개, ^VIX +9.2% · ^OVX +5.4%, Kalshi 교차 표기
    const market = conditionOf(row, "market-lead");
    expect(market.detailKo).toContain("24h 변동 마켓 1개");
    expect(market.detailKo).toContain("8%p");
    expect(market.detailKo).toContain("Yes 40%");
    expect(market.detailKo).toContain("^VIX +9.2%");
    expect(market.detailKo).toContain("^OVX +5.4%");
    expect(market.detailKo).toContain("Kalshi 1개");
    expect(market.url).toBe("https://polymarket.com/event/tw-1");
    expect(market.source).toContain("Polymarket");
  });

  it("임계값 경계 — 항공 2대는 관측 없음, 3대는 관측 / 비상 스쿽 1대는 관측", () => {
    expect(AIRLIFT_MIN_HEAVY_COUNT).toBe(3);
    const base = fullSnapshot();
    const two = taiwanRow({
      ...base,
      adsbMil: {
        aircraft: [ac(24.5, 119.5, "T1", { type: "KC135" }), ac(24.5, 119.5, "C1", { type: "C17" })],
        observedAt: "2026-12-20T05:40:00Z",
      },
      adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
    });
    const airTwo = conditionOf(two, "airlift-logistics");
    expect(airTwo.observed).toBe(false);
    expect(airTwo.status).toBe("clear");
    expect(airTwo.detailKo).toContain("급유기 1대·수송기 1대");

    const three = taiwanRow({
      ...base,
      adsbMil: {
        aircraft: [
          ac(24.5, 119.5, "T1", { type: "KC135" }),
          ac(24.5, 119.5, "C1", { type: "C17" }),
          ac(24.5, 119.5, "C2", { type: "C130J" }),
        ],
        observedAt: "2026-12-20T05:40:00Z",
      },
      adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
    });
    expect(conditionOf(three, "airlift-logistics").observed).toBe(true);

    const emgOnly = taiwanRow({
      ...base,
      adsbMil: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
      adsbEmergency: { aircraft: [ac(24.5, 119.5, "EMG9", { squawk: "7600" })], observedAt: "2026-12-20T05:40:00Z" },
    });
    const emgCond = conditionOf(emgOnly, "airlift-logistics");
    expect(emgCond.observed).toBe(true);
    expect(emgCond.detailKo).toContain("EMG9 7600");
  });

  it("일부 피드만 실패하면 그 조건만 미관측으로 남기고, 받은 피드가 모두 0이면 관측 없음(clear)으로 적는다", () => {
    const base = fullSnapshot();
    const row = taiwanRow({
      ...base,
      adsbMil: null,
      adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
      gpsJam: null,
      notam: [],
      energyAnomalies: [],
      stocks: null,
      polymarket: polymarketPayload([polyMarket("tw-2", "Will Taiwan and China meet before 2027?", 0.01)]),
      exercises: [],
      navarea: [],
      ukmto: null,
      ais: null,
      bgpRouting: { ...(base.bgpRouting as BgpRoutingPayload), countries: [] } as unknown as BgpRoutingPayload,
    });
    // ADS-B mil 미수신 → 1번은 받은 비상 스쿽이 0이어도 미관측
    const air = conditionOf(row, "airlift-logistics");
    expect(air.status).toBe("unknown");
    expect(air.detailKo).toContain("미관측 —");
    expect(air.detailKo).toContain("ADS-B mil 미수신");

    // GPS·BGP 미수신 → 3번은 미관측
    const airspace = conditionOf(row, "airspace-ew");
    expect(airspace.status).toBe("unknown");
    expect(airspace.detailKo).toContain("GPS 재밍 미수신");
    expect(airspace.detailKo).toContain("BGP 경보 0국");

    // AIS·UKMTO 미수신 → 2번은 미관측
    const sea = conditionOf(row, "maritime-chokepoint");
    expect(sea.status).toBe("unknown");
    expect(sea.detailKo).toContain("UKMTO 미수신");
    expect(sea.detailKo).toContain("AIS 미수신");

    // 시세 미수신 → 5번은 미관측
    const market = conditionOf(row, "market-lead");
    expect(market.status).toBe("unknown");
    expect(market.detailKo).toContain("^VIX·^OVX 미수신");

    // 4번은 세 피드 모두 받았고 걸린 것이 없으면 clear
    const adminRow = taiwanRow({
      ...base,
      news: [newsItem({ id: "n2", title: "Taiwan exports beat forecasts", trustTier: 1 })],
      usDocs: [],
      dscaFms: [],
    });
    const admin = conditionOf(adminRow, "official-admin");
    expect(admin.observed).toBe(false);
    expect(admin.status).toBe("clear");
    expect(admin.detailKo).toContain("(수신 기준)");
  });

  it("내륙 화약고(LAC)는 AIS를 요구하지 않고, 해안 화약고는 AIS 미수신이면 미관측이다", () => {
    expect(flashpointHasCoast("fp-taiwan-strait")).toBe(true);
    expect(flashpointHasCoast("fp-lac")).toBe(false);
    const base = fullSnapshot();
    const lac = buildMilitaryPrepositioning({
      ...base,
      exercises: [],
      navarea: [],
      ukmto: [],
      ais: null,
    }).rows.find((r) => r.id === "fp-lac")!;
    const sea = conditionOf(lac, "maritime-chokepoint");
    expect(sea.observed).toBe(false);
    expect(sea.status).toBe("clear");
    expect(sea.detailKo).not.toContain("AIS");

    const taiwan = taiwanRow({ ...base, exercises: [], navarea: [], ukmto: [], ais: null });
    expect(conditionOf(taiwan, "maritime-chokepoint").status).toBe("unknown");
    expect(conditionOf(taiwan, "maritime-chokepoint").detailKo).toContain("AIS 미수신");
  });

  it("신규 화약고 해안/내륙 분류 — 쿠바·홍해·수왈키·그린란드·파나마·동중국해는 해안, 카슈미르·남코카서스·벨라루스·DRC·중앙아시아는 내륙이다", () => {
    const coastal = [
      "fp-cuba-caribbean",
      "fp-red-sea-bab-el-mandeb",
      "fp-suwalki-kaliningrad",
      "fp-greenland-giuk",
      "fp-panama-canal",
      "fp-east-china-sea",
    ];
    const inland = [
      "fp-kashmir-loc",
      "fp-south-caucasus",
      "fp-belarus-north",
      "fp-drc-great-lakes",
      "fp-central-asia-caspian",
    ];
    for (const id of coastal) expect(flashpointHasCoast(id), id).toBe(true);
    for (const id of inland) expect(flashpointHasCoast(id), id).toBe(false);

    const base = fullSnapshot();
    const aisEmpty = Object.fromEntries([...coastal, ...inland].map((id) => [id, []]));
    // 해안·내륙 모두 AIS가 없거나 0이어도 다른 자료가 모두 0이면: 해안은 AIS 미수신으로 unknown, 내륙은 clear
    const board = buildMilitaryPrepositioning({
      ...base,
      exercises: [],
      navarea: [],
      ukmto: [],
      ais: null,
    });
    for (const id of coastal) {
      const row = board.rows.find((r) => r.id === id)!;
      const cond = conditionOf(row, "maritime-chokepoint");
      expect(cond.status, id).toBe("unknown");
      expect(cond.detailKo, id).toContain("AIS 미수신");
    }
    for (const id of inland) {
      const row = board.rows.find((r) => r.id === id)!;
      const cond = conditionOf(row, "maritime-chokepoint");
      expect(cond.status, id).toBe("clear");
      expect(cond.detailKo, id).not.toContain("AIS");
    }
    // AIS를 받았고 군함이 0척이면 해안 화약고도 clear
    const withEmptyAis = buildMilitaryPrepositioning({
      ...base,
      exercises: [],
      navarea: [],
      ukmto: [],
      ais: aisEmpty,
    });
    for (const id of coastal) {
      const row = withEmptyAis.rows.find((r) => r.id === id)!;
      expect(conditionOf(row, "maritime-chokepoint").status, id).toBe("clear");
      expect(conditionOf(row, "maritime-chokepoint").detailKo, id).toContain("군함 0척");
    }
  });

  it("AIS 군함 2척은 관측 없음, 3척은 관측 / 오래된 UKMTO 사건은 세지 않는다", () => {
    expect(AIS_MILITARY_MIN_COUNT).toBe(3);
    const base = fullSnapshot();
    const two = taiwanRow({
      ...base,
      exercises: [],
      navarea: [],
      ukmto: [],
      ais: { "fp-taiwan-strait": [aisVessel(24.4, 119.6), aisVessel(24.6, 119.8)] },
    });
    const seaTwo = conditionOf(two, "maritime-chokepoint");
    expect(seaTwo.observed).toBe(false);
    expect(seaTwo.status).toBe("clear");
    expect(seaTwo.detailKo).toContain("군함 2척");

    const old = taiwanRow({
      ...base,
      exercises: [],
      navarea: [],
      ais: { "fp-taiwan-strait": [] },
      ukmto: [ukmtoIncident(24.4, 119.6, { utcDateOfIncident: "2026-12-10T00:00:00Z", utcDateCreated: "2026-12-10T00:00:00Z" })],
    });
    expect(conditionOf(old, "maritime-chokepoint").observed).toBe(false);
    expect(conditionOf(old, "maritime-chokepoint").detailKo).toContain("UKMTO 0건");
    expect(UKMTO_WINDOW_HOURS).toBe(72);
  });

  it("시장 임계 경계 — 24h ±4%p는 clear, ±5%p는 관측 / ^VIX +8%·^OVX +5%가 관측 문턱", () => {
    expect(MARKET_MOVE_MIN_PP).toBe(5);
    expect(VOLATILITY_SPIKE_MIN_PCT).toEqual({ "^VIX": 8, "^OVX": 5 });
    const base = fullSnapshot();
    const noVol = [stock("^VIX", 1.2), stock("^OVX", -2.0)];
    const small = taiwanRow({
      ...base,
      stocks: noVol,
      polymarket: polymarketPayload([polyMarket("tw-x", "Will China blockade Taiwan in 2027?", 0.04)]),
    });
    const smallCond = conditionOf(small, "market-lead");
    expect(smallCond.observed).toBe(false);
    expect(smallCond.status).toBe("clear");
    expect(smallCond.detailKo).toContain("최대 ±4%p");

    const moved = taiwanRow({
      ...base,
      stocks: noVol,
      polymarket: polymarketPayload([polyMarket("tw-x", "Will China blockade Taiwan in 2027?", -0.05)]),
    });
    expect(conditionOf(moved, "market-lead").observed).toBe(true);
    expect(conditionOf(moved, "market-lead").detailKo).toContain("5%p");

    const vixEdge = taiwanRow({
      ...base,
      stocks: [stock("^VIX", 8.0), stock("^OVX", 4.9)],
      polymarket: polymarketPayload([polyMarket("tw-x", "Will China blockade Taiwan in 2027?", 0.01)]),
    });
    const vixCond = conditionOf(vixEdge, "market-lead");
    expect(vixCond.observed).toBe(true);
    expect(vixCond.detailKo).toContain("임계 ^VIX +8%");

    const below = taiwanRow({
      ...base,
      stocks: [stock("^VIX", 7.9), stock("^OVX", 4.9)],
      polymarket: polymarketPayload([polyMarket("tw-x", "Will China blockade Taiwan in 2027?", 0.01)]),
    });
    expect(conditionOf(below, "market-lead").observed).toBe(false);
  });

  it("유동성이 얇은 마켓의 ±20%p 급변은 시장 선행 반응 트리거에서 빠진다", () => {
    const base = fullSnapshot();
    const noVol = [stock("^VIX", 1.2), stock("^OVX", -2.0)];
    const thin = { ...polyMarket("tw-thin", "Will China blockade Taiwan in 2027?", 0.2), volume24h: 500, liquidity: 200 };
    const onlyThin = taiwanRow({
      ...base,
      stocks: noVol,
      polymarket: polymarketPayload([thin]),
    });
    const thinCond = conditionOf(onlyThin, "market-lead");
    expect(thinCond.observed).toBe(false);
    expect(thinCond.detailKo).toContain("유동성 확인 가능한 마켓 없음 · 유동성 얇아 제외 1개");

    const mixed = taiwanRow({
      ...base,
      stocks: noVol,
      polymarket: polymarketPayload([thin, polyMarket("tw-liquid", "Will China blockade Taiwan in 2027?", -0.06)]),
    });
    const mixedCond = conditionOf(mixed, "market-lead");
    expect(mixedCond.observed).toBe(true);
    expect(mixedCond.detailKo).toContain("24h 변동 마켓 1개 · 최대 6%p");
    expect(mixedCond.detailKo).toContain("유동성 얇아 제외 1개");
  });

  it("행정·외교·동원 공시 — Tier 3·루머·오래된 보도·일반 기사는 세지 않고, 절차성 연방관보 문서도 뺀다", () => {
    expect(isOfficialAdminText("US embassy urges citizens to leave Taiwan")).toBe(true);
    expect(isOfficialAdminText("대사관, 자국민 대피 권고")).toBe(true);
    expect(isOfficialAdminText("예비군 소집령 공시")).toBe(true);
    expect(isOfficialAdminText("Taiwan semiconductor exports rise in December")).toBe(false);

    const base = fullSnapshot();
    const cases: NewsStreamItem[][] = [
      [newsItem({ id: "t3", title: "Embassy urges citizens to leave Taiwan", trustTier: 3, publisher: "Random Blog" })],
      [newsItem({ id: "rumor", title: "Rumor: Taiwan embassy tells citizens to evacuate", trustTier: 1 })],
      [newsItem({ id: "old", title: "Taiwan embassy tells citizens to evacuate", pubDate: "2026-12-17T00:00:00Z", trustTier: 1 })],
      [newsItem({ id: "plain", title: "Taiwan exports beat forecasts", trustTier: 1 })],
      [newsItem({ id: "other", title: "Embassy urges citizens to leave Moldova", trustTier: 1, theater: "russia-ukraine" })],
    ];
    for (const news of cases) {
      const row = taiwanRow({ ...base, news, usDocs: [], dscaFms: [] });
      const admin = conditionOf(row, "official-admin");
      expect(admin.observed, news[0]!.id).toBe(false);
      expect(admin.status, news[0]!.id).toBe("clear");
    }

    // 오래된 DSCA(30일 밖)·절차성 연방관보 문서·동원/대피 문구 없는 문서는 세지 않는다
    const routine = taiwanRow({
      ...base,
      news: [],
      usDocs: [
        usDoc({ id: "r1", title: "Agency Information Collection Activities; Executive Order on Taiwan", kind: "gazette" }),
        usDoc({ id: "r2", title: "Taiwan trade statistics report", summary: "Quarterly trade data" }),
      ],
      dscaFms: [dscaItem({ publishedDate: "2026-10-01" })],
    });
    const routineCond = conditionOf(routine, "official-admin");
    expect(routineCond.observed).toBe(false);
    expect(routineCond.status).toBe("clear");
    expect(routineCond.detailKo).toContain("미 연방관보·공식문서 0건");
    expect(routineCond.detailKo).toContain("DSCA FMS 통보 0건");
    expect(DSCA_WINDOW_DAYS).toBe(30);

    // 최근 DSCA·최근 연방관보 문서 각각 단독으로도 관측된다
    const dscaOnly = taiwanRow({ ...base, news: [], usDocs: [], dscaFms: [dscaItem()] });
    expect(conditionOf(dscaOnly, "official-admin").observed).toBe(true);
    const docOnly = taiwanRow({ ...base, news: [], dscaFms: [], usDocs: [usDoc()] });
    expect(conditionOf(docOnly, "official-admin").observed).toBe(true);
  });

  it("정렬 — 관측 조건이 많은 화약고가 위, 같으면 미관측이 적은 쪽이 위", () => {
    const board = buildMilitaryPrepositioning(fullSnapshot());
    expect(board.rows[0]!.id).toBe("fp-taiwan-strait");
    for (let i = 1; i < board.rows.length; i += 1) {
      const prev = board.rows[i - 1]!;
      const cur = board.rows[i]!;
      expect(prev.observedCount).toBeGreaterThanOrEqual(cur.observedCount);
      if (prev.observedCount === cur.observedCount) {
        expect(prev.unknownCount).toBeLessThanOrEqual(cur.unknownCount);
      }
    }
  });

  it("전쟁사 반례 대조 프리셋 — 확전 사례와 불발 반례 3건(대만 1996·아브카이크 2019·솔레이마니 2020)이 함께 걸린다", () => {
    const row = taiwanRow(fullSnapshot());
    const preset = warHistoryPresetForFlashpoint(row, "ko");
    expect(preset.query).toContain("대만해협");
    expect(preset.query).toContain("5/5");
    expect(preset.noteKo).toContain("5/5 관측");
    // 기본 태그(봉쇄·집결·공중 타격) + 관측 조건 태그
    for (const tag of ["chokepoint_blockade", "troop_buildup", "air_missile_strike", "energy_shock", "expeditionary_supply"]) {
      expect(preset.tags).toContain(tag);
    }
    const result = matchWarHistoryAnalogs({ text: preset.query, tags: preset.tags });
    expect(result.mode).toBe("matched");
    const deescalated = result.compare.deescalated.map((m) => m.analog.id);
    expect(deescalated).toContain("taiwan-strait-1996");
    expect(deescalated).toContain("abqaiq-2019");
    expect(deescalated).toContain("soleimani-2020");
    expect(result.compare.escalated.length).toBeGreaterThan(0);

    // 관측 조건이 없어도 기본 태그만으로 반례 3건이 걸린다
    const emptyRow = buildMilitaryPrepositioning(emptyPrepositioningSnapshot(NOW)).rows.find((r) => r.id === "fp-taiwan-strait")!;
    const emptyPreset = warHistoryPresetForFlashpoint(emptyRow, "en");
    expect(emptyPreset.query).toContain("Taiwan Strait");
    expect(emptyPreset.query).toContain("0/5");
    const emptyResult = matchWarHistoryAnalogs({ text: emptyPreset.query, tags: emptyPreset.tags });
    expect(emptyResult.compare.deescalated.map((m) => m.analog.id)).toEqual(
      expect.arrayContaining(["taiwan-strait-1996", "abqaiq-2019", "soleimani-2020"]),
    );
  });

  it("신규 화약고의 전쟁사 반례 대조 프리셋은 화약고 이름과 지역별 신호 태그를 붙인다", () => {
    const board = buildMilitaryPrepositioning(emptyPrepositioningSnapshot(NOW));
    const byId = new Map(board.rows.map((r) => [r.id, r]));
    const cuba = warHistoryPresetForFlashpoint(byId.get("fp-cuba-caribbean")!, "ko");
    expect(cuba.query).toContain("쿠바·카리브해");
    expect(cuba.noteKo).toContain("0/5 관측");
    expect(cuba.tags).toEqual(expect.arrayContaining(["chokepoint_blockade", "troop_buildup", "air_missile_strike"]));

    const redSea = warHistoryPresetForFlashpoint(byId.get("fp-red-sea-bab-el-mandeb")!, "en");
    expect(redSea.query).toContain("Red Sea");
    expect(redSea.tags).toEqual(expect.arrayContaining(["chokepoint_blockade", "energy_shock", "gray_zone"]));

    const suwalki = warHistoryPresetForFlashpoint(byId.get("fp-suwalki-kaliningrad")!, "ko");
    expect(suwalki.query).toContain("수왈키 회랑");
    expect(suwalki.tags).toEqual(expect.arrayContaining(["alliance_tripwire", "gray_zone"]));

    const kashmir = warHistoryPresetForFlashpoint(byId.get("fp-kashmir-loc")!, "en");
    expect(kashmir.tags).toEqual(expect.arrayContaining(["nuclear_brinkmanship", "gray_zone"]));

    const drc = warHistoryPresetForFlashpoint(byId.get("fp-drc-great-lakes")!, "en");
    expect(drc.tags).toEqual(expect.arrayContaining(["sanction_export_control", "expeditionary_supply"]));

    const centralAsia = warHistoryPresetForFlashpoint(byId.get("fp-central-asia-caspian")!, "ko");
    expect(centralAsia.tags).toEqual(expect.arrayContaining(["energy_shock", "sanction_export_control"]));

    // 모든 신규 화약고 프리셋이 기본 태그를 포함하고, 태그 순서는 고정 순서를 따른다
    for (const id of ["fp-cuba-caribbean", "fp-red-sea-bab-el-mandeb", "fp-suwalki-kaliningrad", "fp-greenland-giuk", "fp-panama-canal", "fp-east-china-sea", "fp-kashmir-loc", "fp-south-caucasus", "fp-belarus-north", "fp-drc-great-lakes", "fp-central-asia-caspian"]) {
      const p = warHistoryPresetForFlashpoint(byId.get(id)!, "en");
      expect(p.tags, id).toEqual(expect.arrayContaining(["chokepoint_blockade", "troop_buildup", "air_missile_strike"]));
      expect(p.query, id).toContain(byId.get(id)!.nameEn);
    }
  });

  it("해안 화약고 지상 AIS 음영(0~1척·스테일)은 가짜 배 없이 UKMTO·NAVAREA·선사 우회로 교차 관측한다", () => {
    const base = fullSnapshot();
    const shadow = taiwanRow({
      ...base,
      exercises: [],
      navarea: [navarea(24.6, 119.4, "TAIWAN STRAIT firing")],
      ukmto: [ukmtoIncident(24.4, 119.6)],
      // 상선 1척(군함 0척) — 지상 AIS 음영
      ais: { "fp-taiwan-strait": [aisVessel(24.4, 119.6, { category: "commercial" })] },
      news: [
        newsItem({
          id: "rr1",
          title: "Hapag-Lloyd reroutes vessels around Taiwan Strait, suspending sailings",
          link: "https://www.reuters.com/world/asia-pacific/rr1",
        }),
      ],
    });
    const sea = conditionOf(shadow, "maritime-chokepoint");
    expect(sea.aisShadow).toBe(true);
    expect(sea.observed).toBe(true);
    expect(sea.detailKo).toContain("군함 0척");
    expect(sea.detailKo).toContain("지상 AIS 음영(1척) — 교차 관측");
    expect(sea.detailKo).toContain("선사 우회·중단 1건");
    expect(sea.detailKo).toContain("(NAVAREA·UKMTO·선사 우회·중단)");
    expect(sea.detailEn).toContain("terrestrial AIS shadow (1)");
    expect(sea.detailEn).toContain("carrier reroute/suspension 1");

    // 스테일 AIS — 척수가 있어도 음영으로 보고 교차 관측한다
    const stale = taiwanRow({
      ...base,
      exercises: [],
      navarea: [],
      ukmto: [],
      ais: { "fp-taiwan-strait": [aisVessel(24.4, 119.6), aisVessel(24.6, 119.8), aisVessel(24.2, 119.3)] },
      aisStale: { "fp-taiwan-strait": true },
      news: [],
    });
    const staleSea = conditionOf(stale, "maritime-chokepoint");
    expect(staleSea.aisShadow).toBe(true);
    expect(staleSea.detailKo).toContain("지상 AIS 갱신 지연(3척) — 교차 관측");

    // 척수가 넉넉하고 신선하면 음영이 아니다
    expect(conditionOf(taiwanRow(base), "maritime-chokepoint").aisShadow).toBeUndefined();
  });
});
