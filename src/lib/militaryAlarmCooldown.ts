/**
 * 초긴급 지정학 Flash 군용 비상경보의 전역 30분 쿨다운.
 *
 * 같은 초긴급 속보가 연달아 터져도 군용 비상경보(`/sounds/military-alarm.mp3`)는 30분에 한 번만
 * 울린다. 4초 모스 전보음 «FLASH»는 기존 중복 방지(`arrivalSound`·`flashAlert`)를 그대로 따르고,
 * 이 쿨다운은 군용 비상경보에만 걸린다.
 *
 * 저장은 메모리 + `localStorage`(키 `cv-military-alarm-last-v1`) 둘 다 쓴다.
 *  - 창이 없거나(SSR) 저장소가 막혀 있으면 메모리만으로 동작한다 — 어디서도 던지지 않는다.
 *  - 저장 값이 깨졌거나 시계가 30분 넘게 뒤로 갔다면 없는 것으로 본다.
 *  - 실제로 소리를 건(`playMilitaryAlarm()`가 true) 경우에만 시각을 기록한다.
 *    음소거·오디오 장치 없음·모바일 차단은 각자의 문에서 먼저 걸러지고, 여기서는 쿨다운을 쓰지 않는다.
 */

import { playMilitaryAlarm } from "@/lib/militaryAlarmSound";

/** 군용 비상경보 전역 쿨다운 — 30분 */
export const MILITARY_ALARM_COOLDOWN_MS = 30 * 60_000;

/** 마지막으로 울린 시각을 남기는 localStorage 키 */
export const MILITARY_ALARM_LAST_KEY = "cv-military-alarm-last-v1";

/** 이 세션에서 마지막으로 울린 시각 — 저장소를 못 쓸 때의 기억 */
let lastPlayedAt: number | null = null;

function readStored(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage?.getItem(MILITARY_ALARM_LAST_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function persist(at: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage?.setItem(MILITARY_ALARM_LAST_KEY, String(at));
  } catch {
    // 저장소가 막혀 있으면 메모리 기억만으로 계속한다
  }
}

function latestPlayedAt(): number | null {
  const stored = readStored();
  if (lastPlayedAt == null) return stored;
  if (stored == null) return lastPlayedAt;
  return Math.max(lastPlayedAt, stored);
}

/**
 * 지금 군용 비상경보를 울려도 되는가 — 마지막으로 울린 지 30분이 지났는지 본다.
 * 시각이 숫자가 아니면 울리지 않는다.
 */
export function canPlayMilitaryAlarmAt(nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  const last = latestPlayedAt();
  if (last == null) return true;
  // 시계가 뒤로 갔다 — 30분 넘게 뒤로 갔으면 깨진 값으로 보고 새로 쓴다
  if (nowMs < last) return last - nowMs > MILITARY_ALARM_COOLDOWN_MS;
  return nowMs - last >= MILITARY_ALARM_COOLDOWN_MS;
}

/**
 * 초긴급 지정학 Flash 하나에 군용 비상경보를 겹쳐 울린다.
 * 30분 쿨다운 안이면 조용히 false, 실제로 걸었으면 시각을 기록하고 true.
 */
export function playCriticalMilitaryAlarm(nowMs: number): boolean {
  if (!canPlayMilitaryAlarmAt(nowMs)) return false;
  if (!playMilitaryAlarm()) return false;
  lastPlayedAt = nowMs;
  persist(nowMs);
  return true;
}

/** 남은 쿨다운(ms) — 테스트·진단용 */
export function militaryAlarmCooldownRemainingMs(nowMs: number): number {
  if (!Number.isFinite(nowMs)) return MILITARY_ALARM_COOLDOWN_MS;
  const last = latestPlayedAt();
  if (last == null) return 0;
  const elapsed = nowMs - last;
  if (elapsed < 0) return elapsed < -MILITARY_ALARM_COOLDOWN_MS ? 0 : MILITARY_ALARM_COOLDOWN_MS;
  return Math.max(0, MILITARY_ALARM_COOLDOWN_MS - elapsed);
}

/** 테스트 전용 — 쿨다운 기억과 저장 값을 비운다 */
export function resetMilitaryAlarmCooldownForTests(): void {
  lastPlayedAt = null;
  try {
    if (typeof window !== "undefined") {
      window.localStorage?.removeItem(MILITARY_ALARM_LAST_KEY);
    }
  } catch {
    // ignore
  }
}
