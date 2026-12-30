import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildStaticLineFc,
  createStaticLineController,
  loadStaticLines,
  resetStaticLineCache,
  splitAtAntimeridian,
  staticLineIds,
  staticLineLayerSpecs,
  type StaticLineMap,
  type StaticLineRecord,
} from "./staticLineLayer";

type FakeMap = StaticLineMap & {
  sources: Set<string>;
  layers: Map<string, { visibility: string }>;
  calls: string[];
  fireStyleData(): void;
  wipeStyle(): void;
};

function fakeMap(): FakeMap {
  const sources = new Set<string>();
  const layers = new Map<string, { visibility: string }>();
  const listeners = new Set<() => void>();
  const calls: string[] = [];
  return {
    sources,
    layers,
    calls,
    getSource: (id) => (sources.has(id) ? {} : undefined),
    addSource: (id) => {
      calls.push(`addSource:${id}`);
      sources.add(id);
    },
    removeSource: (id) => {
      calls.push(`removeSource:${id}`);
      sources.delete(id);
    },
    getLayer: (id) => (layers.has(id) ? {} : undefined),
    addLayer: (spec) => {
      calls.push(`addLayer:${spec.id}`);
      layers.set(spec.id, { visibility: String(spec.layout.visibility) });
    },
    removeLayer: (id) => {
      calls.push(`removeLayer:${id}`);
      layers.delete(id);
    },
    getLayoutProperty: (id) => layers.get(id)?.visibility,
    setLayoutProperty: (id, _name, value) => {
      calls.push(`setLayout:${id}:${String(value)}`);
      const l = layers.get(id);
      if (l) l.visibility = String(value);
    },
    on: (_t, fn) => void listeners.add(fn),
    off: (_t, fn) => void listeners.delete(fn),
    fireStyleData: () => listeners.forEach((fn) => fn()),
    wipeStyle: () => {
      sources.clear();
      layers.clear();
    },
  };
}

const FC = buildStaticLineFc([
  { i: "a", n: "A", k: "submarine-cable", p: [[56, 26], [57, 26.5]] },
]);
const STYLE = { color: "#36bcac" };

describe("선을 GeoJSON으로 바꾼다", () => {
  it("날짜변경선을 넘는 선은 그 자리에서 끊는다", () => {
    const parts = splitAtAntimeridian([
      [170, 10],
      [179, 11],
      [-179, 12],
      [-170, 13],
    ]);
    expect(parts).toHaveLength(2);
    expect(parts[0]).toEqual([[170, 10], [179, 11]]);
    expect(parts[1]).toEqual([[-179, 12], [-170, 13]]);
  });

  it("점이 하나뿐이거나 좌표가 깨진 줄은 선으로 만들지 않는다", () => {
    const records = [
      { i: "one", p: [[1, 1]] },
      { i: "bad", p: [[Number.NaN, 1], [2, 2]] },
      { i: "ok", n: "OK", k: "gas-pipeline", p: [[1, 1], [2, 2]] },
    ] as StaticLineRecord[];
    const fc = buildStaticLineFc(records);
    expect(fc.features.map((f) => f.properties.id)).toEqual(["ok"]);
    expect(fc.features[0].geometry.type).toBe("MultiLineString");
  });

  it("저장소의 라이트 케이블 자료도 같은 모양으로 읽힌다", () => {
    const gz = readFileSync("public/data/lite/submarine-cables.json.gz");
    const json = JSON.parse(
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("node:zlib").gunzipSync(gz).toString("utf8"),
    ) as StaticLineRecord[];
    const fc = buildStaticLineFc(json);
    expect(fc.features.length).toBeGreaterThan(50);
    for (const f of fc.features) {
      for (const line of f.geometry.coordinates) {
        for (const [lng, lat] of line) {
          expect(Math.abs(lng)).toBeLessThanOrEqual(180);
          expect(Math.abs(lat)).toBeLessThanOrEqual(90);
        }
      }
    }
  });
});

describe("컨트롤러는 소스를 한 번만 붙이고 켜고 끄기는 visibility만 바꾼다", () => {
  it("처음에 소스 하나와 레이어 둘을 붙인다", () => {
    const map = fakeMap();
    createStaticLineController(map, "hormuz", FC, STYLE, false);
    const ids = staticLineIds("hormuz");
    expect(map.sources.has(ids.source)).toBe(true);
    expect([...map.layers.keys()].sort()).toEqual([ids.core, ids.glow].sort());
    expect(map.layers.get(ids.core)?.visibility).toBe("none");
    expect(map.calls.filter((c) => c.startsWith("addSource"))).toHaveLength(1);
  });

  it("100번 켜고 꺼도 소스·레이어는 다시 만들지 않는다", () => {
    const map = fakeMap();
    const ctl = createStaticLineController(map, "hormuz", FC, STYLE, false);
    for (let i = 0; i < 100; i++) ctl.setVisible(i % 2 === 0);
    expect(map.calls.filter((c) => c.startsWith("addSource"))).toHaveLength(1);
    expect(map.calls.filter((c) => c.startsWith("addLayer"))).toHaveLength(2);
    expect(map.calls.filter((c) => c.startsWith("removeLayer"))).toHaveLength(0);
  });

  it("같은 값으로 다시 부르면 지도에 아무것도 하지 않는다", () => {
    const map = fakeMap();
    const ctl = createStaticLineController(map, "hormuz", FC, STYLE, true);
    const before = map.calls.length;
    ctl.setVisible(true);
    ctl.setVisible(true);
    expect(map.calls.length).toBe(before);
  });

  it("스타일을 다시 읽어 사라졌을 때만 같은 값으로 다시 붙인다", () => {
    const map = fakeMap();
    createStaticLineController(map, "hormuz", FC, STYLE, true);
    map.fireStyleData();
    expect(map.calls.filter((c) => c.startsWith("addSource"))).toHaveLength(1);
    map.wipeStyle();
    map.fireStyleData();
    expect(map.calls.filter((c) => c.startsWith("addSource"))).toHaveLength(2);
    const ids = staticLineIds("hormuz");
    expect(map.layers.get(ids.core)?.visibility).toBe("visible");
  });

  it("dispose 뒤에는 정리하고 styledata에도 반응하지 않는다", () => {
    const map = fakeMap();
    const ctl = createStaticLineController(map, "hormuz", FC, STYLE, true);
    ctl.dispose();
    expect(map.sources.size).toBe(0);
    expect(map.layers.size).toBe(0);
    map.fireStyleData();
    expect(map.sources.size).toBe(0);
    ctl.setVisible(false);
    expect(map.calls.at(-1)).not.toMatch(/setLayout/);
  });

  it("스타일이 아직 안 읽혔으면 붙이지 않고 기다린다", () => {
    const map = fakeMap();
    let loaded = false;
    map.isStyleLoaded = () => loaded;
    createStaticLineController(map, "hormuz", FC, STYLE, true);
    expect(map.sources.size).toBe(0);
    loaded = true;
    map.fireStyleData();
    expect(map.sources.size).toBe(1);
  });
});

describe("레이어 명세", () => {
  it("번짐 층 아래가 아니라 위에 중심선이 온다(배열 순서)", () => {
    const specs = staticLineLayerSpecs("x", STYLE, true);
    expect(specs.map((s) => s.id)).toEqual(["x-glow", "x-core"]);
    expect(specs.every((s) => s.layout.visibility === "visible")).toBe(true);
  });
});

describe("loadStaticLines", () => {
  beforeEach(() => resetStaticLineCache());

  it("같은 주소는 한 번만 받고 진행 중 요청은 합친다", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify([{ i: "a", p: [[1, 1], [2, 2]] }])));
    const [a, b] = await Promise.all([
      loadStaticLines("/x.json", fetcher as unknown as typeof fetch),
      loadStaticLines("/x.json", fetcher as unknown as typeof fetch),
    ]);
    await loadStaticLines("/x.json", fetcher as unknown as typeof fetch);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(a.features).toHaveLength(1);
  });

  it("실패는 기억하지 않아 다음에 다시 받는다", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response("no", { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([])));
    await expect(loadStaticLines("/y.json", fetcher as unknown as typeof fetch)).rejects.toThrow();
    await expect(loadStaticLines("/y.json", fetcher as unknown as typeof fetch)).resolves.toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe("StaticLineLayer 컴포넌트는 다시 그려지지 않게 짜여 있다", () => {
  const src = readFileSync("src/components/globe/StaticLineLayer.tsx", "utf8");

  it("react-map-gl의 Source·Layer를 쓰지 않는다", () => {
    expect(src).not.toMatch(/import[^;]*\b(Source|Layer)\b[^;]*from "react-map-gl/);
  });

  it("상태(useState)를 두지 않고, props는 원시값뿐이다", () => {
    expect(src).not.toContain("useState");
    const start = src.indexOf("export type StaticLineLayerProps");
    const block = src.slice(start, src.indexOf("};", start)).replace(/\/\*\*[\s\S]*?\*\//g, "");
    const types = [...block.matchAll(/^\s*\w+\??:\s*([^;]+);/gm)].map((m) => m[1].trim());
    expect(types.length).toBe(5);
    expect(types.every((t) => t === "string" || t === "boolean")).toBe(true);
  });

  it("memo로 감싸고 화면에는 아무것도 그리지 않는다", () => {
    expect(src).toMatch(/export const StaticLineLayer = memo\(/);
    expect(src).toMatch(/return null;/);
  });

  it("꺼져 있는 동안에는 받지 않는다", () => {
    expect(src).toContain("everVisible");
  });
});
