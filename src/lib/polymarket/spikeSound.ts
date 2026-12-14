/**
 * 급등·급락 알림음 — Web Audio로 그 자리에서 만든다.
 *
 * 음원 파일을 받아 오지 않으므로 첫 알림이 늦지 않고, 라이선스도 붙지 않는다.
 * 급등은 밝게 올라가는 세 음, 급락은 낮게 내려가는 두 음. 두 소리는 첫 음부터 다르고
 * 방향도 반대라, 화면을 보지 않아도 어느 쪽인지 알 수 있다.
 *
 * 브라우저는 사용자가 화면을 만지기 전까지 AudioContext를 잠가 둔다. 잠겨 있으면
 * 소리만 조용히 건너뛰고 콘솔에는 아무것도 남기지 않는다. 알림이 안 났다고 앱이
 * 깨지면 안 되고, 유저에게 "소리를 켜세요"라고 물을 일도 아니다.
 */

import { readSpikeSoundEnabled } from "@/lib/polymarket/spikePrefs";
import { readSoundEnabled } from "@/lib/soundPrefs";

export type SpikeChimeKind = "spike" | "drop";

export type ChimeNote = {
  /** Hz */
  freq: number;
  /** 소리 시작까지의 지연 (ms) */
  atMs: number;
  durationMs: number;
  /** 음 하나의 상대 크기 (0~1) */
  gain: number;
};

/** 한 알림음의 전체 길이 */
export const SPIKE_CHIME_MS = 620;

/** 여러 마켓이 한꺼번에 움직여도 소리가 겹치지 않게 두는 간격 */
export const SPIKE_SOUND_COOLDOWN_MS = 2_500;

/** 기본 음량 — 지구본 위 환경음보다 살짝 위, 놀라게 하지는 않을 만큼 */
const MASTER_GAIN = 0.18;

/**
 * 급등: G5 → B5 → E6, 밝게 올라간다.
 * 급락: E♭4 → B♭3, 낮게 내려간다. 마지막 음을 길게 두어 "내려앉는" 느낌을 낸다.
 */
export function spikeChimeNotes(kind: SpikeChimeKind): ChimeNote[] {
  if (kind === "spike") {
    return [
      { freq: 783.99, atMs: 0, durationMs: 150, gain: 0.55 },
      { freq: 987.77, atMs: 105, durationMs: 165, gain: 0.6 },
      { freq: 1318.51, atMs: 215, durationMs: 370, gain: 0.62 },
    ];
  }
  return [
    { freq: 311.13, atMs: 0, durationMs: 210, gain: 0.6 },
    { freq: 233.08, atMs: 175, durationMs: 430, gain: 0.66 },
  ];
}

let context: AudioContext | null = null;
let lastPlayedAt: number | null = null;

function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 잠긴 AudioContext를 사용자 제스처 안에서 깨워 둔다 — 첫 알림이 조용히 지나가지 않게 */
export function primeSpikeAudio(): void {
  const Ctor = audioContextCtor();
  if (!Ctor) return;
  try {
    context = context ?? new Ctor();
    if (context.state !== "running") void context.resume().catch(() => undefined);
  } catch {
    context = null;
  }
}

/** 쿨다운 자리 — 통과하면 true. 모듈 수준 상태라 연속 알림이 서로를 안다 */
export function takeSpikeSoundSlot(nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  if (lastPlayedAt != null && nowMs - lastPlayedAt < SPIKE_SOUND_COOLDOWN_MS) return false;
  lastPlayedAt = nowMs;
  return true;
}

/** 테스트·세션 초기화용 */
export function resetSpikeSoundSlot(): void {
  lastPlayedAt = null;
}

/**
 * 알림음 하나를 재생한다. 실제로 소리를 걸었으면 true.
 *
 * - 앱 전체 음소거(cv-sound-enabled) 또는 급변 알림음 끄기면 조용히 false
 * - AudioContext가 잠겨 있으면 깨워만 보고 false (에러를 던지지 않는다)
 * - `force`가 아니면 쿨다운 안의 두 번째 알림은 건너뛴다
 */
export function playSpikeChime(kind: SpikeChimeKind, options: { force?: boolean } = {}): boolean {
  if (!readSoundEnabled() || !readSpikeSoundEnabled()) return false;
  if (!options.force && !takeSpikeSoundSlot(Date.now())) return false;

  const Ctor = audioContextCtor();
  if (!Ctor) return false;

  try {
    context = context ?? new Ctor();
    if (context.state !== "running") {
      // 자동재생 잠금 — 다음 제스처나 다음 알림에서 다시 시도한다
      void context.resume().catch(() => undefined);
      return false;
    }
    const ctx = context;
    const start = ctx.currentTime + 0.01;
    for (const note of spikeChimeNotes(kind)) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = start + note.atMs / 1000;
      const peak = Math.max(0.0001, MASTER_GAIN * note.gain);
      const end = at + note.durationMs / 1000;

      osc.type = kind === "spike" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(note.freq, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(end + 0.02);
    }
    return true;
  } catch {
    // 오디오 장치가 없거나 브라우저가 막은 경우 — 알림 카드는 그대로 뜬다
    return false;
  }
}
