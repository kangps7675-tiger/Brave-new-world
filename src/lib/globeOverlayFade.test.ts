import { describe, expect, it } from "vitest";
import {
  BLOC_FILL_FADE_END_ZOOM,
  BLOC_FILL_FADE_START_ZOOM,
  BLOC_OUTLINE_ZOOMED_OPACITY,
  blocFillOpacity,
  blocOutlineOpacity,
} from "@/lib/globeOverlayFade";

/** 테스트용 최소 표현식 계산기 — interpolate / coalesce / get */
function evalAtZoom(expr: unknown, zoom: number, props: Record<string, unknown> = {}): unknown {
  if (typeof expr !== "object" || expr === null) return expr;
  const node = expr as unknown[];
  const op = node[0];
  const args = node.slice(1);
  if (op === "zoom") return zoom;
  if (op === "get") return props[String(args[0])];
  if (op === "coalesce") {
    for (const arg of args) {
      const value = evalAtZoom(arg, zoom, props);
      if (value !== null && value !== undefined) return value;
    }
    return null;
  }
  if (op === "interpolate") {
    const stops = args.slice(1);
    const points: { at: number; value: unknown }[] = [];
    for (let i = 1; i < stops.length; i += 2) {
      points.push({ at: Number(stops[i]), value: stops[i + 1] });
    }
    const input = Number(evalAtZoom(stops[0], zoom, props));
    if (input <= points[0]!.at) return evalAtZoom(points[0]!.value, zoom, props);
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1]!;
      const next = points[i]!;
      if (input <= next.at) {
        const t = (input - prev.at) / (next.at - prev.at);
        const a = Number(evalAtZoom(prev.value, zoom, props));
        const b = Number(evalAtZoom(next.value, zoom, props));
        return a + (b - a) * t;
      }
    }
    return evalAtZoom(points[points.length - 1]!.value, zoom, props);
  }
  return null;
}

describe("blocFillOpacity — 국가 면은 줌 6에서 사라진다", () => {
  it("줌 4에서는 피처의 fillOpacity 그대로", () => {
    expect(evalAtZoom(blocFillOpacity(0.16), BLOC_FILL_FADE_START_ZOOM)).toBeCloseTo(0.16, 5);
    expect(evalAtZoom(blocFillOpacity(0.16), 3)).toBeCloseTo(0.16, 5);
  });

  it("피처가 fillOpacity를 들고 있으면 그 값을 쓴다", () => {
    expect(evalAtZoom(blocFillOpacity(0.16), 4, { fillOpacity: 0.4 })).toBeCloseTo(0.4, 5);
  });

  it("줌 5에서 절반, 줌 6에서 0 — 지형 위를 덮지 않는다", () => {
    expect(evalAtZoom(blocFillOpacity(0.16), 5)).toBeCloseTo(0.08, 5);
    expect(evalAtZoom(blocFillOpacity(0.16), BLOC_FILL_FADE_END_ZOOM)).toBe(0);
    expect(evalAtZoom(blocFillOpacity(0.16), 8)).toBe(0);
  });

  it("동맹·지경학·축 면이 모두 같은 규칙을 쓴다", () => {
    for (const fallback of [0.14, 0.16, 0.28]) {
      expect(evalAtZoom(blocFillOpacity(fallback), 6)).toBe(0);
    }
  });
});

describe("blocOutlineOpacity — 경계선은 옅게 남는다", () => {
  it("줌 4에서는 지정한 알파", () => {
    expect(evalAtZoom(blocOutlineOpacity(0.85), 4)).toBeCloseTo(0.85, 5);
  });

  it("줌 7부터는 0.18 — 전선 경계와 섞이지 않게", () => {
    expect(evalAtZoom(blocOutlineOpacity(0.85), BLOC_FILL_FADE_END_ZOOM + 1)).toBeCloseTo(
      BLOC_OUTLINE_ZOOMED_OPACITY,
      5,
    );
    expect(evalAtZoom(blocOutlineOpacity(0.85), 12)).toBeCloseTo(BLOC_OUTLINE_ZOOMED_OPACITY, 5);
    expect(BLOC_OUTLINE_ZOOMED_OPACITY).toBeLessThan(0.3);
  });
});
