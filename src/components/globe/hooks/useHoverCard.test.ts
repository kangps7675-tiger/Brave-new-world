import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PolygonLayerFeature } from "@/components/globe/types";
import {
  buildHoverCard,
  resolveHoverLayerId,
  type HoverCardParams,
} from "./useHoverCard";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

function baseParams(overrides: Partial<HoverCardParams> = {}): HoverCardParams {
  return {
    hoveredCarrier: null,
    hoveredMilAircraft: null,
    civAircraft: [],
    hoveredNeptunThreat: null,
    hoveredPoint: null,
    hoveredPolygon: null,
    hoveredPath: null,
    hoverGlobeCoords: null,
    labelLanguage: "ko",
    gpsJamDate: null,
    ukmtoIncidents: [],
    navareaFeatures: [],
    displayMilitaryExercises: [],
    disputeFromPath: () => undefined,
    disputeOverviews: new Map(),
    ...overrides,
  };
}

const countryPolygon = {
  polygonLayer: "country",
  name: "대한민국",
  nameLong: "Republic of Korea",
  isoA3: "KOR",
  continent: "Asia",
} as unknown as PolygonLayerFeature;

const polygon = (feature: Record<string, unknown>) =>
  feature as unknown as PolygonLayerFeature;

describe("국가 영토 호버 — 국가 설명 카드를 띄우지 않는다", () => {
  it("국가 폴리곤은 호버 레이어 ID를 만들지 않는다", () => {
    expect(resolveHoverLayerId(baseParams({ hoveredPolygon: countryPolygon }))).toBeNull();
  });

  it("국가 폴리곤 위에 있어도 국가 설명(polygon) 카드를 만들지 않는다", () => {
    const card = buildHoverCard(baseParams({ hoveredPolygon: countryPolygon }));
    expect(card.kind).toBe("ocean");
    expect(card.title).not.toContain("대한민국");
    expect(card.kind === "ocean" ? card.detail : "").not.toContain("Republic of Korea");
  });

  it("좌표 호버가 함께 있어도 국가 폴리곤이면 polygon 카드가 아니다", () => {
    const card = buildHoverCard(
      baseParams({
        hoveredPolygon: countryPolygon,
        hoverGlobeCoords: { lat: 37.5, lng: 127.0 },
      }),
    );
    expect(card.kind).toBe("ocean");
    expect(card.title).not.toContain("대한민국");
  });

  it("HoverCardLayer는 ocean 카드를 숨긴다", () => {
    const layer = read("../HoverCardLayer.tsx");
    expect(layer).toContain('hoverCard.kind === "ocean"');
    expect(layer).toContain("return null");
  });

  it("MapGlobeView 호버 픽은 국가 폴리곤을 건너뛰고 다른 폴리곤 카드는 그대로 넘긴다", () => {
    const globe = read("../../MapGlobeView.tsx");
    const hoverAt = globe.indexOf("onPolygonHover?.(item)");
    expect(hoverAt).toBeGreaterThan(-1);
    const branchStart = globe.lastIndexOf('if (layerId === "map-polygons-fill") {', hoverAt);
    expect(branchStart).toBeGreaterThan(-1);
    expect(globe.slice(branchStart, hoverAt)).toContain("isHoverablePolygonFeature(item)");
  });

  it("useHoverCard의 국가 폴리곤 분기는 설명 카드가 아니라 숨김용 기본(ocean) 카드를 돌려준다", () => {
    const src = read("./useHoverCard.ts");
    const branch = src.match(/if \(hoveredPolygon\.polygonLayer === "country"\) \{[\s\S]*?\n    \}/);
    expect(branch).not.toBeNull();
    expect(branch![0]).toContain('kind: "ocean"');
    expect(branch![0]).not.toContain("hoveredPolygon.nameLong");
    expect(branch![0]).not.toContain('kind: "polygon"');
    expect(src).not.toContain('if (pl === "country") return "countries"');
  });
});

describe("다른 데이터 레이어 호버 카드는 그대로다", () => {
  it("진영 블록 폴리곤은 polygon 카드를 띄운다", () => {
    const allied = polygon({
      polygonLayer: "allied-bloc",
      name: "대한민국",
      iso: "KOR",
      bloc: "nato",
    });
    expect(resolveHoverLayerId(baseParams({ hoveredPolygon: allied }))).toBe("allied-blocs");
    const card = buildHoverCard(baseParams({ hoveredPolygon: allied }));
    expect(card.kind).toBe("polygon");
    expect(card.title).toBe("대한민국");
  });

  it("군사기지·분쟁 구역·GPS 재밍·자원 매장 폴리곤은 polygon 카드를 띄운다", () => {
    const cases: Array<{ feature: PolygonLayerFeature; title: string }> = [
      {
        feature: polygon({ polygonLayer: "military-base", name: "Camp Humphreys", country: "USA" }),
        title: "Camp Humphreys",
      },
      {
        feature: polygon({
          polygonLayer: "conflict-zone",
          name: "우크라 동부",
          tension: "high",
          eventCount: 12,
        }),
        title: "우크라 동부",
      },
      {
        feature: polygon({
          polygonLayer: "gps-jam",
          ratio: 0.4,
          level: "medium",
          total: 25,
          fill: "#ff0000",
        }),
        title: "GPS 재밍 추정 · 40%",
      },
      {
        feature: polygon({
          polygonLayer: "resource-deposit",
          name: "Pilbara",
          mineral: "철광석",
          country: "호주",
        }),
        title: "Pilbara",
      },
    ];
    for (const { feature, title } of cases) {
      const card = buildHoverCard(baseParams({ hoveredPolygon: feature }));
      expect(card.kind, feature.polygonLayer).toBe("polygon");
      expect(card.title).toBe(title);
    }
  });

  it("점·경로 호버 카드는 그대로다", () => {
    const carrier = buildHoverCard(
      baseParams({
        hoveredCarrier: {
          id: "cvn-68",
          name: "USS Nimitz",
          hull: "CVN-68",
          status: "deployed",
          location: "South China Sea",
        } as unknown as HoverCardParams["hoveredCarrier"],
      }),
    );
    expect(carrier.kind).toBe("static");
    expect(carrier.title).toBe("USS Nimitz");

    const lane = buildHoverCard(
      baseParams({
        hoveredPath: {
          id: "lane-1",
          kind: "shipping-lane",
          name: "홍해 항로",
          lengthKm: 1200,
        } as unknown as HoverCardParams["hoveredPath"],
      }),
    );
    expect(lane.kind).toBe("path");
    expect(lane.title).toBe("홍해 항로");
  });
});
