import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 1차 배선 계약 검사 — 독립 모듈 ① · ④ · ⑤ 가 실제 화면·레이어에 붙어 있는지 소스로 확인한다.
 *  - ① UnifiedPreEventTimelinePanel(타임라인·시장 공포 축·국영통신사 논조) → 트레이더 상황판 + 하단 시그널 「조기경보」 알약
 *  - ④ 정부 지휘기(E-4B) 특별 배지 → 지도 symbol 속성 · 항공기 상세 · 호버 카드 · 급유기/VIP 목록
 *      작전 기상 창 1줄 → 속보 노트 보고서(좌표가 있을 때만)
 *  - ⑤ 충격파 아크 레이어 → 지구본 MapLibre line 레이어(선택된 사건이 있을 때만)
 */

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

describe("① 통합 징후 타임라인 배선", () => {
  it("트레이더 상황판(모드 3) 심층 보드에 UnifiedPreEventTimelinePanel 카드가 있다", () => {
    // 2026-12-27부터 3키 첫 화면은 트레이더 월이고, 이 카드는 월 하단 「심층 보드」가 마운트하는 심층 보드에 있다
    const src = read("./TraderSituationBoardDeep.tsx");
    expect(src).toContain('import { UnifiedPreEventTimelinePanel } from "@/components/globe/UnifiedPreEventTimelinePanel"');
    expect(src).toContain("<UnifiedPreEventTimelinePanel");
    expect(src).toContain("stateMediaFeed={stateMediaFeed}");
    expect(src).toContain("newsPool={newsPool}");
    // 2026-12-28 — 3키 월(`hideMarketGrid`)에서는 「원자재·국채·환율」 카드를 빼고 D-Day 카드가 10번이다
    expect(src).toContain('index={hideMarketGrid ? "10" : "11"}');
  });

  it("하단 서랍 시그널 탭에 「조기경보」 알약이 있고 패널을 그린다", () => {
    const sheet = read("../BottomIntelStack.tsx");
    expect(sheet).toContain("intelPillEarly");
    expect(sheet).toContain('id: "early"');
    expect(sheet).toContain('signalPill === "early"');
    expect(sheet).toContain("stateMediaFeed: payload?.stateMedia");
    const sections = read("./desk/SignalDrawerSections.tsx");
    expect(sections).toContain("<UnifiedPreEventTimelinePanel");
    expect(sections).toContain('pill === "early"');
    expect(sections).toContain("stateMediaFeed={stateMediaFeed}");
  });

  it("패널은 /api/stock-tickers 만 읽고 evaluateMarketFearAxis·detectStateMediaToneSync 를 쓴다", () => {
    const src = read("./UnifiedPreEventTimelinePanel.tsx");
    expect(src).toContain("/api/stock-tickers");
    expect(src).toContain("evaluateMarketFearAxis");
    expect(src).toContain("detectStateMediaToneSync");
    expect(src).toContain("buildLivePreEventTimeline");
    expect(src).toContain("<UnifiedPreEventTimelineCard");
    expect(src).toContain("fetchClientJson");
    expect(src).not.toMatch(/\.(map|forEach)\(\s*async/);
    expect(src.toLowerCase()).not.toContain("anthropic");
  });

  it("GlobeDashboard 가 국영 피드(stateMedia)를 트레이더 상황판에 넘긴다", () => {
    const dash = read("../GlobeDashboard.tsx");
    expect(dash).toContain("stateMediaFeed={newsStreamPayload?.stateMedia ?? []}");
  });
});

describe("④ E-4B 정부 지휘기 배지 · 작전 기상 창", () => {
  it("지도 symbol 피처에 govCommand·govLabel 이 실리고 표시 식이 govCommand 를 본다", () => {
    const symbols = read("../../lib/milAircraftSymbols.ts");
    expect(symbols).toContain("classifyGovCommandAircraft");
    expect(symbols).toContain("govCommand:");
    expect(symbols).toContain("govLabel");
    const map = read("../MapGlobeView.tsx");
    expect(map).toContain('["get", "govCommand"]');
    expect(map).toContain('["get", "govLabel"]');
  });

  it("항공기 상세·호버 카드·급유기/VIP 목록에 특별 배지가 있다", () => {
    const panel = read("./AnalysisPanel.tsx");
    expect(panel).toContain("classifyGovCommandAircraft");
    expect(panel).toContain("data-gov-command-badge");
    expect(panel).toContain("govCommandRoleBadge");
    const hover = read("./hooks/useHoverCard.ts");
    expect(hover).toContain("classifyGovCommandAircraft");
    expect(hover).toContain("govCommandRoleBadge");
    const tanker = read("./TankerVipSurgeBadge.tsx");
    expect(tanker).toContain("classifyGovCommandAircraft");
    expect(tanker).toContain("data-gov-command-tag");
  });

  it("노트 보고서는 좌표가 있을 때만 작전 기상 창 1줄을 붙이고, 파일 자체는 fetch 하지 않는다", () => {
    const modal = read("./FlashNoteReportModal.tsx");
    expect(modal).toContain("<OpsWeatherLine");
    expect(modal).toContain("Number.isFinite(item.lat) && Number.isFinite(item.lng)");
    expect(modal).not.toMatch(/fetch\s*\(/);
    const line = read("./OpsWeatherLine.tsx");
    expect(line).toContain("/api/ops-weather?lat=");
  });
});

describe("⑤ 충격파 아크 레이어 · proComparison", () => {
  it("MapGlobeView 에 충격파 아크 Source/Layer 가 있고 빈 GeoJSON 이면 그리지 않는다", () => {
    const map = read("../MapGlobeView.tsx");
    expect(map).toContain("SHOCKWAVE_ARC_SOURCE_ID");
    expect(map).toContain("SHOCKWAVE_ARC_LAYER_ID");
    expect(map).toContain("SHOCKWAVE_ARC_GLOW_LAYER_ID");
    expect(map).toContain('type="line"');
    expect(map).toContain('"line-color": ["get", "color"]');
    expect(map).toContain("shockwaveArcsData");
  });

  it("GlobeDashboard 는 선택된 사건(deskOpenId) 좌표가 있을 때만 아크를 굽고 해제 시 빈 컬렉션이다", () => {
    const dash = read("../GlobeDashboard.tsx");
    expect(dash).toContain("shockwaveArcsGeoJson({ lat: item.lat, lng: item.lng }, links.links)");
    expect(dash).toContain("if (deskOpenId == null) return { type: \"FeatureCollection\", features: [] };");
    expect(dash).toContain("shockwaveArcs: shockwaveArcsGeoJsonFc");
    const hook = read("./hooks/useGlobeMapGlobeProps.ts");
    expect(hook).toContain("shockwaveArcsData: shockwaveArcs");
  });

  it("proComparison 은 임시 확정 경계로 — 트레이딩 월·연례보고서 줄이 beta-open 이고 근거 모듈이 있다", async () => {
    const { PRO_COMPARISON_ROWS, PRO_COMPARISON_SOURCES } = await import("@/lib/proComparison");
    const wall = PRO_COMPARISON_ROWS.find((r) => r.id === "trader-wall")!;
    expect(wall.state).toBe("beta-open");
    expect(PRO_COMPARISON_SOURCES["trader-wall"]).toContain("src/lib/traderWall.ts");
    const annual = PRO_COMPARISON_ROWS.find((r) => r.id === "annual-report")!;
    expect(annual.state).toBe("beta-open");
    expect(PRO_COMPARISON_SOURCES["annual-report"]).toContain("src/data/annualReports/index.ts");
    // 2026-12-27 임시 경계에서 뺀 옛 줄(브리프 카드)은 다시 들어오지 않는다 — 모듈은 따로 남아 있다
    expect(PRO_COMPARISON_SOURCES["brief-card"]).toBeUndefined();
  });
});
