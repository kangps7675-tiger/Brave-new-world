import { describe, expect, it } from "vitest";
import {
  SPIKE_WATCH_DEFAULTS,
  createSpikeBook,
  createSpikeWatch,
  observeSpikeBook,
  observeSpikePrice,
  pruneSpikeBook,
} from "@/lib/polymarket/spikeWatch";

const T0 = 1_800_000_000_000;
const AFTER_WARMUP = T0 + SPIKE_WATCH_DEFAULTS.warmupMs;

describe("observeSpikePrice", () => {
  it("첫 값으로는 울리지 않는다", () => {
    const watch = createSpikeWatch();
    expect(observeSpikePrice(watch, 0.2, T0)).toBeNull();
    expect(watch.primedAt).toBe(T0);
  });

  it("기준 대비 3%p 넘게 오르면 급등으로 잡는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.2, T0);
    expect(observeSpikePrice(watch, 0.235, AFTER_WARMUP)?.direction).toBe("spike");
  });

  it("급등의 기준·현재·폭을 그대로 돌려준다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.2, T0);
    const move = observeSpikePrice(watch, 0.245, AFTER_WARMUP);
    expect(move?.from).toBeCloseTo(0.2, 6);
    expect(move?.to).toBeCloseTo(0.245, 6);
    expect(move?.delta).toBeCloseTo(0.045, 6);
    expect(move?.windowMs).toBe(5_000);
    expect(move?.at).toBe(AFTER_WARMUP);
  });

  it("3%p 넘게 내리면 급락으로 잡는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.6, T0);
    const move = observeSpikePrice(watch, 0.568, AFTER_WARMUP);
    expect(move?.direction).toBe("drop");
    expect(move?.delta).toBeCloseTo(-0.032, 6);
  });

  it("2.9%p는 임계치 아래라 울리지 않는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.4, T0);
    expect(observeSpikePrice(watch, 0.429, AFTER_WARMUP)).toBeNull();
  });

  it("3%p 정확히는 부동소수 오차에 걸리지 않고 울린다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.33, T0);
    expect(observeSpikePrice(watch, 0.36, AFTER_WARMUP)?.direction).toBe("spike");
  });

  it("첫 값 뒤 5초 안의 움직임은 기준선이 잡히기 전이라 울리지 않는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.2, T0);
    expect(observeSpikePrice(watch, 0.26, T0 + 3_000)).toBeNull();
  });

  it("안정화 5초가 지나면 같은 움직임을 잡는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.2, T0);
    observeSpikePrice(watch, 0.2, T0 + 3_000);
    expect(observeSpikePrice(watch, 0.26, T0 + 5_000)?.direction).toBe("spike");
  });

  it("같은 마켓은 3분 쿨다운 동안 다시 울리지 않는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.2, T0);
    expect(observeSpikePrice(watch, 0.24, AFTER_WARMUP)).not.toBeNull();
    // 쿨다운 안에서 더 크게 움직여도 조용하다
    expect(observeSpikePrice(watch, 0.3, AFTER_WARMUP + 30_000)).toBeNull();
    expect(observeSpikePrice(watch, 0.2, AFTER_WARMUP + 120_000)).toBeNull();
  });

  it("쿨다운이 지나고 기준에서 다시 3%p 움직이면 또 울린다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.2, T0);
    observeSpikePrice(watch, 0.24, AFTER_WARMUP);
    const later = AFTER_WARMUP + SPIKE_WATCH_DEFAULTS.cooldownMs;
    expect(observeSpikePrice(watch, 0.24, later)).toBeNull();
    expect(observeSpikePrice(watch, 0.272, later + 20_000)?.direction).toBe("spike");
  });

  it("창 밖으로 밀려난 기준과는 견주지 않는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.2, T0);
    // 5분이 지나 첫 기준이 창에서 빠지면, 새로 들어온 값이 기준이 된다
    expect(observeSpikePrice(watch, 0.3, T0 + SPIKE_WATCH_DEFAULTS.windowMs + 60_000)).toBeNull();
  });

  it("같은 값이 이어지면 표본을 쌓지 않는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.5, T0);
    for (let i = 1; i <= 200; i += 1) observeSpikePrice(watch, 0.5, T0 + i * 1_000);
    expect(watch.samples).toHaveLength(1);
    // 오래 평평하다가 뛰어도 마지막 가격이 기준으로 남아 있다
    expect(observeSpikePrice(watch, 0.53, T0 + 400_000)?.direction).toBe("spike");
  });

  it("0~1을 벗어난 값과 NaN은 무시하고 기준을 흔들지 않는다", () => {
    const watch = createSpikeWatch();
    observeSpikePrice(watch, 0.5, T0);
    expect(observeSpikePrice(watch, 1.4, AFTER_WARMUP)).toBeNull();
    expect(observeSpikePrice(watch, Number.NaN, AFTER_WARMUP + 1)).toBeNull();
    expect(observeSpikePrice(watch, 0.56, AFTER_WARMUP + 2)?.direction).toBe("spike");
  });
});

describe("observeSpikeBook", () => {
  it("마켓마다 따로 센다 — 한 곳이 울려도 다른 곳의 쿨다운은 걸리지 않는다", () => {
    const book = createSpikeBook();
    const prices = new Map([
      ["a", 0.2],
      ["b", 0.5],
    ]);
    expect(observeSpikeBook(book, prices, T0)).toHaveLength(0);

    const alerts = observeSpikeBook(
      book,
      new Map([
        ["a", 0.25],
        ["b", 0.5],
      ]),
      AFTER_WARMUP,
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.tokenId).toBe("a");
    expect(alerts[0]!.direction).toBe("spike");

    // a는 쿨다운, b는 3%p 넘게 움직이면 바로 울린다
    const next = observeSpikeBook(
      book,
      new Map([
        ["a", 0.4],
        ["b", 0.54],
      ]),
      AFTER_WARMUP + 10_000,
    );
    expect(next.map((alert) => alert.tokenId)).toEqual(["b"]);
  });

  it("목록에서 빠진 토큰의 상태는 버린다", () => {
    const book = createSpikeBook();
    observeSpikeBook(
      book,
      new Map([
        ["a", 0.2],
        ["b", 0.2],
      ]),
      T0,
    );
    expect(Array.from(book.keys()).sort()).toEqual(["a", "b"]);
    observeSpikeBook(book, new Map([["b", 0.2]]), T0 + 1_000);
    expect(Array.from(book.keys())).toEqual(["b"]);
    pruneSpikeBook(book, []);
    expect(book.size).toBe(0);
  });
});
