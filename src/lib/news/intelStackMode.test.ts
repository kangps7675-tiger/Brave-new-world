import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clampIntelStackClearancePx, initialIntelDockCollapsed } from "@/lib/news/intelStackMode";

describe("clampIntelStackClearancePx", () => {
  it("pads measured height", () => {
    expect(clampIntelStackClearancePx(100, 900)).toBe(110);
  });

  it("never exceeds ~36vh", () => {
    const vh = 800;
    const capped = clampIntelStackClearancePx(600, vh);
    expect(capped).toBeLessThanOrEqual(Math.floor(vh * 0.36));
  });

  it("keeps a minimum floor", () => {
    expect(clampIntelStackClearancePx(10, 900)).toBe(52);
  });
});

/**
 * 2027-01-01 지시 — `4 인프라`(observe) 모드에서는 하단 「현위치 / 헤드라인」 서랍이 펼쳐진 채
 * 지구본 하단을 가리지 않도록 기본 접힘으로 연다(사용자가 손잡이를 눌러 펼치는 동선은 유지).
 */
describe("initialIntelDockCollapsed — 4 인프라 모드 하단 서랍 기본 접힘", () => {
  it("관측 모드(기본 접힘)에서는 세션 저장값과 무관하게 접는다", () => {
    expect(initialIntelDockCollapsed(true, false)).toBe(true);
    expect(initialIntelDockCollapsed(true, true)).toBe(true);
  });

  it("다른 모드에서는 세션에 기억된 값(기본 펼침)을 따른다", () => {
    expect(initialIntelDockCollapsed(false, false)).toBe(false);
    expect(initialIntelDockCollapsed(false, true)).toBe(true);
  });

  it("GlobeDashboard 가 관측 모드에서만 collapsedByDefault 를 켠다", () => {
    const root = join(__dirname, "..", "..");
    const dashboard = (readFileSync(join(root, "components/GlobeDashboard.tsx"), "utf8") + readFileSync(join(root, "components/globe/DashboardMapOverlays.tsx"), "utf8"));
    expect(dashboard).toContain('collapsedByDefault={globeMode === "observe"}');
  });

  it("서랍이 접힌 채로 열렸어도 사용자가 펼치면 그 모드에 있는 동안 다시 접지 않는다", () => {
    const root = join(__dirname, "..", "..");
    const stack = readFileSync(join(root, "components/BottomIntelStack.tsx"), "utf8");
    // 효과는 collapsedByDefault 가 바뀔 때만 돈다 — 펼침(setDockCollapsed(false))은 모드가 그대로면 유지
    expect(stack).toContain("setDockCollapsed(initialIntelDockCollapsed(collapsedByDefault, readIntelDockCollapsed()));");
    expect(stack).toContain("}, [collapsedByDefault]);");
    expect(stack).toContain("collapsedByDefault?: boolean;");
    // 접힘 상태에서도 펼치기 버튼(expandDock)은 그대로다
    expect(stack).toContain("onClick={expandDock}");
  });
});
