import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildFirmsFiresGeoJson, buildRingsGeoJson } from "./mapGlobeLayers";

describe("해역 경보 링 (줌인할수록 줄어듦)", () => {
  it("choke-glow·ship-movement 링에만 sea=1", () => {
    const fc = buildRingsGeoJson(
      [{ k: "choke-glow" }, { k: "ship-movement" }, { k: "firms-bomb" }, {}] as Array<{ k?: string }>,
      { lat: () => 0, lng: () => 0, color: () => "#fff", maxRadius: () => 1, kind: (i) => i.k },
    );
    expect(fc.features.map((f) => f.properties?.sea)).toEqual([1, 1, 0, 0]);
  });
  it("화면 반지름은 줌인할수록 단조 감소(줌 4 이후)하고 최상위 interpolate 다", async () => {
    const { SEA_ALERT_RING_RADIUS_BY_ZOOM } = await import("./mapGlobeLayers");
    const e = SEA_ALERT_RING_RADIUS_BY_ZOOM as unknown[];
    expect(e[0]).toBe("interpolate");
    const pairs: Array<[number, number]> = [];
    for (let i = 3; i < e.length; i += 2) pairs.push([e[i] as number, e[i + 1] as number]);
    const after4 = pairs.filter(([z]) => z >= 4);
    for (let i = 1; i < after4.length; i++) expect(after4[i]![1]).toBeLessThan(after4[i - 1]![1]);
    expect(pairs[pairs.length - 1]![1]).toBeLessThanOrEqual(6);
  });
});

describe("NASA FIRMS 불꽃 글로우 (FRP 강도·줌 크기)", () => {
  const fire = (frp: number | null, cause = "none") => ({ frp, cause });
  const build = (items: Array<{ frp: number | null; cause: string }>) =>
    buildFirmsFiresGeoJson(items, {
      lat: () => 10,
      lng: () => 20,
      cause: (i) => i.cause,
      frp: (i) => i.frp,
      iconId: (i) => `icon-${i.cause}`,
    });

  it("FRP 20·50MW를 기준으로 불꽃 크기와 밝기가 커진다", () => {
    const fc = build([fire(null), fire(5), fire(20), fire(50), fire(120)]);
    const sizes = fc.features.map((f) => f.properties?.iconSizeFactor as number);
    expect(sizes[0]).toBe(1);
    expect(sizes[1]).toBe(1);
    expect(sizes[2]).toBeGreaterThan(sizes[1]!);
    expect(sizes[3]).toBeGreaterThan(sizes[2]!);
    expect(sizes[4]).toBe(sizes[3]);
    const opacities = fc.features.map((f) => f.properties?.iconOpacity as number);
    for (let i = 1; i < opacities.length; i += 1) {
      expect(opacities[i]!).toBeGreaterThanOrEqual(opacities[i - 1]!);
    }
    expect(Math.max(...opacities)).toBeLessThanOrEqual(0.98);
  });

  it("기능 속성 — 원인·위상·아이콘·좌표를 그대로 싣고 연기 속성은 없다", () => {
    const fc = build([fire(10, "combat"), fire(30, "exercise"), fire(60, "none"), fire(0, "none")]);
    expect(fc.features.map((f) => f.properties?.phase)).toEqual([0, 1, 2, 0]);
    expect(fc.features.map((f) => f.properties?.icon)).toEqual([
      "icon-combat",
      "icon-exercise",
      "icon-none",
      "icon-none",
    ]);
    expect(fc.features[0]!.geometry.coordinates).toEqual([20, 10]);
    for (const f of fc.features) {
      expect(Object.keys(f.properties ?? {}).sort()).toEqual([
        "cause",
        "icon",
        "iconOpacity",
        "iconSizeFactor",
        "index",
        "phase",
      ]);
    }
  });

  it("줌 크기 표현식은 최상위 interpolate(zoom)이고 확대해도 아주 작게 머문다(코어 1.4~2.0px)", async () => {
    const { FIRMS_ICON_SIZE_BY_ZOOM } = await import("./mapGlobeLayers");
    const { FIRMS_CORE_RADIUS_VB } = await import("./firmsFireIcons");
    const e = FIRMS_ICON_SIZE_BY_ZOOM as unknown[];
    expect(e[0]).toBe("interpolate");
    expect(e[2]).toEqual(["zoom"]);
    const at = (node: unknown, propValue: number): number => {
      if (typeof node === "number") return node;
      const arr = node as unknown[];
      const op = arr[0];
      if (op === "min") return Math.min(at(arr[1], propValue), at(arr[2], propValue));
      if (op === "max") return Math.max(at(arr[1], propValue), at(arr[2], propValue));
      if (op === "*") return at(arr[1], propValue) * at(arr[2], propValue);
      if (op === "get") return propValue;
      throw new Error(`unexpected op ${String(op)}`);
    };
    const pairs: Array<[number, number]> = [];
    for (let i = 3; i < e.length; i += 2) {
      pairs.push([e[i] as number, at(e[i + 1], 1)]);
    }
    const zoomed = pairs.filter(([z]) => z >= 1.5 && z <= 18);
    for (let i = 1; i < zoomed.length; i += 1) {
      expect(zoomed[i]![1]).toBeGreaterThanOrEqual(zoomed[i - 1]![1]);
    }
    // 2026-12-27 — 옅은 안개 점: 표시 크기 6~8px, 코어 지름 1.4~2.0px (32px 스프라이트 기준)
    const corePx = (iconSize: number) => 32 * iconSize * (FIRMS_CORE_RADIUS_VB / 16);
    expect(zoomed[0]![1]).toBeGreaterThanOrEqual(0.18);
    expect(corePx(zoomed[0]![1])).toBeGreaterThanOrEqual(1.4);
    expect(corePx(Math.max(...pairs.map(([, v]) => v)))).toBeLessThanOrEqual(2.0);
    expect(Math.max(...pairs.map(([, v]) => v))).toBeLessThanOrEqual(0.26);
  });
});

/** MapLibre linear interpolate·case·min/max 식을 숫자로 평가하는 시험용 도우미 */
type FeatureProps = Record<string, unknown>;

function interpStops(stops: Array<[number, number]>, z: number): number {
  if (z <= stops[0]![0]) return stops[0]![1];
  const last = stops[stops.length - 1]!;
  if (z >= last[0]) return last[1];
  for (let i = 0; i < stops.length - 1; i += 1) {
    const [z0, v0] = stops[i]!;
    const [z1, v1] = stops[i + 1]!;
    if (z >= z0 && z <= z1) {
      const t = z1 === z0 ? 0 : (z - z0) / (z1 - z0);
      return v0 + (v1 - v0) * t;
    }
  }
  return last[1];
}

function evalNode(node: unknown, zoom: number, props: FeatureProps): unknown {
  if (typeof node !== "object" || node === null) return node;
  const arr = node as unknown[];
  const op = arr[0];
  switch (op) {
    case "zoom":
      return zoom;
    case "get":
      return props[String(arr[1])];
    case "has":
      return Object.prototype.hasOwnProperty.call(props, String(arr[1]));
    case "interpolate": {
      const z = evalNode(arr[2], zoom, props) as number;
      const stops: Array<[number, number]> = [];
      for (let i = 3; i < arr.length; i += 2) {
        stops.push([arr[i] as number, evalNode(arr[i + 1], zoom, props) as number]);
      }
      return interpStops(stops, z);
    }
    case "case": {
      for (let i = 1; i + 1 < arr.length; i += 2) {
        if (evalNode(arr[i], zoom, props)) return evalNode(arr[i + 1], zoom, props);
      }
      return evalNode(arr[arr.length - 1], zoom, props);
    }
    case "<":
      return (evalNode(arr[1], zoom, props) as number) < (evalNode(arr[2], zoom, props) as number);
    case "<=":
      return (evalNode(arr[1], zoom, props) as number) <= (evalNode(arr[2], zoom, props) as number);
    case "==":
      return evalNode(arr[1], zoom, props) === evalNode(arr[2], zoom, props);
    case "!=":
      return evalNode(arr[1], zoom, props) !== evalNode(arr[2], zoom, props);
    case "min":
      return Math.min(...arr.slice(1).map((n) => evalNode(n, zoom, props) as number));
    case "max":
      return Math.max(...arr.slice(1).map((n) => evalNode(n, zoom, props) as number));
    case "*":
      return (evalNode(arr[1], zoom, props) as number) * (evalNode(arr[2], zoom, props) as number);
    default:
      throw new Error(`unexpected op ${String(op)}`);
  }
}

function evalAt(expr: unknown, zoom: number, props: FeatureProps = {}): number {
  return evalNode(expr, zoom, props) as number;
}

const HIGH_ZOOMS = [6, 8, 10, 12, 14];

function expectTopInterpolateZoom(expr: unknown) {
  const e = expr as unknown[];
  expect(e[0]).toBe("interpolate");
  expect(e[2]).toEqual(["zoom"]);
}

describe("확대 픽셀 상한 — 점·글로우·링·선 (2026-12-27 「낮춰 극단적으로」)", () => {
  it("map-points 코어 — 저줌 1.0~1.5px · 고줌 최대 2.2~2.8px", async () => {
    const {
      CIRCLE_RADIUS_BY_ZOOM,
      MAX_POINT_RADIUS_PX,
      MAX_TINY_POINT_RADIUS_PX,
      MAX_SMALL_POINT_RADIUS_PX,
    } = await import("./mapGlobeLayers");
    expectTopInterpolateZoom(CIRCLE_RADIUS_BY_ZOOM);
    expect(MAX_POINT_RADIUS_PX).toBeGreaterThanOrEqual(2.2);
    expect(MAX_POINT_RADIUS_PX).toBeLessThanOrEqual(3.0);

    const classes: Array<{ props: FeatureProps; low: [number, number]; max: number }> = [
      { props: { angularRadius: 0.00012 }, low: [1.0, 1.0], max: MAX_TINY_POINT_RADIUS_PX },
      { props: { angularRadius: 0.0003 }, low: [1.2, 1.2], max: MAX_SMALL_POINT_RADIUS_PX },
      { props: { angularRadius: 0.012, glow: 1 }, low: [1.4, 1.4], max: 2.8 },
      { props: { angularRadius: 0.26 }, low: [1.5, 1.5], max: 2.8 },
    ];
    for (const c of classes) {
      // 저줌(1.5~2)은 1.0~1.5px 안 — 예전에는 전역 줌에서도 2px 또는 8px 넘게 봤다
      for (const z of [1.5, 2]) {
        const v = evalAt(CIRCLE_RADIUS_BY_ZOOM, z, c.props);
        expect(v).toBeGreaterThanOrEqual(1.0);
        expect(v).toBeLessThanOrEqual(1.5);
      }
      // 고줌 6·8·10·12·14 어디서도 상한을 넘지 않고, 확대할수록 단조 증가
      let prev = 0;
      for (const z of [1.5, 2, 4, 6, 8, 10, 12, 14, 18, 22]) {
        const v = evalAt(CIRCLE_RADIUS_BY_ZOOM, z, c.props);
        expect(v).toBeLessThanOrEqual(3.0);
        expect(v).toBeLessThanOrEqual(c.max + 1e-9);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = v;
      }
      expect(evalAt(CIRCLE_RADIUS_BY_ZOOM, 14, c.props)).toBeGreaterThanOrEqual(2.0);
    }
    // 고줌에서 실제 상한에 닿는지(너무 작아져 안 보이는 걸 방지)
    expect(evalAt(CIRCLE_RADIUS_BY_ZOOM, 14, { angularRadius: 0.26 })).toBeCloseTo(2.8, 5);
    expect(evalAt(CIRCLE_RADIUS_BY_ZOOM, 14, { angularRadius: 0.00012 })).toBeCloseTo(2.2, 5);
  });

  it("map-points-glow — 작고 또렷한 pinpoint 빛: 저줌 2~3px · 고줌 최대 5.5px · 은은한 불투명도", async () => {
    const { GLOW_HALO_RADIUS_BY_ZOOM, GLOW_HALO_OPACITY_BY_ZOOM, MAX_GLOW_HALO_RADIUS_PX } =
      await import("./mapGlobeLayers");
    expectTopInterpolateZoom(GLOW_HALO_RADIUS_BY_ZOOM);
    expectTopInterpolateZoom(GLOW_HALO_OPACITY_BY_ZOOM);
    // 2027-01-01 「은은하게」 지시 — 호광을 한 사이즈 줄여 작은 pinpoint 빛으로 절제(상한 5.5px)
    expect(MAX_GLOW_HALO_RADIUS_PX).toBe(5.5);
    expect(evalAt(GLOW_HALO_RADIUS_BY_ZOOM, 1.5)).toBeGreaterThanOrEqual(2);
    expect(evalAt(GLOW_HALO_RADIUS_BY_ZOOM, 1.5)).toBeLessThanOrEqual(3);
    expect(evalAt(GLOW_HALO_RADIUS_BY_ZOOM, 5)).toBeLessThanOrEqual(3.5);
    for (const z of HIGH_ZOOMS) {
      expect(evalAt(GLOW_HALO_RADIUS_BY_ZOOM, z)).toBeLessThanOrEqual(5.5);
    }
    expect(evalAt(GLOW_HALO_RADIUS_BY_ZOOM, 14)).toBeCloseTo(4.9, 5);
    expect(evalAt(GLOW_HALO_RADIUS_BY_ZOOM, 18)).toBeCloseTo(5.2, 5);
    for (const z of [1.5, 4, 8, 12, 14]) {
      expect(evalAt(GLOW_HALO_OPACITY_BY_ZOOM, z)).toBeLessThanOrEqual(0.4);
    }
    expect(evalAt(GLOW_HALO_OPACITY_BY_ZOOM, 12)).toBeLessThanOrEqual(0.2);
  });

  it("map-rings — 고줌에서도 반지름 12px 상한 · 낮은 채움 · 0.7~1px 테두리", async () => {
    const {
      RING_RADIUS_BY_ZOOM,
      RING_FILL_OPACITY_BY_ZOOM,
      RING_STROKE_WIDTH_BY_ZOOM,
      MAX_RING_RADIUS_PX,
    } = await import("./mapGlobeLayers");
    expectTopInterpolateZoom(RING_RADIUS_BY_ZOOM);
    expectTopInterpolateZoom(RING_FILL_OPACITY_BY_ZOOM);
    expectTopInterpolateZoom(RING_STROKE_WIDTH_BY_ZOOM);
    expect(MAX_RING_RADIUS_PX).toBeGreaterThanOrEqual(8);
    expect(MAX_RING_RADIUS_PX).toBeLessThanOrEqual(12);

    // 실제 링의 angularRadius = maxRadius × 0.35 → 0.35(작은 링) ~ 0.84(큰 링) ~ 2(먼 지평선)
    for (const angularRadius of [0.35, 0.5, 0.84, 2]) {
      for (const z of [1.5, 2, 5, 6, 8, 10, 12, 14, 22]) {
        const v = evalAt(RING_RADIUS_BY_ZOOM, z, { angularRadius });
        expect(v).toBeGreaterThanOrEqual(4);
        expect(v).toBeLessThanOrEqual(12);
      }
    }
    // 큰 링은 고줌에서도 8~12px 범위 안에 머문다
    expect(evalAt(RING_RADIUS_BY_ZOOM, 10, { angularRadius: 0.84 })).toBeGreaterThanOrEqual(8);
    expect(evalAt(RING_RADIUS_BY_ZOOM, 10, { angularRadius: 0.84 })).toBeLessThanOrEqual(12);
    expect(evalAt(RING_RADIUS_BY_ZOOM, 14, { angularRadius: 0.84 })).toBeLessThanOrEqual(12);

    for (const z of [1.5, 3.4, 5, 7, 10, 14]) {
      expect(evalAt(RING_FILL_OPACITY_BY_ZOOM, z)).toBeLessThanOrEqual(0.2);
    }
    for (const z of [1.5, 4, 8, 14]) {
      const w = evalAt(RING_STROKE_WIDTH_BY_ZOOM, z);
      expect(w).toBeGreaterThanOrEqual(0.6);
      expect(w).toBeLessThanOrEqual(1);
    }
  });

  it("map-paths — 저줌 0.4~0.65px · 고줌 최대 1.4px (케이블·항로·파이프·기본선)", async () => {
    const {
      PATH_LINE_WIDTH_BY_ZOOM,
      LINE_WIDTH_BY_ZOOM,
      MARITIME_GLOW_LINE_WIDTH_BY_ZOOM,
      MAX_PATH_LINE_WIDTH_PX,
    } = await import("./mapGlobeLayers");
    expectTopInterpolateZoom(PATH_LINE_WIDTH_BY_ZOOM);
    expectTopInterpolateZoom(LINE_WIDTH_BY_ZOOM);
    expectTopInterpolateZoom(MARITIME_GLOW_LINE_WIDTH_BY_ZOOM);
    expect(MAX_PATH_LINE_WIDTH_PX).toBeGreaterThanOrEqual(1.0);
    expect(MAX_PATH_LINE_WIDTH_PX).toBeLessThanOrEqual(1.4);

    // 기본선 — 해상 항로(항로 최대 3.6)·조약 경계(0.52)·훈련구역 경계(1.35)·항적(2.1)
    for (const strokeAngular of [0.38, 0.72, 1.35, 2.1, 3.6]) {
      for (const z of [1.5, 2]) {
        const v = evalAt(PATH_LINE_WIDTH_BY_ZOOM, z, { widthMode: "angular", strokeAngular });
        expect(v).toBeGreaterThanOrEqual(0.4);
        expect(v).toBeLessThanOrEqual(0.7);
      }
      for (const z of HIGH_ZOOMS) {
        const v = evalAt(PATH_LINE_WIDTH_BY_ZOOM, z, { widthMode: "angular", strokeAngular });
        expect(v).toBeLessThanOrEqual(1.4);
      }
    }
    // 해상 항로 최대급은 고줌에서 상한에 닿는다
    expect(
      evalAt(PATH_LINE_WIDTH_BY_ZOOM, 12, { widthMode: "angular", strokeAngular: 3.6 }),
    ).toBeCloseTo(1.4, 5);

    // 케이블·파이프 core — 2027-01-01 「은은하게」 지시로 1~1.3px 얇은 실선(발광은 아래 glow aura가 맡는다)
    expect(evalAt(PATH_LINE_WIDTH_BY_ZOOM, 1.2, { widthMode: "cable" })).toBeCloseTo(1.0, 2);
    expect(evalAt(PATH_LINE_WIDTH_BY_ZOOM, 14, { widthMode: "cable" })).toBeCloseTo(1.15, 2);
    expect(evalAt(PATH_LINE_WIDTH_BY_ZOOM, 1.2, { widthMode: "pipeline" })).toBeCloseTo(1.0, 2);
    for (const z of [1.5, 2, 5, 6, 8, 10, 12, 14]) {
      const pipe = evalAt(PATH_LINE_WIDTH_BY_ZOOM, z, { widthMode: "pipeline" });
      expect(pipe).toBeGreaterThanOrEqual(1.0);
      expect(pipe).toBeLessThanOrEqual(1.3);
      const cable = evalAt(PATH_LINE_WIDTH_BY_ZOOM, z, { widthMode: "cable" });
      expect(cable).toBeGreaterThanOrEqual(1.0);
      expect(cable).toBeLessThanOrEqual(1.15);
      // 지도에서 걷어 낸 회랑 표도 1.4px 상한은 지킨다
      expect(evalAt(PATH_LINE_WIDTH_BY_ZOOM, z, { widthMode: "corridor" })).toBeLessThanOrEqual(1.4);
      expect(evalAt(PATH_LINE_WIDTH_BY_ZOOM, z, { widthMode: "flow" })).toBeLessThanOrEqual(1.4);
    }

    // 해상 항로 후광 — 코어보다 조금 굵되 2.8px 상한
    for (const strokeAngular of [0.72, 1.56, 3.6]) {
      for (const z of [2, 4, 6, 8, 10, 12, 14]) {
        const v = evalAt(MARITIME_GLOW_LINE_WIDTH_BY_ZOOM, z, { strokeAngular });
        expect(v).toBeGreaterThanOrEqual(0.6);
        expect(v).toBeLessThanOrEqual(2.8);
      }
    }
  });

  it("CRINK 파이프·송전선·점도 고줌 상한 안에 머문다", async () => {
    const m = await import("./mapGlobeLayers");
    for (const z of HIGH_ZOOMS) {
      expect(evalAt(m.CRINK_PIPELINE_WIDTH_BY_ZOOM, z)).toBeLessThanOrEqual(1.4);
      expect(evalAt(m.CRINK_PIPELINE_GLOW_WIDTH_BY_ZOOM, z)).toBeLessThanOrEqual(2.4);
      expect(evalAt(m.CRINK_POWER_WIDTH_BY_ZOOM, z)).toBeLessThanOrEqual(1.4);
      expect(evalAt(m.CRINK_POWER_GLOW_WIDTH_BY_ZOOM, z)).toBeLessThanOrEqual(2.4);
      expect(evalAt(m.CRINK_POINTS_RADIUS_BY_ZOOM, z)).toBeLessThanOrEqual(2.0);
      expect(evalAt(m.CRINK_POINTS_GLOW_RADIUS_BY_ZOOM, z)).toBeLessThanOrEqual(6);
      expect(evalAt(m.CRINK_POINTS_GLOW_OPACITY_BY_ZOOM, z)).toBeLessThanOrEqual(0.2);
    }
    expect(evalAt(m.CRINK_POINTS_RADIUS_BY_ZOOM, 16)).toBeCloseTo(2.0, 5);
    expect(evalAt(m.CRINK_POWER_WIDTH_BY_ZOOM, 16)).toBeLessThanOrEqual(1.4);
  });

  it("MapGlobeView가 새 상수와 항상 마운트 소스를 쓴다", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const view = readFileSync(join(__dirname, "../components/MapGlobeView.tsx"), "utf8");
    expect(view).toContain("GLOW_HALO_RADIUS_BY_ZOOM");
    expect(view).toContain("GLOW_HALO_OPACITY_BY_ZOOM");
    expect(view).toContain("RING_STROKE_WIDTH_BY_ZOOM");
    expect(view).toContain("MARITIME_GLOW_LINE_WIDTH_BY_ZOOM");
    expect(view).toContain("CRINK_PIPELINE_WIDTH_BY_ZOOM");
    expect(view).toContain("CRINK_POWER_GLOW_WIDTH_BY_ZOOM");
    expect(view).toContain("CRINK_POINTS_RADIUS_BY_ZOOM");
    // 예전 하드코딩 줌 식(점·글로우·해상 후광·crink)이 남아 있지 않다
    expect(view).not.toContain("1.5, 8,\n  3, 10,");
    expect(view).not.toContain('"circle-opacity": ["interpolate", ["linear"], ["zoom"], 1.5, 0.55, 4, 0.42, 8, 0.3]');
  });
});

describe("해상 항로(maritime-flow) — 끊어지지 않고 부드럽게 (2026-12-27)", () => {
  it("코어 굵기(widthMode maritime) — 저줌 ≥0.85px · 모든 줌 ≤1.4px · Major>Middle>Minor", async () => {
    const m = await import("./mapGlobeLayers");
    expectTopInterpolateZoom(m.PATH_LINE_WIDTH_BY_ZOOM);
    expect(m.MARITIME_PATH_WIDTH_FLOOR_PX).toBeGreaterThanOrEqual(0.85);
    expect(m.MAX_PATH_LINE_WIDTH_PX).toBeLessThanOrEqual(1.4);
    for (const strokeAngular of [0.38, 0.52, 0.72, 1.2, 3.6]) {
      for (const z of [1.5, 2, 4, 6, 8, 10, 12, 14, 18, 22]) {
        const v = evalAt(m.PATH_LINE_WIDTH_BY_ZOOM, z, { widthMode: "maritime", strokeAngular });
        // 0.4px 바닥에서 서브픽셀 점선처럼 끊겨 보이던 것을 0.85px 이상으로
        expect(v).toBeGreaterThanOrEqual(m.MARITIME_PATH_WIDTH_FLOOR_PX - 1e-9);
        expect(v).toBeLessThanOrEqual(1.4 + 1e-9);
      }
    }
    const major = evalAt(m.PATH_LINE_WIDTH_BY_ZOOM, 14, { widthMode: "maritime", strokeAngular: 0.72 });
    const middle = evalAt(m.PATH_LINE_WIDTH_BY_ZOOM, 14, { widthMode: "maritime", strokeAngular: 0.52 });
    const minor = evalAt(m.PATH_LINE_WIDTH_BY_ZOOM, 14, { widthMode: "maritime", strokeAngular: 0.38 });
    expect(major).toBeGreaterThan(middle);
    expect(middle).toBeGreaterThan(minor);
  });

  it("후광·blur 상수 — 후광 1.9~2.8px · opacity ≤0.4 · blur ≤1.0 · 코어 blur ≤0.4 · 최상위 interpolate", async () => {
    const m = await import("./mapGlobeLayers");
    expectTopInterpolateZoom(m.MARITIME_GLOW_LINE_WIDTH_BY_ZOOM);
    expectTopInterpolateZoom(m.MARITIME_GLOW_OPACITY_BY_ZOOM);
    expectTopInterpolateZoom(m.MARITIME_GLOW_BLUR_BY_ZOOM);
    expectTopInterpolateZoom(m.MARITIME_CORE_BLUR_BY_ZOOM);
    for (const z of [1.5, 2, 4, 8, 12, 14, 22]) {
      const w = evalAt(m.MARITIME_GLOW_LINE_WIDTH_BY_ZOOM, z);
      expect(w).toBeGreaterThanOrEqual(0.6);
      expect(w).toBeLessThanOrEqual(2.8);
      const o = evalAt(m.MARITIME_GLOW_OPACITY_BY_ZOOM, z);
      expect(o).toBeGreaterThanOrEqual(0.1);
      expect(o).toBeLessThanOrEqual(0.4);
      expect(evalAt(m.MARITIME_GLOW_BLUR_BY_ZOOM, z)).toBeLessThanOrEqual(1.0);
      const coreBlur = evalAt(m.MARITIME_CORE_BLUR_BY_ZOOM, z);
      expect(coreBlur).toBeGreaterThan(0);
      expect(coreBlur).toBeLessThanOrEqual(0.4);
    }
  });

  it("buildPathsGeoJson — shipping-lane·maritime-route 는 widthMode maritime · pathStyle maritime-flow", async () => {
    const { buildPathsGeoJson } = await import("./mapGlobeLayers");
    const pts = [{ lng: 10, lat: 10 }, { lng: 11, lat: 11 }];
    const fc = buildPathsGeoJson(
      [
        { kind: "shipping-lane", pts },
        { kind: "maritime-route", pts },
        { kind: "submarine-cable", pts },
      ],
      {
        points: (i) => i.pts,
        color: () => "#fff",
        stroke: () => 0.5,
        dashLength: () => 0,
        dashGap: () => 0,
        kind: (i) => i.kind,
      },
    );
    expect(fc.features.map((f) => f.properties?.widthMode)).toEqual([
      "maritime",
      "maritime",
      "cable",
    ]);
    expect(fc.features.map((f) => f.properties?.pathStyle)).toEqual([
      "maritime-flow",
      "maritime-flow",
      "",
    ]);
  });

  it("MapGlobeView 해상 항로 레이어 — round cap/join · dasharray 없음 · 코어 opacity 0.9 · blur 상수 사용", () => {
    const view = readFileSync(join(__dirname, "../components/MapGlobeView.tsx"), "utf8");
    const start = view.indexOf('id="map-paths-maritime-glow"');
    const end = view.indexOf('id="map-paths-crink-pipeline-glow"');
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const block = view.slice(start, end);
    expect(block).not.toContain("line-dasharray");
    expect((block.match(/"line-cap": "round"/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect((block.match(/"line-join": "round"/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(block).toContain("MARITIME_GLOW_LINE_WIDTH_BY_ZOOM");
    expect(block).toContain("MARITIME_CORE_BLUR_BY_ZOOM");
    expect(block).toContain('"line-opacity": 0.9');
  });
});

describe("4 인프라 이중 발광선 — 은은한 aura + 얇은 core (2027-01-01 지시)", () => {
  it("map-paths-infra-glow 는 넓고 부드러운 aura 지만 불투명도는 0.10~0.18 로 낮게 유지한다", async () => {
    const {
      INFRA_GLOW_BLUR_BY_ZOOM,
      INFRA_GLOW_OPACITY_BY_ZOOM,
      INFRA_GLOW_WIDTH_BY_ZOOM,
    } = await import("./mapGlobeLayers");
    const stops = (e: unknown): Array<[number, number]> => {
      const arr = e as unknown[];
      expect(arr[0]).toBe("interpolate");
      const out: Array<[number, number]> = [];
      for (let i = 3; i < arr.length; i += 2) out.push([arr[i] as number, arr[i + 1] as number]);
      return out;
    };
    const width = stops(INFRA_GLOW_WIDTH_BY_ZOOM);
    const opacity = stops(INFRA_GLOW_OPACITY_BY_ZOOM);
    const blur = stops(INFRA_GLOW_BLUR_BY_ZOOM);
    // 넓은 soft aura — 전지구(줌 2) 5px → 줌 10 9px (코어 1~1.3px 의 여러 배로 넓게 퍼진다)
    expect(width[0]).toEqual([2, 5]);
    expect(width[width.length - 1]![1]).toBeGreaterThanOrEqual(8);
    // 불투명도는 0.10~0.18 — «두꺼운 블러 덩어리» 가 아니라 아주 낮은 투명도의 은은한 빛
    for (const [, v] of opacity) {
      expect(v).toBeGreaterThanOrEqual(0.1);
      expect(v).toBeLessThanOrEqual(0.18);
    }
    // 블러도 소폭 — 이전(2 / 4.5)보다 부드럽지만 과한 번짐은 아니다
    expect(blur[0]![1]).toBeGreaterThan(2);
    expect(blur[blur.length - 1]![1]).toBeLessThanOrEqual(6);
    // 3D 셰이더 금지 — 레이어는 여전히 MapLibre line-blur 두겹 상수 4종만 쓴다
    const view = readFileSync(join(__dirname, "../components/MapGlobeView.tsx"), "utf8");
    const start = view.indexOf('id="map-paths-infra-glow"');
    const block = view.slice(start, start + 900);
    expect(block).toContain("INFRA_GLOW_WIDTH_BY_ZOOM");
    expect(block).toContain("INFRA_GLOW_OPACITY_BY_ZOOM");
    expect(block).toContain("INFRA_GLOW_BLUR_BY_ZOOM");
    expect(block).toContain("INFRA_GLOW_COLOR_EXPR");
  });

  it("인프라 점 pinpoint 글로우 — 작고 또렷하게(circle-blur 0.55 · 반지름 상한 5.5px)", () => {
    const view = readFileSync(join(__dirname, "../components/MapGlobeView.tsx"), "utf8");
    const start = view.indexOf('id="map-points-glow"');
    const block = view.slice(start, start + 520);
    expect(block).toContain('"circle-blur": 0.55');
    expect(block).toContain("GLOW_HALO_RADIUS_BY_ZOOM");
    expect(block).not.toContain('"circle-blur": 0.9');
  });
});
