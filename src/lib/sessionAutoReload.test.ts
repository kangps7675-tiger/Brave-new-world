import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shouldPreserveGlobeOnAutoReload } from "@/lib/sessionAutoReload";

describe("shouldPreserveGlobeOnAutoReload — 자동 리로드 전 랜딩 건너뛰기 판단", () => {
  it("랜딩을 걷고 지구본에 들어온 `/`의 자동 리로드는 표식을 세운다", () => {
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/", search: "", lifted: true })).toBe(true);
  });

  it("아직 랜딩 화면에 머물러 있으면(막을 걷지 않음) 표식을 세우지 않는다 — 기존 정책대로 랜딩", () => {
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/", search: "", lifted: false })).toBe(false);
  });

  it("?enter=1 로 이미 들어와 있으면 lifted 가 아니어도 지구본 진입으로 본다", () => {
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/", search: "?enter=1", lifted: false })).toBe(true);
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/", search: "?enter=1&record=abc", lifted: false })).toBe(true);
  });

  it("?landing=1(다시 보기)·?landing=0(점검) 스위치는 건드리지 않는다", () => {
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/", search: "?landing=1", lifted: true })).toBe(false);
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/", search: "?landing=0", lifted: true })).toBe(false);
  });

  it("`/` 밖(독립 랜딩·공유 경로)은 이 정책 대상이 아니다", () => {
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/landing", search: "", lifted: true })).toBe(false);
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/e/9f2c", search: "", lifted: true })).toBe(false);
    expect(shouldPreserveGlobeOnAutoReload({ pathname: "/case/abc", search: "", lifted: true })).toBe(false);
  });
});

describe("자동 리로드 호출원이 공통 헬퍼를 쓴다", () => {
  it("ServiceWorkerBoot — 새 SW 갱신 리로드가 reloadPreservingGlobeSession 을 쓴다", () => {
    const src = readFileSync("src/components/ServiceWorkerBoot.tsx", "utf8");
    expect(src).toContain("reloadPreservingGlobeSession()");
    expect(src).not.toContain("window.location.reload()");
  });

  it("MapGlobeView — WebGL 컨텍스트 복구 리로드 두 곳이 reloadPreservingGlobeSession 을 쓴다", () => {
    const src = readFileSync("src/components/MapGlobeView.tsx", "utf8");
    expect(src).toContain("reloadPreservingGlobeSession()");
    expect(src).not.toContain("window.location.reload()");
  });

  it("importWithChunkRetry — 청크 재시도 리로드가 reloadPreservingGlobeSession 을 쓴다", () => {
    const src = readFileSync("src/lib/importWithChunkRetry.ts", "utf8");
    expect(src).toContain("reloadPreservingGlobeSession()");
    expect(src).not.toContain("window.location.reload()");
  });

  it("사용자가 직접 누른 새로고침 버튼은 기존 정책 그대로다", () => {
    expect(readFileSync("src/components/LoadErrorBanner.tsx", "utf8")).toContain("window.location.reload()");
    expect(readFileSync("src/components/UnsupportedBrowserNotice.tsx", "utf8")).toContain("window.location.reload()");
  });

  it("GlobeBootLoader — auto-reload-return 이면 막을 걷은 것으로 기록한다", () => {
    const src = readFileSync("src/components/GlobeBootLoader.tsx", "utf8");
    expect(src).toContain("auto-reload-return");
    expect(src).toContain("markLandingCurtainLifted()");
  });
});
