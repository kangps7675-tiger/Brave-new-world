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

  it("줌 크기 표현식은 최상위 interpolate(zoom)이고 확대할수록 커진다", async () => {
    const { FIRMS_ICON_SIZE_BY_ZOOM } = await import("./mapGlobeLayers");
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
    expect(zoomed[zoomed.length - 1]![1]).toBeGreaterThan(zoomed[0]![1]);
    // 지구 전체(줌 1.5)에서도 너무 작지 않고, 최대 확대에서도 지구를 덮지 않는다
    expect(zoomed[0]![1]).toBeGreaterThanOrEqual(0.3);
    expect(Math.max(...pairs.map(([, v]) => v))).toBeLessThanOrEqual(1.05);
  });
});
