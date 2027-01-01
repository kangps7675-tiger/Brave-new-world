import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import {
  MARKET_MOVE_MIN_PP,
  PRECONFLICT_AXES,
  PRECONFLICT_FLASHPOINTS,
  PRECONFLICT_WINDOW_HOURS,
  buildPreConflictConvergence,
  emptyPreConflictSnapshot,
  isMilitaryOrAirspaceTfr,
  isOfficialAlertText,
  isRumorText,
  pointInFlashpoint,
  preConflictFlashpointById,
  textHasKeyword,
  type PreConflictSnapshot,
} from "@/lib/preConflictConvergence";
import type { MilitaryAircraft } from "@/data/geoTypes";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { PolymarketListPayload } from "@/lib/polymarket/types";
import type { KalshiPayload } from "@/lib/kalshi/types";
import type { AirspaceAlert } from "@/lib/notam";
import type { NewsStreamItem } from "@/lib/news/types";

const NOW = Date.parse("2026-12-20T06:00:00Z");

function ac(lat: number, lng: number, callsign: string, extra: Partial<MilitaryAircraft> = {}): MilitaryAircraft {
  return { id: callsign, hex: "ae0001", callsign, lat, lng, ...extra } as unknown as MilitaryAircraft;
}

function exercise(
  lat: number | null,
  lng: number | null,
  title: string,
  active = true,
  extra: Partial<MilitaryExercise> = {},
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
    active,
    ingestedAt: "2026-12-19T00:00:00Z",
    ...extra,
  } as unknown as MilitaryExercise;
}

function navarea(
  lat: number,
  lng: number,
  hint: string,
  description = `NAVAREA warning ${hint}`,
): NavareaFeaturePoint {
  return {
    id: `nav-${hint}`,
    region: "XI",
    source: "jhod",
    date: "2026-12-19",
    areaHint: hint,
    description,
    geometryType: "Point",
    radiusNm: 10,
    lat,
    lng,
    geometry: { type: "Point", coordinates: [lng, lat] },
  } as unknown as NavareaFeaturePoint;
}

function tfrAlert(over: Partial<AirspaceAlert> & { lat: number; lng: number }): AirspaceAlert {
  const { lat, lng, ...rest } = over;
  return {
    id: `tfr-${lat}-${lng}-${over.category ?? "SECURITY"}`,
    kind: "tfr",
    category: "SECURITY",
    categoryLabel: "안보 구역",
    title: "TFR",
    summary: null,
    area: { name: null, state: null, center: null, lat, lng, radiusNm: 5 },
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
    ...rest,
  } as AirspaceAlert;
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
    counts: { events: markets.length, liveMarkets: markets.length, shown: markets.length, byTopic: { maritime: 0, conflict: markets.length, leadership: 0, other: 0 } },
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

function fullSnapshot(over: Partial<PreConflictSnapshot> = {}): PreConflictSnapshot {
  const hex = latLngToCell(24.5, 119.5, 4);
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
    now: NOW,
    adsbMil: { aircraft: [ac(24.6, 119.8, "RCH123"), ac(35.0, 135.0, "OUT1")], observedAt: "2026-12-20T05:40:00Z" },
    adsbEmergency: { aircraft: [ac(24.2, 119.1, "EMG1", { squawk: "7700" })], observedAt: "2026-12-20T05:40:00Z" },
    gpsJam: { date: "2026-12-19", cells: [{ hex, ratio: 0.15, level: "high", total: 20 }] },
    exercises: [exercise(24.5, 119.5, "PLA joint blockade drill"), exercise(24.5, 119.5, "Old drill", false)],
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
      markets: [{ ticker: "K-TW", question: "Taiwan blockade before 2027?", eventTitle: "Taiwan", probability: 0.3 }],
      counts: { events: 1, liveMarkets: 1, shown: 1, matched: 0, byTopic: { maritime: 0, conflict: 1, leadership: 0, other: 0 } },
      notes: [],
      matches: [],
    } as unknown as KalshiPayload,
    notam: [],
    news: [
      newsItem({
        id: "n1",
        title: "US embassy urges citizens to leave Taiwan as airspace closed",
        publisher: "Reuters",
        trustTier: 1,
      }),
    ],
    ...over,
  };
}

describe("preConflictConvergence — 화약고 동시 징후 레이더", () => {
  it("화약고 21곳과 6개 축을 정의하고, 예측 점수 문구를 만들지 않는다", () => {
    expect(PRECONFLICT_FLASHPOINTS).toHaveLength(21);
    expect(PRECONFLICT_AXES).toHaveLength(6);
    const ids = PRECONFLICT_FLASHPOINTS.map((f) => f.id);
    for (const id of [
      "fp-taiwan-strait",
      "fp-korea-nll",
      "fp-moldova",
      "fp-balkans",
      "fp-lac",
      "fp-south-china-sea",
      "fp-arctic",
      "fp-venezuela",
      "fp-sahel",
      "fp-baltic",
      "fp-cuba-caribbean",
      "fp-red-sea-bab-el-mandeb",
      "fp-suwalki-kaliningrad",
      "fp-greenland-giuk",
      "fp-panama-canal",
      "fp-east-china-sea",
      "fp-kashmir-loc",
      "fp-south-caucasus",
      "fp-belarus-north",
      "fp-drc-great-lakes",
      "fp-central-asia-caspian",
    ]) {
      expect(ids).toContain(id);
      expect(preConflictFlashpointById(id)?.boxes.length).toBeGreaterThan(0);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("신규 11개 화약고는 대표 좌표를 bbox 안에 두고, 한/영 이름·키워드·짧은 단어 오탐 방지를 갖춘다", () => {
    const NEW_IDS = [
      "fp-cuba-caribbean",
      "fp-red-sea-bab-el-mandeb",
      "fp-suwalki-kaliningrad",
      "fp-greenland-giuk",
      "fp-panama-canal",
      "fp-east-china-sea",
      "fp-kashmir-loc",
      "fp-south-caucasus",
      "fp-belarus-north",
      "fp-drc-great-lakes",
      "fp-central-asia-caspian",
    ];
    for (const id of NEW_IDS) {
      const fp = preConflictFlashpointById(id)!;
      expect(fp.nameKo.length, id).toBeGreaterThan(2);
      expect(fp.nameEn.length, id).toBeGreaterThan(2);
      expect(fp.placeKo.length, id).toBeGreaterThan(1);
      expect(fp.placeEn.length, id).toBeGreaterThan(1);
      expect(fp.keywords.length, id).toBeGreaterThanOrEqual(10);
      expect(fp.boxes.some((b) => fp.lat >= b.minLat && fp.lat <= b.maxLat && fp.lng >= b.minLng && fp.lng <= b.maxLng), id).toBe(true);
      // 너무 짧은 일반 단어 금지 — 영문은 3자 이상, 한글 고유명사는 2자 이상
      for (const kw of fp.keywords) {
        const isAscii = /^[a-z0-9][a-z0-9 .'-]*$/.test(kw);
        expect(kw.trim().length, `${id}:${kw}`).toBeGreaterThanOrEqual(isAscii ? 3 : 2);
      }
    }
    const has = (id: string, text: string) => textHasKeyword(text, preConflictFlashpointById(id)!.keywords) !== null;
    expect(has("fp-cuba-caribbean", "US Marines to train at Guantanamo as Cuba pressure rises")).toBe(true);
    expect(has("fp-cuba-caribbean", "관타나모 해병대 파견 보도")).toBe(true);
    expect(has("fp-red-sea-bab-el-mandeb", "Houthis threaten Jeddah and Saudi Red Sea ports")).toBe(true);
    expect(has("fp-suwalki-kaliningrad", "NATO watches the Suwalki Gap and Kaliningrad")).toBe(true);
    expect(has("fp-greenland-giuk", "Greenland seeks a permanent NATO mission")).toBe(true);
    expect(has("fp-panama-canal", "Panama rejects US claim of canal control")).toBe(true);
    expect(has("fp-east-china-sea", "China Coast Guard ships near Senkaku for 57 days")).toBe(true);
    expect(has("fp-kashmir-loc", "India and Pakistan summon diplomats over border incident")).toBe(true);
    expect(has("fp-south-caucasus", "Armenia and Azerbaijan sign TRIPP corridor declaration")).toBe(true);
    expect(has("fp-belarus-north", "Ukraine border guards see no strike group forming in Belarus")).toBe(true);
    expect(has("fp-drc-great-lakes", "M23 fighters control Rubaya coltan mine in Congo")).toBe(true);
    expect(has("fp-central-asia-caspian", "EU transit ban pushes Central Asia cargo to the Caspian route")).toBe(true);
    expect(has("fp-cuba-caribbean", "Taiwan semiconductor exports rise")).toBe(false);
    expect(has("fp-kashmir-loc", "Korea DMZ talks resume")).toBe(false);
    expect(has("fp-panama-canal", "Colon cancer screening rises")).toBe(false);
  });

  it("신규 화약고의 BGP 감시 국가와 내륙 화약고를 정확히 나눈다", () => {
    expect(preConflictFlashpointById("fp-suwalki-kaliningrad")?.bgpCountries).toEqual(["RU"]);
    expect(preConflictFlashpointById("fp-belarus-north")?.bgpCountries).toEqual(["UA", "RU"]);
    expect(preConflictFlashpointById("fp-east-china-sea")?.bgpCountries).toEqual(["TW"]);
    for (const id of [
      "fp-cuba-caribbean",
      "fp-red-sea-bab-el-mandeb",
      "fp-greenland-giuk",
      "fp-panama-canal",
      "fp-kashmir-loc",
      "fp-south-caucasus",
      "fp-drc-great-lakes",
      "fp-central-asia-caspian",
    ]) {
      expect(preConflictFlashpointById(id)?.bgpCountries, id).toBeUndefined();
    }
  });

  it("6축 정상 집계 — 대만해협에서 모든 실제 관측이 잡히고 근거가 붙는다", () => {
    const radar = buildPreConflictConvergence(fullSnapshot());
    const row = radar.rows.find((r) => r.id === "fp-taiwan-strait")!;
    expect(row.activeCount).toBe(6);
    expect(row.unknownCount).toBe(0);
    expect(row.clearCount).toBe(0);
    expect(radar.rows[0]!.id).toBe("fp-taiwan-strait");

    const byId = Object.fromEntries(row.axes.map((a) => [a.id, a]));
    // 1) 군용기·비상 스쿽 — 구역 밖 기체(OUT1)는 세지 않는다
    expect(byId["military-air"].state).toBe("active");
    expect(byId["military-air"].detailKo).toContain("군용기 1대");
    expect(byId["military-air"].detailKo).toContain("비상 스쿽 1대");
    expect(byId["military-air"].evidence.some((e) => e.labelKo.includes("RCH123"))).toBe(true);
    expect(byId["military-air"].evidence.some((e) => e.labelKo.includes("OUT1"))).toBe(false);
    // 2) GPS 재밍
    expect(byId["gps-jam"].state).toBe("active");
    expect(byId["gps-jam"].detailKo).toContain("1개");
    expect(byId["gps-jam"].detailKo).toContain("15%");
    // 3) 훈련·NAVAREA — 비활성 훈련은 빼고, 유효 훈련 1·경고 1
    expect(byId["exercise-navarea"].state).toBe("active");
    expect(byId["exercise-navarea"].detailKo).toContain("유효 훈련 1건");
    expect(byId["exercise-navarea"].detailKo).toContain("NAVAREA 경고 1건");
    expect(byId["exercise-navarea"].evidence.some((e) => e.labelKo.includes("Old drill"))).toBe(false);
    // 4) BGP·에너지 시설 이상
    expect(byId["cyber-grid"].state).toBe("active");
    expect(byId["cyber-grid"].detailKo).toContain("BGP 경보 1국");
    expect(byId["cyber-grid"].detailKo).toContain("에너지 시설 이상 1건");
    // 5) 예측시장 — 8%p만 활성, 1%p는 활성 아님
    expect(byId["market-move"].state).toBe("active");
    expect(byId["market-move"].evidence).toHaveLength(1);
    expect(byId["market-move"].evidence[0]!.labelKo).toContain("+8%p");
    expect(byId["market-move"].detailKo).toContain("Kalshi 마켓 1개");
    // 6) 대피령·영공 폐쇄 — Tier 1 매칭
    expect(byId["official-alert"].state).toBe("active");
    expect(byId["official-alert"].evidence[0]!.url).toBe("https://example.org/n1");
    expect(byId["official-alert"].evidence[0]!.source).toBe("Reuters");
  });

  it("자료가 하나도 없으면 0이 아니라 6축 모두 확인 불가(unknown)로 적는다", () => {
    const radar = buildPreConflictConvergence(emptyPreConflictSnapshot(NOW));
    expect(radar.rows).toHaveLength(21);
    for (const row of radar.rows) {
      expect(row.activeCount).toBe(0);
      expect(row.unknownCount).toBe(6);
      expect(row.clearCount).toBe(0);
      expect(row.axes.every((a) => a.state === "unknown")).toBe(true);
    }
  });

  it("일부 API만 실패해도 실패한 축만 unknown으로 분리하고, 받은 축은 0(clear)으로 판정한다", () => {
    const snap = fullSnapshot({
      adsbMil: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
      adsbEmergency: { aircraft: [], observedAt: "2026-12-20T05:40:00Z" },
      gpsJam: { date: "2026-12-19", cells: [] },
      exercises: [],
      navarea: [],
      bgpRouting: null, // BGP 실패
      energyAnomalies: [],
      polymarket: polymarketPayload([polyMarket("tw-2", "Will Taiwan and China meet before 2027?", 0.01)]),
      notam: null,
      news: [newsItem({ id: "n2", title: "Taiwan exports beat forecasts", trustTier: 1 })],
    } as unknown as Partial<PreConflictSnapshot>);
    const row = buildPreConflictConvergence(snap).rows.find((r) => r.id === "fp-taiwan-strait")!;
    const byId = Object.fromEntries(row.axes.map((a) => [a.id, a]));
    // 자료를 받았고 잡힌 것이 없으면 clear(0)
    expect(byId["military-air"].state).toBe("clear");
    expect(byId["gps-jam"].state).toBe("clear");
    expect(byId["exercise-navarea"].state).toBe("clear");
    expect(byId["market-move"].state).toBe("clear");
    expect(byId["official-alert"].state).toBe("clear");
    // BGP를 못 받았으니 사이버·BGP 축은 0이 아니라 unknown
    expect(byId["cyber-grid"].state).toBe("unknown");
    expect(byId["cyber-grid"].detailKo).toContain("BGP 미수신");
    expect(row.unknownCount).toBe(1);
    expect(row.clearCount).toBe(5);
    expect(row.activeCount).toBe(0);
  });

  it("BGP 감시 국가 밖 화약고는 사이버·BGP 축을 0으로 적지 않고 확인 불가로 남긴다", () => {
    const snap = fullSnapshot({
      adsbMil: { aircraft: [], observedAt: null },
      adsbEmergency: { aircraft: [], observedAt: null },
      gpsJam: { date: "2026-12-19", cells: [] },
      exercises: [],
      navarea: [],
      energyAnomalies: [],
      polymarket: polymarketPayload([polyMarket("md-1", "Will Moldova reunite with Transnistria?", 0.01)]),
      news: [newsItem({ id: "n3", title: "Moldova energy talks continue", trustTier: 1, theater: "russia-ukraine" })],
    });
    const row = buildPreConflictConvergence(snap).rows.find((r) => r.id === "fp-moldova")!;
    const cyber = row.axes.find((a) => a.id === "cyber-grid")!;
    expect(cyber.state).toBe("unknown");
    expect(cyber.detailKo).toContain("감시 국가 밖");
    expect(cyber.detailKo).toContain("에너지 시설 이상 0건");
  });

  it("Tier 3·루머·오래된 보도는 대피령·영공 폐쇄 축을 켜지 않는다", () => {
    const base = fullSnapshot({
      adsbMil: { aircraft: [], observedAt: null },
      adsbEmergency: { aircraft: [], observedAt: null },
      gpsJam: { date: "2026-12-19", cells: [] },
      exercises: [],
      navarea: [],
      energyAnomalies: [],
      bgpRouting: { ...(fullSnapshot().bgpRouting as BgpRoutingPayload), countries: [] } as unknown as BgpRoutingPayload,
      polymarket: polymarketPayload([polyMarket("tw-2", "Will Taiwan and China meet before 2027?", 0.01)]),
      notam: [],
    });
    const cases: NewsStreamItem[][] = [
      // Tier 3 매체 — 문구가 완벽해도 제외
      [newsItem({ id: "t3", title: "Embassy urges citizens to leave Taiwan as airspace closed", trustTier: 3, publisher: "Random Blog" })],
      // Tier 1이어도 루머 표시가 있으면 제외
      [newsItem({ id: "rumor", title: "Rumor: Taiwan airspace closed and embassy tells citizens to leave", trustTier: 1 })],
      // Tier 1·48시간 밖
      [newsItem({ id: "old", title: "Taiwan airspace closed, citizens told to evacuate", pubDate: "2026-12-17T00:00:00Z", trustTier: 1 })],
      // Tier 1·지역은 맞지만 공식 경보 문구가 없음
      [newsItem({ id: "plain", title: "Taiwan semiconductor exports rise in December", trustTier: 1 })],
      // Tier 1·다른 지역
      [newsItem({ id: "other", title: "Embassy urges citizens to leave Moldova", trustTier: 1, theater: "russia-ukraine" })],
    ];
    for (const news of cases) {
      const row = buildPreConflictConvergence({ ...base, news }).rows.find((r) => r.id === "fp-taiwan-strait")!;
      const alert = row.axes.find((a) => a.id === "official-alert")!;
      expect(alert.state, news[0]!.id).toBe("clear");
      expect(alert.evidence, news[0]!.id).toHaveLength(0);
    }
  });

  it("예측시장 임계값(±5%p) 경계 — 4%p는 없음, 5%p는 활성", () => {
    expect(MARKET_MOVE_MIN_PP).toBe(5);
    const withMove = (change: number) =>
      buildPreConflictConvergence(
        fullSnapshot({
          adsbMil: { aircraft: [], observedAt: null },
          adsbEmergency: { aircraft: [], observedAt: null },
          gpsJam: { date: "2026-12-19", cells: [] },
          exercises: [],
          navarea: [],
          energyAnomalies: [],
          news: [newsItem({ id: "n", title: "Taiwan exports rise", trustTier: 1 })],
          polymarket: polymarketPayload([polyMarket("tw-x", "Will China blockade Taiwan in 2027?", change)]),
        }),
      ).rows.find((r) => r.id === "fp-taiwan-strait")!.axes.find((a) => a.id === "market-move")!;
    expect(withMove(0.04).state).toBe("clear");
    expect(withMove(-0.05).state).toBe("active");
    expect(withMove(-0.05).detailKo).toContain("5%p");
  });

  it("해당 권역 마켓이 예측시장 목록에 없으면 0이 아니라 확인 불가로 적는다", () => {
    const row = buildPreConflictConvergence(
      fullSnapshot({ polymarket: polymarketPayload([polyMarket("other", "Will the US cut rates in January?", 0.2)]) }),
    ).rows.find((r) => r.id === "fp-taiwan-strait")!;
    const market = row.axes.find((a) => a.id === "market-move")!;
    expect(market.state).toBe("unknown");
    expect(market.detailKo).toContain("목록에 없음");
  });

  it("유동성이 얇은 마켓의 ±20%p 급변은 화약고 급변 트리거에서 빼고 제외 수를 적는다", () => {
    const thin = { ...polyMarket("tw-thin", "Will China blockade Taiwan in 2027?", 0.2), volume24h: 500, liquidity: 200 };
    const axis = buildPreConflictConvergence(
      fullSnapshot({
        adsbMil: { aircraft: [], observedAt: null },
        adsbEmergency: { aircraft: [], observedAt: null },
        gpsJam: { date: "2026-12-19", cells: [] },
        exercises: [],
        navarea: [],
        energyAnomalies: [],
        polymarket: polymarketPayload([thin]),
      }),
    ).rows.find((r) => r.id === "fp-taiwan-strait")!.axes.find((a) => a.id === "market-move")!;
    expect(axis.state).toBe("unknown");
    expect(axis.detailKo).toContain("유동성 확인 가능한 마켓 없음");
    expect(axis.detailKo).toContain("유동성 얇아 제외 1개");
  });

  it("유동성이 충분한 마켓은 그대로 세고, 섞여 있으면 얇은 것만 빼고 나머지 급변을 적는다", () => {
    const thin = { ...polyMarket("tw-thin", "Will China blockade Taiwan in 2027?", 0.2), volume24h: 500, liquidity: 200 };
    const liquid = polyMarket("tw-liquid", "Will China blockade Taiwan in 2027?", -0.08);
    const axis = buildPreConflictConvergence(
      fullSnapshot({
        adsbMil: { aircraft: [], observedAt: null },
        adsbEmergency: { aircraft: [], observedAt: null },
        gpsJam: { date: "2026-12-19", cells: [] },
        exercises: [],
        navarea: [],
        energyAnomalies: [],
        polymarket: polymarketPayload([thin, liquid]),
      }),
    ).rows.find((r) => r.id === "fp-taiwan-strait")!.axes.find((a) => a.id === "market-move")!;
    expect(axis.state).toBe("active");
    expect(axis.evidence).toHaveLength(1);
    expect(axis.evidence[0]!.labelKo).toContain("−8%p");
    expect(axis.detailKo).toContain("유동성 얇아 제외 1개");
  });

  it("영문 낱말 경계 — 나이지리아(nigeria)가 사헬 키워드 niger에 걸리지 않는다", () => {
    const sahel = preConflictFlashpointById("fp-sahel")!;
    expect(textHasKeyword("Nigeria sends envoy to talks", sahel.keywords)).toBeNull();
    expect(textHasKeyword("Niger junta expels envoy", sahel.keywords)).toBe("niger");
    expect(textHasKeyword("수단 정부군과 RSF 충돌", sahel.keywords)).toBe("수단");
  });

  it("루머·공식 경보 문구 판별", () => {
    expect(isRumorText("Rumors of a coup")).toBe(true);
    expect(isRumorText("미확인 보도")).toBe(true);
    expect(isRumorText("US embassy urges citizens to leave")).toBe(false);
    expect(isOfficialAlertText("Airspace closed after missile test")).toBe(true);
    expect(isOfficialAlertText("대사관, 자국민 대피 권고")).toBe(true);
    expect(isOfficialAlertText("US embassy urges citizens to leave Taiwan")).toBe(true);
    expect(isOfficialAlertText("Taiwan airspace closed, flights suspended")).toBe(true);
    expect(isOfficialAlertText("Taiwan exports rise in December")).toBe(false);
    // 중-2 — 「대피·evacuate·travel advisory·NOTAM」 맨낱말로는 공식 경보가 아니다
    expect(isOfficialAlertText("Taiwan tourists evacuate after typhoon")).toBe(false);
    expect(isOfficialAlertText("US issues travel advisory for Taiwan")).toBe(false);
    expect(isOfficialAlertText("FAA issues NOTAM for stadium TFR in Miami")).toBe(false);
  });

  it("NOTAM이 구역 안 활성 경보면 대피령 축에 근거로 붙는다", () => {
    const alert: AirspaceAlert = {
      id: "tfr-1",
      kind: "tfr",
      category: "SECURITY",
      categoryLabel: "안보 구역",
      title: "TFR over 24.5N 119.5E",
      summary: null,
      area: { name: null, state: null, center: null, lat: 24.5, lng: 119.5, radiusNm: 5 },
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
    };
    const snap = fullSnapshot({ news: [], notam: [alert] });
    const axis = buildPreConflictConvergence(snap)
      .rows.find((r) => r.id === "fp-taiwan-strait")!
      .axes.find((a) => a.id === "official-alert")!;
    expect(axis.state).toBe("active");
    expect(axis.evidence[0]!.source).toBe("FAA TFR · NAS Status");
    expect(PRECONFLICT_WINDOW_HOURS).toBe(48);
  });

  it("정렬 — 활성 축이 많은 화약고가 위, 같으면 확인 불가가 적은 화약고가 위", () => {
    const radar = buildPreConflictConvergence(fullSnapshot());
    for (let i = 1; i < radar.rows.length; i += 1) {
      const prev = radar.rows[i - 1]!;
      const cur = radar.rows[i]!;
      expect(prev.activeCount).toBeGreaterThanOrEqual(cur.activeCount);
      if (prev.activeCount === cur.activeCount) expect(prev.unknownCount).toBeLessThanOrEqual(cur.unknownCount);
    }
  });
});

describe("중-1 화약고 「훈련·NAVAREA」 축 — 평범한 항행경보·뉴스 파생·국가 대표점 차단", () => {
  function axisOf(snap: PreConflictSnapshot, fpId = "fp-taiwan-strait") {
    const row = buildPreConflictConvergence(snap).rows.find((r) => r.id === fpId)!;
    return { row, axis: row.axes.find((a) => a.id === "exercise-navarea")! };
  }

  function quietSnapshot(over: Partial<PreConflictSnapshot> = {}): PreConflictSnapshot {
    return fullSnapshot({
      adsbMil: { aircraft: [], observedAt: null },
      adsbEmergency: { aircraft: [], observedAt: null },
      gpsJam: { date: "2026-12-19", cells: [] },
      exercises: [],
      navarea: [],
      bgpRouting: null,
      energyAnomalies: [],
      polymarket: polymarketPayload([polyMarket("tw-2", "Will Taiwan and China meet before 2027?", 0.01)]),
      notam: null,
      news: [newsItem({ id: "plain", title: "Taiwan exports beat forecasts", trustTier: 1 })],
      ...over,
    } as unknown as Partial<PreConflictSnapshot>);
  }

  it("평범한 in-force NAVAREA(케이블·공사, 상투어 EXERCISE EXTREME CAUTION 포함)는 축을 켜지 않는다", () => {
    const plain = navarea(
      24.6,
      119.4,
      "CABLE OPERATIONS",
      "TAIWAN STRAIT CABLE LAYING OPERATIONS IN AREA. VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION.",
    );
    expect(axisOf(quietSnapshot({ navarea: [plain] })).axis.state).toBe("clear");
  });

  it("뉴스 파생 news-ex-* 훈련은 수렴 축을 켜지 않는다", () => {
    const derived = exercise(24.5, 119.5, "PLA joint blockade drill", true, { id: "news-ex-deadbeef" });
    expect(axisOf(quietSnapshot({ exercises: [derived] })).axis.state).toBe("clear");
  });

  it("국가 대표점 좌표(대만 23.7, 120.9) 훈련은 켜지 않는다 — 검증 시드·공식 NAVAREA·구체 지명은 통과", () => {
    const genericCenter = exercise(23.7, 120.9, "PLA exercise", true, { id: "ex-country-center" });
    expect(axisOf(quietSnapshot({ exercises: [genericCenter] })).axis.state).toBe("clear");

    // 검증 시드(curated-ex-*)는 국가 대표점 좌표여도 인정한다
    const verifiedSeed = exercise(23.7, 120.9, "대만 연례 '한광훈련' (2026)", true, {
      id: "curated-ex-han-kuang-2026",
    });
    expect(axisOf(quietSnapshot({ exercises: [verifiedSeed] })).axis.state).toBe("active");

    // 공식 NAVAREA(navarea-ex-*)와 구체 지명 훈련도 통과한다
    const officialNavarea = exercise(24.6, 119.4, "NAVAREA XI · TAIWAN STRAIT firing", true, {
      id: "navarea-ex-6/1403",
    });
    expect(axisOf(quietSnapshot({ exercises: [officialNavarea] })).axis.state).toBe("active");
    const specificSite = exercise(24.5, 119.5, "PLA joint blockade drill");
    expect(axisOf(quietSnapshot({ exercises: [specificSite] })).axis.state).toBe("active");
  });

  it("보안·군사 NAVAREA(사격·미사일·군사 통제구역)는 계속 통과한다", () => {
    expect(axisOf(quietSnapshot({ navarea: [navarea(24.6, 119.4, "TAIWAN STRAIT firing")] })).axis.state).toBe(
      "active",
    );
    // 민간 공사 문구가 있어도 실사격·훈련 표지가 있으면 통과한다
    const firing = navarea(
      24.6,
      119.4,
      "FIRING AREA",
      "GUNNERY EXERCISE IN TAIWAN STRAIT. VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION.",
    );
    expect(axisOf(quietSnapshot({ navarea: [firing] })).axis.state).toBe("active");
  });

  it("연쇄 차단 — 평범한 NAVAREA 1건 + 군용기 1대 + GPS 재밍 1셀은 2축이라 수렴 3축(초긴급)이 아니다", () => {
    const hex = latLngToCell(24.5, 119.5, 4);
    const snap = quietSnapshot({
      adsbMil: { aircraft: [ac(24.6, 119.8, "RCH123")], observedAt: "2026-12-20T05:40:00Z" },
      gpsJam: { date: "2026-12-19", cells: [{ hex, ratio: 0.15, level: "high", total: 20 }] },
      navarea: [
        navarea(
          24.6,
          119.4,
          "CABLE OPERATIONS",
          "CABLE LAYING OPERATIONS IN AREA. VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION.",
        ),
      ],
    });
    const { row, axis } = axisOf(snap);
    expect(axis.state).toBe("clear");
    expect(row.activeCount).toBe(2);
  });
});

describe("중-2 화약고 「공식 경보」 축 — 일반 여행경보·마이애미 TFR 분리", () => {
  // 보도 피드가 비어 있으면 축이 unknown 이 되므로, 경보 문구가 없는 Tier 1 보도를 하나 둔다
  const plainNews = [newsItem({ id: "plain", title: "Taiwan exports rise in December", trustTier: 1 })];

  function officialAxis(snap: PreConflictSnapshot, fpId: string) {
    const row = buildPreConflictConvergence(snap).rows.find((r) => r.id === fpId)!;
    return row.axes.find((a) => a.id === "official-alert")!;
  }

  it("일반 여행경보·단순 대피 보도는 축을 켜지 않고, 대사관 철수 권고는 정상 통과한다", () => {
    for (const title of [
      "Taiwan tourists evacuate after typhoon",
      "US issues travel advisory for Taiwan",
      "FAA issues NOTAM for stadium TFR in Miami",
    ]) {
      const axis = officialAxis(
        fullSnapshot({ news: [newsItem({ id: "x", title, trustTier: 1 })], notam: [] }),
        "fp-taiwan-strait",
      );
      expect(axis.state, title).toBe("clear");
    }
    const ok = officialAxis(
      fullSnapshot({
        news: [newsItem({ id: "ok", title: "US embassy urges citizens to leave Taiwan", trustTier: 1 })],
        notam: [],
      }),
      "fp-taiwan-strait",
    );
    expect(ok.state).toBe("active");
  });

  it("쿠바 화약고 박스는 미국 마이애미를 덮지 않는다 — 마이애미 TFR 은 쿠바 경보가 아니다", () => {
    const cuba = preConflictFlashpointById("fp-cuba-caribbean")!;
    expect(pointInFlashpoint(25.76, -80.19, cuba)).toBe(false); // Miami
    expect(pointInFlashpoint(24.55, -81.8, cuba)).toBe(false); // Key West
    expect(pointInFlashpoint(23.11, -82.37, cuba)).toBe(true); // Havana
    expect(pointInFlashpoint(19.9, -75.2, cuba)).toBe(true); // Guantánamo

    const miamiStadium = tfrAlert({
      lat: 25.76,
      lng: -80.19,
      category: "SPECIAL",
      title: "STADIUM TFR over Miami, FL",
    });
    const miamiSecurity = tfrAlert({ lat: 25.76, lng: -80.19, category: "SECURITY", title: "TFR over Miami, FL" });
    for (const alert of [miamiStadium, miamiSecurity]) {
      const axis = officialAxis(fullSnapshot({ news: plainNews, notam: [alert] }), "fp-cuba-caribbean");
      expect(axis.state, alert.title).toBe("clear");
    }

    // 쿠바 본토 안 군사·안보 TFR 은 켜진다
    const cubaTfr = tfrAlert({ lat: 22.1, lng: -80.4, category: "SECURITY", title: "TFR over Cienfuegos, Cuba" });
    const cubaAxis = officialAxis(fullSnapshot({ news: plainNews, notam: [cubaTfr] }), "fp-cuba-caribbean");
    expect(cubaAxis.state).toBe("active");
    expect(cubaAxis.evidence[0]!.source).toBe("FAA TFR · NAS Status");
  });

  it("경기장·VIP·재난 TFR 은 구역 안이어도 공식 경보가 아니고, 군사 TFR·안보 TFR 은 통과한다", () => {
    const stadium = tfrAlert({ lat: 24.5, lng: 119.5, category: "SPECIAL", title: "STADIUM TFR over Taipei" });
    const vip = tfrAlert({ lat: 24.5, lng: 119.5, category: "VIP", title: "VIP movement TFR" });
    const hazard = tfrAlert({ lat: 24.5, lng: 119.5, category: "HAZARDS", title: "WILDFIRE TFR" });
    const groundStop: AirspaceAlert = {
      ...tfrAlert({ lat: 24.5, lng: 119.5, category: "ground-stop" }),
      kind: "airport-status",
      title: "Ground Stop at airport",
      categoryLabel: "Ground Stop (출발·도착 중지)",
      source: "faa-nas-status",
    };
    for (const alert of [stadium, vip, hazard, groundStop]) {
      expect(isMilitaryOrAirspaceTfr(alert), alert.title).toBe(false);
      const axis = officialAxis(fullSnapshot({ news: plainNews, notam: [alert] }), "fp-taiwan-strait");
      expect(axis.state, alert.title).toBe("clear");
    }
    const militarySpecial = tfrAlert({
      lat: 24.5,
      lng: 119.5,
      category: "SPECIAL",
      title: "MILITARY OPERATIONS AREA",
    });
    expect(isMilitaryOrAirspaceTfr(militarySpecial)).toBe(true);
    expect(officialAxis(fullSnapshot({ news: plainNews, notam: [militarySpecial] }), "fp-taiwan-strait").state).toBe(
      "active",
    );
  });
});
