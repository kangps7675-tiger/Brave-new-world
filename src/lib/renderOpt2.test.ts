import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NIGHT_HEAT_MAX_ZOOM } from "./nightLightsGlobal";

const root = join(__dirname, "..");
const mapGlobe = readFileSync(join(root, "components/MapGlobeView.tsx"), "utf8");
const starField = readFileSync(join(root, "components/globe/StarField.tsx"), "utf8");
const atmosphere = readFileSync(join(root, "components/globe/AtmosphereGlow.tsx"), "utf8");

describe("렌더링 최적화 2 — 지구본 펄스·전체화면 캔버스·야경 히트맵", () => {
  it("다섯 펄스는 하나의 온디맨드 스케줄러(100ms)로 묶고 유휴 66/60ms 인터벌은 남기지 않는다", () => {
    expect(mapGlobe).toContain("createGlobePulseScheduler()");
    expect(mapGlobe).toContain("pulseSchedulerRef");
    // 다섯 개의 상시 인터벌(66ms·60ms)이 모두 사라졌다
    expect(mapGlobe).not.toContain("}, 66);");
    expect(mapGlobe).not.toContain("}, 60);");
    // 펄스마다 빈 FeatureCollection을 이미 보냈다면 중복 setData를 건너뛴다
    const skipGuards = mapGlobe.match(/if \(features\.length > 0 \|\| drawn\)/g) ?? [];
    expect(skipGuards.length).toBeGreaterThanOrEqual(4);
  });

  it("야경 히트맵은 저배율(줌 5.5 이하)에서만 표시한다", () => {
    expect(NIGHT_HEAT_MAX_ZOOM).toBeLessThanOrEqual(5.5);
    expect(NIGHT_HEAT_MAX_ZOOM).toBeGreaterThan(0);
    expect(mapGlobe).toContain("spec.kind === \"heatmap\" ? { maxzoom: NIGHT_HEAT_MAX_ZOOM } : {}");
  });

  it("StarField는 이동을 트레일링 스로틀하고 moveend에서 한 번 정밀 렌더하며 dpr을 1.5로 묶는다", () => {
    expect(starField).toContain("MOVE_THROTTLE_MS");
    const throttle = Number(starField.match(/const MOVE_THROTTLE_MS = (\d+);/)![1]);
    expect(throttle).toBeGreaterThanOrEqual(100);
    expect(throttle).toBeLessThanOrEqual(150);
    expect(starField).toContain("map.on(\"move\", onMove)");
    expect(starField).toContain("map.on(\"moveend\", onMoveEnd)");
    expect(starField).toContain("const MAX_DPR = 1.5;");
    expect(starField).toContain("data-landing-covered");
    expect(starField).toContain("document.hidden");
  });

  it("AtmosphereGlow도 일반 모드에서 이동을 트레일링 스로틀하고 moveend·랜딩 덮임·숨은 탭을 건너뛴다", () => {
    expect(atmosphere).toContain("MOVE_THROTTLE_MS");
    const throttle = Number(atmosphere.match(/const MOVE_THROTTLE_MS = (\d+);/)![1]);
    expect(throttle).toBeGreaterThanOrEqual(100);
    expect(throttle).toBeLessThanOrEqual(150);
    expect(atmosphere).toContain("map.on(\"move\", onMove)");
    expect(atmosphere).toContain("map.on(\"moveend\", onMoveEnd)");
    expect(atmosphere).toContain("data-landing-covered");
    expect(atmosphere).toContain("document.hidden");
  });
});
