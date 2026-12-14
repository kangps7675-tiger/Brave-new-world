import { describe, expect, it } from "vitest";
import {
  FRONTLINE_ADVANCE_DASH,
  FRONTLINE_CONTESTED_DASH,
  FRONTLINE_CONTESTED_GLOW_OPACITY,
  FRONTLINE_CONTESTED_OPACITY,
  FRONTLINE_CONTESTED_ROLES,
  FRONTLINE_CONTESTED_WIDTH,
  FRONTLINE_CONTROL_OPACITY,
  FRONTLINE_CONTROL_ROLES,
  FRONTLINE_CONTROL_WIDTH,
  FRONTLINE_DEFENSE_OPACITY,
  FRONTLINE_DEFENSE_WIDTH,
  FRONTLINE_FILL_ROLES,
  frontlineBoundaryLayers,
  frontlineLineFilter,
  frontlinePointFilter,
  frontlinePolygonFilter,
} from "@/lib/frontlineLayers";

/** 테스트용 최소 표현식 계산기 — zoom interpolate만 다룬다 */
function evalAtZoom(expr: unknown, zoom: number): number {
  if (typeof expr === "number") return expr;
  if (!Array.isArray(expr)) return Number.NaN;
  if (expr[0] !== "interpolate") return Number.NaN;
  const stops = expr.slice(2);
  const points: { at: number; value: number }[] = [];
  for (let i = 1; i < stops.length; i += 2) {
    points.push({ at: Number(stops[i]), value: Number(stops[i + 1]) });
  }
  if (zoom <= points[0]!.at) return points[0]!.value;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]!;
    const next = points[i]!;
    if (zoom <= next.at) {
      const t = (zoom - prev.at) / (next.at - prev.at);
      return prev.value + (next.value - prev.value) * t;
    }
  }
  return points[points.length - 1]!.value;
}

describe("전선 역할 구분 — 데이터의 role만 쓴다", () => {
  it("확정 통제는 점령 지역(occupied)뿐이다", () => {
    expect([...FRONTLINE_CONTROL_ROLES]).toEqual(["ru-occupied", "ua-occupied"]);
  });

  it("쟁탈·주장은 claimed 지역이다", () => {
    expect([...FRONTLINE_CONTESTED_ROLES]).toEqual(["ru-claimed", "ua-claimed"]);
  });

  it("통제면은 두 묶음을 합친 것이다", () => {
    expect([...FRONTLINE_FILL_ROLES].sort()).toEqual(
      [...FRONTLINE_CONTROL_ROLES, ...FRONTLINE_CONTESTED_ROLES].sort(),
    );
  });
});

describe("경계선은 줌인해도 굵고 또렷하다", () => {
  it("확정 경계 알파는 줌 9·12에서도 0.9 아래로 내려가지 않는다", () => {
    expect(evalAtZoom(FRONTLINE_CONTROL_OPACITY, 4)).toBeCloseTo(0.9, 5);
    expect(evalAtZoom(FRONTLINE_CONTROL_OPACITY, 9)).toBeGreaterThanOrEqual(0.9);
    expect(evalAtZoom(FRONTLINE_CONTROL_OPACITY, 12)).toBeGreaterThanOrEqual(0.93);
    expect(evalAtZoom(FRONTLINE_CONTROL_OPACITY, 16)).toBeLessThanOrEqual(0.95);
  });

  it("쟁탈 경계도 0.9 근처를 유지한다", () => {
    expect(evalAtZoom(FRONTLINE_CONTESTED_OPACITY, 9)).toBeGreaterThanOrEqual(0.89);
    expect(evalAtZoom(FRONTLINE_CONTESTED_OPACITY, 12)).toBeGreaterThanOrEqual(0.9);
  });

  it("선 굵기는 줌인할수록 굵어진다 — 확정이 쟁탈보다 굵다", () => {
    expect(evalAtZoom(FRONTLINE_CONTROL_WIDTH, 9)).toBeGreaterThanOrEqual(3);
    expect(evalAtZoom(FRONTLINE_CONTROL_WIDTH, 12)).toBeGreaterThanOrEqual(3.8);
    expect(evalAtZoom(FRONTLINE_CONTROL_WIDTH, 12)).toBeGreaterThan(
      evalAtZoom(FRONTLINE_CONTESTED_WIDTH, 12),
    );
    expect(evalAtZoom(FRONTLINE_CONTROL_WIDTH, 3)).toBeGreaterThan(1);
  });

  it("활전선은 가장 굵고 밝다", () => {
    expect(FRONTLINE_DEFENSE_OPACITY).toBeGreaterThanOrEqual(0.95);
    expect(evalAtZoom(FRONTLINE_DEFENSE_WIDTH, 9)).toBeGreaterThan(
      evalAtZoom(FRONTLINE_CONTROL_WIDTH, 9),
    );
  });
});

describe("frontlineBoundaryLayers", () => {
  const macro = frontlineBoundaryLayers("macro");
  const micro = frontlineBoundaryLayers("micro");

  it("tier마다 확정·쟁탈·쟁탈번짐 세 겹을 만든다", () => {
    expect(macro.map((l) => l.id)).toEqual([
      "ukraine-macro-contested-glow",
      "ukraine-macro-contested-outline",
      "ukraine-macro-outline",
    ]);
    expect(micro.map((l) => l.id)).toEqual([
      "ukraine-micro-contested-glow",
      "ukraine-micro-contested-outline",
      "ukraine-micro-outline",
    ]);
  });

  it("macro는 줌 6.25에서 micro에 자리를 넘긴다", () => {
    for (const layer of macro) expect(layer.maxzoom).toBe(6.25);
    for (const layer of micro) expect(layer.minzoom).toBe(5.75);
  });

  it("확정 경계는 실선, 쟁탈 경계는 점선", () => {
    const control = macro.find((l) => l.id === "ukraine-macro-outline")!;
    const contested = macro.find((l) => l.id === "ukraine-macro-contested-outline")!;
    expect(control.paint["line-dasharray"]).toBeUndefined();
    expect(contested.paint["line-dasharray"]).toEqual(FRONTLINE_CONTESTED_DASH);
    expect(control.paint["line-opacity"]).toBe(FRONTLINE_CONTROL_OPACITY);
    expect(contested.paint["line-opacity"]).toBe(FRONTLINE_CONTESTED_OPACITY);
  });

  it("쟁탈 지역은 넓고 옅은 번짐을 한 겹 더 깐다", () => {
    const glow = micro.find((l) => l.id === "ukraine-micro-contested-glow")!;
    expect(glow.paint["line-opacity"]).toBe(FRONTLINE_CONTESTED_GLOW_OPACITY);
    expect(evalAtZoom(glow.paint["line-width"], 9)).toBeGreaterThan(
      evalAtZoom(FRONTLINE_CONTESTED_WIDTH, 9),
    );
  });

  it("필터는 데이터에 있는 role 값만 고른다", () => {
    const control = macro.find((l) => l.id === "ukraine-macro-outline")!;
    expect(control.filter).toEqual(frontlinePolygonFilter([...FRONTLINE_CONTROL_ROLES]));
    const serialized = JSON.stringify(control.filter);
    for (const role of FRONTLINE_CONTROL_ROLES) expect(serialized).toContain(role);
    for (const role of FRONTLINE_CONTESTED_ROLES) expect(serialized).not.toContain(role);
  });
});

describe("라인·포인트 필터", () => {
  it("활전선·진격축은 LineString만", () => {
    expect(frontlineLineFilter("defense-line")).toEqual([
      "all",
      ["==", ["geometry-type"], "LineString"],
      ["==", ["get", "role"], "defense-line"],
    ]);
  });

  it("전투 반경은 Point만", () => {
    expect(frontlinePointFilter("combat-ring")).toEqual([
      "all",
      ["==", ["geometry-type"], "Point"],
      ["==", ["get", "role"], "combat-ring"],
    ]);
  });

  it("진격축은 점선으로 활전선과 구분한다", () => {
    expect(FRONTLINE_ADVANCE_DASH).toEqual([2, 1.2]);
  });
});
