/**
 * 터미널 전술음 3종 — Web Audio로 그 자리에서 합성한다.
 *
 * 음원 파일을 받지 않으므로 첫 소리가 늦지 않고 비용도 없다.
 *  - 비행→착지(Lock-on) 틱: 35ms 동안 살짝 올라가는 레이더 록온 «핍» (`playLockOnTick`)
 *  - 교차 조건 경보(If-This-Then-Ping): 두 음으로 또렷하게 확인 (`playConditionalAlertSound`)
 *  - 신규 고래($50K+) · Squawk 7700 · UKMTO 최초 포착: 낮고 짧은 소나/무전 비프 (`playNewIntakeBeep`)
 *
 * 모두 앱 음소거(`cv-sound-enabled`)를 따른다. AudioContext가 없거나(SSR·헤드리스) 아직
 * 잠겨 있으면 조용히 false를 돌려주고 에러·콘솔을 남기지 않는다.
 * 신규 포착 비프만은 세 갈래(고래·7700·UKMTO)가 함께 쓰는 15초 전역 쿨다운을 둔다 —
 * 같은 순간에 여러 소스가 터져도 한 번만 들리게.
 */

import { readSoundEnabled } from "@/lib/soundPrefs";
import { isLandingSoundSuspended } from "@/lib/landingSoundGate";
import type { NewIntakeKind } from "@/lib/tacticalIntake";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { isEntrySoundGraceActive } from "@/lib/entrySoundGrace";

export type TacticalNote = {
  /** Hz */
  freq: number;
  /** 소리 시작까지의 지연 (ms) */
  atMs: number;
  durationMs: number;
  /** 음 하나의 상대 크기 (0~1) */
  gain: number;
  type?: OscillatorType;
  /** 있으면 소리 동안 이 주파수로 미끄러진다 — 록온 핍의 상승감 */
  toFreq?: number;
};

/** 비행→착지 록온 틱 길이 — 이보다 길면 «삐»로 들리고 짧으면 클릭음이 된다 */
export const LOCK_ON_TICK_MS = 35;

/** 신규 고래·7700·UKMTO 비프의 전역 쿨다운 — 이 안에 다른 신규 건이 와도 한 번만 */
export const NEW_INTAKE_COOLDOWN_MS = 15_000;

/** 교차 조건 경보 이중 확인음이 끝나는 시간 */
export const CONDITIONAL_ALERT_CHIME_MS = 320;

/** 신규 포착 비프 한 번의 길이 */
export const NEW_INTAKE_BEEP_MS = 120;

/** 록온 핍 — 35ms, E6에서 G6으로 살짝 올라가는 짧은 상승음 */
export function lockOnTickNotes(): TacticalNote[] {
  return [{ freq: 1046.5, toFreq: 1568, atMs: 0, durationMs: LOCK_ON_TICK_MS, gain: 0.075, type: "triangle" }];
}

/** 교차 조건 경보 — G5 → D6 두 음으로 «조건이 맞았다»를 또렷하게 확인한다 */
export function conditionalAlertNotes(): TacticalNote[] {
  return [
    { freq: 783.99, atMs: 0, durationMs: 130, gain: 0.13, type: "triangle" },
    { freq: 1174.66, atMs: 150, durationMs: 170, gain: 0.15, type: "triangle" },
  ];
}

/** 신규 포착 비프 — 낮은 A4에서 살짝 내려앉는 소나/무전 핑. 배경처럼 얕게 들린다 */
export function newIntakeBeepNotes(): TacticalNote[] {
  return [{ freq: 440, toFreq: 392, atMs: 0, durationMs: NEW_INTAKE_BEEP_MS, gain: 0.065, type: "sine" }];
}

let context: AudioContext | null = null;
let lastNewIntakeAt: number | null = null;

function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 잠긴 AudioContext를 사용자 제스처 안에서 깨워 둔다 — 첫 록온 틱이 조용히 지나가지 않게 */
export function primeTacticalAudio(): void {
  if (isMobileAudioBlocked()) return;
  const Ctor = audioContextCtor();
  if (!Ctor) return;
  try {
    context = context ?? new Ctor();
    if (context.state !== "running") void context.resume().catch(() => undefined);
  } catch {
    context = null;
  }
}

/**
 * 지금 소리를 걸 수 있는 AudioContext. 잠겨 있으면 깨워만 보고 null.
 * 이 검사를 쿨다운보다 먼저 해야 한다 — 소리를 못 걸었는데 쿨다운을 쓰면
 * 다음 신규 건이 조용히 지나간다.
 */
function liveContext(): AudioContext | null {
  const Ctor = audioContextCtor();
  if (!Ctor) return null;
  try {
    context = context ?? new Ctor();
    if (context.state !== "running") {
      void context.resume().catch(() => undefined);
      return null;
    }
    return context;
  } catch {
    return null;
  }
}

/** 테스트·세션 초기화용 — 만들어 둔 AudioContext와 쿨다운까지 비운다 */
export function resetTacticalSounds(): void {
  context = null;
  lastNewIntakeAt = null;
}

/** 신규 포착 비프 쿨다운 자리 — 통과하면 true. 모듈 수준이라 세 갈래가 함께 쓴다 */
export function newIntakeBeepReady(nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  return lastNewIntakeAt == null || nowMs - lastNewIntakeAt >= NEW_INTAKE_COOLDOWN_MS;
}

/** 소리 한 벌을 건다 — 음 하나하나가 짧은 포락선을 갖는다. 걸었으면 true */
function strikeTacticalNotes(ctx: AudioContext, notes: readonly TacticalNote[]): boolean {
  try {
    const start = ctx.currentTime + 0.005;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = start + note.atMs / 1000;
      const end = at + note.durationMs / 1000;
      const peak = Math.max(0.0001, note.gain);

      osc.type = note.type ?? "triangle";
      osc.frequency.setValueAtTime(note.freq, at);
      if (note.toFreq != null && note.toFreq !== note.freq) {
        osc.frequency.exponentialRampToValueAtTime(note.toFreq, end);
      }
      gain.gain.setValueAtTime(0.0001, at);
      // 어택을 3~4ms로 좁힌다 — 늘어지면 «핍»이 아니라 «웅»이 된다
      gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.004, note.durationMs / 1000 / 2));
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(end + 0.01);
    }
    return true;
  } catch {
    // 오디오 장치가 없거나 브라우저가 막은 경우 — 화면 동작은 그대로다
    return false;
  }
}

/** 비행→착지 록온 틱. 실제로 소리를 걸었으면 true */
export function playLockOnTick(): boolean {
  if (isMobileAudioBlocked()) return false;
  if (isEntrySoundGraceActive()) return false;
  if (isLandingSoundSuspended() || !readSoundEnabled()) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  return strikeTacticalNotes(ctx, lockOnTickNotes());
}

/** 교차 조건 경보 이중 확인음. 실제로 소리를 걸었으면 true */
export function playConditionalAlertSound(): boolean {
  if (isMobileAudioBlocked()) return false;
  if (isEntrySoundGraceActive()) return false;
  if (isLandingSoundSuspended() || !readSoundEnabled()) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  return strikeTacticalNotes(ctx, conditionalAlertNotes());
}

/**
 * 신규 고래($50K+)·7700·UKMTO 최초 포착 비프. 실제로 소리를 걸었으면 true.
 *
 * - 음소거·AudioContext 없음/잠김 → false (쿨다운을 쓰지 않는다)
 * - 15초 안의 두 번째 비프(어느 갈래든) → false
 */
export function playNewIntakeBeep(options: { kind?: NewIntakeKind; nowMs?: number } = {}): boolean {
  if (isMobileAudioBlocked()) return false;
  if (isEntrySoundGraceActive(options.nowMs ?? Date.now())) return false;
  if (isLandingSoundSuspended() || !readSoundEnabled()) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  const nowMs = options.nowMs ?? Date.now();
  if (!newIntakeBeepReady(nowMs)) return false;
  if (!strikeTacticalNotes(ctx, newIntakeBeepNotes())) return false;
  lastNewIntakeAt = nowMs;
  return true;
}
