import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ObserveLegendView, RollingCount } from "@/components/globe/ObserveLegend";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import { applyOsintViewPatch } from "@/lib/osintVisualHierarchy";
import { OBSERVE_LEGEND_ITEMS } from "@/lib/observeLegend";

const read = (rel: string) => readFileSync(join(__dirname, "..", "..", "..", rel), "utf8");

const ON_PREFS = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");

function html(overrides: Partial<Parameters<typeof ObserveLegendView>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(ObserveLegendView, {
      en: false,
      compact: false,
      prefs: ON_PREFS,
      counts: { firms: 120 },
      open: true,
      onToggleOpen: () => undefined,
      onToggle: () => undefined,
      ...overrides,
    }),
  );
}

describe("ObserveLegendView — 11개 토글 손맛 UX", () => {
  it("접힌 알약과 펼친 패널의 전체 카운터가 롤링 숫자(.cv-legend-roll · tabular-nums)로 그려진다", () => {
    const out = html();
    expect(out).toContain("data-observe-legend");
    expect(out).toContain("data-observe-legend-open=\"1\"");
    expect(out).toContain("cv-legend-roll");
    expect(out).toContain("tabular-nums");
    expect(out).toContain("11");
    expect(out).toContain("/11");
    // 그룹 카운터 3개
    for (const id of ["signals", "network", "energy"]) {
      expect(out).toContain(`data-observe-legend-group-count="${id}"`);
    }
    // 11개 스위치가 그대로 있다
    for (const item of OBSERVE_LEGEND_ITEMS) {
      expect(out).toContain(`data-observe-legend-toggle-pref="${item.keys[0] as string}"`);
    }
  });

  it("스위치·활성 상태 전환에 120~150ms 마이크로 전환(duration-150)이 붙는다", () => {
    const out = html();
    expect(out).toContain("duration-150");
    expect(out).toContain("motion-reduce:transition-none");
    const r = renderToStaticMarkup(createElement(RollingCount, { value: 3 }));
    expect(r).toContain("cv-legend-roll");
    expect(r).toContain(">3<");
  });

  it("롤링·팝 애니메이션은 모션 줄이기에서 꺼진다(globals.css)", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("@keyframes cv-legend-roll");
    expect(css).toContain("@keyframes cv-legend-count-pop");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.cv-legend-roll,\s*\n?\s*\.cv-legend-count-pop\s*\{\s*animation:\s*none;/);
  });

  it("관측창 우측 토글 영역은 한 flex 기둥 — 11개 토글·121개 전체 범례·확대/축소가 겹치지 않게 쌓인다", () => {
    const src = read("src/components/globe/ObserveLegend.tsx");
    expect(src).toContain("data-floating-obstacle=\"observe-legend\"");
    expect(src).toContain("flex flex-col items-end gap-1.5");
    expect(src).toContain("<OsintGroupedLegendView");
    expect(src).toContain("<ObserveLegendView");
    expect(src).toContain("<MapZoomControl");
    // 아코디언 — 한 번에 하나만 펼친다
    expect(src).toContain("setFullOpen(false)");
    expect(src).toContain("setOpen(false)");
    // 소리 없음 — 이 파일에는 오디오 호출이 없다
    expect(src).not.toMatch(/Audio|playSound|SoundEffect/);
  });

  it("관측창 접힘 하단 한 줄(열점·속보·1차 출처 상태줄)은 observeMinimal로 숨는다", () => {
    const dashboard = read("src/components/GlobeDashboard.tsx");
    expect(dashboard).toContain("observeMinimal={isObserveIntelView}");
    const host = read("src/components/globe/DashboardOverlayHost.tsx");
    expect(host).toContain('observeMinimal ? "hidden" : "contents"');
  });
});
