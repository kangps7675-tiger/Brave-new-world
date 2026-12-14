/**
 * 예측 마켓 급등·급락 감시.
 *
 * 실시간으로 들어온 확률을 마켓마다 들고 있다가, 창(기본 5분) 안에서 3%p 넘게 움직이면
 * 한 번 알린다. 첫 값은 기준으로만 쓰고, 첫 값 뒤 5초는 기준선이 잡히는 동안 조용히 지나간다.
 * 한 번 울린 마켓은 3분 동안 다시 울리지 않는다.
 *
 * 같은 값이 이어지는 동안에는 마지막 표본의 시각만 옮긴다. 표본을 매번 쌓지 않으면서도,
 * 10분 내내 20%에 머물다 26%로 뛰는 움직임을 놓치지 않으려면 마지막 가격이 창 안에 남아 있어야 한다.
 *
 * 소켓도 타이머도 화면도 여기에 없다. 값과 시각을 넣으면 알릴지 말지 정하는 순수 함수라
 * 단위 테스트가 닿는다. 실제 구독과 카드 표시는 usePolymarketSpikeAlerts가 맡는다.
 */

export type SpikeDirection = "spike" | "drop";

export type SpikeWatchOptions = {
  /** 이만큼 벌어지면 알린다 (0.03 = 3%p) */
  threshold?: number;
  /** 기준을 되짚는 창 */
  windowMs?: number;
  /** 첫 값 뒤 기준선 안정화 구간 */
  warmupMs?: number;
  /** 한 번 울린 마켓이 쉬는 시간 */
  cooldownMs?: number;
};

export const SPIKE_WATCH_DEFAULTS: Required<SpikeWatchOptions> = {
  threshold: 0.03,
  windowMs: 5 * 60_000,
  warmupMs: 5_000,
  cooldownMs: 3 * 60_000,
};

type Sample = { t: number; p: number };

export type SpikeWatchState = {
  /** 바뀐 값만 남긴 표본 — 오래된 것부터 버린다 */
  samples: Sample[];
  /** 첫 값을 받은 시각. 받기 전에는 절대 울리지 않는다 */
  primedAt: number | null;
  /** 마지막으로 울린 시각 */
  lastFireAt: number | null;
  /** 마지막으로 값을 받은 시각 */
  lastSeenAt: number | null;
};

/** 한 마켓에서 잡힌 움직임 — 어느 마켓인지는 부르는 쪽이 붙인다 */
export type SpikeMove = {
  direction: SpikeDirection;
  /** 창이 시작될 때의 확률 (0~1) */
  from: number;
  /** 지금 확률 */
  to: number;
  /** from에서 to까지 움직인 폭. 부호가 있다 (0.042 = +4.2%p) */
  delta: number;
  /** 실제로 되짚은 창 길이 (ms) */
  windowMs: number;
  /** 알림이 난 시각 (ms) */
  at: number;
};

export type SpikeAlertEvent = SpikeMove & { tokenId: string };

export function createSpikeWatch(): SpikeWatchState {
  return { samples: [], primedAt: null, lastFireAt: null, lastSeenAt: null };
}

function clampProbability(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * 값 하나를 넣고, 이번에 알릴 움직임이 있는지 본다.
 *
 * 돌려주는 값이 null이어도 표본은 갱신된다. 알림이 났을 때는 기준을 지금 값으로 옮겨,
 * 같은 움직임이 쿨다운 뒤에 또 울리지 않게 한다.
 */
export function observeSpikePrice(
  state: SpikeWatchState,
  price: number,
  now: number,
  options: SpikeWatchOptions = {},
): SpikeMove | null {
  const { threshold, windowMs, warmupMs, cooldownMs } = { ...SPIKE_WATCH_DEFAULTS, ...options };
  if (!Number.isFinite(price) || price < 0 || price > 1) return null;
  if (!Number.isFinite(now)) return null;

  const value = clampProbability(price);

  if (state.primedAt == null) {
    state.primedAt = now;
    state.lastSeenAt = now;
    state.samples = [{ t: now, p: value }];
    return null;
  }

  const last = state.samples[state.samples.length - 1];
  if (!last) {
    state.samples = [{ t: now, p: value }];
  } else if (Math.abs(last.p - value) < 1e-6) {
    // 같은 값이 이어지면 표본을 늘리지 않고 시각만 옮긴다
    last.t = Math.max(last.t, now);
  } else if (now <= last.t) {
    // 같은 시각에 값이 정정된 경우 — 표본을 하나 더 만들지 않는다
    last.p = value;
  } else {
    state.samples.push({ t: now, p: value });
  }
  state.lastSeenAt = now;

  const cutoff = now - windowMs;
  if (state.samples[0]!.t < cutoff) {
    state.samples = state.samples.filter((sample) => sample.t >= cutoff);
  }

  // 첫 값 뒤 기준선이 잡히는 동안은 조용히 지나간다
  if (now - state.primedAt < warmupMs) return null;

  // 같은 마켓이 몇 분 안에 여러 번 울리면 알림이 아니라 소음이 된다
  if (state.lastFireAt != null && now - state.lastFireAt < cooldownMs) return null;

  const base = state.samples[0]!;
  const delta = value - base.p;
  // 부동소수 오차로 3%p가 2.99999%p로 보이는 자리를 넘긴다
  if (Math.abs(delta) + 1e-9 < threshold) return null;

  state.lastFireAt = now;
  state.samples = [{ t: now, p: value }];
  return {
    direction: delta > 0 ? "spike" : "drop",
    from: base.p,
    to: value,
    delta,
    windowMs: Math.max(0, now - base.t),
    at: now,
  };
}

/** 토큰별 감시 상태 — 목록 한 벌을 통째로 본다 */
export type SpikeWatchBook = Map<string, SpikeWatchState>;

export function createSpikeBook(): SpikeWatchBook {
  return new Map();
}

/**
 * 토큰별 값 묶음을 한 번에 넣고, 이번에 울린 움직임만 모아 돌려준다.
 * 목록에서 빠진 토큰의 상태는 버린다(다시 들어오면 그때 새로 기준을 잡는다).
 */
export function observeSpikeBook(
  book: SpikeWatchBook,
  prices: ReadonlyMap<string, number>,
  now: number,
  options: SpikeWatchOptions = {},
): SpikeAlertEvent[] {
  const alerts: SpikeAlertEvent[] = [];
  for (const [tokenId, price] of prices) {
    if (!tokenId) continue;
    const state = book.get(tokenId) ?? createSpikeWatch();
    book.set(tokenId, state);
    const move = observeSpikePrice(state, price, now, options);
    if (move) alerts.push({ ...move, tokenId });
  }
  pruneSpikeBook(book, prices.keys());
  return alerts;
}

/** 더 이상 보고 있지 않은 토큰의 상태를 버린다 */
export function pruneSpikeBook(book: SpikeWatchBook, keep: Iterable<string>): void {
  const kept = new Set(keep);
  for (const tokenId of Array.from(book.keys())) {
    if (!kept.has(tokenId)) book.delete(tokenId);
  }
}
