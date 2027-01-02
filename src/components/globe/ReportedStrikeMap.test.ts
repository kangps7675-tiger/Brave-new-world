import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ReportedStrikeMapLayers,
  ReportedStrikeSummaryPanel,
} from "@/components/globe/ReportedStrikeMap";
import { buildReportedStrikeMap } from "@/lib/reportedStrikeMap";

const AT = Date.parse("2027-01-02T09:00:00Z");

const model = buildReportedStrikeMap([
  {
    id: "s1",
    lat: 25.1173,
    lng: 51.315,
    title: "Missiles launched from Iran toward Al Udeid air base",
    source: "Liveuamap",
    url: "https://example.com/s1",
    publishedAt: new Date(AT).toISOString(),
    verdict: "confirmed",
  },
  {
    id: "s2",
    lat: 32.6546,
    lng: 51.668,
    title: "Drone strike on Isfahan",
    source: "NewFeeds",
    url: "https://example.com/s2",
    publishedAt: new Date(AT - 3600_000).toISOString(),
    verdict: "likely",
  },
]);

describe("ReportedStrikeSummaryPanel — 발사·표적 지도 요약 패널", () => {
  it("권역·건수·원점 표시·출처 링크를 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeSummaryPanel, {
        active: true,
        model,
        lang: "ko" as const,
        selectedId: null,
        onSelectRegion: () => {},
      }),
    );
    expect(html).toContain('data-reported-strike-panel="open"');
    expect(html).toContain("발사·표적 지도");
    expect(html).toContain('data-reported-strike-stats');
    expect(html).toContain("권역 2곳");
    expect(html).toContain("원점 명시 1건");
    expect(html).toContain("Al Udeid");
    expect(html).toContain("발사원 Iran");
    expect(html).toContain("발사 원점 미확인");
    expect(html).toContain('href="https://example.com/s1"');
    expect(html).toContain("점선 호");
  });

  it("꺼져 있거나 모델이 없으면 아무것도 그리지 않는다", () => {
    expect(
      renderToStaticMarkup(
        createElement(ReportedStrikeSummaryPanel, { active: false, model, lang: "ko" as const }),
      ),
    ).toBe("");
    expect(
      renderToStaticMarkup(
        createElement(ReportedStrikeSummaryPanel, { active: true, model: null, lang: "ko" as const }),
      ),
    ).toBe("");
  });

  it("표시할 사건이 없으면 지어내지 않고 빈 상태를 적는다", () => {
    const empty = buildReportedStrikeMap([]);
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeSummaryPanel, { active: true, model: empty, lang: "en" as const }),
    );
    expect(html).toContain("data-reported-strike-empty");
    expect(html).toContain("No reported missile, drone, airstrike or interception location");
  });

  it("영어 라벨로도 선다", () => {
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeSummaryPanel, { active: true, model, lang: "en" as const }),
    );
    expect(html).toContain("REPORTED LAUNCH · TARGET MAP");
    expect(html).toContain("from Iran");
    expect(html).toContain("launch origin not stated");
  });
});

describe("ReportedStrikeMap — 레이어·배선", () => {
  it("지도 안 레이어는 꺼져 있으면 비어 있고, 켜지면 점선 호 Source와 마커를 쓴다", () => {
    const src = readFileSync(new URL("./ReportedStrikeMap.tsx", import.meta.url), "utf8");
    expect(src).toContain('type="geojson"');
    expect(src).toContain('"line-dasharray": [2, 2]');
    expect(src).toContain("<Marker");
    expect(src).toContain("motion-reduce:animate-none");
    expect(src).toContain("data-reported-strike-marker");
    expect(src).toContain("발사 원점 미확인");
    // 새 조회 없음
    expect(src).not.toMatch(/fetch\s*\(/);
    expect(src).not.toMatch(/setInterval|setTimeout\(/);
    // 꺼져 있으면 null
    expect(src).toContain("if (!active || !model || (model.regions.length === 0 && model.arcs.length === 0)) return null;");
    expect(typeof ReportedStrikeMapLayers).toBe("function");
  });

  it("MapGlobeView가 레이어와 요약 패널을 한 벌로 얹고 ultraLite에서는 끈다", () => {
    const src = readFileSync(join(__dirname, "../MapGlobeView.tsx"), "utf8");
    expect(src).toContain("const showReportedStrikeMap = props.showReportedStrikeMap === true && !props.ultraLite;");
    expect(src).toContain("<ReportedStrikeMapLayers");
    expect(src).toContain("<ReportedStrikeSummaryPanel");
    expect(src).toContain("buildReportedStrikeMap(liveuaStrikesData)");
    // 지도(Map) 안에 레이어, 지도 밖에 패널
    const mapOpen = src.indexOf("<Map");
    const mapClose = src.lastIndexOf("</Map>");
    const layerIndex = src.indexOf("<ReportedStrikeMapLayers");
    const panelIndex = src.indexOf("<ReportedStrikeSummaryPanel");
    expect(layerIndex).toBeGreaterThan(mapOpen);
    expect(layerIndex).toBeLessThan(mapClose);
    expect(panelIndex).toBeGreaterThan(mapClose);
    // 비행은 유저 입력에 map.stop()으로 양보
    expect(src).toContain("map.stop();");
  });

  it("레이어 토글이 레이어 패널·GlobeDashboard·프리셋에 배선돼 있다", () => {
    const panel = readFileSync(join(__dirname, "./hooks/useLayerPanelCategories.tsx"), "utf8");
    expect(panel).toContain('id: "reported-strike-map"');
    expect(panel).toContain("setShowReportedStrikeMap");
    const dashboard = readFileSync(join(__dirname, "../GlobeDashboard.tsx"), "utf8");
    expect(dashboard).toContain('togglePref("showReportedStrikeMap", v)');
    expect(dashboard).toContain("showReportedStrikeMap,");
    const prefs = readFileSync(join(__dirname, "../../lib/layerPrefs.ts"), "utf8");
    expect(prefs).toContain("showReportedStrikeMap: false");
    const modes = readFileSync(join(__dirname, "../../lib/globeModes.ts"), "utf8");
    expect(modes).toContain("showReportedStrikeMap: false");
  });
});
