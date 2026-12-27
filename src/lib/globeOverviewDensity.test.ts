import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  GLOBE_OVERVIEW_ATTR,
  OVERVIEW_DENSITY_MAX_ZOOM,
  globeOverviewAttrValue,
  isOverviewDensityZoom,
} from "@/lib/globeOverviewDensity";
import { GLOBAL_CHROME_MAX_ZOOM } from "@/lib/globeGlobalChrome";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("isOverviewDensityZoom — 전역 저줌 시각 밀도 경계", () => {
  it("부트 궤도(3.11)·최대 궤도(2.53)·화면맞춤(2.2~3.0)은 전역 저줌이다", () => {
    expect(isOverviewDensityZoom(3.11)).toBe(true);
    expect(isOverviewDensityZoom(2.53)).toBe(true);
    expect(isOverviewDensityZoom(2.2)).toBe(true);
    expect(isOverviewDensityZoom(2.95)).toBe(true);
  });

  it("전역 부유 라벨과 같은 경계를 쓴다 — 한 단계 들어가면(3.4↑) 콜아웃·별을 되살린다", () => {
    expect(OVERVIEW_DENSITY_MAX_ZOOM).toBe(GLOBAL_CHROME_MAX_ZOOM);
    expect(isOverviewDensityZoom(OVERVIEW_DENSITY_MAX_ZOOM)).toBe(false);
    expect(isOverviewDensityZoom(4.2)).toBe(false);
    expect(isOverviewDensityZoom(6)).toBe(false);
  });

  it("줌을 모르면(undefined·NaN) 저줌으로 단정하지 않는다", () => {
    expect(isOverviewDensityZoom(undefined)).toBe(false);
    expect(isOverviewDensityZoom(Number.NaN)).toBe(false);
    expect(globeOverviewAttrValue(undefined)).toBeUndefined();
  });

  it("속성 값은 저줌이면 \"1\", 아니면 없다", () => {
    expect(globeOverviewAttrValue(2.6)).toBe("1");
    expect(globeOverviewAttrValue(5)).toBeUndefined();
    expect(GLOBE_OVERVIEW_ATTR).toBe("data-globe-overview");
  });
});

describe("MapGlobeView 배선 — 지도 컨테이너가 저줌 속성을 단다", () => {
  const view = read("../components/MapGlobeView.tsx");

  it("줌 상태로 속성 값을 정하고 컨테이너에 붙인다", () => {
    expect(view).toContain('from "@/lib/globeOverviewDensity"');
    expect(view).toContain("globeOverviewAttrValue(");
    expect(view).toMatch(/ref=\{mapContainerRef\}[\s\S]{0,200}\[GLOBE_OVERVIEW_ATTR\]:/);
  });
});

describe("globals.css — 저줌에서 콜아웃 글자 상자와 큰 별 아이콘을 접는다", () => {
  const css = read("../app/globals.css");

  it("콜아웃 칩은 저줌에서 숨기고, 호버·포커스일 때만 연다", () => {
    expect(css).toMatch(
      /\[data-globe-overview="1"\] \.military-exercise-marker \[data-military-exercise-chip\][\s\S]{0,260}display:\s*none\s*!important/,
    );
    expect(css).toMatch(
      /\[data-globe-overview="1"\] \.energy-anomaly-marker \[data-energy-anomaly-chip\][\s\S]{0,120}display:\s*none\s*!important/,
    );
    expect(css).toMatch(
      /\.military-exercise-marker:hover \[data-military-exercise-chip\][\s\S]{0,400}display:\s*flex\s*!important/,
    );
    expect(css).toMatch(
      /\.energy-anomaly-marker:hover \[data-energy-anomaly-chip\][\s\S]{0,300}display:\s*flex\s*!important/,
    );
    expect(css).toMatch(/\.military-exercise-marker:focus-within \[data-military-exercise-chip\]/);
    expect(css).toMatch(/\.energy-anomaly-marker:focus-within \[data-energy-anomaly-chip\]/);
  });

  it("전략 핵시설 별은 저줌에서 작은 점으로 줄고, 호버하면 별이 돌아온다", () => {
    expect(css).toMatch(
      /\[data-globe-overview="1"\] \.strategic-nuclear-marker \.strategic-nuclear-badge\s*\{[^}]*width:\s*6px\s*!important/,
    );
    expect(css).toMatch(
      /\[data-globe-overview="1"\] \.strategic-nuclear-marker \.strategic-nuclear-badge svg\s*\{[^}]*display:\s*none/,
    );
    expect(css).toMatch(
      /\[data-globe-overview="1"\] \.strategic-nuclear-marker:hover \.strategic-nuclear-badge\s*\{[^}]*width:\s*20px\s*!important/,
    );
    expect(css).toMatch(
      /\[data-globe-overview="1"\] \.strategic-nuclear-marker:hover \.strategic-nuclear-badge svg\s*\{[^}]*display:\s*block/,
    );
  });

  it("저줌 신호 점은 천천히 숨 쉬고, 모션 줄이기에서는 멈춘다", () => {
    expect(css).toContain("@keyframes cv-overview-signal-breathe");
    expect(css).toContain("cv-overview-signal-breathe");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*cv-overview-signal-breathe[\s\S]*animation:\s*none/,
    );
  });
});

describe("겹친 채움 링 — 저줌에서는 채움을 낮추고 1px 반투명 테두리 위주로", () => {
  it("map-rings가 줌 식으로 채움·테두리 불투명도를 쓴다", () => {
    const view = read("../components/MapGlobeView.tsx");
    expect(view).toContain("RING_FILL_OPACITY_BY_ZOOM");
    expect(view).toContain("RING_STROKE_OPACITY_BY_ZOOM");
    const idx = view.indexOf('id="map-rings"');
    const block = view.slice(idx, idx + 800);
    expect(block).toContain('"circle-opacity": RING_FILL_OPACITY_BY_ZOOM');
    expect(block).toContain('"circle-stroke-opacity": RING_STROKE_OPACITY_BY_ZOOM');
    expect(block).not.toContain('"circle-opacity": 0.35');
  });

  it("전역 저줌 채움 불투명도가 예전 0.35보다 크게 낮다", async () => {
    const {
      RING_FILL_OPACITY_BY_ZOOM,
      SEA_ALERT_RING_OPACITY_BY_ZOOM,
    } = await import("@/lib/mapGlobeLayers");
    const fill = RING_FILL_OPACITY_BY_ZOOM as unknown[];
    // ["interpolate", ["linear"], ["zoom"], 1.5, 0.06, 3.4, 0.1, ...]
    expect(fill[0]).toBe("interpolate");
    expect(fill[2]).toEqual(["zoom"]);
    expect(Number(fill[3])).toBe(1.5);
    expect(Number(fill[4])).toBeLessThan(0.15);
    expect(Number(fill[5])).toBe(OVERVIEW_DENSITY_MAX_ZOOM);
    expect(Number(fill[6])).toBeLessThan(0.15);
    const sea = SEA_ALERT_RING_OPACITY_BY_ZOOM as unknown[];
    expect(sea[2]).toEqual(["zoom"]);
    expect(Number(sea[4])).toBeLessThan(0.25);
  });
});
