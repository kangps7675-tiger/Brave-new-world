import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  HEAT_RADIUS_STOPS,
  NIGHT_DOT_FILTER,
  NIGHT_DOT_MIN_LIGHT,
  NIGHT_LIGHTS_GLOBAL_SPECS,
  NIGHT_LIGHTS_SOURCE_IDS,
  NIGHT_LIGHTS_SOURCE_URLS,
  lightByE,
  nightRamp,
  nightLightsGlobalOpacity,
  nightLightsHeatWeight,
  nightLightsGlobalSpecsFor,
  nightLightsOpacityProp,
  nightLightsSourceKeysFor,
  placeNightLightsAboveBlocs,
  placeCityGlowAboveNightLights,
  type NightLightsOrderMap,
} from "@/lib/nightLightsGlobal";

const CITY_GLOW_IDS = [
  "night-city-glow",
  "night-road-bloom",
  "night-road-glow-major",
  "night-road-glow-mid",
  "night-road-glow-minor",
  "night-lamps-a",
  "night-lamps-b",
  "night-lamps-major",
  "night-building-dots",
  "night-building-glow",
];

const ROOT = process.cwd();
const dataFile = (name: string) => join(ROOT, "public", "data", "night-lights", name);
const readJson = (name: string) => JSON.parse(readFileSync(dataFile(name), "utf-8"));


/** MapLibre 식 중 이 파일이 쓰는 것만 푸는 작은 계산기 */
function evalExpr(expr: unknown, props: Record<string, number>, vars: Record<string, number> = {}): number {
  if (typeof expr === "number") return expr;
  if (!Array.isArray(expr)) throw new Error(`식이 아님: ${JSON.stringify(expr)}`);
  const [op, ...rest] = expr as [string, ...unknown[]];
  const n = (x: unknown) => evalExpr(x, props, vars);
  switch (op) {
    case "get": return props[rest[0] as string];
    case "var": return vars[rest[0] as string];
    case "let": return evalExpr(rest[2], props, { ...vars, [rest[0] as string]: n(rest[1]) });
    case "+": return n(rest[0]) + n(rest[1]);
    case "-": return n(rest[0]) - n(rest[1]);
    case "*": return n(rest[0]) * n(rest[1]);
    case "/": return n(rest[0]) / n(rest[1]);
    case "sin": return Math.sin(n(rest[0]));
    case "cos": return Math.cos(n(rest[0]));
    case "max": return Math.max(n(rest[0]), n(rest[1]));
    case "min": return Math.min(n(rest[0]), n(rest[1]));
    default: throw new Error(`모르는 연산: ${op}`);
  }
}

describe("전 세계 야경 레이어 목록", () => {
  it("레이어 id가 겹치지 않고 모두 아는 소스를 가리킨다", () => {
    const ids = NIGHT_LIGHTS_GLOBAL_SPECS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const spec of NIGHT_LIGHTS_GLOBAL_SPECS) {
      expect(Object.keys(NIGHT_LIGHTS_SOURCE_IDS)).toContain(spec.source);
    }
  });

  it("줌 구간은 오름차순이고 비율은 0~1이다", () => {
    for (const spec of NIGHT_LIGHTS_GLOBAL_SPECS) {
      const zooms = spec.stops.map(([z]) => z);
      expect(zooms).toEqual([...zooms].sort((a, b) => a - b));
      for (const [, ratio] of spec.stops) {
        expect(ratio).toBeGreaterThanOrEqual(0);
        expect(ratio).toBeLessThanOrEqual(1);
      }
    }
  });

  it("전 세계 층은 바탕지도 불빛과 빈틈없이 겹치며 서서히 꺼져 줌인 중에 디테일이 끊기지 않는다", async () => {
    const { CITY_GLOW_SPECS } = await import("./nightSideLayer");
    const glowStart = Math.min(...CITY_GLOW_SPECS.map((c) => c.fadeFrom));
    const roadStart = CITY_GLOW_SPECS.find((c) => c.id === "night-road-glow-major")!.fadeFrom;
    const lampStart = CITY_GLOW_SPECS.find((c) => c.id === "night-lamps-major")!.fadeFrom;
    const ratioAt = (spec: (typeof NIGHT_LIGHTS_GLOBAL_SPECS)[number], z: number) => {
      const st = spec.stops;
      if (z <= st[0][0]) return st[0][1];
      for (let i = 1; i < st.length; i += 1) {
        if (z <= st[i][0]) {
          const [a, b] = [st[i - 1], st[i]];
          return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
        }
      }
      return st[st.length - 1][1];
    };
    const byId = (id: string) => NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.id === id)!;
    // 바탕지도 불빛은 줌 7.5 전(6.5)부터 켜지기 시작한다
    expect(glowStart).toBeLessThanOrEqual(7.5);
    for (const spec of NIGHT_LIGHTS_GLOBAL_SPECS) {
      const last = spec.stops[spec.stops.length - 1];
      expect(last).toEqual([expect.any(Number), 0]);
      expect(last[0]).toBeLessThanOrEqual(12);
      // 바탕지도 불빛이 켜지기 시작하는 줌에도 전역 층이 살아 있어야 중간에 비지 않는다
      expect(ratioAt(spec, glowStart), `${spec.id} 줌 ${glowStart}`).toBeGreaterThan(0);
      // 꺼지는 구간(줌 5~12)에 정지점이 촘촘하다
      const fadeStops = spec.stops.filter(([z]) => z >= 5 && z <= 12).length;
      expect(fadeStops, `${spec.id} 정지점`).toBeGreaterThanOrEqual(4);
      // 꺼지는 층은 줌 5 이후에 줄기 시작해 확대와 함께 서서히 옅어진다
      if (spec.kind !== "heatmap") {
        const firstDrop = spec.stops.find((st, i) => i > 0 && st[1] < spec.stops[i - 1][1])!;
        expect(firstDrop[0], spec.id).toBeGreaterThanOrEqual(4.5);
      }
    }
    // 큰 길·작은 도로·도심 코어·도시 테두리는 바탕지도 길 불빛이 켜진 뒤에도 남아 겹쳐 교대한다
    for (const id of ["night-places-halo", "night-places-core", "night-urban-edge", "night-roads-major", "night-roads-minor"]) {
      expect(ratioAt(byId(id), roadStart), `${id} 줌 ${roadStart}`).toBeGreaterThan(0.5);
      expect(ratioAt(byId(id), 8.5), `${id} 줌 8.5`).toBeGreaterThan(0);
    }
    // 지구 전체용 히트맵은 줌 5부터 줄어 바탕지도 길 불빛이 다 켜질 때(10.5) 끝난다
    const heat = byId("night-places-heat");
    expect(ratioAt(heat, 5)).toBeLessThan(1);
    expect(ratioAt(heat, 7.5)).toBeGreaterThan(0);
    expect(ratioAt(heat, 10.5)).toBe(0);
    // 가로등 점 불빛이 이어받는 줌이 전 세계 층이 완전히 꺼지는 줌보다 늦지 않다
    expect(lampStart).toBeLessThanOrEqual(12);
  });

  it("줌 6~19 어디서나 켜진 층이 5개 아래로 내려가지 않는다(줌인 중 디테일이 움푹 꺼지지 않는다. 도시 점을 줌 6.5 아래에서 뺀 뒤 6에서 5)", async () => {
    const { CITY_GLOW_SPECS } = await import("./nightSideLayer");
    const at = (stops: readonly (readonly [number, number])[], z: number) => {
      if (z <= stops[0][0]) return stops[0][1];
      for (let i = 1; i < stops.length; i += 1) {
        if (z <= stops[i][0]) {
          const [a, b] = [stops[i - 1], stops[i]];
          return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
        }
      }
      return stops[stops.length - 1][1];
    };
    for (let z = 6; z <= 19; z += 0.25) {
      const global = NIGHT_LIGHTS_GLOBAL_SPECS.filter((sp) => at(sp.stops, z) >= 0.5).length;
      const base = CITY_GLOW_SPECS.filter((c) => (z - c.fadeFrom) / (c.fadeTo - c.fadeFrom) >= 0.5).length;
      expect(global + base, `줌 ${z}`).toBeGreaterThanOrEqual(5);
    }
  });

  it("태양 위치가 없으면 전부 꺼지고, 있으면 그 자리가 밤인 피처만 상한까지 오른다", () => {
    const sun = { lat: 0, lon: 0 };
    for (const spec of NIGHT_LIGHTS_GLOBAL_SPECS) {
      const off = nightLightsGlobalOpacity(spec, null) as unknown[];
      expect(off.slice(3).filter((_, i) => i % 2 === 1).every((v) => v === 0)).toBe(true);
      if (spec.kind === "heatmap") continue; // 히트맵은 아래 따로 본다
      const expr = nightLightsGlobalOpacity(spec, sun) as unknown[];
      const stops = expr.slice(3);
      for (let i = 0; i < stops.length; i += 2) {
        const ratio = spec.stops[i / 2][1];
        // 태양 바로 아래(낮)는 0, 반대편(한밤)은 상한 × 비율
        expect(evalExpr(stops[i + 1], { la: 0, lo: 0 })).toBeCloseTo(0, 5);
        expect(evalExpr(stops[i + 1], { la: 0, lo: 180 })).toBeCloseTo(spec.max * ratio, 2);
      }
    }
  });

  it("히트맵 불투명도는 피처 데이터 없이 줌만 쓰고, 밤낮은 가중치가 가른다", () => {
    const heat = NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.kind === "heatmap")!;
    const sun = { lat: 0, lon: 0 };
    const op = nightLightsGlobalOpacity(heat, sun) as unknown[];
    expect(JSON.stringify(op)).not.toContain('"get"');
    // 줌 0(지구 전체)에서 이미 상한 값이다
    expect(op[3]).toBe(0);
    expect(op[4]).toBeCloseTo(heat.max, 3);
    const w = nightLightsHeatWeight(heat, sun);
    expect(JSON.stringify(w)).toContain('"la"');
    expect(nightLightsHeatWeight(heat, null)).toBe(heat.paint["heatmap-weight"]);
  });

  it("같은 시각에 낮 쪽 도시는 꺼지고 밤 쪽 도시는 켜진다(지구 전체를 볼 때도)", () => {
    const sun = { lat: 0, lon: 127 }; // 한국이 한낮
    const spec = NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.id === "night-places-halo")!;
    // 줌 4.5(빛무리가 가장 센 지점)의 값. 줌 0~3은 히트맵이 맡아 0이다.
    const stop = (nightLightsGlobalOpacity(spec, sun) as unknown[])[8];
    expect(evalExpr(stop, { la: 37.5, lo: 127 })).toBe(0); // 서울, 낮
    expect(evalExpr(stop, { la: 40.7, lo: -74 })).toBeGreaterThan(spec.max * 0.9); // 뉴욕, 밤
    expect(evalExpr(stop, { la: 51.5, lo: 0 })).toBeGreaterThan(0.1); // 런던, 한밤으로 가는 중
  });

  it("야경 자료의 모든 피처에 위치값(la·lo)이 있다", () => {
    for (const name of ["places.json", "urban.json", "roads.json", "roads-minor.json"]) {
      const features = readJson(name).features as { properties: { la?: number; lo?: number } }[];
      for (const f of features) {
        expect(typeof f.properties.la).toBe("number");
        expect(typeof f.properties.lo).toBe("number");
      }
    }
  });

  it("불투명도 속성 이름은 레이어 종류에 맞는다", () => {
    const byKind = Object.fromEntries(NIGHT_LIGHTS_GLOBAL_SPECS.map((s) => [s.kind, nightLightsOpacityProp(s)]));
    expect(byKind).toEqual({
      heatmap: "heatmap-opacity",
      circle: "circle-opacity",
      line: "line-opacity",
    });
    // 면 레이어는 이 목록에서 뺐지만 속성 이름 규칙은 남아 있다
    expect(nightLightsOpacityProp({ kind: "fill" } as Parameters<typeof nightLightsOpacityProp>[0])).toBe("fill-opacity");
  });

  it("약한 기기는 도시 점·도시 면적·큰 고속도로만 올리고 작은 도로 파일은 받지 않는다", () => {
    expect(nightLightsGlobalSpecsFor(true).map((s) => s.id)).toEqual([
      "night-places-heat",
      "night-places-halo",
      "night-places-core",
      "night-urban-edge",
      "night-roads-major",
    ]);
    expect(nightLightsSourceKeysFor(true).sort()).toEqual(["heat", "places", "roads", "urban"]);
    expect(nightLightsSourceKeysFor(false).sort()).toEqual(["heat", "places", "roads", "roadsMinor", "urban"]);
  });

  it("지구 전체 줌(0~3)에서는 도시 테두리·큰 도로가 도시 모양을 이루고 히트맵은 바닥칠로 받치며 면 채우기는 없다", () => {
    const at = (id: string, z: number) => {
      const spec = NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.id === id)!;
      const st = spec.stops;
      let r = st[st.length - 1][1];
      if (z <= st[0][0]) r = st[0][1];
      else
        for (let i = 1; i < st.length; i += 1) {
          if (z <= st[i][0]) {
            r = st[i - 1][1] + ((st[i][1] - st[i - 1][1]) * (z - st[i - 1][0])) / (st[i][0] - st[i - 1][0]);
            break;
          }
        }
      return r * spec.max;
    };
    const has = (id: string) => NIGHT_LIGHTS_GLOBAL_SPECS.some((s) => s.id === id);
    // 2026-12-19 필성 지시 "면 채우기는 빼": 주황 폴리곤 면 레이어는 없다
    expect(has("night-urban-fill")).toBe(false);
    const heat = NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.kind === "heatmap")!;
    // 2026-12-19 03:20 "광원 더 높여. nasa처럼": 히트맵 상한을 0.12→0.28로 올렸고, 도시 테두리(0.35)보다는 옅다
    expect(heat.max).toBeCloseTo(0.28, 3);
    expect(heat.max).toBeLessThan(0.35);
    for (const z of [0, 1, 2, 3]) {
      expect(at("night-urban-edge", z), `테두리 줌 ${z}`).toBeGreaterThanOrEqual(0.3);
      expect(at("night-urban-edge", z), `테두리 줌 ${z}`).toBeLessThanOrEqual(0.35);
      expect(at("night-places-heat", z), `히트맵 줌 ${z}`).toBeLessThan(at("night-urban-edge", z));
    }
    // 큰 도로는 줌 3에서 다 켜지고, 작은 도시·마을 점은 줌 3~4.5에서 켜져 줌 12에 바탕지도에 넘긴다
    expect(at("night-roads-major", 3)).toBeGreaterThan(0.7);
    for (const id of ["night-places-halo", "night-places-core"]) {
      for (const z of [0, 2, 3]) expect(at(id, z), `${id} 줌 ${z}`).toBe(0);
      expect(at(id, 4.5), id).toBeGreaterThan(0);
      expect(at(id, 8), id).toBeGreaterThan(0);
      expect(at(id, 12), id).toBe(0);
    }
    // 도시 둘레 번짐은 면이 커진 뒤(줌 5 이후)에만 깔린다
    for (const z of [0, 2, 4]) expect(at("night-urban-halo", z)).toBe(0);
    // 테두리 선은 번짐이 없다
    const edge = NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.id === "night-urban-edge")!;
    expect(edge.paint["line-blur"]).toBeUndefined();
  });

  it("NASA 톤 상향: 번짐(반경·저밀도 알파·줌 페이드)은 그대로 두고 도심·도로 밝기만 올리며 면 채우기는 없다", () => {
    const byId = (id: string) => NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.id === id)!;
    const heat = byId("night-places-heat");
    const halo = byId("night-places-halo");
    const core = byId("night-places-core");
    const urbanHalo = byId("night-urban-halo");
    const edge = byId("night-urban-edge");
    const major = byId("night-roads-major");
    const minor = byId("night-roads-minor");
    const alphaOf = (colors: unknown[]) =>
      colors.filter((_, i) => i % 2 === 1).map((c) => Number(String(c).match(/,([0-9.]+)\)$/)![1]));

    // 2026-12-19 03:20 "광원 더 높여. nasa처럼 보이게 하되 막 번지지 않게":
    // 히트맵 상한 0.12→0.28, 빛무리 0.12→0.24, 코어 0.7→0.92, 큰 길 0.75→0.90, 작은 길 0.60→0.72. 도시 면 번짐은 0.15 그대로다
    expect(heat.max).toBeCloseTo(0.28, 3);
    expect(halo.max).toBeCloseTo(0.24, 3);
    expect(core.max).toBeCloseTo(0.92, 3);
    expect(major.max).toBeCloseTo(0.9, 3);
    expect(minor.max).toBeCloseTo(0.72, 3);
    expect(urbanHalo.max).toBeCloseTo(0.15, 3);
    // 주황 폴리곤 면 채우기는 뺀 채다(면 종류 레이어가 하나도 없다)
    expect(NIGHT_LIGHTS_GLOBAL_SPECS.some((s) => s.kind === "fill")).toBe(false);
    expect(NIGHT_LIGHTS_GLOBAL_SPECS.some((s) => s.id === "night-urban-fill")).toBe(false);

    // 히트맵: 반경은 그대로(번짐 최소)이고 저밀도 알파는 0.08 이하로 억제, 세기 0.7→1.05, 고밀도 색만 0.78·1.0으로 올린다
    const heatRadius = (heat.paint["heatmap-radius"] as unknown[]).slice(3);
    expect(heatRadius).toEqual([...HEAT_RADIUS_STOPS]); // 반경 정지점은 손대지 않는다(줌 0·4 모두 3px로 좁다)
    const heatIntensity = JSON.stringify(heat.paint["heatmap-intensity"]);
    const heatIntensityKnobs = (heat.paint["heatmap-intensity"] as unknown[]).slice(3);
    expect(heatIntensity).toContain("1.05"); // 저줌(0~4) 세기 0.7→1.05
    expect(heatIntensityKnobs[1]).toBeCloseTo(1.05, 3);
    expect(heatIntensityKnobs[3]).toBeCloseTo(1.05, 3);
    expect(heatIntensity).not.toContain("0.7");
    const heatAlphas = alphaOf((heat.paint["heatmap-color"] as unknown[]).slice(3));
    expect(heatAlphas[1]).toBeLessThanOrEqual(0.08); // 0.04 밀도 알파: 빈 시골은 어둡게
    expect(heatAlphas[1]).toBeLessThan(0.1);
    expect(heatAlphas[3]).toBeCloseTo(0.78, 3); // 0.5 밀도: 따뜻한 금빛
    expect(heatAlphas[4]).toBeCloseTo(1, 3); // 1 밀도: 도심 흰빛

    // 빛무리: 반경은 이전(1.1·2.2·5·8.6) 그대로, 번짐은 0.4→0.35로 더 또렷하게
    expect(Number(halo.paint["circle-blur"])).toBeCloseTo(0.35, 3);
    const radiusStops = (halo.paint["circle-radius"] as unknown[]).slice(3);
    const radiusKnobs: number[] = [];
    for (let i = 1; i < radiusStops.length; i += 2) radiusKnobs.push((radiusStops[i] as unknown[])[2] as number);
    expect(radiusKnobs).toEqual([1.1, 2.2, 5, 8.6]);
    // 도심 코어는 빛무리보다 3.5배 넘게 밝고 번짐(0.35)도 같거나 적어 또렷하다
    expect(core.max).toBeGreaterThan(halo.max * 3.5);
    expect(Number(core.paint["circle-blur"])).toBeCloseTo(0.35, 3);
    // 도시 테두리는 번짐 없는 선만 아주 옅게 남긴다(상한 0.35, 알파 배율 0.7 → 실제 최대 0.245)
    expect(edge.max).toBeLessThanOrEqual(0.35);
    expect(edge.max).toBeLessThan(major.max);
    expect(alphaOf((nightRamp(0.7) as unknown[]).slice(3))).toEqual([0, 0.35, 0.56, 0.644, 0.7]);
    expect(alphaOf((nightRamp(0.5) as unknown[]).slice(3))).toEqual([0, 0.25, 0.4, 0.46, 0.5]);
  });

  it("도시 면은 밝기가 오를수록 갈색빛 주황에서 따뜻한 흰색으로 올라간다", () => {
    const ramp = nightRamp() as unknown[];
    const stops = ramp.slice(3).filter((_, i) => i % 2 === 0) as number[];
    const colors = ramp.slice(3).filter((_, i) => i % 2 === 1) as string[];
    expect(stops).toEqual([...stops].sort((x, y) => x - y));
    const rgb = (c: string) => c.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
    const [r0, g0, b0] = rgb(colors[0]);
    const [r1, g1, b1] = rgb(colors[colors.length - 1]);
    expect(r0).toBeLessThan(r1);
    expect(g1 - g0).toBeGreaterThan(150); // 초록 성분이 크게 올라야 노랗게 하얘진다
    expect(b1).toBeGreaterThan(b0 + 150);
    expect(r1).toBeGreaterThan(240);
  });

  it("점은 불이 켜진 작은 도시에만 찍히고 줌 11까지 남는다. 면적 있는 도시는 점 대신 면과 테두리로 그린다", () => {
    for (const id of ["night-places-halo", "night-places-core"]) {
      expect(NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.id === id)!.filter).toBe(NIGHT_DOT_FILTER);
    }
    expect(NIGHT_LIGHTS_GLOBAL_SPECS.some((s) => s.id.startsWith("night-city-dots"))).toBe(false);
    const features = readJson("places.json").features as { properties: { u?: number; e?: number } }[];
    const dots = features.filter((f) => f.properties.u !== 1 && (f.properties.e ?? 1) >= NIGHT_DOT_MIN_LIGHT);
    // 면적 안 도시는 점에서 빠지고 작은 도시·마을만 남는다. 숫자는 자료를 다시 구울 때 크게 바뀌면 이 범위를 같이 본다
    expect(features.some((f) => f.properties.u === 1)).toBe(true);
    expect(dots.length).toBeGreaterThan(500);
    expect(dots.length).toBeLessThan(features.length * 0.6);
  });

  it("위성 야경 타일 주소는 코드에 남아 있지 않다", () => {
    for (const file of ["src/lib/nightSideLayer.ts", "src/lib/nightLightsGlobal.ts", "src/components/MapGlobeView.tsx"]) {
      const text = readFileSync(join(ROOT, file), "utf-8");
      expect(text).not.toContain("gibs.earthdata.nasa.gov/wmts");
      expect(text).not.toContain("VIIRS_Black_Marble");
    }
  });
});

describe("구운 자료 파일", () => {
  it("meta.json의 개수와 실제 파일이 맞는다", () => {
    const meta = readJson("meta.json");
    expect(readJson("urban.json").features).toHaveLength(meta.counts.urban);
    expect(readJson("roads.json").features).toHaveLength(meta.counts.roads);
    expect(readJson("roads-minor.json").features).toHaveLength(meta.counts["roads-minor"]);
    expect(readJson("places.json").features).toHaveLength(meta.counts.places);
  });

  it("히트맵 점 파일은 MultiPoint 묶음이고 가중치 w와 칸 중심 위경도를 가진다", () => {
    const feats = readJson("heat.json").features;
    expect(feats.length).toBeGreaterThan(1000);
    for (const f of feats) {
      expect(f.geometry.type).toBe("MultiPoint");
      expect(f.properties.w).toBeGreaterThan(0);
      expect(f.properties.w).toBeLessThanOrEqual(1);
      expect(typeof f.properties.la).toBe("number");
      expect(typeof f.properties.lo).toBe("number");
    }
  });

  it("히트맵 점은 NASA GIBS 2026 VIIRS 복사휘도 0.05도 격자에서 구웠다", () => {
    const meta = readJson("meta.json");
    const heat = meta.heat as { dataset: string; year: number; dates: string[]; gridDeg: number; points: number };
    expect(heat.year).toBe(2026);
    expect(heat.dataset).toContain("VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance");
    expect(heat.gridDeg).toBe(0.05);
    expect(heat.dates.length).toBeGreaterThanOrEqual(12);
    expect(heat.dates.every((d) => d.startsWith("2026-"))).toBe(true);
    const feats = readJson("heat.json").features as { geometry: { coordinates: number[][] } }[];
    const pts = feats.reduce((n, f) => n + f.geometry.coordinates.length, 0);
    expect(pts).toBe(heat.points);
    // Natural Earth 도시 면·도로에서 뽑던 9만 5천 점보다 촘촘하다
    expect(pts).toBeGreaterThan(300_000);
  });

  it("소스 주소가 가리키는 파일이 모두 있다", () => {
    for (const url of Object.values(NIGHT_LIGHTS_SOURCE_URLS)) {
      expect(() => readFileSync(join(ROOT, "public", url), "utf-8")).not.toThrow();
    }
  });

  it("도시 점은 인구를, 도로는 등급 0~2를 갖고 큰 길 파일에는 등급 0만 있다", () => {
    const places = readJson("places.json").features;
    expect(places.every((f: { properties: { p: number } }) => f.properties.p >= 4000)).toBe(true);
    const major = readJson("roads.json").features;
    expect(major.every((f: { properties: { c: number } }) => f.properties.c === 0)).toBe(true);
    const minor = readJson("roads-minor.json").features;
    expect(minor.every((f: { properties: { c: number } }) => f.properties.c === 1 || f.properties.c === 2)).toBe(true);
  });

  it("파일 크기 합이 12MB를 넘지 않는다", () => {
    const meta = readJson("meta.json");
    const total = Object.values(meta.bytes as Record<string, number>).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThan(12 * 1024 * 1024);
  });

  it("출처를 밝힌다", () => {
    const meta = readJson("meta.json");
    expect(meta.source).toContain("Natural Earth");
  });
});

describe("밝기 보정 — 리얼리티즘", () => {
  it("lightByE는 e=0이면 투명, e=1이면 불투명한 색을 낸다", () => {
    expect(lightByE("#ffc66e")).toEqual([
      "interpolate",
      ["linear"],
      ["coalesce", ["get", "e"], 1],
      0,
      "rgba(255,198,110,0)",
      1,
      "rgba(255,198,110,1)",
    ]);
    expect(() => lightByE("red")).toThrow();
  });

  it("도시 면적·도로 레이어의 색은 모두 밝기 보정(e)을 읽는다", () => {
    for (const spec of NIGHT_LIGHTS_GLOBAL_SPECS.filter((s) => s.source !== "places" && s.source !== "heat")) {
      const color = spec.paint["fill-color"] ?? spec.paint["line-color"];
      expect(JSON.stringify(color)).toContain('"e"');
    }
  });

  it("평양은 인구를 줄인 점이고 밝기는 위성 값에서 왔다", () => {
    const places = readJson("places.json").features as {
      properties: { p: number; e?: number };
      geometry: { coordinates: number[] };
    }[];
    const near = (lng: number, lat: number) =>
      places.find((f) => Math.abs(f.geometry.coordinates[0] - lng) < 0.1 && Math.abs(f.geometry.coordinates[1] - lat) < 0.1);
    const pyongyang = near(125.75, 39.02);
    expect(pyongyang?.properties.p).toBe(300000);
    expect(pyongyang!.properties.p).toBeLessThan(3_300_000 / 5);
    // 위성이 본 평양은 같은 규모의 보통 도시보다 어둡다(밝기 비율이 붙어 있다)
    expect(pyongyang!.properties.e).toBeLessThan(1);
    // 서울·뉴욕·카이로는 25nW 이상이라 e가 붙지 않는다
    for (const [lng, lat] of [
      [126.98, 37.57],
      [-74.0, 40.7],
      [31.2, 30.05],
    ]) {
      expect(near(lng, lat)?.properties.e, `${lng},${lat}`).toBeUndefined();
    }
  });

  it("전력 접근률이 낮은 나라는 접근률로, 통계가 못 잡는 나라는 근거 있는 값으로 줄었다", () => {
    const { lightAdjustments: adj } = readJson("meta.json");
    expect(adj.accessSource).toContain("World Bank");
    // 접근률 5.4%인 남수단은 바닥값, 접근률 99% 이상인 나라는 싣지 않는다
    expect(adj.countries.SSD).toBe(adj.accessFloor);
    expect(adj.countries.CHL).toBeUndefined();
    // 접근률 61.4%에서 (0.614)^1.5 = 0.481 이지만 북한은 근거 있는 값 0.1이 이긴다
    expect(adj.countries.PRK).toBe(0.1);
    // 접근률 통계는 100%인 나라도 위성 분석이 있으면 줄어든다
    for (const iso of ["UKR", "CUB", "SYR", "YEM"]) {
      expect(adj.countries[iso]).toBeLessThan(1);
      expect(adj.countryOverrides[iso].note.length).toBeGreaterThan(10);
    }
    // 접근률에서 나온 값은 같은 식으로 다시 계산해도 같다
    expect(adj.countries.NGA).toBeCloseTo(Math.pow(0.625, 1.5), 3);
    // 모든 값은 0.05~1 사이
    for (const e of Object.values(adj.countries) as number[]) {
      expect(e).toBeGreaterThanOrEqual(adj.accessFloor);
      expect(e).toBeLessThanOrEqual(1);
    }
  });

  it("밝기 비율 e는 NASA 값에서 와서 0.05~1이고, 밝은 곳은 싣지 않는다", () => {
    const meta = readJson("meta.json");
    expect(meta.nasaBrightness.source).toContain("NASA Black Marble");
    expect(meta.nasaBrightness.min).toBe(0.05);
    for (const name of ["places", "urban", "roads", "roads-minor"]) {
      const feats = readJson(`${name}.json`).features as { properties: { e?: number } }[];
      const withE = feats.filter((f) => f.properties.e !== undefined);
      expect(withE.length, name).toBeGreaterThan(0);
      expect(withE.length, name).toBeLessThan(feats.length);
      for (const f of withE) {
        expect(f.properties.e).toBeGreaterThanOrEqual(0.05);
        expect(f.properties.e).toBeLessThan(1);
      }
      expect(meta.nasaBrightness.dimmed[name]).toBe(withE.length);
    }
  });

  it("하르툼과 가자는 인구를 줄인 점이고 위성이 본 밝기도 보통 도시보다 어둡다", () => {
    const places = readJson("places.json").features as {
      properties: { p: number; e?: number };
      geometry: { coordinates: number[] };
    }[];
    // 가장 가까운 점. 가자 둘레에는 점이 여럿이라 가까운 순으로 고른다
    const near = (lng: number, lat: number) =>
      places.reduce((best, f) => {
        const d = (f.geometry.coordinates[0] - lng) ** 2 + (f.geometry.coordinates[1] - lat) ** 2;
        return d < best.d ? { d, f } : best;
      }, { d: Infinity, f: places[0] }).f;
    const khartoum = near(32.53, 15.59);
    expect(khartoum).toBeDefined();
    expect(khartoum!.properties.p).toBeLessThan(4_754_000 * 0.4);
    expect(khartoum!.properties.e).toBeLessThan(1);
    expect(near(34.47, 31.5)?.properties.e).toBeLessThan(0.6);
    expect(readJson("meta.json").lightAdjustments.regionOverrides[0].e).toBe(0.15);
  });
});

describe("placeNightLightsAboveBlocs — 진영 면 위로", () => {
  const BLOC = [
    "axis-satellite-countries-fill",
    "axis-satellite-countries-outline",
    "allied-bloc-countries-fill",
    "allied-bloc-countries-outline",
  ];

  function makeMap(order: string[]) {
    const layers = order.map((id) => ({ id }));
    const moved: { id: string; beforeId?: string }[] = [];
    const map: NightLightsOrderMap & { moved: typeof moved } = {
      getStyle: () => ({ layers }),
      getLayer: (id) => (layers.some((l) => l.id === id) ? { id } : null),
      moveLayer: (id, beforeId) => {
        moved.push({ id, beforeId });
      },
      moved,
    };
    return map;
  }

  const mine = NIGHT_LIGHTS_GLOBAL_SPECS.map((s) => s.id);

  it("불빛이 진영 면보다 아래면 마지막 진영 면 바로 다음 레이어 앞으로 옮긴다", () => {
    const map = makeMap(["boundary_state", ...mine, ...BLOC, "map-paths-solid"]);
    expect(placeNightLightsAboveBlocs(map)).toBe(mine.length);
    expect(map.moved.map((m) => m.id)).toEqual(mine);
    for (const m of map.moved) expect(m.beforeId).toBe("map-paths-solid");
  });

  it("이미 위에 있으면 건드리지 않는다", () => {
    const map = makeMap(["boundary_state", ...BLOC, ...mine, "map-paths-solid"]);
    expect(placeNightLightsAboveBlocs(map)).toBe(0);
    expect(map.moved).toEqual([]);
  });

  it("진영 면이 없으면 아무것도 옮기지 않는다", () => {
    const map = makeMap(["boundary_state", ...mine]);
    expect(placeNightLightsAboveBlocs(map)).toBe(0);
  });

  it("지도가 던져도 밖으로 던지지 않는다", () => {
    const map: NightLightsOrderMap = {
      getStyle: () => {
        throw new Error("no style");
      },
      getLayer: () => null,
      moveLayer: () => undefined,
    };
    expect(placeNightLightsAboveBlocs(map)).toBe(0);
    expect(placeCityGlowAboveNightLights(map)).toBe(0);
  });
});

describe("placeCityGlowAboveNightLights — 바탕지도 길 불빛을 전 세계 야경 위로", () => {
  const global = NIGHT_LIGHTS_GLOBAL_SPECS.map((s) => s.id);

  function makeMap(order: string[]) {
    const layers = order.map((id) => ({ id }));
    const moved: { id: string; beforeId?: string }[] = [];
    const map: NightLightsOrderMap & { moved: typeof moved } = {
      getStyle: () => ({ layers }),
      getLayer: (id) => (layers.some((l) => l.id === id) ? { id } : null),
      moveLayer: (id, beforeId) => {
        moved.push({ id, beforeId });
      },
      moved,
    };
    return map;
  }

  it("길 불빛이 전 세계 야경보다 아래면 마지막 야경 레이어 다음 자리로 옮긴다", () => {
    const map = makeMap(["basemap-city-footprint-fill", ...CITY_GLOW_IDS, ...global, "map-points"]);
    expect(placeCityGlowAboveNightLights(map)).toBe(CITY_GLOW_IDS.length);
    expect(map.moved.map((m) => m.id)).toEqual(CITY_GLOW_IDS);
    for (const m of map.moved) expect(m.beforeId).toBe("map-points");
  });

  it("이미 위에 있으면 건드리지 않는다(드래그 중 레이어 이동이 반복되지 않게)", () => {
    const map = makeMap(["basemap-city-footprint-fill", ...global, ...CITY_GLOW_IDS, "map-points"]);
    expect(placeCityGlowAboveNightLights(map)).toBe(0);
    expect(map.moved).toEqual([]);
  });

  it("전 세계 야경 레이어가 없으면 아무것도 옮기지 않는다", () => {
    const map = makeMap(["basemap-city-footprint-fill", ...CITY_GLOW_IDS]);
    expect(placeCityGlowAboveNightLights(map)).toBe(0);
  });
});

describe("히트맵 반경은 지상 거리에서 나온다", () => {
  it("줌이 1 오를 때마다 반경이 2배가 되고 위아래로 잘린다", async () => {
    const { nightHeatRadiusPx } = await import("./nightLightsGlobal");
    expect(nightHeatRadiusPx(0)).toBe(2);
    expect(nightHeatRadiusPx(10)).toBe(100);
    expect(nightHeatRadiusPx(6) / nightHeatRadiusPx(5)).toBeCloseTo(2, 5);
    expect(nightHeatRadiusPx(7) / nightHeatRadiusPx(6)).toBeCloseTo(2, 5);
  });
  it("줌 6(카메라 약 1,650km)에서 7km는 약 7px이다", async () => {
    const { nightHeatRadiusPx } = await import("./nightLightsGlobal");
    expect(nightHeatRadiusPx(6)).toBeGreaterThan(6);
    expect(nightHeatRadiusPx(6)).toBeLessThan(8);
  });
});

