import { describe, expect, it, beforeEach } from "vitest";
import {
  buildCrinkOsintReport,
  CRINK_OSINT_DISCLAIMER_KO,
  CRINK_OSINT_NO_RECORD_KO,
  crinkTextMatchesTarget,
  resolveCrinkOsintTarget,
} from "@/lib/crinkOsintReport";
import {
  closeCrinkOsintReport,
  getCrinkOsintReportState,
  openCrinkOsintReport,
  resetCrinkOsintReport,
  subscribeCrinkOsintReport,
} from "@/lib/crinkOsintReportStore";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";

const NOW = Date.parse("2026-12-22T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function news(id: string, title: string, hoursAgo: number): NewsStreamItem {
  return {
    id,
    title,
    link: `https://example.com/${id}`,
    source: "Example Wire",
    pubDate: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
    theater: "global",
    trustTier: 2,
  };
}

function doc(id: string, title: string, hoursAgo: number): PolledDoc {
  return {
    id,
    issuerId: "dod",
    kind: "statement",
    weight: "normal",
    title,
    url: `https://example.com/doc/${id}`,
    publishedAt: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
    summary: "",
    tags: "",
    feed: "test",
    agency: "Department of Defense",
  };
}

function ukmto(id: string, lat: number, lng: number, hoursAgo: number): UkmtoIncidentPoint {
  return {
    id,
    incidentNumber: 1,
    incidentTypeName: "Attack",
    pinColour: null,
    lat,
    lng,
    region: "Persian Gulf",
    place: "Hormuz",
    vesselName: null,
    vesselType: null,
    detail: null,
    utcDateOfIncident: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
  };
}

function vessel(id: string, lat: number, lng: number, category: AisVessel["category"]): AisVessel {
  return {
    id,
    mmsi: id,
    shipName: `SHIP ${id}`,
    lat,
    lng,
    speedOverGround: 10,
    courseOverGround: 90,
    trueHeading: 90,
    timestamp: new Date(NOW).toISOString(),
    shipType: 35,
    shipTypeLabel: "military",
    category,
    militaryKind: category === "military" ? "destroyer" : null,
  };
}

function aircraft(id: string, lat: number, lng: number): MilitaryAircraft {
  return {
    id,
    hex: id,
    callsign: `CALL${id}`,
    registration: null,
    lat,
    lng,
    altitude: 30000,
    altitudeGeom: 30000,
    groundSpeed: 400,
    indicatedAirspeed: null,
    trueAirspeed: null,
    mach: null,
    track: 90,
    trackRate: null,
    roll: null,
    magHeading: 90,
    trueHeading: 90,
    baroRate: null,
    geomRate: null,
    squawk: null,
    emergency: null,
    type: "KC-135",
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
    role: "tanker",
  };
}

function poly(id: string, question: string): PolymarketMarket {
  return {
    id,
    eventId: "e1",
    eventSlug: "e1",
    eventTitle: question,
    question,
    tags: "",
    topic: "conflict",
    probability: 0.4,
    change24h: 0.05,
    volume24h: 1000,
    liquidity: 1000,
    endDate: null,
    daysToClose: null,
    tokenId: "t1",
    noTokenId: null,
    conditionId: null,
    url: `https://polymarket.com/event/${id}`,
    focus: null,
    theater: null,
    keywordIds: [],
  } as unknown as PolymarketMarket;
}

function kalshi(ticker: string, question: string): KalshiMarket {
  return {
    ticker,
    eventTicker: "E",
    seriesTicker: null,
    eventTitle: question,
    question,
    subtitle: null,
    topic: "conflict",
    category: null,
    probability: 0.2,
    priceBasis: "mid",
    yesBid: 0.2,
    yesAsk: 0.2,
    lastPrice: 0.2,
    volume24h: 100,
    openInterest: 100,
    closeTime: null,
    daysToClose: null,
    url: `https://kalshi.com/markets/${ticker}`,
  } as unknown as KalshiMarket;
}

describe("CRINK 7일 OSINT 보고서 — 대상 해석", () => {
  it("기지 id → 공개 제원·출처·한계 문구", () => {
    const t = resolveCrinkOsintTarget({ kind: "base", id: "cn-yulin" });
    expect(t).not.toBeNull();
    expect(t!.kind).toBe("base");
    expect(t!.nameEn).toContain("Yulin");
    expect(t!.sourceUrl).toMatch(/^https:\/\//);
    expect(t!.watchAis).toBe(true);
    expect(t!.watchAir).toBe(false);
    expect(t!.ukmtoApplicable).toBe(false);
  });

  it("해협 포인트 id(choke-hormuz) → 기존 해협 시드 제원", () => {
    const t = resolveCrinkOsintTarget({ kind: "chokepoint", id: "choke-hormuz" });
    expect(t).not.toBeNull();
    expect(t!.kind).toBe("chokepoint");
    expect(t!.nameKo).toContain("호르무즈");
    expect(t!.ukmtoApplicable).toBe(true);
    expect(t!.watchAis).toBe(true);
    const flow = t!.specs.find((s) => s.labelEn === "Oil flow");
    expect(flow?.valueKo).toContain("20.9");
  });

  it("CHOKEPOINTS 슬러그가 없는 보조 해협(choke-gibraltar)도 포인트 시드로 해석한다", () => {
    const t = resolveCrinkOsintTarget({ kind: "chokepoint", id: "choke-gibraltar" });
    expect(t).not.toBeNull();
    expect(t!.kind).toBe("chokepoint");
    expect(t!.ukmtoApplicable).toBe(true);
  });

  it("모르는 id는 null", () => {
    expect(resolveCrinkOsintTarget({ kind: "base", id: "nope" })).toBeNull();
    expect(resolveCrinkOsintTarget({ kind: "chokepoint", id: "nope" })).toBeNull();
  });
});

describe("CRINK 7일 OSINT 보고서 — 7일 창 집계", () => {
  const target = resolveCrinkOsintTarget({ kind: "base", id: "ru-severomorsk" })!;

  it("보도는 이름·별칭이 맞고 7일 안인 항목만 남긴다", () => {
    const report = buildCrinkOsintReport({
      target,
      now: NOW,
      news: [
        news("in-today", "Northern Fleet exercises near Severomorsk", 2),
        news("old-out", "Severomorsk news from 8 days ago", 8 * 24),
        news("unrelated", "Earthquake hits Chile", 1),
        news("ko-match", "세베로모르스크 기지 동향", 20),
      ],
      docs: [],
      ukmto: [],
      ais: [],
      aircraft: [],
      polymarket: [],
      kalshi: [],
    });
    expect(report.news.rows.map((r) => r.id)).toEqual(["in-today", "ko-match"]);
    expect(report.news.state).toBe("ok");
  });

  it("좌표가 있는 속보는 글이 달라도 반경 안이면 포함한다", () => {
    const near = { ...news("geo-near", "Unrelated headline", 1), lat: 69.05, lng: 33.4 } as NewsStreamItem;
    const far = { ...news("geo-far", "Unrelated headline", 1), lat: 10, lng: 10 } as NewsStreamItem;
    const report = buildCrinkOsintReport({
      target,
      now: NOW,
      news: [near, far],
      docs: [],
      ukmto: [],
      ais: [],
      aircraft: [],
      polymarket: [],
      kalshi: [],
    });
    expect(report.news.rows.map((r) => r.id)).toEqual(["geo-near"]);
  });

  it("자료 배열이 null이면 0건이 아니라 '미확인'(unavailable)이다", () => {
    const report = buildCrinkOsintReport({
      target,
      now: NOW,
      news: null,
      docs: null,
      ukmto: null,
      ais: null,
      aircraft: null,
      polymarket: null,
      kalshi: null,
    });
    expect(report.news.state).toBe("unavailable");
    expect(report.docs.state).toBe("unavailable");
    expect(report.markets.state).toBe("unavailable");
    expect(report.ais.state).toBe("unavailable");
  });

  it("받았는데 맞는 항목이 없으면 빈 rows + ok (화면은 '최근 7일 확인된 공개 기록 없음')", () => {
    const report = buildCrinkOsintReport({
      target,
      now: NOW,
      news: [],
      docs: [],
      ukmto: [],
      ais: [],
      aircraft: [],
      polymarket: [],
      kalshi: [],
    });
    expect(report.news.state).toBe("ok");
    expect(report.news.rows).toEqual([]);
    expect(CRINK_OSINT_NO_RECORD_KO).toBe("최근 7일 확인된 공개 기록 없음");
    expect(CRINK_OSINT_DISCLAIMER_KO).toBe("공개 좌표 기준 · 실시간 위협 평가 아님");
  });

  it("공식 문서는 7일 안이고 이름이 맞는 것만, 최신순", () => {
    const report = buildCrinkOsintReport({
      target,
      now: NOW,
      news: [],
      docs: [
        doc("d-old", "Statement on Severomorsk", 10 * 24),
        doc("d-new", "Severomorsk base statement", 5),
        doc("d-other", "Statement on Taiwan", 2),
      ],
      ukmto: [],
      ais: [],
      aircraft: [],
      polymarket: [],
      kalshi: [],
    });
    expect(report.docs.rows.map((r) => r.id)).toEqual(["d-new"]);
  });

  it("기지에는 UKMTO를 보지 않는다(null이어도 unavailable이 아니고 행 0)", () => {
    const report = buildCrinkOsintReport({
      target,
      now: NOW,
      news: [],
      docs: [],
      ukmto: [ukmto("u1", target.lat, target.lng, 3)],
      ais: [],
      aircraft: [],
      polymarket: [],
      kalshi: [],
    });
    expect(report.ukmto.rows).toEqual([]);
  });

  it("해협은 UKMTO 반경·7일 창 안만 세고 거리순 정렬 없이 최신순", () => {
    const choke = resolveCrinkOsintTarget({ kind: "chokepoint", id: "choke-hormuz" })!;
    const report = buildCrinkOsintReport({
      target: choke,
      now: NOW,
      news: [],
      docs: [],
      ukmto: [
        ukmto("near-new", 26.6, 56.3, 3),
        ukmto("near-old", 26.4, 56.1, 40),
        ukmto("far", 12.6, 43.3, 1), // 바브엘만데브 — 반경 밖
        ukmto("stale", 26.6, 56.3, 10 * 24), // 10일 전
      ],
      ais: [],
      aircraft: [],
      polymarket: [],
      kalshi: [],
    });
    expect(report.ukmto.rows.map((r) => r.id)).toEqual(["near-new", "near-old"]);
  });

  it("AIS — 해군 기지만 보고 반경 안 군함을 센다", () => {
    const report = buildCrinkOsintReport({
      target,
      now: NOW,
      news: [],
      docs: [],
      ukmto: [],
      ais: [
        vessel("m1", 69.07, 33.42, "military"),
        vessel("c1", 69.1, 33.5, "commercial"),
        vessel("far", 10, 10, "military"),
      ],
      aircraft: [aircraft("a1", 69.07, 33.42)],
      polymarket: [],
      kalshi: [],
    });
    expect(report.ais.total).toBe(2);
    expect(report.ais.military).toBe(1);
    expect(report.ais.rows[0].id).toBe("m1");
    // 공군 기지가 아니므로 항공 활동은 해당 없음
    expect(report.aircraft.applicable).toBe(false);
    expect(report.aircraft.rows).toEqual([]);
  });

  it("군용기 ADS-B는 공군 기지만 반경 안에서 센다", () => {
    const engels = resolveCrinkOsintTarget({ kind: "base", id: "ru-engels" })!;
    const report = buildCrinkOsintReport({
      target: engels,
      now: NOW,
      news: [],
      docs: [],
      ukmto: [],
      ais: [vessel("m1", 51.48, 46.21, "military")],
      aircraft: [aircraft("a1", 51.49, 46.22), aircraft("far", 10, 10)],
      polymarket: [],
      kalshi: [],
    });
    expect(report.aircraft.applicable).toBe(true);
    expect(report.aircraft.total).toBe(1);
    expect(report.aircraft.rows[0].callsign).toBe("CALLa1");
    expect(report.ais.applicable).toBe(false);
  });

  it("예측시장은 질문·제목이 이름과 맞는 것만, 폴리마켓 먼저 칼시 순", () => {
    const report = buildCrinkOsintReport({
      target,
      now: NOW,
      news: [],
      docs: [],
      ukmto: [],
      ais: [],
      aircraft: [],
      polymarket: [poly("p1", "Will Russia expand Severomorsk submarine fleet by March?"), poly("p2", "Will it rain in Paris?")],
      kalshi: [kalshi("K1", "Severomorsk port closure before 2027?")],
    });
    expect(report.markets.rows.map((r) => `${r.source}:${r.id}`)).toEqual(["polymarket:p1", "kalshi:K1"]);
    expect(report.markets.rows[0].probabilityPct).toBe(40);
    expect(report.markets.rows[0].change24hPct).toBe(5);
  });

  it("텍스트 대조는 3글자 미만 별칭을 무시한다", () => {
    const t = { nameKo: "원산", nameEn: "Wonsan", aliases: ["KP", "원산"] };
    expect(crinkTextMatchesTarget(t, "wonsan port activity")).toBe(true);
    expect(crinkTextMatchesTarget(t, "random kp news")).toBe(false);
  });
});

describe("CRINK OSINT 보고서 저장소", () => {
  beforeEach(() => resetCrinkOsintReport());

  it("열고 닫고 구독한다", () => {
    const seen: unknown[] = [];
    const unsub = subscribeCrinkOsintReport(() => seen.push(getCrinkOsintReportState()));
    expect(openCrinkOsintReport({ kind: "base", id: "cn-yulin" }, NOW)).toBe(true);
    expect(getCrinkOsintReportState()?.target).toEqual({ kind: "base", id: "cn-yulin" });
    expect(openCrinkOsintReport({ kind: "base", id: "  " }, NOW)).toBe(false);
    closeCrinkOsintReport();
    expect(getCrinkOsintReportState()).toBeNull();
    expect(seen.length).toBe(2);
    unsub();
  });
});
