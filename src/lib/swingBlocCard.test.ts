import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import { swingBlocCountryById } from "@/data/swingBlocs";
import { buildHoverCard, resolveHoverLayerId, type HoverCardParams } from "@/components/globe/hooks/useHoverCard";
import { buildSwingBlocDetail, buildSwingBlocHoverCard, swingBlocSymbolsLine } from "./swingBlocCard";
import {
  SWING_BLOC_FILL,
  SWING_BLOC_FILL_OPACITY,
  paintSwingBlocCountriesGeoJson,
} from "./swingBlocCountryPolygons";

const india = swingBlocCountryById("ind")!;

function baseHoverParams(patch: Partial<HoverCardParams>): HoverCardParams {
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
    ...patch,
  };
}

describe("스윙 · BRICS+ 호버 카드", () => {
  it("한국어 호버 카드 — 정체성·제재·지렛대·참고 심볼(매수·매도 아님)·출처 수를 싣는다", () => {
    const card = buildSwingBlocHoverCard(india, "ko");
    expect(card.kind).toBe("polygon");
    expect(card.title).toContain("인도");
    expect(card.title).toContain("뉴델리");
    expect(card.badge).toContain("스윙 · BRICS+");
    expect(card.badge).toContain("실리 한 묶음");
    expect(card.meta).toContain("IND");
    expect(card.meta).toContain("앰버");
    expect(card.body).toContain("공식 입장");
    expect(card.body).toContain("제재 참여·우회");
    expect(card.body).toContain("해협·원자재 지렛대");
    expect(card.body).toContain("INDA");
    expect(card.body).toContain("매수·매도 의견 아님");
    expect(card.body).toContain(`링크 ${india.sources.length}건`);
  });

  it("영어 호버 카드 — 같은 구조의 영문 문구", () => {
    const card = buildSwingBlocHoverCard(india, "en");
    expect(card.title).toContain("India");
    expect(card.badge).toContain("hedging basket");
    expect(card.meta).toContain("amber fill");
    expect(card.body).toContain("not buy/sell advice");
    expect(card.body).toContain("verified links");
  });

  it("지구본 호버 빌더가 swing-bloc 폴리곤을 스윙·BRICS+ 카드로 연결한다", () => {
    const params = baseHoverParams({
      hoveredPolygon: { polygonLayer: "swing-bloc", name: "India", iso: "IND" },
    });
    expect(resolveHoverLayerId(params)).toBe("swing-blocs");
    const card = buildHoverCard(params);
    expect(card.kind).toBe("polygon");
    if (card.kind !== "polygon") throw new Error("expected polygon hover card");
    expect(card.title).toContain("인도");
    expect(card.body ?? "").toContain("INDA");
    expect(card.badge ?? "").toContain("스윙 · BRICS+");
  });

  it("알 수 없는 ISO라도 스윙 폴리곤이면 앰버 안내 카드로 떨어진다", () => {
    const params = baseHoverParams({
      hoveredPolygon: { polygonLayer: "swing-bloc", name: "Atlantis", iso: "ATL" },
    });
    const card = buildHoverCard(params);
    if (card.kind !== "polygon") throw new Error("expected polygon hover card");
    expect(card.title).toBe("Atlantis");
    expect(card.body ?? "").toContain("앰버");
  });

  it("심볼 한 줄은 참고용 고지를 붙인다", () => {
    expect(swingBlocSymbolsLine(india, "ko")).toContain("매수·매도 의견 아님");
    expect(swingBlocSymbolsLine(india, "en")).toContain("not buy/sell advice");
    expect(swingBlocSymbolsLine(india, "ko", false)).not.toContain("매수·매도");
  });
});

describe("스윙 · BRICS+ 클릭 상세 카드", () => {
  it("공식 입장·제재·방산·지렛대·참고 심볼·핵심 수치 행과 출처 링크 전체를 싣는다", () => {
    const detail = buildSwingBlocDetail(india, "ko");
    expect(detail.id).toBe("swing-bloc:ind");
    expect(detail.kicker).toContain("스윙 · BRICS+");
    expect(detail.title).toContain("인도");
    expect(detail.paragraphs.join(" ")).toContain("대항 구도와 다른");
    expect(detail.paragraphs.join(" ")).toContain("매수·매도 의견이 아닙니다");
    const labels = detail.rows.map((r) => r.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        "정체성 · 공식 입장",
        "제재 참여 · 우회",
        "양다리 방산 · 안보 교차 거래",
        "해협 · 원자재 · 공급망 지렛대",
        "연관 시장 참고 심볼",
        "핵심 수치",
        "기준 시점",
      ]),
    );
    const leverage = detail.rows.find((r) => r.label.includes("지렛대"))!;
    expect(leverage.value).toContain("89%");
    const links = detail.links ?? [];
    expect(links).toHaveLength(india.sources.length);
    expect(links[0].url).toMatch(/^https:\/\//);
    expect(links[0].label).toBe(india.sources[0].labelKo);
    expect(detail.sourceUrl).toBe(india.sources[0].url);
    expect(detail.lat).toBe(india.lat);
    expect(detail.lng).toBe(india.lng);
  });

  it("영문 상세 카드도 같은 구조", () => {
    const detail = buildSwingBlocDetail(india, "en");
    expect(detail.kicker).toBe("Swing · BRICS+ core country");
    expect(detail.rows.map((r) => r.label)).toContain("Chokepoint · resource leverage");
    expect(detail.links?.length).toBe(india.sources.length);
  });

  it("나라마다 상세 카드가 만들어지고 출처 링크가 5건 이상이다", () => {
    for (const iso of ["IND", "SAU", "ARE", "TUR", "BRA", "IDN", "ZAF", "EGY"]) {
      const country = swingBlocCountryById(iso.toLowerCase() as "ind")!;
      const detail = buildSwingBlocDetail(country, "ko");
      expect(detail.id).toBe(`swing-bloc:${country.id}`);
      expect(detail.links?.length ?? 0).toBeGreaterThanOrEqual(5);
      expect(detail.rows.every((r) => r.value.trim().length > 0)).toBe(true);
    }
  });
});

describe("스윙 · BRICS+ 국토 폴리곤 페인트", () => {
  it("앰버/골드 한 색으로 칠하고 서방/반서방 색(파랑·보라·빨강)을 쓰지 않는다", () => {
    const source = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          id: "IND",
          geometry: { type: "Polygon", coordinates: [[[77, 28], [78, 28], [78, 29], [77, 29], [77, 28]]] },
          properties: { iso: "IND", name: "India" },
        },
        {
          type: "Feature",
          id: "",
          geometry: { type: "Polygon", coordinates: [] },
          properties: { name: "no iso" },
        },
      ],
    } as unknown as FeatureCollection;
    const painted = paintSwingBlocCountriesGeoJson(source);
    expect(painted.features).toHaveLength(1);
    const props = painted.features[0].properties as Record<string, unknown>;
    expect(props.iso).toBe("IND");
    expect(props.fill).toBe(SWING_BLOC_FILL);
    expect(props.fillOpacity).toBe(SWING_BLOC_FILL_OPACITY);
    expect(String(props.stroke)).toContain("245, 158, 11");
    expect(SWING_BLOC_FILL).toBe("#f59e0b");
  });

  it("자료가 없으면 빈 FeatureCollection", () => {
    expect(paintSwingBlocCountriesGeoJson(null).features).toEqual([]);
    expect(
      paintSwingBlocCountriesGeoJson({ type: "FeatureCollection", features: [] }).features,
    ).toEqual([]);
  });
});
