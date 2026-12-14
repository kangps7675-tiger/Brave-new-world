import { describe, expect, it } from "vitest";
import {
  SUBMARINE_DETAIL_FILL,
  SUBMARINE_HULL_FILL,
  SUBMARINE_HULL_STROKE,
  SUBMARINE_MARKER_SIZE,
  SUBMARINE_SAIL_FILL,
  SUBMARINE_TOP_DOWN,
} from "@/data/submarineSilhouette";
import { submarineTopDownIconSvg } from "@/lib/submarineDeckIcon";

/** path에서 점을 순서대로 뽑는다 (M=1점, L=1점, C=3점) */
function points(d: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const re = /([MLC])([^MLCZ]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const nums = m[2]
      .split(/[ ,]+/)
      .filter(Boolean)
      .map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
  }
  return out;
}

const HULL = SUBMARINE_TOP_DOWN.hull;
const SAIL = SUBMARINE_TOP_DOWN.sail;

describe("submarineTopDownIconSvg — 탑다운 시가형 헐", () => {
  it("선체는 매끈한 곡선으로만 닫힌다 — 직선 톱니(옛 E/W 옆모습) 없음", () => {
    expect(HULL.startsWith("M32,")).toBe(true);
    expect(HULL.endsWith("Z")).toBe(true);
    // 세그먼트는 전부 큐빅, L(직선) 없음
    expect(HULL.includes("L")).toBe(false);
    expect((HULL.match(/C/g) ?? []).length).toBeGreaterThanOrEqual(6);
  });

  it("선체·세일·플레인·VLS가 모두 viewBox 안에 있다", () => {
    const shapes = [
      HULL,
      SAIL,
      SUBMARINE_TOP_DOWN.fairwaterRight,
      SUBMARINE_TOP_DOWN.sternPlaneRight,
      SUBMARINE_TOP_DOWN.rudder,
      ...SUBMARINE_TOP_DOWN.vlsHatches,
    ];
    for (const d of shapes) {
      for (const [x, y] of points(d)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(64);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(64);
      }
    }
  });

  it("선체는 x=32 중심선에 좌우 대칭이다", () => {
    const pts = points(HULL);
    const mirrored = (p: [number, number]) =>
      pts.some((q) => Math.abs(q[0] + p[0] - 64) < 0.02 && Math.abs(q[1] - p[1]) < 0.02);
    for (const p of pts) expect(mirrored(p)).toBe(true);
  });

  it("코는 위(+Y), 함수는 아래(+Y) — 회전 규약", () => {
    const ys = points(HULL).map((p) => p[1]);
    expect(Math.min(...ys)).toBeLessThan(10);
    expect(Math.max(...ys)).toBeGreaterThan(50);
  });

  it("승인된 색: 선체 #1e293b + 밝은 윤곽, 세일 #0f172a, 디테일 #334155", () => {
    const svg = submarineTopDownIconSvg();
    expect(SUBMARINE_HULL_FILL).toBe("#1e293b");
    expect(SUBMARINE_SAIL_FILL).toBe("#0f172a");
    expect(SUBMARINE_DETAIL_FILL).toBe("#334155");
    expect(svg).toContain(`fill="${SUBMARINE_HULL_FILL}"`);
    expect(svg).toContain(`stroke="${SUBMARINE_HULL_STROKE}"`);
    expect(svg).toContain(`fill="${SUBMARINE_SAIL_FILL}"`);
    expect(svg).toContain(SUBMARINE_DETAIL_FILL);
    expect(svg).toContain('stroke-linejoin="round"');
  });

  it("기본 크기는 34px 마커이고, cssSize를 주면 윤곽이 화면 1px에 맞춰진다", () => {
    expect(SUBMARINE_MARKER_SIZE).toEqual({ width: 34, height: 34 });
    const small = submarineTopDownIconSvg({ width: 28, height: 28 }, 28);
    const big = submarineTopDownIconSvg({ width: 132, height: 132 }, 132);
    const sw = (svg: string) => Number(svg.match(/stroke-width="([\d.]+)"/)?.[1] ?? 0);
    expect(small).toContain('width="28"');
    expect(big).toContain('width="132"');
    // 화면 픽셀 기준 1px — viewBox 64에서 28px이면 2.286, 132px이면 0.5(클램프)
    expect(sw(small)).toBeCloseTo(2.286, 2);
    expect(sw(big)).toBeLessThanOrEqual(0.5);
  });

  it("VLS 해치 6기 — 세일 뒤에만 놓인다", () => {
    const hatches = SUBMARINE_TOP_DOWN.vlsHatches;
    expect(hatches).toHaveLength(6);
    const sailBottom = Math.max(...points(SAIL).map((p) => p[1]));
    for (const d of hatches) {
      for (const [, y] of points(d)) expect(y).toBeGreaterThan(sailBottom - 1);
    }
  });
});
