/**
 * 급변 알림 설정 — 창 바로 열기와 알림음.
 *
 * 화면(패널 머리줄, 알림 카드)과 소리 재생기가 같은 값을 봐야 해서 localStorage를
 * 단일 출처로 두고, 같은 탭의 다른 컴포넌트에는 이벤트로 알린다.
 *
 * 알림음은 앱 전체 음소거(cv-sound-enabled)와 따로 둔다. 패널의 스피커 단추는
 * "급변 알림음만" 끄는 자리라, 누른 사람이 지구본 사이렌까지 꺼진 줄 알면 안 된다.
 * 재생은 두 스위치가 모두 켜져 있을 때만 한다.
 */

export const SPIKE_AUTO_OPEN_KEY = "cv-polymarket-spike-autoopen-v1";
export const SPIKE_SOUND_KEY = "cv-polymarket-spike-sound-v1";
export const SPIKE_PREF_EVENT = "cv-polymarket-spike-pref";

function readFlag(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === "1" || raw === "true";
  } catch {
    return fallback;
  }
}

function writeFlag(key: string, next: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, next ? "1" : "0");
  } catch {
    // 저장하지 못해도 이번 화면에서는 바뀐 값으로 쓴다
  }
  window.dispatchEvent(new CustomEvent(SPIKE_PREF_EVENT, { detail: { key, enabled: next } }));
}

/** 급변 감지 때 그래프 창까지 바로 열지 — 기본은 카드와 소리만 */
export function readSpikeAutoOpen(): boolean {
  return readFlag(SPIKE_AUTO_OPEN_KEY, false);
}

export function writeSpikeAutoOpen(next: boolean): void {
  writeFlag(SPIKE_AUTO_OPEN_KEY, next);
}

/** 급변 알림음 — 기본은 켬 */
export function readSpikeSoundEnabled(): boolean {
  return readFlag(SPIKE_SOUND_KEY, true);
}

export function writeSpikeSoundEnabled(next: boolean): void {
  writeFlag(SPIKE_SOUND_KEY, next);
}

export const SPIKE_RULE_KEY = "cv-polymarket-spike-rule-v1";

/** 알림 규칙 — 몇 %p 움직이면 알릴지, 어느 방향을 볼지 */
export type SpikeRule = {
  /** 퍼센트포인트. 허용 값은 SPIKE_RULE_THRESHOLDS */
  thresholdPp: number;
  direction: "both" | "up" | "down";
};

export const SPIKE_RULE_THRESHOLDS = [2, 3, 5, 10] as const;
export const SPIKE_RULE_DEFAULT: SpikeRule = { thresholdPp: 3, direction: "both" };

/** 저장된 값이 깨졌거나 허용 밖이면 기본값으로 돌린다 */
export function parseSpikeRule(raw: string | null): SpikeRule {
  if (!raw) return SPIKE_RULE_DEFAULT;
  try {
    const value = JSON.parse(raw) as Partial<SpikeRule> | null;
    const pp = Number(value?.thresholdPp);
    const thresholdPp = (SPIKE_RULE_THRESHOLDS as readonly number[]).includes(pp) ? pp : SPIKE_RULE_DEFAULT.thresholdPp;
    const direction = value?.direction === "up" || value?.direction === "down" ? value.direction : "both";
    return { thresholdPp, direction };
  } catch {
    return SPIKE_RULE_DEFAULT;
  }
}

export function readSpikeRule(): SpikeRule {
  if (typeof window === "undefined") return SPIKE_RULE_DEFAULT;
  try {
    return parseSpikeRule(window.localStorage.getItem(SPIKE_RULE_KEY));
  } catch {
    return SPIKE_RULE_DEFAULT;
  }
}

export function writeSpikeRule(next: SpikeRule): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SPIKE_RULE_KEY, JSON.stringify(next));
  } catch {
    // 저장하지 못해도 이번 화면에서는 바뀐 값으로 쓴다
  }
  window.dispatchEvent(new CustomEvent(SPIKE_PREF_EVENT, { detail: { key: SPIKE_RULE_KEY } }));
}

/** 규칙에 맞는 움직임인가 — 방향이 다르면 거른다 */
export function spikeRuleAllows(rule: SpikeRule, direction: "spike" | "drop"): boolean {
  if (rule.direction === "both") return true;
  return rule.direction === "up" ? direction === "spike" : direction === "drop";
}
