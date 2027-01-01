import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GLOBE_MODE_IDS, globeModeHud, globeModePatch, type GlobeModeId } from "./globeModes";
import {
  globeModeRegionZoomSeed,
  regionAutoZoomPending,
  syncRegionZoomPrevForModePreset,
  type RegionAutoZoomFlags,
} from "./globeRegionAutoZoom";

const root = join(__dirname, "..");
const dashboard = readFileSync(join(root, "components/GlobeDashboard.tsx"), "utf8");

/**
 * 2027-01-01 필성 제보 — 「3번 전황 버튼 누르는 순간 우크라이나 상공으로 날아감」.
 *
 * 재현: `/?mode=prediction`(2 예측) 로드 → `3 전황` 클릭 → 우크라/유럽 상공 줌 ~6 평면 지도.
 * 원인: GlobeDashboard 의 자동 지역 확대 효과가 `showUkraineControl`·`showNeptun` 의 false→true
 *       변화를 「사용자가 레이어를 켰다」로 보고 우크라 전선 bbox / NEPTUN(49, 32) 로 날아갔다.
 *       전황 프리셋은 이 두 레이어를 켜므로, 예측·시장·인프라에서 프리셋 전환할 때마다 튀었다.
 *       반대로 `?mode=tactical` 새로고침은 처음부터 true 라 변화가 없어 멀쩡했다.
 * 수정: 프리셋 적용 때 그 프리셋이 정하는 값을 「직전 상태」에 미리 맞춰(syncRegionZoomPrevForModePreset),
 *       전환 판정(regionAutoZoomPending)이 프리셋 전환을 사용자 토글로 오인하지 않는다.
 */

const ZOOM_KEYS = new Set(["showUkraineControl", "showNeptun"]);

function presetZoomFlags(id: GlobeModeId): Partial<RegionAutoZoomFlags> {
  const patch = globeModePatch(id) as unknown as Record<string, unknown>;
  const out: Partial<RegionAutoZoomFlags> = {};
  if (typeof patch.showUkraineControl === "boolean") out.ukraine = patch.showUkraineControl;
  if (typeof patch.showNeptun === "boolean") out.neptun = patch.showNeptun;
  return out;
}

/** 모드 프리셋을 적용했을 때의 우크라/네프툰 상태 (프리셋이 건드리지 않는 키는 이전 값 유지) */
function applyPreset(state: RegionAutoZoomFlags, id: GlobeModeId): RegionAutoZoomFlags {
  const p = presetZoomFlags(id);
  return { ukraine: p.ukraine ?? state.ukraine, neptun: p.neptun ?? state.neptun };
}

describe("3 전황 프리셋 전환 — 우크라 상공 자동 확대 버그 회귀 방지", () => {
  const fresh: RegionAutoZoomFlags = { ukraine: false, neptun: false };

  it("전황 프리셋은 우크라 전선·NEPTUN 레이어를 둘 다 켠다", () => {
    expect(presetZoomFlags("tactical")).toEqual({ ukraine: true, neptun: true });
    expect(globeModeRegionZoomSeed("tactical")).toEqual({ ukraine: true, neptun: true });
  });

  it("2 예측 · 1 시장 · 4 인프라 어디서 눌러도 전황 전환 뒤 자동 확대가 켜지지 않는다", () => {
    for (const from of ["prediction", "trader", "observe"] as const) {
      const before = applyPreset(fresh, from);
      const after = applyPreset(before, "tactical");
      expect(after).toEqual({ ukraine: true, neptun: true });

      // 예전 동작이었다면: 상태 차이만 보는 판정이 「사용자가 켰다」로 오인해 우크라·NEPTUN 확대를 예약했다
      expect(regionAutoZoomPending(before, after)).toEqual({ ukraine: true, neptun: true });

      // 수정 후: 프리셋 적용 때 직전 상태를 프리셋 값으로 맞추므로 확대 예약이 없다
      const prevForPreset = syncRegionZoomPrevForModePreset(before, "tactical");
      expect(prevForPreset).toEqual({ ukraine: true, neptun: true });
      expect(regionAutoZoomPending(prevForPreset, after)).toEqual({ ukraine: false, neptun: false });
    }
  });

  it("?mode=tactical 새로고침(첫 상태가 이미 켜짐)도 자동 확대가 없다", () => {
    const after = applyPreset(fresh, "tactical");
    const prevAtMount = syncRegionZoomPrevForModePreset(fresh, "tactical");
    expect(regionAutoZoomPending(prevAtMount, after)).toEqual({ ukraine: false, neptun: false });
  });

  it("프리셋은 전황이 정하는 키만 직전 상태에 맞춘다 — 건드리지 않는 레이어는 그대로 둔다", () => {
    const prev: RegionAutoZoomFlags = { ukraine: false, neptun: true };
    const trader = syncRegionZoomPrevForModePreset(prev, "trader");
    // trader 프리셋은 showUkraineControl 만 false 로 정한다 — neptun 은 직전 값 유지
    expect(trader.ukraine).toBe(presetZoomFlags("trader").ukraine ?? prev.ukraine);
    expect(trader.neptun).toBe(presetZoomFlags("trader").neptun ?? prev.neptun);
    for (const id of GLOBE_MODE_IDS) {
      const seed = globeModeRegionZoomSeed(id);
      const patch = globeModePatch(id) as unknown as Record<string, unknown>;
      for (const [k, key] of [
        ["ukraine", "showUkraineControl"],
        ["neptun", "showNeptun"],
      ] as const) {
        if (key in patch) expect(seed[k]).toBe(patch[key]);
        else expect(seed[k]).toBeUndefined();
      }
    }
  });

  it("레이어 칩으로 직접 켜는 길은 그대로 자동 확대를 예약한다(사용자 토글 보존)", () => {
    expect(regionAutoZoomPending({ ukraine: false, neptun: false }, { ukraine: true, neptun: false })).toEqual({
      ukraine: true,
      neptun: false,
    });
    expect(regionAutoZoomPending({ ukraine: false, neptun: false }, { ukraine: false, neptun: true })).toEqual({
      ukraine: false,
      neptun: true,
    });
  });

  it("GlobeDashboard — 프리셋 적용이 직전 상태를 맞추고, 자동 확대 효과가 그 판정을 쓴다", () => {
    expect(dashboard).toContain("syncRegionZoomPrevForModePreset(");
    expect(dashboard).toContain("regionAutoZoomPending(");
    expect(dashboard).toContain("prevUkraineLayerOnRef.current = zoomPrev.ukraine;");
    expect(dashboard).toContain("prevNeptunLayerOnRef.current = zoomPrev.neptun;");
    // 사용자가 직접 켜는 토글은 기존처럼 pending 을 세운다(확대 유지)
    expect(dashboard).toContain("setUkraineFrontLegendEngaged(true);\n    ukraineZoomPendingRef.current = true;");
    const neptunSetter = dashboard.slice(dashboard.indexOf("const setShowNeptun = (v: boolean)"), dashboard.indexOf("const setShowEastAsiaAdiz"));
    expect(neptunSetter).toContain("neptunZoomPendingRef.current = true;");
    // 이 두 키가 아닌 레이어는 프리셋 직전 상태 보정에 쓰지 않는다
    expect([...ZOOM_KEYS].every((k) => dashboard.includes(k))).toBe(true);
  });
});

describe("모드 3 이름 — 전황 (Mode 03)", () => {
  it("전환 HUD 문구는 MODE 03 · 전황 + 교전·사건 교차검증 + 앰버 점 색이다", () => {
    expect(globeModeHud("tactical", "ko")).toEqual({
      code: "MODE 03",
      label: "전황",
      hint: "교전·사건 교차검증",
      dotClass: "bg-cv-amber",
    });
    expect(globeModeHud("tactical", "en")).toEqual({
      code: "MODE 03",
      label: "Conflict",
      hint: "Combat events, cross-checked",
      dotClass: "bg-cv-amber",
    });
  });

  it("네 모드 HUD 코드는 MODE 01~04 이고 영문 HUD 에 한글이 없다", () => {
    const codes = GLOBE_MODE_IDS.map((id) => globeModeHud(id, "ko").code);
    expect(codes).toEqual(["MODE 01", "MODE 02", "MODE 03", "MODE 04"]);
    for (const id of GLOBE_MODE_IDS) {
      const en = globeModeHud(id, "en");
      expect([en.code, en.label, en.hint].join(" ")).not.toMatch(/[가-힣]/);
      expect(globeModeHud(id, "ko").hint.length).toBeGreaterThan(0);
    }
  });
});
