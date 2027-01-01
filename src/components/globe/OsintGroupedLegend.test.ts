import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";
import {
  OSINT_GROUPS,
  OSINT_LAYER_ITEMS,
  osintGroupCounts,
  osintOverallCounts,
} from "@/lib/osintVisualHierarchy";
import {
  OsintGroupedLegendView,
  OsintSwatch,
  type OsintGroupedLegendViewProps,
} from "@/components/globe/OsintGroupedLegend";

function props(overrides: Partial<OsintGroupedLegendViewProps> = {}): OsintGroupedLegendViewProps {
  return {
    en: false,
    compact: false,
    prefs: { ...DEFAULT_LAYER_PREFS },
    counts: {},
    open: false,
    onToggleOpen: () => undefined,
    onToggle: () => undefined,
    detailId: null,
    onDetail: () => undefined,
    ...overrides,
  };
}

function html(overrides: Partial<OsintGroupedLegendViewProps> = {}): string {
  return renderToStaticMarkup(createElement(OsintGroupedLegendView, props(overrides)));
}

describe("OsintGroupedLegend — 접힌 칩", () => {
  it("첫 진입은 접힌 칩 하나 — 전체 켜짐/전체 수를 정확히 센다", () => {
    const prefs: LayerPrefs = { ...DEFAULT_LAYER_PREFS };
    const overall = osintOverallCounts(prefs);
    const out = html({ prefs });
    expect(out).toContain("data-osint-legend");
    expect(out).toContain('data-osint-legend-open="0"');
    expect(out).toContain(`전체 레이어 · 켜진 표시 ${overall.on}개`);
    expect(out).not.toContain(`범례 ${overall.on}/${overall.total}`);
    expect(out).not.toContain("data-osint-legend-panel");
  });

  it("영어 모드에서는 All layers · shown N", () => {
    const out = html({ en: true });
    const overall = osintOverallCounts(DEFAULT_LAYER_PREFS);
    expect(out).toContain(`All layers · shown ${overall.on}`);
  });
});

describe("OsintGroupedLegend — 펼친 그룹 패널", () => {
  it("모든 그룹과 그룹별 on/total 카운터가 보인다", () => {
    const prefs: LayerPrefs = { ...DEFAULT_LAYER_PREFS, showSubmarineCables: true };
    const out = html({ open: true, prefs });
    expect(out).toContain('data-osint-legend-open="1"');
    expect(out).toContain("data-osint-legend-panel");
    for (const g of OSINT_GROUPS) {
      expect(out).toContain(`data-osint-legend-group="${g.id}"`);
      const gc = osintGroupCounts(prefs, g.id);
      expect(out).toContain(`data-osint-legend-group-count="${g.id}"`);
      expect(out).toContain(`${gc.on}/${gc.total}`);
    }
    expect(out).toContain("신호");
    expect(out).toContain("네트워크");
    const en = html({ open: true, en: true });
    expect(en).toContain("SIGNALS");
    expect(en).toContain("NETWORK");
  });

  it("모든 레이어 행이 실제 LayerPrefs 토글과 함께 그려진다", () => {
    const out = html({ open: true });
    for (const item of OSINT_LAYER_ITEMS) {
      expect(out).toContain(`data-osint-legend-item="${item.id}"`);
      expect(out).toContain(`data-osint-legend-toggle-pref="${item.prefKey as string}"`);
    }
    // 야경 토글은 관측창 기본 OFF 상태로 보인다
    expect(out).toMatch(
      /data-osint-legend-toggle-pref="showNightSide"[^>]*aria-checked="false"|aria-checked="false"[^>]*data-osint-legend-toggle-pref="showNightSide"/,
    );
  });

  it("실제로 불러온 건수만 숫자로, 없으면 「—」로 둔다", () => {
    const prefs: LayerPrefs = { ...DEFAULT_LAYER_PREFS, showFirmsFires: true };
    const out = html({ open: true, prefs, counts: { firms: 1234 } });
    expect(out).toMatch(/data-osint-legend-count="firms"[^>]*>1,234</);
    expect(out).toContain("—");
    // 꺼진 레이어는 값이 있어도 숫자를 보여 주지 않는다
    const off = html({ open: true, prefs: { ...DEFAULT_LAYER_PREFS, showFirmsFires: false }, counts: { firms: 5 } });
    expect(off).toMatch(/data-osint-legend-count="firms"[^>]*>—</);
  });

  it("이름을 누르면 그 레이어의 설명·출처 상세 카드가 뜬다", () => {
    const out = html({ open: true, detailId: "cables" });
    expect(out).toContain('data-osint-legend-detail-card="cables"');
    expect(out).toContain("해저 통신 케이블");
    expect(out).toContain("출처:");
    // 출처가 연결되지 않은 레이어는 솔직하게 미연결로 표시한다
    const noSrc = html({ open: true, detailId: "csto-bloc" });
    expect(noSrc).toContain("출처: 미연결");
    // 출처 칸은 있지만 미연결로 적힌 레이어는 그 문구를 그대로 보여 준다
    const ixp = html({ open: true, detailId: "ixp" });
    expect(ixp).toContain("(출처 미연결)");
  });

  it("정유시설·대형 댐이 에너지 그룹에 있고, 상세 카드에 실제 출처가 뜬다", () => {
    const out = html({ open: true });
    expect(out).toContain('data-osint-legend-item="oil-refineries"');
    expect(out).toContain('data-osint-legend-toggle-pref="showOilRefineries"');
    expect(out).toContain('data-osint-legend-item="dams"');
    expect(out).toContain('data-osint-legend-toggle-pref="showDams"');
    expect(out).toContain('data-osint-legend-why="oil-refineries"');
    expect(out).toContain("공습·가동 중단 시 휘발유·디젤 가격 직결");
    expect(out).toContain("파괴·차단 시 전력·식수·하류 도시 마비");
    const refinery = html({ open: true, detailId: "oil-refineries" });
    expect(refinery).toContain('data-osint-legend-detail-card="oil-refineries"');
    expect(refinery).toContain("Climate TRACE (CC BY 4.0)");
    const dam = html({ open: true, detailId: "dams" });
    expect(dam).toContain('data-osint-legend-detail-card="dams"');
    expect(dam).toContain("Global Dam Watch v1.0");
    // 두 레이어는 관측창 기본 ON (관측창 프리셋) — 관측창 프리셋을 씌운 prefs 로 확인
    const observePrefs = { ...DEFAULT_LAYER_PREFS, showOilRefineries: true, showDams: true };
    const on = html({ open: true, prefs: observePrefs });
    expect(on).toMatch(
      /data-osint-legend-toggle-pref="showOilRefineries"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-osint-legend-toggle-pref="showOilRefineries"/,
    );
    expect(on).toMatch(
      /data-osint-legend-toggle-pref="showDams"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-osint-legend-toggle-pref="showDams"/,
    );
  });

  it("마커 모양 스와치가 모양마다 그려진다", () => {
    const shapes = ["glow", "dot", "ring", "diamond", "square", "line", "dash", "hatch", "fill", "aircraft", "ship", "star", "triangle", "arc"] as const;
    for (const shape of shapes) {
      const svg = renderToStaticMarkup(createElement(OsintSwatch, { shape, color: "#ff6a2b" }));
      expect(svg).toContain("<svg");
      expect(svg).toContain("#ff6a2b");
    }
  });
});
