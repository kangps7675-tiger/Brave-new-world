import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  __setMobileFlashBlockedForTests,
  isMobileFlashBlocked,
} from "@/hooks/useMobileFlashBlocked";
import { shouldRenderFlashAlertOverlay } from "@/components/globe/FlashAlertOverlay";

/**
 * 모바일 Flash 경보 제거 — 2026-12-21 「1067에 flash 경보 빼주고」.
 * 폰 · Compact 모바일 뷰포트(<=768px) · 터치 모바일 · 모바일 UA · Capacitor 네이티브 앱에서는
 * Flash 경보(테두리·배너·양피지·토스트)를 아예 띄우지 않는다. 데스크톱 넓은 화면은 그대로다.
 */

const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

function stubEnv(
  env: {
    narrow?: boolean;
    coarse?: boolean;
    noHover?: boolean;
    coarseTablet?: boolean;
    ua?: string;
    native?: boolean;
  } = {},
) {
  const matches: Record<string, boolean> = {
    "(max-width: 768px)": Boolean(env.narrow),
    "(pointer: coarse)": Boolean(env.coarse),
    "(hover: none)": Boolean(env.noHover),
    "(pointer: coarse) and (max-width: 1024px)": Boolean(env.coarseTablet),
  };
  vi.stubGlobal("window", {
    matchMedia: (q: string) => ({
      matches: Boolean(matches[q]),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
    Capacitor: { isNativePlatform: () => Boolean(env.native) },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
  vi.stubGlobal("navigator", { userAgent: env.ua ?? DESKTOP_UA });
}

afterEach(() => {
  vi.unstubAllGlobals();
  __setMobileFlashBlockedForTests(null);
});

describe("모바일 Flash 차단 판별", () => {
  it("데스크톱 넓은 화면은 막지 않는다", () => {
    stubEnv();
    expect(isMobileFlashBlocked()).toBe(false);
  });

  it("좁은 뷰포트(<=768px, Compact 모바일 뷰포트)는 막는다", () => {
    stubEnv({ narrow: true });
    expect(isMobileFlashBlocked()).toBe(true);
  });

  it("터치 모바일(거친 포인터 · hover 없음)은 막는다", () => {
    stubEnv({ coarse: true, noHover: true });
    expect(isMobileFlashBlocked()).toBe(true);
  });

  it("터치 태블릿(<=1024px)은 막는다", () => {
    stubEnv({ coarseTablet: true });
    expect(isMobileFlashBlocked()).toBe(true);
  });

  it("모바일 UA(아이폰)는 막는다", () => {
    stubEnv({ ua: IPHONE_UA });
    expect(isMobileFlashBlocked()).toBe(true);
  });

  it("Capacitor 네이티브 앱은 막는다", () => {
    stubEnv({ native: true });
    expect(isMobileFlashBlocked()).toBe(true);
  });

  it("SSR(window 없음)에서는 막지 않는다 — 클라이언트 첫 렌더에서 판별된다", () => {
    vi.stubGlobal("window", undefined);
    expect(isMobileFlashBlocked()).toBe(false);
  });
});

describe("Flash 경보 오버레이 렌더 판단", () => {
  const base = {
    mounted: true,
    mobileBlocked: false,
    landingCurtainActive: false,
    suspended: false,
    showEdge: false,
    showBanner: false,
  };

  it("모바일이면 배너가 서 있어도 그리지 않는다", () => {
    expect(
      shouldRenderFlashAlertOverlay({ ...base, mobileBlocked: true, showBanner: true }),
    ).toBe(false);
  });

  it("모바일이면 테두리가 서 있어도 그리지 않는다", () => {
    expect(
      shouldRenderFlashAlertOverlay({ ...base, mobileBlocked: true, showEdge: true }),
    ).toBe(false);
  });

  it("데스크톱은 예전처럼 배너·테두리를 그린다", () => {
    expect(shouldRenderFlashAlertOverlay({ ...base, showBanner: true })).toBe(true);
    expect(shouldRenderFlashAlertOverlay({ ...base, showEdge: true })).toBe(true);
  });

  it("데스크톱이라도 마운트 전 · 랜딩 막 · 로딩 보류 · 표시할 것이 없으면 그리지 않는다", () => {
    expect(shouldRenderFlashAlertOverlay({ ...base, mounted: false, showBanner: true })).toBe(false);
    expect(
      shouldRenderFlashAlertOverlay({ ...base, landingCurtainActive: true, showBanner: true }),
    ).toBe(false);
    expect(shouldRenderFlashAlertOverlay({ ...base, suspended: true, showBanner: true })).toBe(false);
    expect(shouldRenderFlashAlertOverlay(base)).toBe(false);
  });
});

describe("Flash 경보를 세우고 그리는 모든 자리가 모바일을 막는다", () => {
  function src(path: string): string {
    return readFileSync(new URL(path, import.meta.url), "utf8");
  }

  it("FlashAlertOverlay는 모바일에서 소리·타이머·렌더를 모두 멈춘다", () => {
    const text = src("./FlashAlertOverlay.tsx");
    expect(text).toContain("useMobileFlashBlocked");
    expect(text).toContain("if (input.mobileBlocked) return false;");
    expect(text).toContain("if (suspended || mobileFlashBlocked) return;");
    expect(text).toContain("if (!edge || mobileFlashBlocked) return undefined;");
    expect(text).toContain("if (!banner || mobileFlashBlocked) return undefined;");
  });

  it("GlobeDashboard는 모바일에서 오버레이·토스트를 그리지 않고 감시자·트리거를 끈다", () => {
    const text = ((src("../GlobeDashboard.tsx") + src("../globe/DashboardMapOverlays.tsx")) + src("../globe/DashboardWatchers.tsx"));
    // 렌더 차단
    expect(text).toMatch(/!mobileFlashBlocked \? \(\s*<FlashAlertOverlay/);
    expect(text).toMatch(/!mobileFlashBlocked \? \(\s*<LiveuaFlashToast/);
    // 부팅 보류에 모바일 포함 — pushFlashAlert 자체를 막는다
    expect(text).toMatch(/const flashBootHold =\s*mobileFlashBlocked \|\|/);
    // 트리거 차단
    expect(text).toContain("if (mobileFlashBlocked) return;\n    noteArrivalSnapshot({");
    expect(text).toContain("enabled: !landingCurtainActive && !mobileFlashBlocked,");
    expect(text).toContain("if (mobileFlashBlocked) return;\n    noteFilingSnapshot({");
    expect(text).toContain("phone: isPhoneUi || mobileFlashBlocked,");
    expect(text).toContain("mobileBlocked: mobileFlashBlocked,");
    // 2027-01-01 — 모드별 격리(isModeSurfaceVisible)가 모바일 차단과 함께 걸린다: 각 감시자는 자기 모드에서만
    const watcherSurfaces: Array<[string, string]> = [
      ["MacroBannerWatcher", "macro-banner"],
      ["AssetFlashWatcher", "asset-flash"],
      ["PhysicalAnomalyFlashWatcher", "physical-anomaly-flash"],
      ["TheaterConvergenceFlashWatcher", "theater-convergence-flash"],
      ["GridBgpFlashWatcher", "grid-bgp-flash"],
      ["ConditionalAlertsWatcher", "conditional-alerts"],
    ];
    for (const [watcher, surface] of watcherSurfaces) {
      expect(text, watcher).toContain(
        `desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("${surface}", globeMode) ? (\n        <${watcher}`,
      );
    }
  });

  it("신속속보 Flash 양피지와 컨트롤러도 모바일에서 내려간다", () => {
    const host = src("./DashboardOverlayHost.tsx");
    expect(host).toContain("useMobileFlashBlocked");
    expect(host).toContain("breakingFlash && !mobileFlashBlocked");
    const controller = src("./hooks/useBreakingFlashController.ts");
    expect(controller).toContain("mobileBlocked?: boolean;");
    expect(controller).toContain("if (mobileBlocked) return;");
  });

  it("MobileHomeView에는 Flash 경보 오버레이·양피지·토스트가 없다", () => {
    const home = src("../MobileHomeView.tsx");
    expect(home).not.toContain("FlashAlertOverlay");
    expect(home).not.toContain("BreakingFlashParchment");
    expect(home).not.toContain("LiveuaFlashToast");
  });
});
