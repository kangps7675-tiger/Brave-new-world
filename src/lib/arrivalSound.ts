/**
 * 도착 알림음 — 새 속보나 새 데이터가 실제로 들어왔을 때만 나는 짧은 두 음.
 *
 * 음원 파일을 받지 않고 Web Audio로 그 자리에서 만든다. 두 벌이 있다.
 *  - 데이터 알림(`playArrivalTick`): 40ms짜리 나무 막대 소리 하나와 반음 위의 짧은 울림.
 *    지구본을 보고 있는 사람에게 "뭔가 왔다"만 알리고 시선을 빼앗지 않는다.
 *  - 속보 알림(`playArrivalBreaking`): 전신 키 소리. 탁 탁 탁 뚜-. 속보는 지금
 *    읽어야 하는 것이라 데이터 알림보다 확실히 높고 길다. 다만 급변 알림음(0.24)보다는
 *    아래에 둔다 — 폴리마켓 급변 카드가 화면을 잡을 때 속보음이 그 위를 덮으면 안 된다.
 *
 * 규칙
 *  - 앱 음소거(cv-sound-enabled)를 따른다. 모션 줄이기는 번짐·펄스 모션에만 적용하고
 *    소리는 막지 않는다.
 *  - 브라우저가 AudioContext를 잠가 두면(사용자가 아직 화면을 만지지 않았다) 조용히
 *    건너뛰고 false. 에러도 콘솔도 남기지 않는다. 화면 표시는 그대로 뜬다.
 *  - 데이터 알림은 소리 쿨다운을 이 모듈이 혼자 지킨다. 여러 채널이 한꺼번에 도착해도 한 번만.
 *    속보 알림은 그 쿨다운을 이긴다 — 방금 데이터 알림이 울렸어도 속보는 읽어야 한다.
 */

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

/** 속보 두 음이 끝나는 시간 — 데이터 알림보다 살짝 길다 */
export const ARRIVAL_BREAKING_MS = 500;

/** 소리끼리 겹치지 않게 두는 간격 — 데이터 폴링은 몇 초마다 돌기 때문에 이 정도는 필요하다 */
export const ARRIVAL_SOUND_COOLDOWN_MS = 8_000;

/** 기본 음량 — 급변 알림음(0.18)보다 낮게. 배경음으로만 들리는 크기 */
const MASTER_GAIN = 0.11;

/** 속보 음량 — 데이터 알림보다 확실히 위, 급변 알림음(0.24)보다는 아래 */
const BREAKING_GAIN = 0.21;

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

/**
 * 속보 전보음 — 전신 키를 치는 소리. 짧게 세 번 두드리고(탁 탁 탁) 길게 한 번 늘인다(뚜-).
 * 세 번은 같은 높이로 또박또박, 마지막만 한 음 올려 "전문이 끝났다"는 느낌을 준다.
 * 멜로디가 아니라 신호라서, 첫 박자부터 알림이라는 것이 들린다.
 */
export function arrivalBreakingNotes(): ArrivalNote[] {
  return [
    { freq: 1174.66, atMs: 0, durationMs: 55, gain: 0.7 },
    { freq: 1174.66, atMs: 90, durationMs: 55, gain: 0.7 },
    { freq: 1174.66, atMs: 180, durationMs: 55, gain: 0.7 },
    { freq: 1396.91, atMs: 290, durationMs: 200, gain: 0.78 },
  ];
}

/** 이 이벤트들 중 하나가 오기 전까지 브라우저는 소리를 잠가 둔다 */
const WAKE_EVENTS = ["pointerdown", "keydown", "touchstart"] as const;

/**
 * 첫 사용자 동작에서 소리를 깨워 둔다. 이게 없으면 속보가 와도 AudioContext가 잠겨 있어
 * 화면만 번쩍이고 소리는 조용히 건너뛴다. 깨어난 것을 확인할 때까지 계속 시도하고,
 * 부른 쪽이 돌려받은 함수로 정리한다.
 */
export function armArrivalAudioWake(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const stop = () => {
    for (const name of WAKE_EVENTS) window.removeEventListener(name, wake);
  };
  const wake = () => {
    primeArrivalAudio();
    if (context?.state === "running") stop();
  };
  for (const name of WAKE_EVENTS) window.addEventListener(name, wake, { passive: true });
  return stop;
}

let context: AudioContext | null = null;
let lastPlayedAt: number | null = null;
let lastBreakingAt: number | null = null;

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
  lastBreakingAt = null;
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

/** 소리 한 벌을 건다 — 음 하나하나가 짧은 포락선을 갖는다. 걸었으면 true. */
function strikeNotes(ctx: AudioContext, notes: ArrivalNote[], master: number): boolean {
  try {
    const start = ctx.currentTime + 0.01;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = start + note.atMs / 1000;
      const end = at + note.durationMs / 1000;
      const peak = Math.max(0.0001, master * note.gain);

      osc.type = note.freq > 900 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(note.freq, at);
      gain.gain.setValueAtTime(0.0001, at);
      // 어택을 5ms로 좁힌다 — 늘어지면 "웅" 하고 울리고, 짧으면 "탁" 하고 때린다
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.005);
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

function canSound(): boolean {
  // 소리는 "모션 줄이기"의 대상이 아니다(2026-12-19) — 번짐·펄스 같은 움직임만 줄이고,
  // "알림이 왔다"는 소리는 음소거를 누르지 않은 한 낸다. 예전에는 OS의 모션 줄이기가 켜져
  // 있으면 도착 알림음이 통째로 꺼져 Flash 알림이 조용했다.
  return readSoundEnabled();
}

/**
 * 지금 소리를 걸 수 있는 AudioContext. 잠겨 있으면 깨워만 보고 null.
 * 이 검사를 쿨다운보다 먼저 해야 한다 — 소리를 못 걸었는데 쿨다운을 쓰면
 * 다음 도착(화면을 막 만진 직후)이 조용히 지나간다.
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

/**
 * 데이터 도착음 하나를 재생한다. 실제로 소리를 걸었으면 true.
 *
 * - 음소거·모션 줄이기면 조용히 false
 * - AudioContext가 잠겨 있으면 깨워만 보고 false (쿨다운도 쓰지 않는다 — 다음 도착에서 다시 시도)
 */
export function playArrivalTick(nowMs: number = Date.now()): boolean {
  if (!canSound()) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  if (!takeArrivalSoundSlot(nowMs)) return false;
  return strikeNotes(ctx, arrivalChimeNotes(), MASTER_GAIN);
}

/**
 * 속보 도착음 — 데이터 알림의 쿨다운을 이긴다.
 * 같은 8초 쿨다운 자체는 다시 채워, 이 소리 직후의 데이터 알림이 겹치지 않게 한다.
 */
/** 도착 속보음 직후에 같은 속보로 열리는 창이 타전음을 한 번 더 내지 않게 하는 간격 */
export const BREAKING_DISPATCH_QUIET_MS = 6_000;

/** 속보 도착음이 방금(BREAKING_DISPATCH_QUIET_MS 안) 울렸으면 true */
export function arrivalBreakingRecentlyPlayed(nowMs: number = Date.now()): boolean {
  return lastBreakingAt != null && nowMs - lastBreakingAt < BREAKING_DISPATCH_QUIET_MS;
}

export function playArrivalBreaking(nowMs: number = Date.now()): boolean {
  if (!canSound()) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  if (Number.isFinite(nowMs)) {
    lastPlayedAt = nowMs;
    lastBreakingAt = nowMs;
  }
  return strikeNotes(ctx, arrivalBreakingNotes(), BREAKING_GAIN);
}
