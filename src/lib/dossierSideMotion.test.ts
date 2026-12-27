import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DOSSIER_SIDE,
  __resetDossierSideForTests,
  beginDossierSide,
  cancelPendingDossierSideRelease,
  dossierSidePadding,
  dossierSideWidthPx,
  getDossierSideSnapshot,
  isFreshDossierSide,
  markDossierSideLanded,
  scheduleDossierSideRelease,
  setDossierSideReleaser,
  shouldOpenDossierSide,
  subscribeDossierSide,
} from "./dossierSideMotion";

const base = {
  viewportWidth: 1440,
  isPhoneUi: false,
  isMobileFeedViewport: false,
  reducedMotion: false,
  hasCoords: true,
};

beforeEach(() => {
  vi.useFakeTimers();
  __resetDossierSideForTests();
});

afterEach(() => {
  __resetDossierSideForTests();
  vi.useRealTimers();
});

describe("옆으로 열지 말지", () => {
  it("넓은 데스크톱에서 좌표가 있으면 옆으로 연다", () => {
    expect(shouldOpenDossierSide(base)).toBe(true);
  });

  it("좌표가 없으면 지금처럼 창만 연다", () => {
    expect(shouldOpenDossierSide({ ...base, hasCoords: false })).toBe(false);
  });

  it("폰·좁은 화면·모션 줄이기는 예전 길", () => {
    expect(shouldOpenDossierSide({ ...base, isPhoneUi: true })).toBe(false);
    expect(shouldOpenDossierSide({ ...base, isMobileFeedViewport: true })).toBe(false);
    expect(shouldOpenDossierSide({ ...base, reducedMotion: true })).toBe(false);
    expect(shouldOpenDossierSide({ ...base, viewportWidth: DOSSIER_SIDE.minViewportPx - 1 })).toBe(false);
    expect(shouldOpenDossierSide({ ...base, viewportWidth: Number.NaN })).toBe(false);
  });
});

describe("창 너비와 지도 여백", () => {
  it("화면 비율로 정하되 상·하한 안에 둔다", () => {
    expect(dossierSideWidthPx(1100)).toBe(Math.max(DOSSIER_SIDE.minWidthPx, Math.round(1100 * DOSSIER_SIDE.widthRatio)));
    expect(dossierSideWidthPx(800)).toBe(DOSSIER_SIDE.minWidthPx);
    expect(dossierSideWidthPx(3840)).toBe(DOSSIER_SIDE.maxWidthPx);
  });

  it("지도 쪽이 화면의 40% 넘게 남는다", () => {
    for (const w of [DOSSIER_SIDE.minViewportPx, 1280, 1440, 1920, 2560]) {
      const right = dossierSidePadding(dossierSideWidthPx(w)).right;
      expect(w - right).toBeGreaterThan(w * 0.4);
    }
  });

  it("여백은 오른쪽만, 창 너비와 바깥 여백을 더한 값", () => {
    expect(dossierSidePadding(600)).toEqual({ top: 0, bottom: 0, left: 0, right: 600 + DOSSIER_SIDE.gutterPx * 2 });
  });
});

describe("저장소", () => {
  it("앞 열기의 늦은 착지 신호는 거른다", () => {
    const first = beginDossierSide(600, 1_000);
    const second = beginDossierSide(600, 1_100);
    markDossierSideLanded(first);
    expect(getDossierSideSnapshot().landed).toBe(false);
    markDossierSideLanded(second);
    expect(getDossierSideSnapshot().landed).toBe(true);
  });

  it("착지 신호는 한 번만 알린다", () => {
    const fn = vi.fn();
    subscribeDossierSide(fn);
    const token = beginDossierSide(600);
    fn.mockClear();
    markDossierSideLanded(token);
    markDossierSideLanded(token);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("오래된 열기 신호는 새 창이 줍지 않는다", () => {
    beginDossierSide(600, 10_000);
    const snap = getDossierSideSnapshot();
    expect(isFreshDossierSide(snap, 10_000 + DOSSIER_SIDE.beginFreshMs)).toBe(true);
    expect(isFreshDossierSide(snap, 10_000 + DOSSIER_SIDE.beginFreshMs + 1)).toBe(false);
  });

  it("창이 떨어지면 한 틱 뒤 지도 여백을 거둔다", () => {
    const release = vi.fn();
    setDossierSideReleaser(release);
    beginDossierSide(600);
    scheduleDossierSideRelease();
    expect(release).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(release).toHaveBeenCalledTimes(1);
    expect(getDossierSideSnapshot().active).toBe(false);
  });

  it("떨어졌다 곧바로 다시 붙으면(개발 모드 effect 두 번) 여백을 거두지 않는다", () => {
    const release = vi.fn();
    setDossierSideReleaser(release);
    beginDossierSide(600);
    scheduleDossierSideRelease();
    cancelPendingDossierSideRelease();
    vi.advanceTimersByTime(10);
    expect(release).not.toHaveBeenCalled();
    expect(getDossierSideSnapshot().active).toBe(true);
  });

  it("열린 적 없으면 거둘 것도 없다", () => {
    const release = vi.fn();
    setDossierSideReleaser(release);
    scheduleDossierSideRelease();
    vi.advanceTimersByTime(0);
    expect(release).not.toHaveBeenCalled();
  });
});

describe("배선", () => {
  const root = join(__dirname, "..", "..");
  const read = (p: string) => readFileSync(join(root, p), "utf8");

  it("하단 속보창 열기가 옆으로 열기를 탄다", () => {
    const src = read("src/components/GlobeDashboard.tsx");
    expect(src).toMatch(/options\.fromBottomFeed &&[\s\S]{0,200}shouldOpenDossierSide\(/);
    expect(src).toContain("openWithFlight: true");
    expect(src).toContain("setDossierSideReleaser(");
  });

  it("사건 브리핑은 옆 창일 때 DossierSideFrame에 담고, 2단을 접는다", () => {
    const src = read("src/components/globe/LiveFlashDesk.tsx");
    expect(src).toContain("<DossierSideFrame");
    expect(src).toContain("stacked={sideWidthPx != null}");
    // 착지 신호로 큰 수신함이 다시 그려지지 않게 저장소를 구독하지 않는다
    expect(src).not.toContain("useDossierSide(");
  });

  it("창은 transform만 움직인다", () => {
    const css = read("src/app/globals.css");
    const block = css.slice(css.indexOf("@keyframes dossier-side-in"), css.indexOf(".dossier-side-in {"));
    expect(block).toContain("transform");
    expect(block).not.toMatch(/\b(width|left|right|margin|opacity)\s*:/);
    expect(css).toMatch(/\.dossier-side-in \{\s*animation: dossier-side-in 560ms/);
    expect(DOSSIER_SIDE.slideMs).toBe(560);
  });
});
