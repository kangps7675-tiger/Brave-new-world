import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 2026-12-26 실서버 점검 — 상단 `수렴 경보` 배너가 바로 뒤 `핵심 선행 신호` 카드를 덮어 글자가 잘렸다.
 * 속보·수렴 경보 배너(`FlashAlertOverlay`, `[data-flash-banner]`)가 떠 있는 동안은
 * 핵심 선행 신호 히어로(`[data-first-signal-host="globe"]`)를 감춘다 — 확전 신호 창과 같은 방식.
 */
const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("상단 배너 두 장 겹침 — 수렴 경보 ↔ 핵심 선행 신호", () => {
  it("핵심 선행 신호 히어로 호스트에 data-first-signal-host=globe가 붙어 있다", () => {
    expect(read("../GlobeDashboard.tsx")).toContain('data-first-signal-host="globe"');
  });

  it("속보·수렴 경보 배너가 떠 있는 동안 히어로를 감춘다", () => {
    const css = read("../../app/globals.css");
    expect(css).toMatch(
      /body:has\(\[data-flash-banner\]\) \[data-first-signal-host="globe"\]\s*\{\s*visibility: hidden;/,
    );
  });

  it("수렴 경보도 같은 [data-flash-banner] 배너로 그린다", () => {
    const overlay = read("./FlashAlertOverlay.tsx");
    expect(overlay).toContain("data-flash-banner={banner.kind}");
    expect(overlay).toContain("data-flash-convergence");
    const watcher = read("./TheaterConvergenceFlashWatcher.tsx");
    expect(watcher).toContain("emitTheaterConvergenceFlashes");
  });

  it("확전 신호 창의 기존 겹침 규칙은 그대로 남긴다", () => {
    expect(read("../../app/globals.css")).toContain(
      "body:has([data-flash-banner]) .cv-escalation-slot",
    );
  });
});
