import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ObserveLegendView, RollingCount } from "@/components/globe/ObserveLegend";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import { applyOsintViewPatch } from "@/lib/osintVisualHierarchy";
import { OBSERVE_LEGEND_ITEMS, OBSERVE_NIGHT_TOGGLE, observeNightOn } from "@/lib/observeLegend";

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
    // 암호 같은 「11/11」 대신 사람 말 칩 — 「인프라 · 켜진 표시 N개」 (2027-01-01)
    expect(out).toContain("켜진 표시");
    expect(out).toContain("data-globe-visual-key=\"observe\"");
    // 패널 머리의 전체 카운터는 그대로 남는다
    expect(out).toContain("data-observe-legend-total");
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

  it("11개 토글 위에 「야경」 토글이 따로 선다 — 기본 OFF, 11/11 집계에는 들어가지 않는다", () => {
    const off = html({ prefs: { ...ON_PREFS, showNightSide: false } });
    expect(off).toContain('data-observe-legend-night="0"');
    expect(off).toContain("data-observe-legend-night-toggle");
    expect(off).toContain("야경");
    expect(off).toContain('aria-checked="false"');
    // 11개 집계는 야경과 따로다 — 칩은 켜진 표시 개수만 센다
    expect(off).toContain("켜진 표시");
    expect(off).not.toContain("data-observe-legend-item=\"night-side\"");

    const on = html({ prefs: { ...ON_PREFS, showNightSide: true } });
    expect(on).toContain('data-observe-legend-night="1"');
    expect(on).toContain('aria-checked="true"');
  });

  it("관측창 기본값은 야경 OFF — 한 번에 켜고 끄는 토글은 showNightSide 로 이어진다", () => {
    expect(DEFAULT_LAYER_PREFS.showNightSide).toBe(false);
    expect(ON_PREFS.showNightSide).toBe(false);
    expect(observeNightOn(DEFAULT_LAYER_PREFS)).toBe(false);
    expect(observeNightOn({ showNightSide: true })).toBe(true);
    expect(OBSERVE_NIGHT_TOGGLE.key).toBe("showNightSide");
    expect(OBSERVE_NIGHT_TOGGLE.ko).toBe("야경");
    const src = read("src/components/globe/ObserveLegend.tsx");
    expect(src).toContain("onToggle(OBSERVE_NIGHT_TOGGLE.key, !nightOn)");
    expect(src).toContain("data-observe-legend-night-toggle");
    // 지도는 layerPrefs.showNightSide 를 그대로 본다(예측 화면이 지구본을 덮을 때만 끔)
    const dashboard = read("src/components/GlobeDashboard.tsx");
    expect(dashboard).toContain("showNightSide: layerPrefs.showNightSide && !predictionBoardOpen,");
  });

  it("영어 범례에서도 야경 토글이 선다", () => {
    const out = html({ en: true, prefs: { ...ON_PREFS, showNightSide: false } });
    expect(out).toContain("Night lights");
    expect(out).toContain('data-observe-legend-night="0"');
  });

  it("펼치면 「켜진 선·불빛」 시각 범례와 1줄 안내가 보인다", () => {
    const out = html();
    expect(out).toContain("data-globe-visual-key=\"observe\"");
    expect(out).toContain("data-visual-key-group=\"line\"");
    expect(out).toContain("data-visual-key-entry=\"cables\"");
    expect(out).toContain("data-visual-key-entry=\"pipelines\"");
    expect(out).toContain("data-legend-guide");
    // 켜진 것만 — 끈 레이어는 목록에 없다
    const offDc = html({ prefs: { ...ON_PREFS, showAiDataCenters: false } });
    expect(offDc).not.toContain("data-visual-key-entry=\"data-centers\"");
    const onDc = html({ prefs: { ...ON_PREFS, showAiDataCenters: true } });
    expect(onDc).toContain("data-visual-key-entry=\"data-centers\"");
  });
});
