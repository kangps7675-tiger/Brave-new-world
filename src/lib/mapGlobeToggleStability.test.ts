import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gridDisk, latLngToCell } from "h3-js";
import { buildGpsJamAreas } from "./gpsJamAreas";
import type { GpsJamCell } from "./gpsJam";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const mapGlobe = read("components/MapGlobeView.tsx");
const gpsHook = read("hooks/useGpsJamLayer.ts");
const dashboard = read("components/GlobeDashboard.tsx");

/**
 * 2026-12-27 필성 지시 「레이어 킬 때 재랜더링 오류 최소화 무조건」 회귀 방지.
 * 토글마다 <Source>가 언마운트되면 react-map-gl이 removeLayer×N + removeSource를 돌리고,
 * 다시 켤 때 addSource + addLayer를 처음부터 다시 한다 — 깜빡임·소스 타일 캐시 손실·
 * 스타일 교체 중 "Style is not done loading"/"already exists" 예외의 길이다.
 */
describe("레이어 토글 재렌더링 최소화 — 핵심 소스는 항상 마운트, 토글은 setData 한 번", () => {
  const hotSources: Array<{ json: string; sourceId: string; emptyConst: string; dataMemo: string }> = [
    { json: "polygonsGeoJson", sourceId: "map-polygons", emptyConst: "EMPTY_POLYGON_FC", dataMemo: "polygonsData" },
    { json: "pathsGeoJson", sourceId: "map-paths-source", emptyConst: "EMPTY_PATH_FC", dataMemo: "deferredPathsData" },
    { json: "pointsGeoJson", sourceId: "map-points-source", emptyConst: "EMPTY_POINT_FC", dataMemo: "pointsData" },
    { json: "ringsGeoJson", sourceId: "map-rings-source", emptyConst: "EMPTY_RING_FC", dataMemo: "ringsData" },
    { json: "firmsGeoJson", sourceId: "firms-fires-source", emptyConst: "EMPTY_FIRMS_FC", dataMemo: "firmsFiresData" },
  ];

  it("다섯 핵심 소스는 feature 가 0개여도 언마운트되지 않는다(조건부 렌더 제거)", () => {
    for (const s of hotSources) {
      // 예전: {xxxGeoJson.features.length > 0 ? (<Source .../>) : null}
      expect(mapGlobe).not.toContain(`${s.json}.features.length > 0 ?`);
      expect(mapGlobe).toContain(`id="${s.sourceId}"`);
    }
  });

  it("비었을 때는 공유 상수 EMPTY_*_FC로 setData한다 — 매번 새 빈 객체를 만들지 않는다", () => {
    for (const s of hotSources) {
      expect(mapGlobe).toContain(`const ${s.emptyConst}: FeatureCollection = { type: "FeatureCollection", features: [] };`);
      expect(mapGlobe).toContain(`if (${s.dataMemo}.length === 0) return ${s.emptyConst};`);
    }
  });

  it("소스·레이어 추가(addSource/addLayer)는 getSource/getLayer 존재 가드 안에서만 부른다", () => {
    const addSourceAt = [...mapGlobe.matchAll(/map\.addSource\(/g)].map((m) => m.index ?? 0);
    expect(addSourceAt.length).toBeGreaterThan(0);
    for (const idx of addSourceAt) {
      const before = mapGlobe.slice(Math.max(0, idx - 200), idx);
      expect(before).toMatch(/if \(!map\.getSource\(/);
    }
    const addLayerAt = [...mapGlobe.matchAll(/map\.addLayer\(/g)].map((m) => m.index ?? 0);
    expect(addLayerAt.length).toBeGreaterThan(0);
    for (const idx of addLayerAt) {
      const before = mapGlobe.slice(Math.max(0, idx - 240), idx);
      expect(before).toMatch(/if \(!map\.getLayer\(/);
    }
  });

  it("명령형 레이어 블록은 예외를 삼키고 다음 기회에 다시 시도한다(스타일 교체 중 크래시 방지)", () => {
    // addSource를 부르는 효과 블록마다 try { ... } catch 가 근처에 있다
    const addSourceAt = [...mapGlobe.matchAll(/map\.addSource\(/g)].map((m) => m.index ?? 0);
    for (const idx of addSourceAt) {
      const around = mapGlobe.slice(Math.max(0, idx - 1200), idx + 2600);
      expect(around).toContain("try {");
      expect(around).toContain("} catch {");
    }
    // 초기화 스타일 로드 가드 — 로드 전 addSource를 시도하지 않는다
    expect(mapGlobe).toContain("if (map.isStyleLoaded())");
  });
});

describe("GPS 재밍 — 화면(뷰포트)과 무관한 합쳐진 구역 (확대해도 안 쪼개짐 · 이동 때 재계산 없음)", () => {
  it("useGpsJamLayer는 view/radiusDeg를 받지 않는다 — 카메라 이동마다 setData하던 원인 제거", () => {
    expect(gpsHook).not.toContain("isCenterInView");
    expect(gpsHook).not.toMatch(/radiusDeg:/);
    expect(gpsHook).not.toMatch(/view:\s*ViewPoint/);
    expect(gpsHook).not.toContain("CELL_CAP");
    expect(gpsHook).toContain("buildGpsJamAreas(cells)");
    expect(gpsHook).toContain("}, [enabled, cells]);");
    expect(gpsHook).toContain("NO_AREA_FEATURES");
  });

  it("GlobeDashboard는 enabled만 넘기고, 표시 셀 수는 합쳐진 구역의 셀 합계다", () => {
    expect(dashboard).toContain("useGpsJamLayer({ enabled: showGpsInterference })");
    expect(dashboard).not.toContain("gpsJamCellCount: gpsJamPolygons.length");
    expect(dashboard).toContain("cellCount: gpsJamCellCount");
    expect(dashboard).toContain("gpsJamCellCount={gpsJamCellCount}");
  });

  it("토글을 아무리 빨리 껐다 켜도 같은 셀 목록이면 같은 구역(같은 id·같은 좌표)이 나온다", () => {
    const hub = latLngToCell(48, 37, 4);
    const cells: GpsJamCell[] = gridDisk(hub, 1).map((hex, i) => ({
      hex,
      ratio: 0.05 + i * 0.03,
      level: i % 3 === 0 ? "medium" : "high",
      total: 10 + i,
    }));
    const a = buildGpsJamAreas(cells);
    const b = buildGpsJamAreas(cells);
    const c = buildGpsJamAreas([...cells].reverse());
    // id 순서(오버레이 서명)와 좌표가 그대로 — 토글 OFF→ON 사이에 setData가 같은 값으로 반복돼도 깜빡이지 않는다
    expect(a.map((f) => f.id)).toEqual(b.map((f) => f.id));
    expect(a.map((f) => f.id)).toEqual(c.map((f) => f.id));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
});
