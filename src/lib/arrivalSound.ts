/**
 * 도착 알림음 — 새 속보나 새 데이터가 실제로 들어왔을 때만 나는 짧은 두 음.
 *
 * 음원 파일을 받지 않고 Web Audio로 그 자리에서 만든다. 40ms짜리 나무 막대 소리 하나와
 * 그보다 반음 위의 짧은 울림 하나. 알림음(급변)보다 훨씬 낮은 음량이라, 지구본을 보고
 * 있는 사람에게 "뭔가 왔다"만 알리고 시선을 빼앗지 않는다.
 *
 * 규칙
 *  - 앱 음소거(cv-sound-enabled)와 모션 줄이기를 모두 따른다. 움직임을 줄이려는 사람에게
 *    소리로 놀라게 하지 않는다.
 *  - 브라우저가 AudioContext를 잠가 두면(사용자가 아직 화면을 만지지 않았다) 조용히
 *    건너뛰고 false. 에러도 콘솔도 남기지 않는다. 화면 표시는 그대로 뜬다.
 *  - 소리 쿨다운은 이 모듈이 혼자 지킨다. 여러 채널이 한꺼번에 도착해도 한 번만 울린다.
 */

import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { readSoundEnabled } from "@/lib/soundPrefs";

export type ArrivalNote = {
  /** Hz */
  freq: number;
  /** 소리 시작까지의 지연 (ms) */
  atMs: number;
  durationMs: number;
  /** 음 하나의 상대 크기 (0~1) */
  gain: number;
};

/** 두 음이 끝나는 시간 */
export const ARRIVAL_CHIME_MS = 210;

/** 소리끼리 겹치지 않게 두는 간격 — 데이터 폴링은 몇 초마다 돌기 때문에 이 정도는 필요하다 */
export const ARRIVAL_SOUND_COOLDOWN_MS = 8_000;

/** 기본 음량 — 급변 알림음(0.18)보다 낮게. 배경음으로만 들리는 크기 */
const MASTER_GAIN = 0.11;

/**
 * `탁` 하고 짧게 내려앉는 첫 음, 살짝 올라가며 여운을 남기는 둘째 음.
 * 둘째 음을 완전5도 위에 두어 "도착"의 방향감만 준다. 멜로디는 만들지 않는다.
 */
export function arrivalChimeNotes(): ArrivalNote[] {
  return [
    { freq: 659.25, atMs: 0, durationMs: 60, gain: 0.5 },
    { freq: 987.77, atMs: 70, durationMs: 125, gain: 0.42 },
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

/** 쿨다운 자리 — 통과하면 true. 소리를 못 걸었을 때는 부르지 않는다 */
export function takeArrivalSoundSlot(nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  if (lastPlayedAt != null && nowMs - lastPlayedAt < ARRIVAL_SOUND_COOLDOWN_MS) return false;
  lastPlayedAt = nowMs;
  return true;
}

/** 테스트·세션 초기화용 */
export function resetArrivalSound(): void {
  lastPlayedAt = null;
  context = null;
}

/** 사용자 제스처 안에서 잠긴 AudioContext를 깨워 둔다 — 첫 도착음이 조용히 지나가지 않게 */
export function primeArrivalAudio(): void {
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
 * 도착음 하나를 재생한다. 실제로 소리를 걸었으면 true.
 *
 * - 음소거·모션 줄이기면 조용히 false
 * - AudioContext가 잠겨 있으면 깨워만 보고 false (쿨다운도 쓰지 않는다 — 다음 도착에서 다시 시도)
 */
export function playArrivalTick(nowMs: number = Date.now()): boolean {
  if (!readSoundEnabled()) return false;
  if (prefersReducedMotion()) return false;

  const Ctor = audioContextCtor();
  if (!Ctor) return false;

  let ctx: AudioContext;
  try {
    context = context ?? new Ctor();
    ctx = context;
    if (ctx.state !== "running") {
      void ctx.resume().catch(() => undefined);
      return false;
    }
  } catch {
    return false;
  }

  if (!takeArrivalSoundSlot(nowMs)) return false;

  try {
    const start = ctx.currentTime + 0.01;
    for (const note of arrivalChimeNotes()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = start + note.atMs / 1000;
      const end = at + note.durationMs / 1000;
      const peak = Math.max(0.0001, MASTER_GAIN * note.gain);

      osc.type = note.freq > 900 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(note.freq, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(end + 0.02);
    }
    return true;
  } catch {
    // 오디오 장치가 없거나 브라우저가 막은 경우 — 화면 표시는 그대로 뜬다
    return false;
  }
}
