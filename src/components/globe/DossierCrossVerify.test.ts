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
});
