/**
 * 예측 마켓 급변 감지.
 *
 * 실시간 가격이 짧은 시간에 크게 움직였는지만 본다. 첫 값은 절대 급변으로 치지 않는다 —
 * 화면에 처음 붙을 때의 스냅샷과 몇 분 전 가격을 견주면 모든 마켓이 급변처럼 보인다.
 *
 * 한 번 울린 뒤에는 기준을 지금 가격으로 옮기고 같은 마켓에 60초 쿨다운을 둔다.
 * 같은 움직임이 몇 초 간격으로 계속 울리면 알림이 아니라 소음이 된다.
 * 추적기는 마켓마다 새로 만들므로 쿨다운도 마켓 단위다.
 */

export type Spike = {
  direction: "up" | "down";
  /** 창이 시작될 때의 가격 */
  from: number;
  /** 지금 가격 */
  to: number;
  delta: number;
  at: number;
};

type Sample = { t: number; p: number };

export type SpikeTracker = {
  samples: Sample[];
  lastFireAt: number;
  /** 첫 값을 받았는지 — 받기 전에는 절대 울리지 않는다 */
  primed: boolean;
};

export type SpikeOptions = {
  /** 이만큼 벌어지면 급변 (0.05 = 5%p) */
  threshold?: number;
  /** 비교 창 */
  windowMs?: number;
  /** 울린 뒤 쉬는 시간 */
  cooldownMs?: number;
};

export const SPIKE_DEFAULT: Required<SpikeOptions> = {
  threshold: 0.05,
  windowMs: 120_000,
  cooldownMs: 60_000,
};

export function createSpikeTracker(): SpikeTracker {
  return { samples: [], lastFireAt: 0, primed: false };
}

export function detectSpike(
  tracker: SpikeTracker,
  price: number,
  now: number,
  options: SpikeOptions = {},
): Spike | null {
  const { threshold, windowMs, cooldownMs } = { ...SPIKE_DEFAULT, ...options };
  if (!Number.isFinite(price) || price < 0 || price > 1) return null;

  tracker.samples.push({ t: now, p: price });
  tracker.samples = tracker.samples.filter((s) => now - s.t <= windowMs);

  if (!tracker.primed) {
    tracker.primed = true;
    tracker.samples = [{ t: now, p: price }];
    return null;
  }
  if (now - tracker.lastFireAt < cooldownMs) return null;

  const base = tracker.samples[0];
  if (!base) return null;
  const delta = price - base.p;
  if (Math.abs(delta) < threshold) return null;

  tracker.lastFireAt = now;
  tracker.samples = [{ t: now, p: price }];
  return { direction: delta > 0 ? "up" : "down", from: base.p, to: price, delta, at: now };
}

/**
 * 이 급변에 소리를 낼지. 큰 분석 창에서 그 마켓을 열어 두고 보고 있을 때만 낸다.
 * 창이 닫혀 있거나 음소거면 조용히 배너만 띄운다.
 */
export function shouldPlaySpikeSound(input: {
  spikeMarketId: string;
  focusMarketId: string | null;
  focusOpen: boolean;
  muted: boolean;
}): boolean {
  if (!input.focusOpen) return false;
  if (input.muted) return false;
  return input.focusMarketId != null && input.focusMarketId === input.spikeMarketId;
}
