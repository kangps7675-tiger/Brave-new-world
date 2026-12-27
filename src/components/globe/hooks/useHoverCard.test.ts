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
  it("진영 블록·스윙·축 허브·연계국 폴리곤은 설명 카드를 띄우지 않는다", () => {
    for (const polygonLayer of ["allied-bloc", "swing-bloc", "axis-hub", "axis-satellite"]) {
      const feature = polygon({ polygonLayer, name: "대한민국", iso: "KOR", bloc: "nato" });
      const card = buildHoverCard(baseParams({ hoveredPolygon: feature }));
      expect(card.kind).toBe("ocean");
      expect(card.title).not.toContain("대한민국");
    }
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

describe("주요국 항모·러시아 키로프급 기함 호버 카드", () => {
  it("외국 항모는 kind carrier로 상세 행·기준 배지·근거 출처를 싣는다", async () => {
    const { FOREIGN_CARRIERS_SEED } = await import("@/data/foreignCarriers");
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "ru-080")!;
    expect(resolveHoverLayerId(baseParams({ hoveredCarrier: carrier }))).toBe("us-carriers");
    const card = buildHoverCard(baseParams({ hoveredCarrier: carrier }));
    expect(card.kind).toBe("carrier");
    if (card.kind !== "carrier") return;
    expect(card.title).toBe("아드미랄 나히모프");
    expect(card.badge).toBe("핵추진 미사일순양함 기함");
    expect(card.rows.find((r) => r.label === "기준 시각")?.value).toBe("2026-07-26");
    expect(card.rows.find((r) => r.label === "확인 해역")?.value).toContain("세베로모르스크");
    expect(card.sourceUrl).toBe("https://tass.com/defense/2165487");
    expect(card.hint).toContain("모항 기준 · 실시간 위치 아님");
    expect(card.body).toContain("실시간 위치 추적이 아닙니다");
  });

  it("미국 항모는 기존 static 카드 그대로다 — 메타에 함급·만재배수량을 짧게 붙인다", async () => {
    const { US_CARRIERS_SEED } = await import("@/data/usCarriers");
    const us = US_CARRIERS_SEED.find((c) => c.id === "cvn-69")!;
    const card = buildHoverCard(baseParams({ hoveredCarrier: us }));
    expect(card.kind).toBe("static");
    expect(card.title).toBe("USS Dwight D. Eisenhower");
    expect(card.meta).toContain("CVN 69");
    expect(card.meta).toContain("니미츠급");
    expect(card.meta).toContain("만재배수량");
    expect(card.meta).toContain("10.4만 t");

    const ford = US_CARRIERS_SEED.find((c) => c.id === "cvn-78")!;
    const fordCard = buildHoverCard(baseParams({ hoveredCarrier: ford }));
    expect(fordCard.kind).toBe("static");
    expect(fordCard.meta).toContain("제럴드 R. 포드급");
    expect(fordCard.meta).toContain("10.2만 t");

    const fordEn = buildHoverCard(baseParams({ hoveredCarrier: ford, labelLanguage: "en" }));
    expect(fordEn.meta).toContain("Gerald R. Ford-class");
    expect(fordEn.meta).toContain("Full load");
  });
});

describe("미사일·발사체 낙하 위험구역 호버 카드", () => {
  it("launchHazardId 가 붙은 경로는 자기 레이어로 세고 택티컬 적색 카드를 낸다", async () => {
    const {
      buildLaunchHazardZones,
      launchHazardZonesToPaths,
      LAUNCH_HAZARD_DISCLAIMER,
    } = await import("@/lib/launchHazardZones");
    const desc = "EAST CHINA SEA. BALLISTIC MISSILE TEST FIRING IN AREA BOUNDED BY 30-00.0N 125-00.0E, 31-00.0N 126-00.0E, 30-00.0N 126-00.0E.";
    const zones = buildLaunchHazardZones(
      [
        {
          id: "XI-26-0601",
          source: "navarea",
          kind: "ballistic",
          labelKo: "NAVAREA XI 탄도미사일 위험구역",
          labelEn: "NAVAREA XI Ballistic missile hazard area",
          region: "XI",
          lat: 30.6,
          lng: 125.5,
          text: desc,
          windowFrom: "2026-12-20T01:00:00Z",
          windowTo: null,
          sourceKey: "jhod",
          sourceUrl: null,
          geometry: null,
          geometryType: null,
          radiusNm: null,
        },
      ],
      [],
    );
    const boundary = launchHazardZonesToPaths(zones).find(
      (p) => p.meta?.launchHazardBoundary === 1,
    )!;
    expect(boundary).toBeTruthy();
    expect(resolveHoverLayerId(baseParams({ hoveredPath: boundary }))).toBe(
      "launch-impact-zones",
    );

    const card = buildHoverCard(
      baseParams({ hoveredPath: boundary, launchHazards: zones }),
    );
    expect(card.kind).toBe("military-zone");
    if (card.kind === "military-zone") {
      expect(card.title).toBe("낙하 위험구역 · NAVAREA XI");
      expect(card.tone).toBe("tactical");
      expect(card.badge).toContain("탄도·미사일");
      expect(card.rows.find((r) => r.label === "경보")?.value).toBe("XI-26-0601");
      expect(card.rows.find((r) => r.label === "형태")?.value).toBe("구역(폴리곤)");
      expect(card.hint).toContain(LAUNCH_HAZARD_DISCLAIMER.ko);
    }

    const en = buildHoverCard(
      baseParams({ hoveredPath: boundary, launchHazards: zones, labelLanguage: "en" }),
    );
    expect(en.kind).toBe("military-zone");
    if (en.kind === "military-zone") {
      expect(en.title).toBe("Impact / Hazard Zone · NAVAREA XI");
      expect(en.hint).toContain(LAUNCH_HAZARD_DISCLAIMER.en);
    }
  });
});

describe("인프라 커서 옆 카드 — 정유시설·대형 댐", () => {
  const staticPoint = (kind: string, name: string, meta: Record<string, string | number | null>) =>
    ({
      id: `p-${kind}`,
      markerId: `static-p-${kind}`,
      displayKind: "static",
      kind,
      name,
      lat: 22.3,
      lng: 69.8,
      meta,
    }) as never;

  it("정유시설에 커서를 올리면 이름·종류·국가·한 줄 의미·출처가 커서 옆 카드에 뜬다", () => {
    const point = staticPoint("oil-refinery", "RPL Jamnagar Refinery", {
      source: "climate-trace-v6",
      country: "IND",
      capacityBpd: 1369000,
      assetType: "Deep Conversion",
      owner: "Reliance Industries Ltd",
    });
    expect(resolveHoverLayerId(baseParams({ hoveredPoint: point }))).toBe("oil-refineries");
    const card = buildHoverCard(baseParams({ hoveredPoint: point }));
    expect(card.kind).toBe("static");
    if (card.kind !== "static") throw new Error("static 카드여야 한다");
    expect(card.title).toBe("RPL Jamnagar Refinery");
    expect(card.detail).toContain("정유공장");
    expect(card.detail).toContain("인도");
    expect(card.body).toBe("공습·가동 중단 시 휘발유·디젤 가격 직결");
    expect(card.meta).toContain("정제능력 1,369,000 bbl/일");
    expect(card.meta).toContain("Climate TRACE (CC BY 4.0)");
    // 예전처럼 meta 첫 키를 "source: climate-trace-v6" 로 흘리지 않는다
    expect(card.meta).not.toContain("source: climate-trace-v6");
  });

  it("대형 댐은 높이·저수량·Global Dam Watch 출처가 뜬다", () => {
    const point = staticPoint("dam", "Owen Falls", {
      source: "gdw-v1",
      country: "Uganda",
      river: "White Nile",
      damType: "Lake Control Dam",
      heightM: 30,
      capacityMcm: 204800,
      year: 1954,
      mainUse: "Hydroelectricity",
    });
    expect(resolveHoverLayerId(baseParams({ hoveredPoint: point }))).toBe("dams");
    const card = buildHoverCard(baseParams({ hoveredPoint: point }));
    expect(card.kind).toBe("static");
    if (card.kind !== "static") throw new Error("static 카드여야 한다");
    expect(card.title).toBe("Owen Falls");
    expect(card.detail).toContain("대형 댐");
    expect(card.detail).toContain("Uganda");
    expect(card.body).toBe("파괴·차단 시 전력·식수·하류 도시 마비");
    expect(card.meta).toContain("높이 30 m");
    expect(card.meta).toContain("Global Dam Watch v1.0");
  });
});
