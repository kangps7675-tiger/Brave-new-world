import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ReportedStrikeDenseInsetCard,
  ReportedStrikeHeaderCard,
  ReportedStrikeKeySitesCard,
  ReportedStrikeLegendCard,
  ReportedStrikeMapLayers,
  ReportedStrikeSummaryPanel,
} from "@/components/globe/ReportedStrikeMap";
import { buildReportedStrikeMap } from "@/lib/reportedStrikeMap";
import {
  buildReportedStrikeWindowModel,
  buildStrikeMapPresentation,
} from "@/lib/strikeMapPresentation";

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
    expect(src).toContain("buildReportedStrikeWindowModel(liveuaStrikesData, reportedStrikeWindow)");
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

const CARD_EVENTS = [
  {
    id: "a",
    lat: 32.6546,
    lng: 51.668,
    title: "Iranian missiles hit Isfahan",
    source: "Liveuamap",
    url: "https://example.com/a",
    publishedAt: new Date(AT).toISOString(),
    verdict: "confirmed" as const,
  },
  {
    id: "b",
    lat: 33.6,
    lng: 51.668,
    title: "Iranian drones struck the depot",
    facilityLabel: "Depot North",
    source: "NewFeeds",
    url: "https://example.com/b",
    publishedAt: new Date(AT - 3600_000).toISOString(),
    verdict: "solo" as const,
  },
  {
    id: "c",
    lat: 35.6892,
    lng: 51.389,
    title: "Iranian missile hit Tehran",
    source: "RSS",
    url: "https://example.com/c",
    publishedAt: new Date(AT - 60 * 3600_000).toISOString(),
    verdict: "solo" as const,
  },
];

function cardsFor(window: "recent" | "cumulative", anchorAt: number = AT) {
  const built = buildReportedStrikeWindowModel(CARD_EVENTS, window, anchorAt);
  const pres = buildStrikeMapPresentation(built.model, { window, recentDropped: built.dropped });
  return { built, pres };
}

describe("ReportedStrikeHeaderCard — 기간·최근/누적 토글", () => {
  it("최근·누적 버튼을 그리고 현재 창에 aria-pressed를 단다", () => {
    const { pres } = cardsFor("cumulative");
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeHeaderCard, {
        active: true,
        presentation: pres,
        lang: "ko" as const,
        windowMode: "cumulative" as const,
      }),
    );
    expect(html).toContain("data-reported-strike-header");
    expect(html).toContain('data-strike-window="recent"');
    expect(html).toContain('data-strike-window="cumulative"');
    expect(html).toContain("공격이 기록된 곳");
    expect(html).toContain("data-strike-range");
    expect(html).toMatch(/data-strike-window="cumulative"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-strike-window="cumulative"/);
    // 누적 창은 24시간 밖 사건도 포함해 3건
    expect(html).toContain("3건");
  });

  it("최근 창은 48시간 밖 사건이 있으면 몇 건이 빠졌는지 적는다", () => {
    const { pres } = cardsFor("recent");
    expect(pres.recentDropped).toBe(1);
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeHeaderCard, {
        active: true,
        presentation: pres,
        lang: "ko" as const,
        windowMode: "recent" as const,
      }),
    );
    expect(html).toContain("공격·요격 기록");
    expect(html).toContain("data-strike-dropped");
    expect(html).toContain("48시간 밖 1건 제외");
  });

  it("꺼져 있으면 아무것도 그리지 않는다", () => {
    const { pres } = cardsFor("recent");
    expect(
      renderToStaticMarkup(
        createElement(ReportedStrikeHeaderCard, {
          active: false,
          presentation: pres,
          lang: "ko" as const,
          windowMode: "recent" as const,
        }),
      ),
    ).toBe("");
  });
});

describe("ReportedStrikeLegendCard — 신뢰도 범례", () => {
  it("확인·복수·단건·요격·경보·주장·주체 미상 항목을 그린다", () => {
    const { pres } = cardsFor("recent");
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeLegendCard, { active: true, presentation: pres, lang: "ko" as const }),
    );
    expect(html).toContain("data-reported-strike-legend-card");
    expect(html).toContain("확인 — 공식 발표·독립 출처 2곳 이상");
    expect(html).toContain("복수 보도 — 2건 이상, 독립 확인 전");
    expect(html).toContain("보도 1건");
    expect(html).toContain("요격·방어 확인");
    expect(html).toContain("경보·폭발만 확인");
    expect(html).toContain("공격 주장만 — 확인 안 됨");
    expect(html).toContain("◇ 공격 주체 미확인");
    // 최근 창에는 날수 눈금이 없다
    expect(html).not.toContain("data-strike-day-scale");
  });

  it("누적 창에는 실제 데이터의 최대 활동 날짜로 만든 원 크기 눈금이 붙는다", () => {
    const { pres } = cardsFor("cumulative");
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeLegendCard, { active: true, presentation: pres, lang: "ko" as const }),
    );
    expect(html).toContain("data-strike-day-scale");
    expect(html).toContain("공격이 기록된 날수");
    expect(html).toMatch(/\d+일/);
  });

  it("표시할 사건이 없으면 범례를 띄우지 않는다", () => {
    const built = buildReportedStrikeWindowModel([], "recent");
    const pres = buildStrikeMapPresentation(built.model, { window: "recent" });
    expect(
      renderToStaticMarkup(
        createElement(ReportedStrikeLegendCard, { active: true, presentation: pres, lang: "ko" as const }),
      ),
    ).toBe("");
  });
});

describe("ReportedStrikeDenseInsetCard — 밀집 권역 인셋", () => {
  it("겹치는 권역이 있으면 미니 플롯과 확대 버튼을 그린다", () => {
    const { pres } = cardsFor("recent");
    expect(pres.denseInset).not.toBeNull();
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeDenseInsetCard, {
        active: true,
        inset: pres.denseInset,
        lang: "ko" as const,
      }),
    );
    expect(html).toContain("data-strike-inset-card");
    expect(html).toContain("data-strike-inset-focus");
    expect(html).toContain("밀집 권역");
    expect(html).toContain("data-strike-inset-point");
    expect(html).toContain("Isfahan");
  });

  it("인셋이 없으면 그리지 않는다", () => {
    expect(
      renderToStaticMarkup(
        createElement(ReportedStrikeDenseInsetCard, { active: true, inset: null, lang: "ko" as const }),
      ),
    ).toBe("");
  });
});

describe("ReportedStrikeKeySitesCard — 주요 표적 3줄", () => {
  it("확인·단건 상태를 최대 3줄로 그린다", () => {
    const { pres } = cardsFor("cumulative");
    expect(pres.keySites.length).toBe(3);
    const html = renderToStaticMarkup(
      createElement(ReportedStrikeKeySitesCard, {
        active: true,
        rows: pres.keySites,
        lang: "ko" as const,
      }),
    );
    expect(html).toContain("data-strike-keysites-card");
    expect(html).toContain("주요 표적");
    expect(html).toContain("data-strike-keysite-status=\"confirmed\"");
    expect(html).toContain("확인");
    expect(html).toContain("data-strike-keysite-status=\"single\"");
    expect(html).toContain("보도 1건");
    expect((html.match(/data-strike-keysite-row/g) ?? []).length).toBe(3);
  });

  it("줄이 없으면 숨긴다", () => {
    expect(
      renderToStaticMarkup(
        createElement(ReportedStrikeKeySitesCard, { active: true, rows: [], lang: "ko" as const }),
      ),
    ).toBe("");
  });
});

describe("ReportedStrikeMap — 다크 릴리프·신뢰도 코딩 배선", () => {
  it("마커가 신뢰도 등급·채움·모양·반지름을 데이터 속성으로 싣는다", () => {
    const src = readFileSync(new URL("./ReportedStrikeMap.tsx", import.meta.url), "utf8");
    expect(src).toContain("data-strike-tier");
    expect(src).toContain("data-strike-fill");
    expect(src).toContain("data-strike-shape");
    expect(src).toContain("data-strike-actor");
    expect(src).toContain("data-strike-radius");
    expect(src).toContain("data-strike-active-days");
    expect(src).toContain("rotate(45deg)");
    expect(src).toContain("motion-reduce:animate-none");
  });

  it("MapGlobeView가 다크 릴리프를 켜고 끄며 style.load마다 다시 입힌다", () => {
    const src = readFileSync(join(__dirname, "../MapGlobeView.tsx"), "utf8");
    expect(src).toContain("applyStrikeDarkRelief(m, showReportedStrikeMap");
    expect(src).toContain("invalidateDarkReliefState(m)");
    expect(src).toContain("restoreStrikeDarkRelief(map as unknown as BasemapMapLike)");
    expect(src).toContain('map.on("style.load", onStyleLoad)');
  });

  it("MapGlobeView가 머리글·범례·인셋·주요 표적 카드와 기간 창을 한 벌로 배선한다", () => {
    const src = readFileSync(join(__dirname, "../MapGlobeView.tsx"), "utf8");
    expect(src).toContain("buildReportedStrikeWindowModel(liveuaStrikesData, reportedStrikeWindow)");
    expect(src).toContain("useState<StrikeWindowMode>(\"recent\")");
    expect(src).toContain("<ReportedStrikeHeaderCard");
    expect(src).toContain("<ReportedStrikeLegendCard");
    expect(src).toContain("<ReportedStrikeDenseInsetCard");
    expect(src).toContain("<ReportedStrikeKeySitesCard");
    expect(src).toContain("presentation={reportedStrikePresentation}");
    expect(src).toContain("onWindowChange={setReportedStrikeWindow}");
    expect(src).toContain("data-strike-inset-card");
    // 지도 밖 카드는 </Map> 뒤에만 있다
    const mapClose = src.lastIndexOf("</Map>");
    expect(src.indexOf("<ReportedStrikeHeaderCard")).toBeGreaterThan(mapClose);
    expect(src.indexOf("<ReportedStrikeDenseInsetCard")).toBeGreaterThan(mapClose);
    expect(src.indexOf("<ReportedStrikeSummaryPanel")).toBeGreaterThan(mapClose);
    // 지상 시설 카드가 열리면 왼쪽 카드 칸이 비켜 선다
    expect(src).toContain("selectedGroundFacility && !ultraLite ? \"md:left-[24.5rem]\" : \"\"");
  });
});
