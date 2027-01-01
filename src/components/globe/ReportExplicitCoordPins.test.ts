import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  REPORT_COORD_API_URL,
  REPORT_COORD_DOT_LAYER_ID,
  REPORT_COORD_HALO_LAYER_ID,
  REPORT_COORD_HIT_LAYER_ID,
  REPORT_COORD_SOURCE_ID,
  ReportExplicitCoordCard,
  parseReportCoordPinItems,
  reportCoordDateLabel,
} from "@/components/globe/ReportExplicitCoordPins";
import type { ReportCoordPin, ReportCoordRecord } from "@/lib/reportExplicitCoords";

const REPORT: ReportCoordRecord = {
  id: "csis-1:21.03:105.86",
  lat: 21.03,
  lon: 105.86,
  coordText: "21.03°N 105.86°E",
  precision: "explicit-decimal",
  quote: "The sites are centered on about 21.03°N 105.86°E, in the middle of the city.",
  title: "The Letters and Numbers in SAM Site Names",
  source: "CSIS",
  domain: "csis.org",
  whitelist: { tier: "research", whitelisted: true, domain: "csis.org" },
  url: "https://www.csis.org/analysis/sam-site-names",
  at: "2026-12-31T09:00:00.000Z",
  origin: "research",
};

const PIN: ReportCoordPin = {
  id: "pin:csis-1",
  lat: 21.03,
  lon: 105.86,
  coordText: REPORT.coordText,
  precision: REPORT.precision,
  reports: [REPORT],
  count: 1,
};

function html(pin: ReportCoordPin, en = false): string {
  return renderToStaticMarkup(createElement(ReportExplicitCoordCard, { pin, en, onClose: () => undefined }));
}

describe("ReportExplicitCoordCard — 보고서 명시 좌표 카드", () => {
  it("배지 · 원문 표기 · 인용 문장 · 출처/화이트리스트 등급 · 날짜 · 원문 링크를 그린다", () => {
    const out = html(PIN);
    expect(out).toContain("data-report-coord-card");
    expect(out).toContain("data-report-coord-badge");
    expect(out).toContain("보고서 명시 좌표");
    expect(out).toContain("21.03°N 105.86°E");
    expect(out).toContain("tabular-nums");
    expect(out).toContain("십진 도 원문 표기");
    expect(out).toContain("The Letters and Numbers in SAM Site Names");
    expect(out).toContain("data-report-coord-quote");
    expect(out).toContain("The sites are centered on about 21.03°N 105.86°E, in the middle of the city.");
    expect(out).toContain("CSIS");
    expect(out).toContain("연구기관 화이트리스트");
    expect(out).toContain('data-report-coord-tier="research"');
    expect(out).toContain("2026-12-31");
    expect(out).toContain('href="https://www.csis.org/analysis/sam-site-names"');
    expect(out).toContain("csis.org");
    expect(out).toContain("원문 보기");
    expect(out).toContain("data-report-coord-close");
  });

  it("「독립 현장 검증 아님」 한 줄을 항상 단다", () => {
    expect(html(PIN)).toContain("보고서 본문에 기재된 좌표 · 독립 현장 검증 아님");
    expect(html(PIN, true)).toContain("not independently verified on the ground");
  });

  it("영어 모드에서는 영어 라벨로 그린다", () => {
    const out = html(PIN, true);
    expect(out).toContain("Report-stated coordinate");
    expect(out).toContain("Research-institute whitelist");
    expect(out).toContain("Research report");
    expect(out).toContain("Source ↗");
  });

  it("같은 위치 보고가 여럿이면 나머지 보고를 함께 보여 준다", () => {
    const other: ReportCoordRecord = {
      ...REPORT,
      id: "blog-1:21.031:105.861",
      source: "Blog",
      sourceKo: "블로그",
      whitelist: { tier: "other", whitelisted: false, domain: "random.example" },
      url: "https://random.example/post",
      title: "Second report on the same site",
    };
    const out = html({ ...PIN, reports: [REPORT, other], count: 2 });
    expect(out).toContain("data-report-coord-more");
    expect(out).toContain("같은 위치 보고 2건");
    expect(out).toContain("Second report on the same site");
  });

  it("도분초 표기는 도분초 라벨과 whitelisted 여부에 맞는 색을 쓴다", () => {
    const dms = html({ ...PIN, precision: "explicit-dms", reports: [{ ...REPORT, precision: "explicit-dms", coordText: "20° 52′ 40″N, 105° 54′ 27″E" }], coordText: "20° 52′ 40″N, 105° 54′ 27″E" });
    expect(dms).toContain("도분초(DMS) 원문 표기");
    expect(dms).toContain("20° 52′ 40″N, 105° 54′ 27″E");
    expect(dms).toContain("text-[#f5b14c]");
  });

  it("한국어 출처 이름이 있으면 한국어 판에서 쓴다", () => {
    const out = html({ ...PIN, reports: [{ ...REPORT, source: "U.S. Department of Defense", sourceKo: "미국 국방부", origin: "official", whitelist: { tier: "official", whitelisted: true, domain: "defense.gov" } }] });
    expect(out).toContain("미국 국방부");
    expect(out).toContain("공식 기관 도메인(.gov/.mil)");
  });
});

describe("parseReportCoordPinItems — 응답 검증", () => {
  const validItem = {
    id: PIN.id,
    lat: PIN.lat,
    lon: PIN.lon,
    coordText: PIN.coordText,
    precision: PIN.precision,
    reports: [REPORT],
    count: 1,
  };

  it("state가 ok이고 핀 모양이 맞을 때만 돌려준다", () => {
    expect(parseReportCoordPinItems({ state: "ok", items: [validItem] })).toHaveLength(1);
    expect(parseReportCoordPinItems({ state: "unavailable", items: [validItem] })).toEqual([]);
    expect(parseReportCoordPinItems(null)).toEqual([]);
    expect(parseReportCoordPinItems({ state: "ok", items: [{ id: "x" }] })).toEqual([]);
    expect(parseReportCoordPinItems({ state: "ok", items: [{ ...validItem, reports: [] }] })).toEqual([]);
    expect(parseReportCoordPinItems({ state: "ok", items: [{ ...validItem, lat: "21" }] })).toEqual([]);
  });

  it("날짜 라벨은 UTC 기준 YYYY-MM-DD, 못 읽으면 빈 문자열", () => {
    expect(reportCoordDateLabel("2026-12-31T09:00:00.000Z")).toBe("2026-12-31");
    expect(reportCoordDateLabel("not-a-date")).toBe("");
  });
});

describe("ReportExplicitCoordPins — 지구본 배선", () => {
  it("MapGlobeView가 이 레이어를 한 줄로 얹는다 (다른 화면 파일은 건드리지 않는다)", () => {
    const src = readFileSync(join(__dirname, "../MapGlobeView.tsx"), "utf8");
    expect(src).toContain('import { ReportExplicitCoordPins } from "@/components/globe/ReportExplicitCoordPins";');
    expect(src).toContain("<ReportExplicitCoordPins lang={uiLang} />");
    // 지도(Map) 안에 들어가야 Layer·Source·Popup이 지도 문맥을 받는다
    const mapOpen = src.indexOf("<Map");
    const pinIndex = src.indexOf("<ReportExplicitCoordPins");
    const mapClose = src.lastIndexOf("</Map>");
    expect(mapOpen).toBeGreaterThan(-1);
    expect(pinIndex).toBeGreaterThan(mapOpen);
    expect(pinIndex).toBeLessThan(mapClose);
  });

  it("레이어와 요청 주소가 전용 이름을 쓴다", () => {
    const src = readFileSync(join(__dirname, "ReportExplicitCoordPins.tsx"), "utf8");
    expect(REPORT_COORD_API_URL).toBe("/api/report-explicit-coords");
    expect(REPORT_COORD_SOURCE_ID).toBe("report-explicit-coords-source");
    expect(src).toContain("report-explicit-coords");
    expect(src).toContain('type="circle"');
    expect(src).toContain("DARK_GLASS");
    expect(src).toContain("AMBER");
    // 일반 속보 핀처럼 보이지 않게 다크 글라스 + 앰버 테두리
    expect(src).toContain('"circle-stroke-color": AMBER');
    expect(src).toContain('"circle-color": DARK_GLASS');
    expect(REPORT_COORD_HALO_LAYER_ID).toBe("report-explicit-coords-halo");
    expect(REPORT_COORD_DOT_LAYER_ID).toBe("report-explicit-coords-dot");
    expect(REPORT_COORD_HIT_LAYER_ID).toBe("report-explicit-coords-hit");
  });

  it("지구본 레이어는 map click으로 핀을 고르고 Popup 카드로 보여 준다", () => {
    const src = readFileSync(join(__dirname, "ReportExplicitCoordPins.tsx"), "utf8");
    expect(src).toContain('map.on("click", REPORT_COORD_HIT_LAYER_ID');
    expect(src).toContain("<Popup");
    expect(src).toContain("<ReportExplicitCoordCard pin={picked}");
    expect(src).toContain("fetchClientJson<unknown>(REPORT_COORD_API_URL");
    expect(src).toContain("visibleInterval(");
  });
});
