import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrossVerifyBadges, DossierCrossVerify } from "@/components/globe/DossierCrossVerify";
import type { StackItem } from "@/lib/incidentStack/build";
import type { DossierSignalSet } from "@/lib/dossierSignals";
import { buildCrossVerify } from "@/lib/dossierCrossVerify";

const T0 = Date.parse("2026-12-06T12:00:00Z");

function item(patch: Partial<StackItem> = {}): StackItem {
  return {
    id: "liveua:render",
    source: "liveua",
    at: T0,
    title: "Airstrike hits ammunition depot; 양측이 휴전에 합의했다",
    place: "syria",
    lat: 34.73,
    lng: 36.72,
    sea: null,
    ...patch,
  };
}

function signals(): DossierSignalSet {
  return {
    heat: {
      count: 3,
      maxFrp: 12.4,
      nearestKm: 3.2,
      nearestAt: T0 - 3_600_000,
      items: [{ lat: 34.74, lng: 36.73, km: 3.2, frp: 12.4, confidence: "h", at: T0 - 3_600_000, satellite: "VIIRS" }],
      radiusKm: 30,
      windowHours: 24,
    },
    navarea: [],
    outages: [],
    matched: true,
    loaded: { fires: true, navarea: true, outages: true },
  };
}

describe("DossierCrossVerify 렌더", () => {
  it("블록·축·원문 자리를 모두 그린다", () => {
    const result = buildCrossVerify({
      item: item(),
      signals: signals(),
      quakes: [
        {
          id: "us1",
          mag: 3.1,
          depthKm: 8.2,
          at: T0 - 7_200_000,
          lat: 34.75,
          lng: 36.74,
          place: "12 km NE of Homs, Syria",
          url: "https://earthquake.usgs.gov/earthquakes/eventpage/us1",
          type: "explosion",
          title: "M 3.1",
        },
      ],
      countriesKnown: false,
      lang: "ko",
    });
    const html = renderToStaticMarkup(
      React.createElement("div", null, [
        React.createElement(CrossVerifyBadges, { key: "badges", en: false, result }),
        React.createElement(DossierCrossVerify, { key: "body", en: false, result }),
      ]),
    );
    expect(html).toContain("data-dossier-crossverify");
    expect(html).toContain("data-cross-block=\"statement\"");
    expect(html).toContain("data-cross-block=\"strike\"");
    expect(html).toContain("data-cross-axis=\"firms\"");
    expect(html).toContain("data-cross-axis=\"usgs\"");
    expect(html).toContain("원문 보기");
    expect(html).toContain("원문 없음");
    expect(html).toContain("기록");
    expect(html).toContain("발언·현장 엇박자");
  });

  it("결과가 없으면 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      React.createElement(DossierCrossVerify, { en: false, result: null }),
    );
    expect(html).toBe("");
  });

  it("확인 중이면 한 줄만 남긴다", () => {
    const html = renderToStaticMarkup(
      React.createElement(DossierCrossVerify, { en: true, result: null, loading: true }),
    );
    expect(html).toContain("checking sensors");
  });

  it("비상신호 축을 그리고 미국 밖 사건에는 공역 통제 줄이 없다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Airstrike hits depot" }),
      signals: signals(),
      emergencyAircraft: [
        {
          id: "e1", hex: "abc123", callsign: "KAL123", registration: null,
          lat: 34.9, lng: 36.9, altitude: 31000, altitudeGeom: null, groundSpeed: 420,
          indicatedAirspeed: null, trueAirspeed: null, mach: null, track: null, trackRate: null,
          roll: null, magHeading: null, trueHeading: null, baroRate: null, geomRate: null,
          squawk: "7700", emergency: "general", type: "B77W", category: null, dbFlags: null,
          windDirection: null, windSpeed: null, navAltitudeMcp: null, navHeading: null,
          navModes: null, seen: null, seenPos: null, rssi: null, acasAdvisory: null,
          timestamp: null, role: "transport",
        },
      ],
      notam: null,
      lang: "ko",
    });
    const html = renderToStaticMarkup(
      React.createElement(DossierCrossVerify, { en: false, result }),
    );
    expect(html).toContain('data-cross-axis="squawk"');
    expect(html).toContain("항공기 비상신호");
    expect(html).toContain("7700");
    expect(html).not.toContain('data-cross-axis="notam"');
  });

  it("주변 맥락 네 축(에너지·훈련·전력BGP·공시)을 context 블록으로 그린다", () => {
    const result = buildCrossVerify({
      item: item({ title: "Germany energy grid outage near Berlin", lat: 51.16, lng: 10.45, place: "germany" }),
      signals: signals(),
      energyAnomalies: [
        {
          id: "thermal:berlin:f1",
          kind: "thermal",
          facilityId: "berlin",
          facilityName: "Berlin test facility",
          facilityNameKo: "베를린 시험시설",
          facilityType: "refinery",
          countryCode: "DE",
          severity: "warning",
          magnitudeOrFrp: 45.2,
          distanceKm: 4.1,
          lat: 51.1,
          lng: 10.4,
          eventLat: 51.12,
          eventLng: 10.42,
          occurredAt: new Date(T0 - 3_600_000).toISOString(),
          sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@10.420,51.120,8z",
        },
      ],
      exercises: [
        {
          id: "ex-de-1",
          title: "NATO 육상 도상훈련",
          summary: null,
          performer: "MULTI",
          exerciseKind: "field_training",
          locationLabel: "베를린 동쪽",
          domain: "land",
          actors: ["nato"],
          coalition: "nato",
          theater: null,
          lat: 51.2,
          lng: 10.5,
          geojson: null,
          startsAt: "2026-12-05",
          endsAt: "2026-12-08",
          announcedAt: null,
          confidence: "announced",
          sources: [{ name: "NATO", url: "https://example.com/nato-ex", official: true }],
          rfGapNote: null,
          active: true,
          ingestedAt: "2026-12-06T00:00:00Z",
        },
      ],
      powerGrid: {
        ok: true,
        fetchedAt: new Date(T0).toISOString(),
        thresholds: { ukSpikeGbp: 150, deSpikeEur: 150, change24hPct: 20 },
        markets: [
          {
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
          },
        ],
        failures: [],
      },
      filings: { sec: [], dsca: [], centralBank: [], euGas: null },
      countryIso2: "DE",
      countryName: "Germany",
      lang: "ko",
    });
    const html = renderToStaticMarkup(React.createElement(DossierCrossVerify, { en: false, result }));
    expect(html).toContain('data-cross-block="context"');
    expect(html).toContain('data-cross-axis="energy"');
    expect(html).toContain('data-cross-axis="exercise"');
    expect(html).toContain('data-cross-axis="grid"');
    expect(html).toContain('data-cross-axis="filings"');
    expect(html).toContain("에너지 시설");
    expect(html).toContain("군사훈련 구역");
    expect(html).toContain("전력·BGP");
    expect(html).toContain("공시·정책");
    expect(html).toContain("주변 기록");
    expect(html).toContain("현장·주변 기록과 나란히");
  });

  it("동맹국 핵 임계 블록은 검증 원문을 여러 개 링크로 그린다", () => {
    const result = buildCrossVerify({
      item: item({
        title: "South Korea debates extended deterrence and nuclear sharing as North Korea tests ICBM",
        place: "south-korea",
        lat: 37.55,
        lng: 126.99,
      }),
      signals: signals(),
      lang: "ko",
    });
    const html = renderToStaticMarkup(React.createElement(DossierCrossVerify, { en: false, result }));
    expect(html).toContain('data-cross-block="alliednuclear"');
    expect(html).toContain('data-cross-axis="alliednuclear"');
    expect(html).toContain("동맹국 핵 임계");
    expect(html).toContain("확장억제 균열에 따른 동맹국 핵 논의 연동 가능성");
    expect(html).toContain("직접 인과는 미확인");
    expect(html).toContain("data-cross-axis-link");
    expect(html).toContain("https://www.csis.org/analysis/will-south-koreas-nuclear-ambitions-subside-next-five-years");
    expect(html).toContain("https://www.sipri.org/yearbook/2025/08");
  });
});
