import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GDELT_PIN_LAYER_ID,
  GDELT_PIN_SOURCE_ID,
  buildGdeltPinSymbolModel,
  ensureGdeltPinSymbolImages,
  gdeltPinIconFor,
  gdeltPinIconId,
  gdeltPinIconSizeExpression,
} from "@/lib/gdeltPinSymbols";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

function scored(over: Record<string, unknown> = {}) {
  return {
    id: "e1",
    lat: 50.1,
    lng: 36.2,
    eventTier: "war",
    importanceGrade: "B",
    // 방금 들어온 사건 — createdAt이 지금이면 fresh = true
    createdAt: new Date().toISOString(),
    ...over,
  } as never;
}

describe("GDELT 핀 symbol 모델", () => {
  it("빈 목록이면 고정 빈 모델을 돌려준다", () => {
    const m = buildGdeltPinSymbolModel([]);
    expect(m.items).toEqual([]);
    expect(m.geojson.features).toEqual([]);
    expect(buildGdeltPinSymbolModel([])).toBe(buildGdeltPinSymbolModel([]));
  });

  it("핀마다 index·아이콘·좌표 피처를 만든다 — 좌표가 NaN인 핀은 뺀다", () => {
    const a = scored({ id: "a", eventTier: "war" });
    const b = scored({ id: "b", eventTier: "diplomatic", lat: Number.NaN });
    const c = scored({ id: "c", eventTier: "protest", createdAt: "2020-01-01T00:00:00Z" });
    const model = buildGdeltPinSymbolModel([a, b, c]);
    expect(model.items.map((i) => (i as { id: string }).id)).toEqual(["a", "c"]);
    expect(model.geojson.features).toHaveLength(2);

    const f0 = model.geojson.features[0];
    expect(f0.geometry).toEqual({ type: "Point", coordinates: [36.2, 50.1] });
    expect((f0.properties as { index: number }).index).toBe(0);
    expect((f0.properties as { icon: string }).icon).toBe(gdeltPinIconId("war", true, true));

    const f1 = model.geojson.features[1];
    expect((f1.properties as { index: number }).index).toBe(1);
    // 오래된 사건 — fresh 아님, importance B(링 없음)
    expect((f1.properties as { icon: string }).icon).toBe(gdeltPinIconId("protest", false, false));
  });

  it("최신(fresh)이거나 S·A 중요도면 링이 붙은 아이콘 id를 고른다", () => {
    const fresh = gdeltPinIconFor(scored({ importanceGrade: "C" }));
    expect(fresh).toBe(gdeltPinIconId("war", true, true));

    const oldImportant = gdeltPinIconFor(
      scored({ createdAt: "2020-01-01T00:00:00Z", importanceGrade: "S" }),
    );
    expect(oldImportant).toBe(gdeltPinIconId("war", false, true));

    const oldPlain = gdeltPinIconFor(
      scored({ createdAt: "2020-01-01T00:00:00Z", importanceGrade: "C", eventTier: "alliance" }),
    );
    expect(oldPlain).toBe(gdeltPinIconId("alliance", false, false));
  });

  it("줌이 커질수록 핀 크기가 줄어드는 icon-size 식", () => {
    const expr = gdeltPinIconSizeExpression() as unknown[];
    expect(expr[0]).toBe("interpolate");
    expect(expr[1]).toEqual(["linear"]);
    expect(expr[2]).toEqual(["zoom"]);
    const stops = expr.slice(3);
    const zooms = stops.filter((_, i) => i % 2 === 0) as number[];
    const sizes = stops.filter((_, i) => i % 2 === 1) as number[];
    expect(zooms).toEqual([...zooms].sort((a, b) => a - b));
    expect(sizes[0]).toBe(1);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0.45);
  });
});

describe("GDELT 핀 아이콘 등록 — 16종을 한 번만 굽는다", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("스타일에 없던 아이콘 16개를 addImage하고, 이미 있으면 다시 굽지 않는다", async () => {
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public width: number, public height: number) {}
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);

    const images = new Map<string, unknown>();
    const map = {
      hasImage: (id: string) => images.has(id),
      addImage: (id: string, image: unknown) => {
        images.set(id, image);
      },
    };
    await ensureGdeltPinSymbolImages(map);
    expect(images.size).toBe(16);
    for (const tier of ["war", "diplomatic", "alliance", "protest"] as const) {
      for (const fresh of [false, true]) {
        for (const ring of [false, true]) {
          expect(images.has(gdeltPinIconId(tier, fresh, ring)), `${tier}-${fresh}-${ring}`).toBe(true);
        }
      }
    }

    // 두 번째 호출은 아무것도 다시 굽지 않는다
    const calls: string[] = [];
    const map2 = {
      hasImage: (id: string) => images.has(id),
      addImage: (id: string) => {
        calls.push(id);
      },
    };
    await ensureGdeltPinSymbolImages(map2);
    expect(calls).toEqual([]);
  });
});

describe("GDELT 핀 — HTML 마커에서 symbol 레이어로 옮긴 배선", () => {
  it("htmlOverlayMarkers에서 GDELT 핀(globePoints·gdeltTagHtmlMarkers)이 빠졌다", () => {
    const src = read("src/components/globe/hooks/useGlobeOverlayModel.ts");
    expect(src).not.toContain("...globePoints,");
    expect(src).not.toContain("...gdeltTagHtmlMarkers,");
    // 주석에 \"다시 넣지 말 것\"이 남아 있다
    expect(src).toContain("GDELT 위치 핀");
  });

  it("MapGlobeView가 symbol 레이어·픽킹·호버·클릭·아이콘 등록을 갖는다", () => {
    const src = read("src/components/MapGlobeView.tsx");
    expect(src).toContain("id={GDELT_PIN_LAYER_ID}");
    expect(src).toContain("id={GDELT_PIN_SOURCE_ID}");
    expect(src).toContain("ensureGdeltPinSymbolImages(map)");
    expect(src).toContain("if (layerId === GDELT_PIN_LAYER_ID)");
    expect(src).toContain("onGdeltPinClick?.(item)");
    expect(src).toContain("onGdeltPinHover?.(item)");
    expect(src).toContain("onGdeltPinHover?.(null)");
    // symbol 레이어(항공기·AIS·GDELT 핀)는 상위 목록과 상관없이 픽킹 목록에 들어간다
    expect(src).toContain("AIRCRAFT_SYMBOL_LAYER_ID,");
    expect(src).toContain("AIS_HEADING_SYMBOL_LAYER_ID,");
    expect(src).toContain("AIS_ASPECT_SYMBOL_LAYER_ID,");
    expect(src).toContain("GDELT_PIN_LAYER_ID,");
    expect(GDELT_PIN_LAYER_ID).toBe("gdelt-pins");
    expect(GDELT_PIN_SOURCE_ID).toBe("gdelt-pins-source");
  });

  it("GlobeDashboard가 핀 모델을 만들고 지도에 넘긴다", () => {
    const src = read("src/components/GlobeDashboard.tsx");
    expect(src).toContain("buildGdeltPinSymbolModel([...globePoints, ...gdeltTagHtmlMarkers])");
    expect(src).toContain("handleGdeltPinClick,");
    expect(src).toContain("handleGdeltPinHover,");
    const props = read("src/components/globe/hooks/useGlobeMapGlobeProps.ts");
    expect(props).toContain("gdeltPinSymbolsData: gdeltPinSymbols.geojson");
    expect(props).toContain("gdeltPinSymbolsItems: gdeltPinSymbols.items");
    expect(props).toContain("onGdeltPinClick: handleGdeltPinClick");
    expect(props).toContain("onGdeltPinHover: handleGdeltPinHover");
  });
});
