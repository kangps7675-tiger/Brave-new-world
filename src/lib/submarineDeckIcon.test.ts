import { describe, expect, it } from "vitest";
import {
  SUBMARINE_DEFAULT_PALETTE,
  SUBMARINE_MARKER_SIZE,
  SUBMARINE_NATION_PALETTES,
  SUBMARINE_SIDE_PROFILE,
  SUBMARINE_VIEWBOX,
} from "@/data/submarineSilhouette";
import { submarineSideIconSvg } from "@/lib/submarineDeckIcon";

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

describe("submarineSideIconSvg — OPTION B 옆모습 v2 (오하이오·보레이급)", () => {
  it("viewBox는 100×26, 선체는 매끈한 곡선으로만 닫힌다 — 탑다운 통통한 헐 없음", () => {
    expect(SUBMARINE_VIEWBOX).toEqual({ width: 100, height: 26 });
    const hull = SUBMARINE_SIDE_PROFILE.hull;
    expect(hull.startsWith("M2,")).toBe(true);
    expect(hull.endsWith("Z")).toBe(true);
    expect((hull.match(/C/g) ?? []).length).toBeGreaterThanOrEqual(6);
    // 옛 탑다운 좌우 대칭(64×64) 흔적이 없다 — 세로로 길지 않고 가로로 길다
    const xs = points(hull).map((p) => p[0]);
    const ys = points(hull).map((p) => p[1]);
    const length = Math.max(...xs) - Math.min(...xs);
    const beam = Math.max(...ys) - Math.min(...ys);
    expect(length / beam).toBeGreaterThan(10);
  });

  it("모든 부품(선체·세일·트래틀백·마스트·꼬리날개·펌프제트·수선)이 viewBox 안에 있다", () => {
    const shapes = Object.values(SUBMARINE_SIDE_PROFILE);
    for (const d of shapes) {
      for (const [x, y] of points(d)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(100);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(26);
      }
    }
  });

  it("코는 오른쪽(+X), 함수는 왼쪽(-X) — 옆모습 방향", () => {
    const hull = points(SUBMARINE_SIDE_PROFILE.hull);
    expect(Math.max(...hull.map((p) => p[0]))).toBeGreaterThan(95);
    expect(Math.min(...hull.map((p) => p[0]))).toBeLessThan(5);
    const sail = points(SUBMARINE_SIDE_PROFILE.sail);
    expect(Math.min(...sail.map((p) => p[0]))).toBeGreaterThan(55);
    expect(Math.max(...sail.map((p) => p[0]))).toBeLessThan(85);
    // 세일 꼭대기는 선체 위로 솟는다
    expect(Math.min(...sail.map((p) => p[1]))).toBeLessThan(10);
  });

  it("3대국 다크 팔레트 — 미 스틸 블루 · 중 칠흑 블랙 · 러 다크 버건디 (확정 값)", () => {
    expect(SUBMARINE_NATION_PALETTES.US.fill).toBe("#1d3f5e");
    expect(SUBMARINE_NATION_PALETTES.US.stroke).toBe("#4e83b3");
    expect(SUBMARINE_NATION_PALETTES.CN.fill).toBe("#09090b");
    expect(SUBMARINE_NATION_PALETTES.CN.stroke).toBe("#64748b");
    expect(SUBMARINE_NATION_PALETTES.RU.fill).toBe("#6b111c");
    expect(SUBMARINE_NATION_PALETTES.RU.stroke).toBe("#b53342");

    for (const nation of ["US", "CN", "RU"] as const) {
      const p = SUBMARINE_NATION_PALETTES[nation];
      const svg = submarineSideIconSvg({ width: 88, height: 23 }, 88, p);
      expect(svg).toContain(`fill="${p.fill}"`);
      expect(svg).toContain(`stroke="${p.stroke}"`);
      expect(svg).toContain('viewBox="0 0 100 26"');
    }
  });

  it("기본(국적 미상 AIS)은 중립 잉크 팔레트이고 viewBox 비율에 맞춘 크기다", () => {
    const svg = submarineSideIconSvg();
    expect(SUBMARINE_MARKER_SIZE.width / SUBMARINE_MARKER_SIZE.height).toBeGreaterThan(3.5);
    expect(svg).toContain(`fill="${SUBMARINE_DEFAULT_PALETTE.fill}"`);
    expect(svg).toContain(`stroke="${SUBMARINE_DEFAULT_PALETTE.stroke}"`);
    expect(svg).toContain(`width="${SUBMARINE_MARKER_SIZE.width}"`);
    expect(svg).toContain(`height="${SUBMARINE_MARKER_SIZE.height}"`);
  });

  it("cssSize를 주면 윤곽이 화면 픽셀 기준으로 환산된다", () => {
    const small = submarineSideIconSvg({ width: 28, height: 7 }, 28);
    const big = submarineSideIconSvg({ width: 132, height: 34 }, 132);
    const sw = (svg: string) =>
      Math.max(...Array.from(svg.matchAll(/stroke-width="([\d.]+)"/g), (m) => Number(m[1])));
    expect(sw(small)).toBeCloseTo((100 / 28) * 1, 2);
    expect(sw(big)).toBeCloseTo(0.758, 2);
    expect(sw(small)).toBeGreaterThan(sw(big));
  });
});
