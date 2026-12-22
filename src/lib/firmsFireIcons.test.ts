import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ensureFirmsFireImages,
  FIRMS_FIRE_ICON_IDS,
  FIRMS_FIRE_PALETTES,
  FIRMS_FIRE_SVGS,
  firmsFireIconId,
} from "./firmsFireIcons";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("NASA FIRMS 불꽃 글로우 스프라이트", () => {
  it("원인별 아이콘 id가 서로 다르고 v3(연기 없는 스타일)다", () => {
    const ids = Object.values(FIRMS_FIRE_ICON_IDS);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(id).toMatch(/-v3$/);
    expect(firmsFireIconId("combat")).toBe(FIRMS_FIRE_ICON_IDS.combat);
    expect(firmsFireIconId("exercise")).toBe(FIRMS_FIRE_ICON_IDS.exercise);
    expect(firmsFireIconId("none")).toBe(FIRMS_FIRE_ICON_IDS.none);
    expect(firmsFireIconId(null)).toBe(FIRMS_FIRE_ICON_IDS.none);
    expect(firmsFireIconId("unknown")).toBe(FIRMS_FIRE_ICON_IDS.none);
  });

  it("모든 스프라이트에서 연기(회색·검은 번짐)를 제거했다", () => {
    for (const svg of Object.values(FIRMS_FIRE_SVGS)) {
      expect(svg).not.toMatch(/smoke|연기/i);
      // 예전 연기 색(회색 계열)
      expect(svg).not.toMatch(/#6b7280|#9ca3af|#78716c|#a8a29e|#6b6560|#9a948c/i);
      // 가운데 정렬된 32×32 상자
      expect(svg).toContain('width="64" height="64" viewBox="0 0 32 32"');
    }
  });

  it("외곽 번짐 글로우 · 중간 불꽃 링 · 밝은 코어를 모두 그린다", () => {
    for (const cause of ["combat", "exercise", "none"] as const) {
      const svg = FIRMS_FIRE_SVGS[cause];
      const palette = FIRMS_FIRE_PALETTES[cause];
      expect(svg).toContain('id="gGlow"');
      expect(svg).toContain('id="gRing"');
      expect(svg).toContain('id="gCore"');
      expect(svg).toContain(palette.glow);
      expect(svg).toContain(palette.ring);
      expect(svg).toContain(palette.core);
      expect(svg).toContain(palette.hot);
      // 코어 중심은 거의 흰 황백색
      expect(palette.hot.toLowerCase()).toMatch(/^#fff/);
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
      addImage: (id: string, _image: HTMLImageElement | ImageBitmap | ImageData) => {
        added.push(id);
        images.add(id);
      },
    };
    await Promise.all([ensureFirmsFireImages(map), ensureFirmsFireImages(map)]);
    expect(added.sort()).toEqual(Object.values(FIRMS_FIRE_ICON_IDS).sort());
  });
});
