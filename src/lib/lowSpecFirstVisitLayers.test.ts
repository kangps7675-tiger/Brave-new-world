import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LOW_SPEC_FIRST_VISIT_OFF,
  readFirstVisitDevice,
  withLowSpecFirstVisitOff,
} from "@/lib/firstScreenLayers";
import { buildDomainOverviewPrefs } from "@/lib/entryOverview";
import { buildCompactPrefs } from "@/lib/compactViewPreset";
import { applyUltraLiteToLayerPrefs } from "@/lib/ultraLiteMode";
import { DEFAULT_LAYER_PREFS, firstVisitLayerPrefs } from "@/lib/layerPrefs";

describe("저사양·모바일 첫 진입 보조 레이어 OFF", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("약한 기기·Compact 화면이 아니면 받은 객체를 그대로 돌려준다", () => {
    const base = { ...DEFAULT_LAYER_PREFS };
    expect(withLowSpecFirstVisitOff(base, { weak: false, compact: false })).toBe(base);
  });

  it("약한 기기이든 Compact 모바일이든 같은 보조 레이어를 내린다", () => {
    const base = {
      ...DEFAULT_LAYER_PREFS,
      showUkmtoIncidents: true,
      showConflictEvents: true,
      showUkraineControl: true,
    };
    for (const device of [
      { weak: true, compact: false },
      { weak: false, compact: true },
    ]) {
      const next = withLowSpecFirstVisitOff(base, device);
      for (const key of LOW_SPEC_FIRST_VISIT_OFF) {
        expect(next[key], key).toBe(false);
      }
      // 핵심 속보·지도 레이어는 그대로 남는다
      expect(next.showUkmtoIncidents).toBe(true);
      expect(next.showConflictEvents).toBe(true);
      expect(next.showUkraineControl).toBe(true);
    }
  });

  it("목록에 든 것은 장식·참조 레이어뿐 — 핵심 속보 레이어는 넣지 않는다", () => {
    expect(LOW_SPEC_FIRST_VISIT_OFF).toContain("showCelestial");
    expect(LOW_SPEC_FIRST_VISIT_OFF).toContain("showMilitaryExercises");
    expect(LOW_SPEC_FIRST_VISIT_OFF).toContain("showAxisNetwork");
    expect(LOW_SPEC_FIRST_VISIT_OFF).not.toContain("showConflictEvents");
    expect(LOW_SPEC_FIRST_VISIT_OFF).not.toContain("showFirmsFires");
    expect(LOW_SPEC_FIRST_VISIT_OFF).not.toContain("showUkraineControl");
    expect(LOW_SPEC_FIRST_VISIT_OFF).not.toContain("showUkmtoIncidents");
  });

  it("서버·node 환경에서는 기기 신호가 없다 — 첫 방문 기본값 그대로", () => {
    expect(readFirstVisitDevice()).toEqual({ weak: false, compact: false });
    const v = firstVisitLayerPrefs(DEFAULT_LAYER_PREFS);
    // 2026-12-27 관측창 프리셋 — 해·달 장식(showCelestial)은 내리고, 훈련 구역·사건 콜아웃은 남긴다
    expect(v.showCelestial).toBe(false);
    expect(v.showMilitaryExercises).toBe(true);
    expect(v.showConflictEvents).toBe(true);
  });

  it("약한 기기 브라우저(코어 4개 이하)면 첫 방문 기본값에서 보조 레이어가 빠진다", () => {
    vi.stubGlobal("navigator", { hardwareConcurrency: 4, userAgent: "test" });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal("document", {
      documentElement: { getAttribute: () => null },
    });
    expect(readFirstVisitDevice()).toEqual({ weak: true, compact: false });
    const v = firstVisitLayerPrefs(DEFAULT_LAYER_PREFS);
    for (const key of LOW_SPEC_FIRST_VISIT_OFF) expect(v[key], key).toBe(false);
    expect(v.showConflictEvents).toBe(true);
  });

  it("Compact 모바일(html[data-compact=1])이면 같은 목록이 빠진다", () => {
    vi.stubGlobal("navigator", { hardwareConcurrency: 8, userAgent: "test" });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal("document", {
      documentElement: { getAttribute: (name: string) => (name === "data-compact" ? "1" : null) },
    });
    expect(readFirstVisitDevice()).toEqual({ weak: false, compact: true });
    const v = firstVisitLayerPrefs(DEFAULT_LAYER_PREFS);
    expect(v.showMilitaryExercises).toBe(false);
    expect(v.showCelestial).toBe(false);
  });

  it("첫 화면 히어로(초경량)에서도 보조 레이어를 내린다 — 레이어 서랍에서 켜면 되돌아온다", () => {
    const normal = buildDomainOverviewPrefs("conflict", { breaking: true });
    expect(normal.showMilitaryExercises).toBe(true);

    const ultra = buildDomainOverviewPrefs("conflict", { breaking: true, ultraLite: true });
    for (const key of LOW_SPEC_FIRST_VISIT_OFF) expect(ultra[key], key).toBe(false);
    expect(ultra.showConflictEvents).toBe(true);
    expect(ultra.showFirmsFires).toBe(true);

    // 사용자가 레이어를 켜면 그 값이 그대로 남는다(강제 OFF 목록이 아니다)
    const saved = { ...DEFAULT_LAYER_PREFS, showMilitaryExercises: true };
    expect(saved.showMilitaryExercises).toBe(true);
  });

  it("Compact 모바일 칩 프리셋(폴리곤)에는 훈련 구역이 빠지고 전선·진영·해상 경보만 남는다", () => {
    const compact = buildCompactPrefs("conflict", "frontline", { labelLanguage: "ko" });
    expect(compact.showMilitaryExercises).toBe(false);
    expect(compact.showUkraineControl).toBe(true);
    expect(compact.showAlliedBlocs).toBe(true);
    expect(compact.showUkmtoIncidents).toBe(true);
  });

  it("초경량 모드는 해·달 장식(showCelestial)을 강제 OFF 한다", () => {
    const next = applyUltraLiteToLayerPrefs({ ...DEFAULT_LAYER_PREFS, showCelestial: true });
    expect(next.showCelestial).toBe(false);
  });
});
