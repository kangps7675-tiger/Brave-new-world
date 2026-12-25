import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFlyThenOpenSequencer } from "./flyThenOpenSequence";
import { FLY_OPEN, decideFlyThenOpen } from "./flyThenOpen";

const SEOUL = { lat: 37.55, lng: 126.98, altitude: 3.2 };
const HORMUZ = { lat: 26.57, lng: 56.25 };

type Flight = {
  lat: number;
  lng: number;
  altitude: number;
  durationMs: number;
  camera?: { pitch?: number; bearing?: number; padding?: { top: number; right: number; bottom: number; left: number } };
};

/** 가짜 지도 — 카메라·이벤트·타이머를 테스트가 직접 움직인다 */
function harness(options: { reducedMotion?: boolean; globeReady?: boolean } = {}) {
  let camera = { ...SEOUL };
  let reduced = options.reducedMotion ?? false;
  let globeReady = options.globeReady ?? true;
  let openCount = 0;

  const changeListeners = new Set<() => void>();
  const moveEndListeners = new Set<() => void>();
  const skipListeners = new Set<() => void>();
  const flights: Flight[] = [];
  const pulses: Array<[number, number]> = [];
  const landed: Array<[number, number]> = [];
  const flightSounds: number[] = [];

  const sequencer = createFlyThenOpenSequencer({
    readCamera: () => ({ ...camera }),
    flyTo: (lat, lng, altitude, durationMs, cam) => {
      flights.push({
        lat,
        lng,
        altitude: altitude ?? 0,
        durationMs: durationMs ?? 0,
        camera: cam,
      });
    },
    isGlobeReady: () => globeReady,
    isReducedMotion: () => reduced,
    pulse: (lat, lng) => pulses.push([lat, lng]),
    onLand: (lat, lng) => landed.push([lat, lng]),
    onChange: (listener) => {
      changeListeners.add(listener);
      return () => changeListeners.delete(listener);
    },
    onMoveEnd: (listener) => {
      moveEndListeners.add(listener);
      return () => moveEndListeners.delete(listener);
    },
    onSkip: (listener) => {
      skipListeners.add(listener);
      return () => skipListeners.delete(listener);
    },
    onFlightStart: (distanceKm) => flightSounds.push(distanceKm),
  });

  /** 카메라를 옮기고 change를 쏜다 — 비행 중 매 프레임 오는 신호 */
  const moveCamera = (next: Partial<typeof SEOUL>) => {
    camera = { ...camera, ...next };
    for (const listener of [...changeListeners]) listener();
  };
  /** MapLibre moveend */
  const endMove = () => {
    for (const listener of [...moveEndListeners]) listener();
  };
  /** 지도를 한 번 더 누르거나 ESC */
  const skip = () => {
    for (const listener of [...skipListeners]) listener();
  };

  return {
    sequencer,
    flights,
    pulses,
    landed,
    flightSounds,
    moveCamera,
    endMove,
    skip,
    setReduced: (next: boolean) => {
      reduced = next;
    },
    setGlobeReady: (next: boolean) => {
      globeReady = next;
    },
    listeners: { changeListeners, moveEndListeners, skipListeners },
    open: () => {
      openCount += 1;
    },
    get openCount() {
      return openCount;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("flyThenOpen 시퀀스 — 날아간 뒤 멈추고, 그다음에 창이 열린다", () => {
  it("moveend가 목표 자세에서 오면 펄스를 두르고 pulseHoldMs 뒤에 연다", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });

    // ① 먼저 날아간다 — 아직 창은 열리지 않는다
    expect(h.flights).toHaveLength(1);
    expect(h.flights[0]!.lat).toBe(HORMUZ.lat);
    expect(h.flights[0]!.lng).toBe(HORMUZ.lng);
    expect(h.openCount).toBe(0);
    expect(h.flightSounds).toHaveLength(1);
    expect(h.flightSounds[0]).toBeGreaterThan(0);

    // ② 목표 자세에 닿아 지도가 멈췄다(moveend)
    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: h.flights[0]!.altitude });
    h.endMove();

    // ③ 펄스는 두르고, 창은 아직
    expect(h.pulses).toEqual([[HORMUZ.lat, HORMUZ.lng]]);
    expect(h.openCount).toBe(0);

    // ④ pulseHoldMs가 지나야 창이 열린다
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs - 1);
    expect(h.openCount).toBe(0);
    vi.advanceTimersByTime(1);
    expect(h.openCount).toBe(1);

    // 착지 뒤에는 감시도 타이머도 남지 않는다
    expect(h.listeners.changeListeners.size).toBe(0);
    expect(h.listeners.moveEndListeners.size).toBe(0);
    expect(h.listeners.skipListeners.size).toBe(0);
  });

  it("목표 자세에 닿으면 moveend 없이도(change에서) 착지로 보고 연다", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });
    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: h.flights[0]!.altitude });

    expect(h.pulses).toHaveLength(1);
    expect(h.openCount).toBe(0);
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs);
    expect(h.openCount).toBe(1);
  });

  it("두 다리 아크의 첫 moveend(목표가 아닌 중간 자리)는 착지가 아니다", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });

    // 다리 하나가 끝난 자리 — 아직 목표가 아니다
    h.moveCamera({ lat: 20, lng: 80, altitude: 3.6 });
    h.endMove();

    expect(h.pulses).toHaveLength(0);
    expect(h.openCount).toBe(0);
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs);
    expect(h.openCount).toBe(0);
  });

  it("착지 신호를 못 받아도 상한 타이머가 연다 — 결국 창은 뜬다", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });

    // 지도가 아무 신호도 쏘지 않는다
    vi.advanceTimersByTime(FLY_OPEN.capMs - 1);
    expect(h.openCount).toBe(0);

    vi.advanceTimersByTime(1);
    // 상한 타이머가 착지로 보고 펄스를 두른다
    expect(h.pulses).toHaveLength(1);
    expect(h.openCount).toBe(0);

    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs);
    expect(h.openCount).toBe(1);
  });

  it("다른 카드를 누르면 앞 시퀀스는 버린다 — 앞 카드의 창은 뜨지 않는다", () => {
    const h = harness();
    const openA = vi.fn();
    const openB = vi.fn();

    h.sequencer.run({ coords: HORMUZ, open: openA });
    // 앞 카드가 날아가는 동안 다른 카드를 누른다
    h.sequencer.run({ coords: { lat: 48.37, lng: 31.16 }, open: openB });

    expect(h.flights).toHaveLength(2);
    // 앞 시퀀스의 감시는 걷혀 한 벌만 남는다
    expect(h.listeners.changeListeners.size).toBe(1);
    expect(h.listeners.moveEndListeners.size).toBe(1);

    // 앞 카드 목표로 가도 앞 시퀀스는 아무 일도 하지 않는다
    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: h.flights[0]!.altitude });
    h.endMove();
    vi.advanceTimersByTime(200);
    expect(h.pulses).toHaveLength(0);
    expect(openA).not.toHaveBeenCalled();
    expect(openB).not.toHaveBeenCalled();

    // 뒤 카드 자리로 착지하면 뒤 카드만 열린다
    h.moveCamera({ lat: 48.37, lng: 31.16, altitude: h.flights[1]!.altitude });
    h.endMove();
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs);
    expect(openB).toHaveBeenCalledTimes(1);
    expect(openA).not.toHaveBeenCalled();

    // 그 뒤 상한 타이머 시각이 지나도 두 번 열지 않는다
    vi.advanceTimersByTime(FLY_OPEN.capMs + FLY_OPEN.pulseHoldMs);
    expect(openB).toHaveBeenCalledTimes(1);
  });

  it("같은 카드를 빠르게 두 번 눌러도 창은 한 번만 열린다", () => {
    const h = harness();
    const open = vi.fn();
    h.sequencer.run({ coords: HORMUZ, open });
    h.sequencer.run({ coords: HORMUZ, open });

    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: h.flights[1]!.altitude });
    h.endMove();
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("지도를 한 번 더 누르거나 ESC를 누르면 펄스를 보는 중에도 기다리지 않고 연다", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });
    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: h.flights[0]!.altitude });
    expect(h.openCount).toBe(0);

    // 펄스 감상 중(holding) 한 번 더 누르면 바로
    vi.advanceTimersByTime(100);
    h.skip();
    expect(h.openCount).toBe(1);

    // 그 뒤 타이머가 또 돌아도 두 번 열지 않는다
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs + FLY_OPEN.capMs);
    expect(h.openCount).toBe(1);
  });

  it("비행 중에 지도를 누르면 거기서 연기를 끝내고 연다", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });
    h.skip();
    // 펄스가 착지 표시를 두르고 잠깐 뒤에 연다
    expect(h.pulses).toHaveLength(1);
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs);
    expect(h.openCount).toBe(1);
  });

  it("모션 줄이기 설정이면 비행 없이 바로 연다", () => {
    const h = harness({ reducedMotion: true });
    h.sequencer.run({ coords: HORMUZ, open: h.open });
    expect(h.flights).toHaveLength(0);
    expect(h.pulses).toHaveLength(0);
    expect(h.openCount).toBe(1);
  });

  it("좌표가 없으면 바로 연다", () => {
    const h = harness();
    h.sequencer.run({ coords: null, open: h.open });
    expect(h.flights).toHaveLength(0);
    expect(h.openCount).toBe(1);

    h.sequencer.run({ coords: { lat: Number.NaN, lng: 10 }, open: h.open });
    expect(h.flights).toHaveLength(0);
    expect(h.openCount).toBe(2);
  });

  it("지구본이 없으면(폰 목록 등) 바로 연다", () => {
    const h = harness({ globeReady: false });
    h.sequencer.run({ coords: HORMUZ, open: h.open });
    expect(h.flights).toHaveLength(0);
    expect(h.openCount).toBe(1);
  });

  it("착지해 펄스를 두를 때 onLand가 정확히 한 번 불린다 — 록온 틱 자리", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });
    expect(h.landed).toHaveLength(0);

    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: h.flights[0]!.altitude });
    h.endMove();
    expect(h.landed).toEqual([[HORMUZ.lat, HORMUZ.lng]]);

    // 같은 착지로 다시 불려도(holding 중 클릭·ESC) 펄스와 소리는 한 번뿐이다
    h.skip();
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs + FLY_OPEN.capMs);
    expect(h.landed).toHaveLength(1);
    expect(h.pulses).toHaveLength(1);
    expect(h.openCount).toBe(1);
  });

  it("바로 열거나(open-now) 취소한 카드에는 onLand가 불리지 않는다", () => {
    const reduced = harness({ reducedMotion: true });
    reduced.sequencer.run({ coords: HORMUZ, open: reduced.open });
    expect(reduced.landed).toHaveLength(0);

    const cancelled = harness();
    cancelled.sequencer.run({ coords: HORMUZ, open: cancelled.open });
    cancelled.sequencer.cancel();
    expect(cancelled.landed).toHaveLength(0);
  });

  it("이미 그 자리를 보고 있으면 지도를 흔들지 않고 연다", () => {
    const h = harness();
    // 거의 같은 자리(가까운 홉) — decideFlyThenOpen이 already-there로 본다
    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: 0.6 });
    const decision = decideFlyThenOpen({
      coords: HORMUZ,
      camera: { lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: 0.6 },
      globeReady: true,
      reducedMotion: false,
    });
    expect(decision.kind).toBe("open-now");

    h.sequencer.run({ coords: HORMUZ, open: h.open });
    expect(h.flights).toHaveLength(0);
    expect(h.openCount).toBe(1);
  });

  it("cancel은 진행 중인 시퀀스를 버리고 창을 열지 않는다", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });
    h.sequencer.cancel();

    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: h.flights[0]!.altitude });
    h.endMove();
    vi.advanceTimersByTime(FLY_OPEN.capMs + FLY_OPEN.pulseHoldMs);
    expect(h.openCount).toBe(0);
    expect(h.pulses).toHaveLength(0);
    expect(h.listeners.changeListeners.size).toBe(0);
    expect(h.listeners.skipListeners.size).toBe(0);
  });

  it("UKMTO 경보 브리프 — 경보 좌표로 지정한 틸트·방위로 날아가 착지한 뒤에 열린다", () => {
    const h = harness();
    const openBrief = vi.fn();
    const UKMTO_ATTACK = { lat: 12.6, lng: 43.4 };
    h.sequencer.run({
      coords: UKMTO_ATTACK,
      altitude: 0.52,
      pitch: 48,
      bearing: -12,
      open: openBrief,
    });

    // ① 경보 좌표로 날아간다 — 브리프는 아직
    expect(h.flights).toHaveLength(1);
    expect(h.flights[0]!.lat).toBe(UKMTO_ATTACK.lat);
    expect(h.flights[0]!.lng).toBe(UKMTO_ATTACK.lng);
    expect(h.flights[0]!.camera).toEqual({ pitch: 48, bearing: -12 });
    expect(openBrief).not.toHaveBeenCalled();

    // ② 착지·정지(moveend) → 펄스 → 정지 확인
    h.moveCamera({ lat: UKMTO_ATTACK.lat, lng: UKMTO_ATTACK.lng, altitude: h.flights[0]!.altitude });
    h.endMove();
    expect(h.pulses).toEqual([[UKMTO_ATTACK.lat, UKMTO_ATTACK.lng]]);
    expect(openBrief).not.toHaveBeenCalled();

    // ③ 멈춘 것이 보이게 잠깐 뜸 들였다가 브리프 창이 열린다
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs);
    expect(openBrief).toHaveBeenCalledTimes(1);
  });

  it("다른 카드를 누르면 대기 중인 UKMTO 브리프는 뜨지 않는다", () => {
    const h = harness();
    const openBrief = vi.fn();
    const openAnother = vi.fn();
    const UKMTO_ATTACK = { lat: 12.6, lng: 43.4 };
    h.sequencer.run({ coords: UKMTO_ATTACK, open: openBrief });
    // 착지 신호가 오기 전에 다른 카드를 눌렀다
    h.sequencer.run({ coords: HORMUZ, open: openAnother });
    vi.advanceTimersByTime(FLY_OPEN.capMs + FLY_OPEN.pulseHoldMs);
    expect(openBrief).not.toHaveBeenCalled();
    expect(openAnother).toHaveBeenCalledTimes(1);
  });
});

describe("옆으로 열기 — 지도가 날아가는 동안 창이 같이 들어온다", () => {
  const PAD = { top: 0, right: 640, bottom: 0, left: 0 };

  it("비행을 걸자마자 창을 열고, 끝 자세에 지도 여백을 싣는다", () => {
    const h = harness();
    const onLanded = vi.fn();
    h.sequencer.run({ coords: HORMUZ, open: h.open, openWithFlight: true, padding: PAD, onLanded });

    expect(h.flights).toHaveLength(1);
    expect(h.flights[0]!.camera?.padding).toEqual(PAD);
    // 착지를 기다리지 않는다
    expect(h.openCount).toBe(1);
    expect(onLanded).not.toHaveBeenCalled();

    h.moveCamera({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: h.flights[0]!.altitude });
    h.endMove();
    // 착지 — 펄스·착지 알림은 그대로 착지 때
    expect(h.pulses).toEqual([[HORMUZ.lat, HORMUZ.lng]]);
    expect(onLanded).toHaveBeenCalledTimes(1);

    // 펄스 대기가 끝나도 창을 다시 열지 않는다
    vi.advanceTimersByTime(FLY_OPEN.pulseHoldMs);
    expect(h.openCount).toBe(1);
    expect(h.listeners.skipListeners.size).toBe(0);
  });

  it("착지 신호가 없어도 상한 타이머가 착지 알림을 낸다", () => {
    const h = harness();
    const onLanded = vi.fn();
    h.sequencer.run({ coords: HORMUZ, open: h.open, openWithFlight: true, padding: PAD, onLanded });
    vi.advanceTimersByTime(FLY_OPEN.capMs);
    expect(onLanded).toHaveBeenCalledTimes(1);
    expect(h.openCount).toBe(1);
  });

  it("이미 그 자리를 보고 있어도 짧게 움직여 여백을 건다 — 사건 자리가 창 뒤에 숨지 않게", () => {
    const h = harness();
    const onLanded = vi.fn();
    h.sequencer.run({
      coords: { lat: SEOUL.lat, lng: SEOUL.lng },
      altitude: SEOUL.altitude,
      open: h.open,
      openWithFlight: true,
      padding: PAD,
      onLanded,
    });
    expect(h.flights).toHaveLength(1);
    expect(h.flights[0]!.durationMs).toBe(FLY_OPEN.minMs);
    expect(h.flights[0]!.altitude).toBe(SEOUL.altitude);
    expect(h.flights[0]!.camera?.padding).toEqual(PAD);
    // 짧은 홉이라 바람 소리는 내지 않는다
    expect(h.flightSounds).toHaveLength(0);
    expect(h.openCount).toBe(1);
  });

  it("좌표가 없으면 날지 않고 열며, 착지 알림도 바로 낸다", () => {
    const h = harness();
    const onLanded = vi.fn();
    h.sequencer.run({ coords: null, open: h.open, openWithFlight: true, padding: PAD, onLanded });
    expect(h.flights).toHaveLength(0);
    expect(h.openCount).toBe(1);
    expect(onLanded).toHaveBeenCalledTimes(1);
  });

  it("여백을 안 주면 예전 비행처럼 여백을 싣지 않는다", () => {
    const h = harness();
    h.sequencer.run({ coords: HORMUZ, open: h.open });
    expect(h.flights[0]!.camera).not.toHaveProperty("padding");
  });
});
