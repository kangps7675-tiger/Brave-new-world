import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shouldApplySwReloadNow } from "@/lib/swUpdateReload";

/**
 * 2026-12-26 실서버 점검 — `모드 선택 ▸ → 1 관측`을 누른 순간 페이지가 새로 열리며
 * 54% 로딩이 다시 떴다. 모드 프리셋 코드에는 페이지를 옮기는 줄이 없다 — 그 순간
 * 배포로 새 서비스워커가 활성화돼 `controllerchange` 리로드가 클릭과 겹쳤다.
 * 그 뒤로는 화면을 보는 중이면 바로 새로 열지 않고, 탭이 뒤로 간 뒤에만 새로 연다.
 */
describe("서비스워커 갱신 리로드 시점", () => {
  it("화면을 보고 있는 동안에는 리로드를 미룬다", () => {
    expect(shouldApplySwReloadNow("visible")).toBe(false);
  });

  it("탭이 뒤로 가거나 최소화되면(hidden) 그때 새로 연다", () => {
    expect(shouldApplySwReloadNow("hidden")).toBe(true);
  });
});

describe("ServiceWorkerBoot 배선", () => {
  const src = readFileSync("src/components/ServiceWorkerBoot.tsx", "utf8");

  it("갱신 리로드는 shouldApplySwReloadNow를 거치고, hidden이 되면 visibilitychange로 연다", () => {
    expect(src).toContain("shouldApplySwReloadNow(currentVisibility())");
    expect(src).toContain("document.addEventListener(\"visibilitychange\"");
    expect(src).toContain("reloadPreservingGlobeSession()");
    expect(src).not.toContain("window.location.reload()");
  });

  it("새로 열 때도 공통 헬퍼를 써서 랜딩으로 튕기지 않는다", () => {
    expect(src).not.toMatch(/location\.reload/);
    expect(src).toContain("armReloadWhenHidden");
  });
});
