import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ExternalLayerChips } from "@/components/globe/ExternalLayerChips";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";

describe("ExternalLayerChips — 인텔 | 지형 베이스맵 토글", () => {
  it("칩 줄은 두 언어로 인텔/지형 토글과 일곱 체크박스를 함께 그린다", () => {
    const ko = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "ko",
        prefs: { ...DEFAULT_LAYER_PREFS, showClouds: true },
        onToggle: () => {},
        basemapMode: "terrain",
        onBasemapModeChange: () => {},
      }),
    );
    expect(ko).toContain("data-globe-view-toggle");
    expect(ko).toContain("data-basemap-mode-toggle");
    expect(ko).toContain('data-globe-view-mode="intel"');
    expect(ko).toContain('data-globe-view-mode="terrain"');
    expect(ko).toContain('data-basemap-mode="intel"');
    expect(ko).toContain('data-basemap-mode="terrain"');
    expect(ko).toContain("인텔");
    expect(ko).toContain("지형");
    // aria-pressed는 현재 basemapMode와 정확히 일치한다
    expect(ko).toMatch(/data-basemap-mode="terrain"[^>]*aria-pressed="true"/);
    expect(ko).toMatch(/data-basemap-mode="intel"[^>]*aria-pressed="false"/);
    for (const id of ["vessels", "civair", "milair", "factions", "frontline", "clouds", "nightside"]) {
      expect(ko).toContain(`data-layer-chip="${id}"`);
    }

    const en = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "en",
        prefs: DEFAULT_LAYER_PREFS,
        onToggle: () => {},
        basemapMode: "intel",
        onBasemapModeChange: () => {},
      }),
    );
    expect(en).toContain(">Intel<");
    expect(en).toContain(">Terrain<");
    expect(en).toMatch(/data-basemap-mode="intel"[^>]*aria-pressed="true"/);
    expect(en).toMatch(/data-basemap-mode="terrain"[^>]*aria-pressed="false"/);
  });

  it("토글 설명은 실제 동작(다크 인텔 vs 위성 지형, 두 모드 모두 오버레이 유지)을 말한다", () => {
    const html = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "ko",
        prefs: DEFAULT_LAYER_PREFS,
        onToggle: () => {},
        basemapMode: "intel",
        onBasemapModeChange: () => {},
      }),
    );
    const intelLabel = html.match(/data-basemap-mode="intel"[^>]*aria-label="([^"]*)"/)?.[1] ?? "";
    const terrainLabel = html.match(/data-basemap-mode="terrain"[^>]*aria-label="([^"]*)"/)?.[1] ?? "";
    expect(intelLabel).toContain("다크 지구본");
    expect(intelLabel).toContain("열점");
    expect(intelLabel).toContain("구름");
    expect(terrainLabel).toContain("위성 지형");
    expect(terrainLabel).toContain("열점");
    expect(terrainLabel).toContain("항모");
    // "인텔 오버레이를 숨긴다"는 예전 설명이 남아 있지 않다
    expect(terrainLabel).not.toContain("숨기");
  });

  it("전환 함수가 없으면 토글을 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "ko",
        prefs: DEFAULT_LAYER_PREFS,
        onToggle: () => {},
      }),
    );
    expect(html).not.toContain("data-globe-view-toggle");
    expect(html).not.toContain("data-basemap-mode-toggle");
  });
});
