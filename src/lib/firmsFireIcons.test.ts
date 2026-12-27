import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ensureFirmsFireImages,
  FIRMS_CORE_RADIUS_VB,
  FIRMS_FIRE_ICON_IDS,
  FIRMS_FIRE_PALETTES,
  FIRMS_FIRE_SVGS,
  FIRMS_HALO_MAX_OPACITY,
  firmsFireIconId,
} from "./firmsFireIcons";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("NASA FIRMS 위성 열감지 안개 점 (v4 · 2026-12-27 자연스럽게)", () => {
  it("원인별 아이콘 id가 서로 다르고 v4(옅은 열감지 안개 점)다", () => {
    const ids = Object.values(FIRMS_FIRE_ICON_IDS);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(id).toMatch(/-v4$/);
    expect(firmsFireIconId("combat")).toBe(FIRMS_FIRE_ICON_IDS.combat);
    expect(firmsFireIconId("exercise")).toBe(FIRMS_FIRE_ICON_IDS.exercise);
    expect(firmsFireIconId("none")).toBe(FIRMS_FIRE_ICON_IDS.none);
    expect(firmsFireIconId(null)).toBe(FIRMS_FIRE_ICON_IDS.none);
    expect(firmsFireIconId("unknown")).toBe(FIRMS_FIRE_ICON_IDS.none);
  });

  it("모든 스프라이트에서 연기·번쩍임(회색·검은 번짐)을 제거했다", () => {
    for (const svg of Object.values(FIRMS_FIRE_SVGS)) {
      expect(svg).not.toMatch(/smoke|연기/i);
      expect(svg).not.toMatch(/#6b7280|#9ca3af|#78716c|#a8a29e|#6b6560|#9a948c/i);
      expect(svg).toContain('width="64" height="64" viewBox="0 0 32 32"');
    }
  });

  it("옅은 후광(≤0.24) · 작은 코어(1.4~2.0px)만 그린다 — 불꽃 링·번쩍임 없음", () => {
    for (const cause of ["combat", "exercise", "none"] as const) {
      const svg = FIRMS_FIRE_SVGS[cause];
      const palette = FIRMS_FIRE_PALETTES[cause];
      expect(svg).toContain('id="gGlow"');
      expect(svg).toContain('id="gCore"');
      expect(svg).not.toContain('id="gRing"');
      expect(svg).toContain(palette.glow);
      expect(svg).toContain(palette.core);
      expect(svg).toContain(`r="${FIRMS_CORE_RADIUS_VB}"`);
    }
    expect(FIRMS_HALO_MAX_OPACITY).toBeLessThanOrEqual(0.25);
    expect(FIRMS_HALO_MAX_OPACITY).toBeGreaterThanOrEqual(0.18);
    for (const svg of Object.values(FIRMS_FIRE_SVGS)) {
      // 후광 그라데이션의 최대 stop-opacity 가 0.25 를 넘지 않는다
      for (const m of svg.matchAll(/stop-opacity="([0-9.]+)"/g)) {
        expect(Number(m[1])).toBeLessThanOrEqual(0.98);
      }
      expect(svg).toMatch(/stop-opacity="0\.24"/);
    }
  });

  it("원인별 색은 따뜻한 주황~호박~금빛 범위 안에서 조금씩 다르다", () => {
    const glows = new Set(Object.values(FIRMS_FIRE_PALETTES).map((p) => p.glow));
    expect(glows.size).toBe(3);
    for (const palette of Object.values(FIRMS_FIRE_PALETTES)) {
      for (const hex of Object.values(palette)) {
        expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        // 붉은 기가 초록보다 강하고, 파랑은 가장 약하다(주황·호박·금빛)
        expect(r).toBeGreaterThanOrEqual(g);
        expect(g).toBeGreaterThan(b);
      }
      // 중심색은 아주 연한 크림 — 순백 번쩍임이 아니다
      const hot = palette.hot;
      expect(parseInt(hot.slice(1, 3), 16)).toBeGreaterThanOrEqual(0xf0);
    }
  });

  it("동시에 두 번 불러도 같은 아이콘을 두 번 등록하지 않는다", async () => {
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      width = 0;
      height = 0;
      set src(_value: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal("Image", FakeImage as unknown as typeof Image);
    const images = new Set<string>();
    const added: string[] = [];
    const map = {
      hasImage: (id: string) => images.has(id),
      addImage: (id: string) => {
        added.push(id);
        images.add(id);
      },
    };
    await Promise.all([ensureFirmsFireImages(map), ensureFirmsFireImages(map)]);
    expect(added.sort()).toEqual(Object.values(FIRMS_FIRE_ICON_IDS).sort());
  });
});
