import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BRIGHT_BACKDROP_NIGHT_WEIGHT_MAX,
  basemapCanBeBright,
  bottomNewsBackdropSamplePoints,
  isBackdropPointBright,
  isBottomBackdropBright,
  sampleBottomBackdropPoints,
  type BackdropPoint,
} from "@/lib/news/bottomBackdrop";
import { subsolarPoint, type SubsolarPoint } from "@/lib/solarTerminator";

const srcRoot = join(__dirname, "..", "..");
const readSrc = (relative: string) => readFileSync(join(srcRoot, relative), "utf8");

const SUMMER_NOON_UTC = Date.UTC(2026, 5, 21, 12, 0, 0);

function antipode(point: BackdropPoint): BackdropPoint {
  return {
    lat: -point.lat,
    lng: point.lng > 0 ? point.lng - 180 : point.lng + 180,
  };
}

describe("하단 뉴스·속보 창 밝은 배경 판정", () => {
  it("베이스맵 모드 — 지형(밝은 위성·벡터)만 밝아질 수 있고 인텔(다크 벡터)은 아니다", () => {
    expect(basemapCanBeBright("terrain")).toBe(true);
    expect(basemapCanBeBright("intel")).toBe(false);
  });

  it("지형 한낮 사막(태양 직하점)은 밝은 배경이다", () => {
    const sun = subsolarPoint(SUMMER_NOON_UTC);
    // 6월 21일 12시 UTC — 태양은 북회귀선(사하라~아라비아) 부근에 있다
    const sahara: BackdropPoint = { lat: sun.lat, lng: sun.lon };
    expect(sahara.lat).toBeGreaterThan(18);
    expect(isBottomBackdropBright({ basemapMode: "terrain", points: [sahara], atMs: SUMMER_NOON_UTC })).toBe(true);
  });

  it("지형이라도 한밤(대척점)은 어둡다 — 기존 반투명 글래스 유지", () => {
    const sun = subsolarPoint(SUMMER_NOON_UTC);
    const night: BackdropPoint = antipode({ lat: sun.lat, lng: sun.lon });
    expect(isBottomBackdropBright({ basemapMode: "terrain", points: [night], atMs: SUMMER_NOON_UTC })).toBe(false);
  });

  it("인텔 모드는 한낮 사막 위에서도 밝은 배경으로 보지 않는다", () => {
    const sun = subsolarPoint(SUMMER_NOON_UTC);
    const day: BackdropPoint = { lat: sun.lat, lng: sun.lon };
    expect(isBottomBackdropBright({ basemapMode: "intel", points: [day], atMs: SUMMER_NOON_UTC })).toBe(false);
  });

  it("표본 하나라도 낮 쪽이면 창을 짙게 — 화면 아래가 낮/밤 경계에 걸칠 때", () => {
    const sun = subsolarPoint(SUMMER_NOON_UTC);
    const day: BackdropPoint = { lat: sun.lat, lng: sun.lon };
    const night = antipode(day);
    expect(
      isBottomBackdropBright({ basemapMode: "terrain", points: [night, day], atMs: SUMMER_NOON_UTC }),
    ).toBe(true);
  });

  it("박명 경계 — 태양 고도 약 −4.6°(밤 정도 0.5)보다 낮은 해는 밝다고 본다", () => {
    const sun: SubsolarPoint = { lat: 0, lon: 0 };
    // 적도에서 경도차 94° → sin 고도 ≈ −0.07 (밤 정도 0.43 < 0.5)
    expect(isBackdropPointBright({ lat: 0, lng: 94 }, sun)).toBe(true);
    // 경도차 95.2° → sin 고도 ≈ −0.09 (밤 정도 0.55 > 0.5)
    expect(isBackdropPointBright({ lat: 0, lng: 95.2 }, sun)).toBe(false);
    expect(BRIGHT_BACKDROP_NIGHT_WEIGHT_MAX).toBe(0.5);
  });

  it("표본이 없거나 좌표가 이상하면 밝다고 하지 않는다", () => {
    expect(isBottomBackdropBright({ basemapMode: "terrain", points: [], atMs: SUMMER_NOON_UTC })).toBe(false);
    expect(isBackdropPointBright({ lat: Number.NaN, lng: 0 }, { lat: 0, lon: 0 })).toBe(false);
    expect(isBackdropPointBright({ lat: 0, lng: Number.POSITIVE_INFINITY }, { lat: 0, lon: 0 })).toBe(false);
  });
});

describe("하단 창 자리 표본", () => {
  it("폰(390×844) — 화면 아래 띠 안의 여섯 점을 뽑는다", () => {
    const points = bottomNewsBackdropSamplePoints(390, 844);
    expect(points).toHaveLength(6);
    const xs = [...new Set(points.map((p) => p.x))].sort((a, b) => a - b);
    expect(xs).toHaveLength(3);
    expect(xs[1]).toBe(195);
    expect(xs[0]).toBeLessThan(195);
    expect(xs[2]).toBeGreaterThan(195);
    const ys = [...new Set(points.map((p) => p.y))].sort((a, b) => a - b);
    expect(ys).toEqual([844 - 124, 844 - 44]);
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(4);
      expect(p.x).toBeLessThanOrEqual(390 - 4);
      expect(p.y).toBeGreaterThanOrEqual(4);
      expect(p.y).toBeLessThanOrEqual(844 - 4);
    }
  });

  it("데스크톱(1920×1080) — 가로 폭 720px 창 안에만 표본을 둔다", () => {
    const points = bottomNewsBackdropSamplePoints(1920, 1080);
    const xs = [...new Set(points.map((p) => p.x))].sort((a, b) => a - b);
    expect(xs).toEqual([640, 960, 1280]);
    for (const p of points) {
      expect(Math.abs(p.x - 960)).toBeLessThanOrEqual(360);
      expect(p.y).toBeGreaterThan(900);
      expect(p.y).toBeLessThan(1080);
    }
  });

  it("폭·높이가 0 이하면 표본이 없다", () => {
    expect(bottomNewsBackdropSamplePoints(0, 800)).toEqual([]);
    expect(bottomNewsBackdropSamplePoints(390, 0)).toEqual([]);
    expect(bottomNewsBackdropSamplePoints(-1, Number.NaN)).toEqual([]);
  });

  it("지구본 좌표 변환 — 지구본 밖(우주) 표본은 버리고, 남는 게 없으면 중심을 쓴다", () => {
    const all = sampleBottomBackdropPoints({
      width: 1000,
      height: 800,
      toGlobeCoords: (x, y) => ({ lat: 10 + y / 100, lng: 20 + x / 100 }),
      // 되돌리면 같은 화면 좌표로 돌아온다
      project: (point) => ({ x: (point.lng - 20) * 100, y: (point.lat - 10) * 100 }),
      fallback: { lat: 1, lng: 2 },
    });
    expect(all).toHaveLength(6);

    // 왼쪽 열(x=180)의 두 점만 우주로 외삽된다고 하자 → 가운데·오른쪽 네 점이 남는다
    const offGlobe = sampleBottomBackdropPoints({
      width: 1000,
      height: 800,
      toGlobeCoords: (x, y) => ({ lat: 10 + y / 100, lng: 20 + x / 100 }),
      project: (point) => {
        const x = (point.lng - 20) * 100;
        const y = (point.lat - 10) * 100;
        return x < 500 ? { x: x - 500, y } : { x, y };
      },
      fallback: { lat: 1, lng: 2 },
    });
    expect(offGlobe).toHaveLength(4);

    // 모두 지구본 밖 → 지도 중심으로 대체
    const fallbackOnly = sampleBottomBackdropPoints({
      width: 1000,
      height: 800,
      toGlobeCoords: (x, y) => ({ lat: 10 + y / 100, lng: 20 + x / 100 }),
      project: () => null,
      fallback: { lat: 33.5, lng: 126.5 },
    });
    expect(fallbackOnly).toEqual([{ lat: 33.5, lng: 126.5 }]);

    // 변환 자체가 실패하고 중심도 없으면 빈 배열
    expect(
      sampleBottomBackdropPoints({
        width: 1000,
        height: 800,
        toGlobeCoords: () => null,
        project: () => null,
        fallback: null,
      }),
    ).toEqual([]);
  });
});

describe("하단 뉴스·속보 창 자동 다크 전환 배선", () => {
  const stack = readSrc("components/BottomIntelStack.tsx");
  const dashboard = readSrc("components/GlobeDashboard.tsx");
  const css = readSrc("app/globals.css");

  it("CURRENT LOCATION 바와 HEADLINE 하단 창 모두 밝은 배경에서 짙은 불투명(slate-950/95)으로 전환된다", () => {
    // 현위치 바
    expect(stack).toContain("brightBackdrop\n                ? \"border-sky-400/45 bg-slate-950/95\"");
    // 속보 HEADLINE 히어로(확정·유력·속보)
    expect(stack).toContain("const fade = \"bg-slate-950/95 transition-colors duration-300\"");
    expect(stack).toContain("heroShellClass(hero.heroStatus, economy, brightBackdrop)");
    // 도크 패널(속보 알림 포함)
    expect(stack).toContain("\"intel-stack-panel--alert border-rose-400/45 bg-slate-950/95\"");
    expect(stack).toContain("\"intel-stack-panel--alert border-rose-400/30 bg-[#0a0c14]/92\"");
    // 부드러운 전환
    expect(stack).toContain("transition-colors duration-300");
    // 다크(인텔·야경)에서는 기존 글래스 톤이 그대로 남는다
    expect(stack).toContain("\"border-sky-400/35 bg-[#0a1428]/92\"");
    expect(stack).toContain("bg-[#140f0a]/88 hero-breaking-breaking");
  });

  it("판정은 지도 중심·고도와 globeRef 표본으로 하고 캔버스 픽셀(readPixels·getImageData)은 읽지 않는다", () => {
    expect(stack).toContain("useBottomNewsBackdropBright(basemapTone, backdropProbe)");
    // memo 된 하단 바(DynamicIntelStack)에 안정 참조로 넘긴다 — 같은 지도 중심·고도면 같은 객체
    expect(dashboard).toContain("backdropProbe={intelBackdropProbe}");
    expect(dashboard).toContain("() => ({ center: filterCenter, altitude: layerAltitude, globeRef })");
    expect(stack).not.toContain("readPixels");
    expect(stack).not.toContain("getImageData");
    expect(readSrc("hooks/useBottomNewsBackdropBright.ts")).not.toContain("readPixels");
  });

  it("전체 화면 뉴스 시트는 밝은 배경에서도 불투명 먹색이다", () => {
    expect(stack).toContain("intel-news-sheet--bright-backdrop");
    expect(css).toContain(".intel-news-sheet--bright-backdrop");
    // 하단부 통일(2026-12-25): 시트는 늘 불투명 먹색 한 장이다
    expect(css).toMatch(/\.intel-news-sheet--bright-backdrop \{\s*background: #03070f;/);
  });
});
