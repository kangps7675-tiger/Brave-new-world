import { beforeEach, describe, expect, it } from "vitest";
import {
  FX_WAVE_FIRE_MIN_FRP,
  FX_WAVE_MS,
  buildFxWaveFeatures,
  createWaveTracker,
  fireWaveSeverity,
  getFxWaves,
  hasActiveFxWaves,
  observeSourceWaves,
  pushFxWaves,
  quakeWaveSeverity,
  resetFxWavesForTest,
  subscribeFxWaves,
  waveRing,
} from "./sourceWaves";

const NOW = 1_800_000_000_000;
beforeEach(() => resetFxWavesForTest());

describe("지진·열점 새 건 기준선", () => {
  it("소스가 아직 안 왔으면(available=false) 기준선을 세우지 않는다", () => {
    const t = createWaveTracker();
    const r = observeSourceWaves(
      t,
      { quakes: { available: false, items: [] }, fires: { available: false, items: [] } },
      NOW,
    );
    expect(r.state.quakePrimed).toBe(false);
    expect(r.state.firePrimed).toBe(false);
    expect(r.waves).toHaveLength(0);
  });

  it("첫 가용 스냅숏은 기준선만 세우고 아무 물결도 띄우지 않는다", () => {
    const t = createWaveTracker();
    const r = observeSourceWaves(
      t,
      {
        quakes: { available: true, items: [{ id: "q1", lat: 37, lng: 127, magnitude: 6.1 }] },
        fires: { available: true, items: [{ id: "f1", lat: 10, lng: 20, frp: 55 }] },
      },
      NOW,
    );
    expect(r.waves).toHaveLength(0);
    expect(r.state.quakePrimed).toBe(true);
    expect(r.state.firePrimed).toBe(true);
  });

  it("기준선 뒤 새 지진·열점만 실제 좌표에 물결을 만든다(한 번에 상한)", () => {
    let s = createWaveTracker();
    s = observeSourceWaves(
      s,
      {
        quakes: { available: true, items: [{ id: "q1", lat: 37, lng: 127, magnitude: 6.1 }] },
        fires: { available: true, items: [{ id: "f1", lat: 10, lng: 20, frp: 55 }] },
      },
      NOW,
    ).state;
    const r = observeSourceWaves(
      s,
      {
        quakes: {
          available: true,
          items: [
            { id: "q1", lat: 37, lng: 127, magnitude: 6.1 },
            { id: "q2", lat: 38, lng: 128, magnitude: 6.8 },
            { id: "q3", lat: 0, lng: 0, magnitude: 5.9 },
          ],
        },
        fires: {
          available: true,
          items: [
            { id: "f1", lat: 10, lng: 20, frp: 55 },
            { id: "f2", lat: 11, lng: 21, frp: 120 },
            { id: "f3", lat: 12, lng: 22, frp: 5 },
          ],
        },
      },
      NOW + 60_000,
    );
    expect(r.waves.map((w) => w.id)).toEqual(["quake:q2", "fire:f2"]);
    expect(r.waves[0]!.sev).toBe(3);
    expect(r.waves[1]!.sev).toBe(3);
    expect(r.waves.every((w) => w.at === NOW + 60_000)).toBe(true);
    // 같은 스냅숏을 다시 봐도 또 터지지 않는다
    const again = observeSourceWaves(r.state, {
      quakes: { available: true, items: [{ id: "q2", lat: 38, lng: 128, magnitude: 6.8 }] },
      fires: { available: true, items: [{ id: "f2", lat: 11, lng: 21, frp: 120 }] },
    }, NOW + 120_000);
    expect(again.waves).toHaveLength(0);
  });

  it("FRP 문턱 미만 열점은 기준선에만 남기고 물결을 띄우지 않는다", () => {
    let s = createWaveTracker();
    s = observeSourceWaves(
      s,
      { quakes: { available: true, items: [] }, fires: { available: true, items: [] } },
      NOW,
    ).state;
    const r = observeSourceWaves(
      s,
      {
        quakes: { available: true, items: [] },
        fires: { available: true, items: [{ id: "tiny", lat: 10, lng: 20, frp: FX_WAVE_FIRE_MIN_FRP - 1 }] },
      },
      NOW + 1_000,
    );
    expect(r.waves).toHaveLength(0);
  });

  it("세기 매핑은 규모·FRP에서만 나온다", () => {
    expect([quakeWaveSeverity(5.6), quakeWaveSeverity(5.9), quakeWaveSeverity(6.6)]).toEqual([1, 2, 3]);
    expect([fireWaveSeverity(25), fireWaveSeverity(50), fireWaveSeverity(100)]).toEqual([1, 2, 3]);
    expect(quakeWaveSeverity(null)).toBe(1);
  });
});

describe("물결 그리기", () => {
  it("물결은 시간이 지나며 커지고 옅어진다", () => {
    const a = waveRing(200, 0, "quake")!;
    const b = waveRing(1_000, 0, "quake")!;
    expect(b.r).toBeGreaterThan(a.r);
    expect(b.a).toBeLessThan(a.a);
    expect(waveRing(FX_WAVE_MS + 1, 0, "quake")).toBeNull();
  });

  it("약한 기기는 안 그리고, 모션 줄이기는 정지 고리 한 겹만 남긴다", () => {
    const waves = [{ id: "quake:q", kind: "quake" as const, lat: 37, lng: 127, at: NOW, sev: 2 as const }];
    expect(buildFxWaveFeatures(waves, NOW + 100, { lite: true })).toHaveLength(0);
    const reduced = buildFxWaveFeatures(waves, NOW + 100, { reduced: true });
    expect(reduced).toHaveLength(1);
    // 첫 고리 + 가운데 점, 조금 뒤에는 고리 세 겹 + 가운데 점
    expect(buildFxWaveFeatures(waves, NOW + 100)).toHaveLength(2);
    expect(buildFxWaveFeatures(waves, NOW + 700)).toHaveLength(4);
  });

  it("저장소는 중복 id를 한 번만 받고 구독자에게 알린다", () => {
    resetFxWavesForTest();
    let calls = 0;
    subscribeFxWaves(() => {
      calls += 1;
    });
    const w = { id: "quake:q", kind: "quake" as const, lat: 37, lng: 127, at: NOW, sev: 2 as const };
    expect(pushFxWaves([w], NOW)).toBe(1);
    expect(pushFxWaves([w], NOW)).toBe(0);
    expect(calls).toBe(1);
    expect(getFxWaves(NOW + 100)).toHaveLength(1);
    expect(hasActiveFxWaves(NOW + 100)).toBe(true);
    expect(hasActiveFxWaves(NOW + FX_WAVE_MS + 1)).toBe(false);
  });
});

