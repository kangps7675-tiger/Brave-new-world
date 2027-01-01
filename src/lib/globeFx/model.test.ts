import { describe, expect, it } from "vitest";
import {
  FX_CALM_GAP_MS,
  FX_CLUSTER_MIN,
  FX_FAST_GAP_MS,
  FX_FRESH_MS,
  FX_HOUR_MS,
  FX_KEEP_MS,
  FX_MAX_EVENTS,
  FX_NEW_MS,
  FX_PULSE_GAP_MS,
  FX_SLOW_GAP_MS,
  FX_WINDOW_MS,
  IDLE_REPLAY_AFTER_MS,
  IDLE_SPIN_AFTER_MS,
  SPARK_COUNT,
  buildFxFeatures,
  canIdleReplay,
  canIdleSpin,
  clusterEvents,
  coreFlash,
  freshnessPulses,
  freshnessRing,
  freshnessTier,
  fxNextGapMs,
  fxSeed,
  fxPanForLng,
  nearestFxEvent,
  heatTier,
  idleSpinLng,
  orbitCount,
  pruneFxEvents,
  pxToDeg,
  recentCount,
  ringCount,
  shockRing,
  sparkPoint,
  type FxEvent,
  type IdleSpinInput,
} from "./model";

const NOW = 1_800_000_000_000;
const ev = (id: string, lat: number, lng: number, ageMs: number, extra: Partial<FxEvent> = {}): FxEvent => ({
  id,
  lat,
  lng,
  at: NOW - ageMs,
  sev: 2,
  verdict: null,
  ...extra,
});

describe("충격파 링", () => {
  it("경보급은 3겹, 중간 2겹, 낮음 1겹", () => {
    expect([ringCount(3), ringCount(2), ringCount(1)]).toEqual([3, 2, 1]);
  });
  it("시작 전과 끝난 뒤에는 없고, 진행 중에는 커지며 옅어진다", () => {
    expect(shockRing(-1, 0, 2)).toBeNull();
    expect(shockRing(1_200, 0, 2)).toBeNull();
    const a = shockRing(200, 0, 3)!;
    const b = shockRing(800, 0, 3)!;
    expect(b.r).toBeGreaterThan(a.r);
    expect(b.a).toBeLessThan(a.a);
  });
  it("뒤 겹은 간격을 두고 늦게 시작한다", () => {
    expect(shockRing(100, 1, 3)).toBeNull();
    expect(shockRing(400, 1, 3)).not.toBeNull();
  });
  it("도착 순간 흰 점이 튀었다 420ms 안에 사라진다", () => {
    expect(coreFlash(0)!.f).toBeGreaterThan(0.8);
    expect(coreFlash(500)).toBeNull();
  });
});

describe("불꽃 입자", () => {
  it("같은 id는 같은 자리로 튀고 700ms 뒤에는 없다", () => {
    expect(sparkPoint(300, "a", 2)).toEqual(sparkPoint(300, "a", 2));
    expect(sparkPoint(800, "a", 2)).toBeNull();
  });
  it("고정 난수는 0~1 사이다", () => {
    for (const id of ["a", "b", "liveua:123", "한글"]) {
      const s = fxSeed(id);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThan(1);
    }
  });
  it("같은 px도 줌이 클수록 작은 각도다", () => {
    expect(pxToDeg(10, 6)).toBeLessThan(pxToDeg(10, 3));
  });
});

describe("신선도 고리", () => {
  it("붉음에서 주황, 앰버로 식고 30분 뒤에는 없다", () => {
    expect(freshnessRing(60_000)!.c).toBe("#ff3b30");
    expect(freshnessRing(10 * 60_000)!.c).toBe("#ff8a3d");
    expect(freshnessRing(20 * 60_000)!.c).toBe("#f5b84b");
    expect(freshnessRing(FX_FRESH_MS + 1)).toBeNull();
  });
  it("오래될수록 옅어진다", () => {
    expect(freshnessRing(25 * 60_000)!.a).toBeLessThan(freshnessRing(60_000)!.a);
  });
});

describe("몰림 맥동", () => {
  it("400km 안에 3건 이상이면 한 덩어리", () => {
    const events = [ev("1", 50, 30, 1_000), ev("2", 50.5, 30.4, 2_000), ev("3", 49.8, 30.1, 3_000)];
    const clusters = clusterEvents(events, NOW);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.size).toBe(FX_CLUSTER_MIN);
  });
  it("멀리 흩어진 건은 묶지 않는다", () => {
    const events = [ev("1", 50, 30, 1_000), ev("2", -30, 150, 2_000), ev("3", 10, -70, 3_000)];
    expect(clusterEvents(events, NOW)).toHaveLength(0);
  });
  it("10분이 지난 건은 세지 않는다", () => {
    const events = [ev("1", 50, 30, FX_WINDOW_MS + 1), ev("2", 50, 30.1, 2_000), ev("3", 50, 30.2, 3_000)];
    expect(clusterEvents(events, NOW)).toHaveLength(0);
  });
});

describe("공전점과 카운터", () => {
  it("확인 3개 유력 2개 그 밖 0개", () => {
    expect([orbitCount("confirmed"), orbitCount("likely"), orbitCount("solo"), orbitCount(null)]).toEqual([3, 2, 0, 0]);
  });
  it("최근 건수와 단계", () => {
    const events = [ev("1", 1, 1, 1_000), ev("2", 2, 2, 20 * 60_000)];
    expect(recentCount(events, NOW)).toBe(1);
    expect([heatTier(0), heatTier(3), heatTier(6)]).toEqual(["calm", "warm", "hot"]);
  });
});

describe("프레임 조립", () => {
  it("도착 직후에는 링·흰 점·입자가 모두 나온다", () => {
    const f = buildFxFeatures([ev("a", 37, 127, 200, { sev: 3 })], NOW, { zoom: 3 });
    expect(f.length).toBeGreaterThan(1 + SPARK_COUNT);
    expect(f.every((x) => Number.isFinite(x.geometry.coordinates[0]) && Number.isFinite(x.geometry.coordinates[1]))).toBe(true);
  });
  it("약한 기기는 입자·공전·맥동을 뺀다", () => {
    const events = [ev("a", 37, 127, 200, { sev: 3, verdict: "confirmed" }), ev("b", 37.1, 127.1, 300), ev("c", 37.2, 127.2, 400)];
    const lite = buildFxFeatures(events, NOW, { zoom: 3, lite: true });
    const full = buildFxFeatures(events, NOW, { zoom: 3 });
    expect(lite.length).toBeLessThan(full.length);
  });
  it("모션 줄이기는 링 한 겹만 둔다", () => {
    const f = buildFxFeatures([ev("a", 37, 127, 200, { sev: 3 })], NOW, { zoom: 3, reduced: true });
    expect(f).toHaveLength(1);
  });
  it("아직 도착하지 않은(미래) 사건은 그리지 않는다", () => {
    expect(buildFxFeatures([ev("a", 1, 1, -5_000)], NOW, { zoom: 3 })).toHaveLength(0);
  });
  it("한 번에 들고 있는 사건은 상한까지만 그린다", () => {
    const many = Array.from({ length: FX_MAX_EVENTS + 10 }, (_, i) => ev(`e${i}`, 10 + i * 0.01, 20, 100));
    const ids = new Set(buildFxFeatures(many, NOW, { zoom: 3, lite: true }).map((f) => f.geometry.coordinates.join()));
    expect(ids.size).toBeLessThanOrEqual(FX_MAX_EVENTS * 3);
  });
});

describe("갱신 간격", () => {
  it("한 번짜리 동안 빠르게, 맥동 동안 보통, 고리만 남으면 느리게, 없으면 멈춘다", () => {
    expect(fxNextGapMs([ev("a", 1, 1, 300)], NOW)).toBe(FX_FAST_GAP_MS);
    expect(fxNextGapMs([ev("a", 1, 1, 60_000)], NOW)).toBe(FX_CALM_GAP_MS);
    // 6시간까지는 엇박자 맥박이 돈다 — 모션 줄이기에서는 느린 정지 고리 갱신으로 돌아간다
    expect(fxNextGapMs([ev("a", 1, 1, 20 * 60_000)], NOW)).toBe(FX_PULSE_GAP_MS);
    expect(fxNextGapMs([ev("a", 1, 1, 20 * 60_000)], NOW, { reduced: true })).toBe(FX_SLOW_GAP_MS);
    expect(fxNextGapMs([ev("a", 1, 1, 2 * 3_600_000)], NOW)).toBe(FX_PULSE_GAP_MS);
    expect(fxNextGapMs([ev("a", 1, 1, FX_KEEP_MS + 1)], NOW)).toBeNull();
    expect(fxNextGapMs([], NOW)).toBeNull();
  });
  it("오래된 사건은 버린다", () => {
    expect(pruneFxEvents([ev("a", 1, 1, FX_KEEP_MS + 1), ev("b", 1, 1, 100)], NOW).map((e) => e.id)).toEqual(["b"]);
    expect(pruneFxEvents([ev("a", 1, 1, FX_FRESH_MS + 1)], NOW)).toHaveLength(1);
  });
});

describe("신선도별 색·세기와 엇박자 파동", () => {
  it("도착 시각으로만 new(3분)·hour(1시간)·six(6시간) 단계를 나눈다", () => {
    expect(freshnessTier(-1)).toBeNull();
    expect(freshnessTier(FX_NEW_MS)).toBe("new");
    expect(freshnessTier(FX_NEW_MS + 1)).toBe("hour");
    expect(freshnessTier(FX_HOUR_MS)).toBe("hour");
    expect(freshnessTier(FX_HOUR_MS + 1)).toBe("six");
    expect(freshnessTier(FX_KEEP_MS + 1)).toBeNull();
  });
  it("새 신호는 순백+강한 색 두 겹, 1시간 안은 한 겹, 6시간 안은 작은 저채도 한 겹", () => {
    const fresh = freshnessPulses(1_000, "evt-1", 3);
    expect(fresh).toHaveLength(2);
    expect(fresh.map((r) => r.c)).toContain("#ffffff");
    expect(fresh[1]!.c).toBe("#ff4d3d");
    expect(fresh[1]!.a).toBeGreaterThan(0);
    // 새 신호 파동의 최대 반지름은 1시간·6시간 맥박보다 크다
    expect(Math.max(...fresh.map((r) => r.r))).toBeGreaterThan(20);
    const hour = freshnessPulses(20 * 60_000, "evt-1", 2);
    expect(hour).toHaveLength(1);
    expect(hour[0]!.c).toBe("#ffb86b");
    expect(hour[0]!.r).toBeLessThanOrEqual(25);
    expect(freshnessPulses(20 * 60_000, "evt-1", 1)[0]!.c).toBe("#67e8f9");
    const six = freshnessPulses(3 * 3_600_000, "evt-1", 3);
    expect(six).toHaveLength(1);
    expect(six[0]!.c).toBe("#94a3b8");
    expect(six[0]!.r).toBeLessThanOrEqual(13);
    expect(six[0]!.a).toBeLessThanOrEqual(0.22);
  });
  it("id마다 위상이 달라 같은 시각에 들어와도 동시에 터지지 않는다", () => {
    expect(freshnessPulses(1_000, "alpha", 2)[0]!.r).not.toBe(freshnessPulses(1_000, "beta-9", 2)[0]!.r);
  });
  it("6시간 안 사건은 buildFxFeatures가 작은 맥박을 남긴다", () => {
    const old = buildFxFeatures([ev("a", 37, 127, 3 * 3_600_000)], NOW, { zoom: 3 });
    expect(old.length).toBeGreaterThan(0);
    expect(old.some((f) => f.properties.c === "#94a3b8")).toBe(true);
    expect(buildFxFeatures([ev("a", 37, 127, FX_KEEP_MS + 1)], NOW, { zoom: 3 })).toHaveLength(0);
  });
});

describe("유휴 자전과 자동 재생", () => {
  const base: IdleSpinInput = {
    zoom: 2,
    overviewMaxZoom: 3.4,
    idleMs: IDLE_SPIN_AFTER_MS,
    lite: false,
    reduced: false,
    hidden: false,
    blocked: false,
  };
  it("10초 가만히 있고 전역 줌일 때만 돈다", () => {
    expect(canIdleSpin(base)).toBe(true);
    expect(canIdleSpin({ ...base, idleMs: 9_000 })).toBe(false);
    expect(canIdleSpin({ ...base, zoom: 5 })).toBe(false);
  });
  it("약한 기기·모션 줄이기·숨은 탭·창이 떠 있으면 안 돈다", () => {
    for (const patch of [{ lite: true }, { reduced: true }, { hidden: true }, { blocked: true }]) {
      expect(canIdleSpin({ ...base, ...patch })).toBe(false);
    }
  });
  it("경도는 동쪽으로 옮기고 180에서 접힌다", () => {
    expect(idleSpinLng(10, 1_000)).toBeGreaterThan(10);
    expect(idleSpinLng(179.9, 200)).toBeLessThan(0);
    expect(idleSpinLng(10, -5)).toBe(10);
  });
  it("자동 재생은 45초 유휴 뒤 자료가 있고 돌고 있지 않을 때만", () => {
    const ok = { ...base, idleMs: IDLE_REPLAY_AFTER_MS, replayAvailable: true, replayRunning: false, sinceReplayMs: IDLE_REPLAY_AFTER_MS };
    expect(canIdleReplay(ok)).toBe(true);
    expect(canIdleReplay({ ...ok, idleMs: 20_000 })).toBe(false);
    expect(canIdleReplay({ ...ok, replayAvailable: false })).toBe(false);
    expect(canIdleReplay({ ...ok, replayRunning: true })).toBe(false);
    expect(canIdleReplay({ ...ok, sinceReplayMs: 1_000 })).toBe(false);
  });
});

describe("마우스 반응과 위치 소리", () => {
  it("가장 가까운 신선한 사건을 500km 안에서만 고른다", () => {
    const events = [ev("a", 50, 30, 1_000), ev("b", 50.5, 30.2, 2_000), ev("far", -30, 150, 1_000), ev("old", 50.1, 30.1, 40 * 60_000)];
    expect(nearestFxEvent(events, 50.4, 30.2, NOW)?.id).toBe("b");
    expect(nearestFxEvent(events, 0, 0, NOW)).toBeNull();
    expect(nearestFxEvent([ev("old", 50, 30, 40 * 60_000)], 50, 30, NOW)).toBeNull();
  });
  it("마우스를 올린 사건에만 흰 고리가 한 겹 더 붙고, 약한 기기는 붙지 않는다", () => {
    const events = [ev("a", 37, 127, 120_000), ev("b", 10, 20, 120_000)];
    const plain = buildFxFeatures(events, NOW, { zoom: 3 });
    const hovered = buildFxFeatures(events, NOW, { zoom: 3, hoverId: "a" });
    expect(hovered.length).toBe(plain.length + 1);
    expect(buildFxFeatures(events, NOW, { zoom: 3, hoverId: "a", lite: true }).length).toBe(
      buildFxFeatures(events, NOW, { zoom: 3, lite: true }).length,
    );
  });
  it("경도가 동쪽일수록 오른쪽으로, 상한은 0.8", () => {
    expect(fxPanForLng(0)).toBe(0);
    expect(fxPanForLng(90)).toBeGreaterThan(0);
    expect(fxPanForLng(-90)).toBeLessThan(0);
    expect(fxPanForLng(180)).toBeCloseTo(0.8);
    expect(fxPanForLng(NaN)).toBe(0);
  });
});
