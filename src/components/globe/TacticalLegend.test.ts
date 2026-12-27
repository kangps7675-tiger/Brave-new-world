import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";
import { TacticalLegendView } from "@/components/globe/TacticalLegend";

function html(prefs: Partial<LayerPrefs>, open: boolean, counts?: Record<string, number>): string {
  return renderToStaticMarkup(
    createElement(TacticalLegendView, {
      en: false,
      compact: false,
      prefs,
      counts,
      open,
      onToggleOpen: () => undefined,
      onToggle: () => undefined,
    }),
  ).replace(/<!-- -->/g, "");
}

describe("TacticalLegendView — 전술창 우측 토글 범례", () => {
  it("접힌 칩은 켜짐/전체만 보여 주고, 패널은 열 때만 그린다", () => {
    const closed = html(DEFAULT_LAYER_PREFS, false);
    expect(closed).toContain("data-tactical-legend-toggle");
    expect(closed).not.toContain("data-tactical-legend-panel");
    const open = html(DEFAULT_LAYER_PREFS, true);
    expect(open).toContain("data-tactical-legend-panel");
    expect(open).toContain("전쟁의 양상");
  });

  it("토글 항목마다 switch 와 켜짐 상태, 파생 항목(교차확인)은 자동 표시", () => {
    const prefs: Partial<LayerPrefs> = { ...DEFAULT_LAYER_PREFS, showWarZones: true, showUcdpEvents: true };
    const out = html(prefs, true, { warZones: 38, firmsCrossCheck: 2 });
    expect(out).toContain('data-tactical-legend-item="war-zones"');
    expect(out).toContain('data-tactical-legend-on="1"');
    expect(out).toContain('data-tactical-legend-toggle-pref="showWarZones"');
    expect(out).toContain('aria-checked="true"');
    // 실데이터 없는 UCDP 는 범례에 없다
    expect(out).not.toContain("ucdp");
    // 교차확인은 토글 없는 파생 항목 — 숫자만
    expect(out).toContain('data-tactical-legend-item="crosscheck"');
    expect(out).toContain('data-tactical-legend-on="derived"');
    expect(out).toMatch(/data-tactical-legend-count="war-zones"[^>]*>38</);
    expect(out).toMatch(/data-tactical-legend-count="crosscheck"[^>]*>2</);
  });

  it("꺼진 항목의 숫자는 지어내지 않고 「—」", () => {
    const prefs: Partial<LayerPrefs> = { ...DEFAULT_LAYER_PREFS, showFirmsFires: false };
    const out = html(prefs, true, { firms: 900 });
    expect(out).toMatch(/data-tactical-legend-count="firms"[^>]*>—</);
  });
});
