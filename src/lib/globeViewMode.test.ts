import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DEFAULT_GLOBE_VIEW_MODE,
  GLOBE_VIEW_MODE_STORAGE_KEY,
  loadGlobeViewMode,
  parseGlobeViewMode,
  saveGlobeViewMode,
} from "@/lib/globeViewMode";
import { ExternalLayerChips } from "@/components/globe/ExternalLayerChips";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";

describe("지구본 보기 모드 — 인텔/지형", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("기본값은 인텔 — 저장값이 없거나 모르는 값이면 인텔", () => {
    expect(DEFAULT_GLOBE_VIEW_MODE).toBe("intel");
    expect(parseGlobeViewMode(null)).toBe("intel");
    expect(parseGlobeViewMode("")).toBe("intel");
    expect(parseGlobeViewMode("satellite")).toBe("intel");
    expect(parseGlobeViewMode("terrain")).toBe("terrain");
  });

  it("지형 모드를 저장하면 다시 읽는다", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    });
    expect(loadGlobeViewMode()).toBe("intel");
    saveGlobeViewMode("terrain");
    expect(store.get(GLOBE_VIEW_MODE_STORAGE_KEY)).toBe("terrain");
    expect(loadGlobeViewMode()).toBe("terrain");
    saveGlobeViewMode("intel");
    expect(loadGlobeViewMode()).toBe("intel");
  });

  it("저장소가 막혀도 기본값으로 돌아간다", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(loadGlobeViewMode()).toBe("intel");
    expect(() => saveGlobeViewMode("terrain")).not.toThrow();
  });

  it("칩 줄은 두 언어로 인텔/지형 토글과 여섯 체크박스를 함께 그린다", () => {
    const ko = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "ko",
        prefs: { ...DEFAULT_LAYER_PREFS, showClouds: true },
        onToggle: () => {},
        viewMode: "terrain",
        onViewModeChange: () => {},
      }),
    );
    expect(ko).toContain("data-globe-view-toggle");
    expect(ko).toContain('data-globe-view-mode="intel"');
    expect(ko).toContain('data-globe-view-mode="terrain"');
    expect(ko).toContain("인텔");
    expect(ko).toContain("지형");
    expect(ko).toMatch(/data-globe-view-mode="terrain"[^>]*aria-pressed="true"/);
    expect(ko).toMatch(/data-globe-view-mode="intel"[^>]*aria-pressed="false"/);
    for (const id of ["vessels", "civair", "milair", "factions", "frontline", "clouds"]) {
      expect(ko).toContain(`data-layer-chip="${id}"`);
    }

    const en = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "en",
        prefs: DEFAULT_LAYER_PREFS,
        onToggle: () => {},
        viewMode: "intel",
        onViewModeChange: () => {},
      }),
    );
    expect(en).toContain(">Intel<");
    expect(en).toContain(">Terrain<");
    expect(en).toMatch(/data-globe-view-mode="intel"[^>]*aria-pressed="true"/);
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
  });
});
