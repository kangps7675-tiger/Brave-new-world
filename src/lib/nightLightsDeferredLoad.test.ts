import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  NIGHT_LIGHTS_DEFERRED_FIRST_TIMEOUT_MS,
  NIGHT_LIGHTS_DEFERRED_STEP_TIMEOUT_MS,
  orderNightLightsForDeferredLoad,
  scheduleNightLightsStages,
  type NightLightsIdleScheduler,
} from "@/lib/nightLightsDeferredLoad";
import {
  NIGHT_LIGHTS_DEFERRED_ORDER,
  nightLightsSourceKeysFor,
  type NightLightsSourceKey,
} from "@/lib/nightLightsGlobal";
import {
  GROUND_FACILITY_EXTRUSION_MIN_ZOOM,
  GROUND_FACILITY_MAX_ZOOM,
  GROUND_FACILITY_MIN_ZOOM,
  GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM,
} from "@/lib/groundFacilities3d";

const ROOT = process.cwd();

/** 예약된 작업을 손으로 하나씩 실행하는 가짜 유휴 스케줄러 */
function makeManualScheduler() {
  const queue: { task: () => void; timeoutMs: number; cancelled: boolean }[] = [];
  const schedule: NightLightsIdleScheduler = (task, timeoutMs) => {
    const entry = { task, timeoutMs, cancelled: false };
    queue.push(entry);
    return () => {
      entry.cancelled = true;
    };
  };
  const runNext = () => {
    const entry = queue.shift();
    if (!entry || entry.cancelled) return false;
    entry.task();
    return true;
  };
  return { schedule, queue, runNext };
}

describe("야경 GeoJSON 유휴 분산 로드 스케줄러", () => {
  it("처음 보이는 줌이 낮은 파일부터 붙인다 — glow, heat, places, roads, roadsMinor", () => {
    const all = nightLightsSourceKeysFor(false);
    expect(NIGHT_LIGHTS_DEFERRED_ORDER).toEqual(["glow", "heat", "places", "roads", "roadsMinor"]);
    expect(orderNightLightsForDeferredLoad(all)).toEqual([
      "glow",
      "places",
      "roads",
      "roadsMinor",
    ]);
    // 약한 기기 목록(roadsMinor 없음)도 같은 규칙으로 정렬된다
    expect(orderNightLightsForDeferredLoad(nightLightsSourceKeysFor(true))).toEqual([
      "heat",
      "places",
      "roads",
    ]);
    // 모르는 키는 뒤에 원래 순서대로 남는다
    expect(
      orderNightLightsForDeferredLoad(["z", "places", "heat"] as unknown as NightLightsSourceKey[]),
    ).toEqual(["heat", "places", "z"]);
  });

  it("한 키를 붙일 때마다 유휴 시간을 기다려 다음 키로 넘어간다", () => {
    const { schedule, queue, runNext } = makeManualScheduler();
    const mounted: NightLightsSourceKey[] = [];
    scheduleNightLightsStages(["heat", "urban", "places"], (key) => mounted.push(key), {
      schedule,
    });

    expect(queue).toHaveLength(1);
    expect(queue[0].timeoutMs).toBe(NIGHT_LIGHTS_DEFERRED_FIRST_TIMEOUT_MS);
    expect(mounted).toEqual([]);

    runNext();
    expect(mounted).toEqual(["heat"]);
    expect(queue).toHaveLength(1);
    expect(queue[0].timeoutMs).toBe(NIGHT_LIGHTS_DEFERRED_STEP_TIMEOUT_MS);

    runNext();
    expect(mounted).toEqual(["heat", "urban"]);
    runNext();
    expect(mounted).toEqual(["heat", "urban", "places"]);
    // 마지막 키 뒤에는 예약을 남기지 않는다
    expect(queue).toHaveLength(0);
  });

  it("취소하면 아직 붙이지 않은 키의 예약을 지운다", () => {
    const { schedule, queue, runNext } = makeManualScheduler();
    const mounted: NightLightsSourceKey[] = [];
    const cancel = scheduleNightLightsStages(["heat", "urban", "places"], (key) => mounted.push(key), {
      schedule,
    });
    runNext();
    expect(mounted).toEqual(["heat"]);

    cancel();
    expect(queue[0]?.cancelled).toBe(true);
    runNext();
    expect(mounted).toEqual(["heat"]);
  });

  it("시작 전에 취소하면 아무 키도 붙이지 않는다", () => {
    const { schedule, runNext } = makeManualScheduler();
    const mounted: NightLightsSourceKey[] = [];
    const cancel = scheduleNightLightsStages(["heat"], (key) => mounted.push(key), { schedule });
    cancel();
    runNext();
    expect(mounted).toEqual([]);
  });
});

describe("렌더링 3차 최적화 배선", () => {
  it("GroundInfraLayers 배선 glow 레이어에는 line-blur가 없다", () => {
    const src = readFileSync(join(ROOT, "src/components/globe/GroundInfraLayers.tsx"), "utf-8");
    expect(src).not.toContain('"line-blur"');
    expect(src).toContain("ground-wiring-glow");
    expect(src).toContain("ground-wiring-highlight-glow");
    expect(src).toContain("ground-osm-line-glow");
  });

  it("전략·군사시설 3D는 중줌(6+)부터 올리고, 선택·전략 핵시설 레이어는 5.5부터 유지 — 저줌(2~4)은 안 켜진다", () => {
    expect(GROUND_FACILITY_MIN_ZOOM).toBe(5.5);
    expect(GROUND_FACILITY_EXTRUSION_MIN_ZOOM).toBe(6);
    expect(GROUND_FACILITY_EXTRUSION_MIN_ZOOM).toBeGreaterThan(GROUND_FACILITY_MIN_ZOOM);
    expect(GROUND_FACILITY_EXTRUSION_MIN_ZOOM).toBeLessThanOrEqual(GROUND_FACILITY_MAX_ZOOM);
    expect(GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM).toBe(GROUND_FACILITY_MIN_ZOOM);
    // 전 세계 저줌(2~4)에서 GPU를 쓰지 않는다 — 무장 하한은 5.5 그대로
    expect(GROUND_FACILITY_MIN_ZOOM).toBeGreaterThan(4);

    const src = readFileSync(join(ROOT, "src/components/globe/GroundInfraLayers.tsx"), "utf-8");
    const extrusion = src.slice(
      src.indexOf(`id={GROUND_FACILITY_LAYER_ID}`),
      src.indexOf(`id={GROUND_STRATEGIC_NUCLEAR_LAYER_ID}`),
    );
    expect(extrusion).toContain("minzoom={GROUND_FACILITY_EXTRUSION_MIN_ZOOM}");
    const strategic = src.slice(
      src.indexOf(`id={GROUND_STRATEGIC_NUCLEAR_LAYER_ID}`),
      src.indexOf(`id={GROUND_FACILITY_SELECTED_LAYER_ID}`),
    );
    expect(strategic).toContain("minzoom={GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM}");
    const selected = src.slice(
      src.indexOf(`id={GROUND_FACILITY_SELECTED_LAYER_ID}`),
      src.indexOf(`id="ground-facility-strategic-outline"`),
    );
    expect(selected).toContain("minzoom={GROUND_FACILITY_MIN_ZOOM}");
    const outline = src.slice(
      src.indexOf(`id="ground-facility-strategic-outline"`),
      src.indexOf(`id={GROUND_WIRING_SOURCE_ID}`),
    );
    expect(outline).toContain("minzoom={GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM}");
  });

  it("MapGlobeView는 야경 소스를 유휴 분산 훅으로 붙이고, 밤 세기 effect가 붙을 때마다 다시 맞춘다", () => {
    const src = readFileSync(join(ROOT, "src/components/MapGlobeView.tsx"), "utf-8");
    expect(src).toContain(
      'import { useDeferredNightLights } from "@/components/globe/hooks/useDeferredNightLights";',
    );
    expect(src).toContain("const mountedNightLights = useDeferredNightLights(");
    expect(src).toContain("mapLoaded && showNightSide,");
    expect(src).toContain("ALL_NIGHT_LIGHTS_SOURCE_KEYS.map((key)");
    expect(src).toContain("!mountedNightLights.includes(key) ? null : (");
    expect(src).toContain(
      "}, [mapLoaded, showNightSide, liteMode, ultraLite, basemapMode, mountedNightLights]);",
    );
  });

  it("랜딩 전체화면 영상 레이어에 will-change를 상시 걸지 않는다", () => {
    const css = readFileSync(join(ROOT, "src/app/globals.css"), "utf-8");
    expect(css).not.toMatch(/\.landing-terminal-hero-media\s*\{[^}]*will-change\s*:/);
    expect(css).toMatch(/\.landing-terminal-hero-media\s*\{[^}]*opacity:\s*calc\(1 - var\(--landing-curtain/);
    expect(css).toMatch(/\.landing-terminal-hero-media\s*\{[^}]*transform:\s*scale\(calc\(1 - 0\.05 \* var\(--landing-curtain/);
  });
});
