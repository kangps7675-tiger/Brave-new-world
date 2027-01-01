/**
 * 도착 알림음 — 새 속보나 새 데이터가 실제로 들어왔을 때만 나는 짧은 소리.
 *
 * 음원 파일을 받지 않고 Web Audio로 그 자리에서 만든다. 두 벌이 있다.
 *  - 데이터 알림(`playArrivalTick`): 40ms짜리 나무 막대 소리 하나와 반음 위의 짧은 울림.
 *    지구본을 보고 있는 사람에게 "뭔가 왔다"만 알리고 시선을 빼앗지 않는다.
 *  - Flash 경보음(`playArrivalVoice`): 위쪽 경보가 선 소식에만 난다. 지정학 속보는 4초 모스 «FLASH»
 *    전보음을, 그중 초긴급 지정학 속보(`lib/criticalMilitaryAlarm`)만 군용 비상경보
 *    (`/sounds/military-alarm.mp3`, 전역 30분 쿨다운)를 동시에, 거시경제·투자는 «차-칭» 입금음,
 *    폭락은 하강음, 급등은 올라가는 두 음(`lib/alertVoice`).
 *    어느 소리를 낼지는 `lib/alertSoundFamily`가 고른다.
 *
 * 규칙
 *  - 앱 음소거(cv-sound-enabled)를 따른다. 모션 줄이기는 번짐·펄스 모션에만 적용하고
 *    소리는 막지 않는다.
 *  - 브라우저가 AudioContext를 잠가 두면(사용자가 아직 화면을 만지지 않았다) 조용히
 *    건너뛰고 false. 에러도 콘솔도 남기지 않는다. 화면 표시는 그대로 뜬다.
 *  - 데이터 알림은 소리 쿨다운을 이 모듈이 혼자 지킨다. 여러 채널이 한꺼번에 도착해도 한 번만.
 *    경보음은 그 쿨다운을 이긴다 — 방금 데이터 알림이 울렸어도 경보는 들려야 한다.
 *  - 같은 경보(같은 id)는 한 번만 운다. 도착 감시와 화면 테두리가 같은 경보로 둘 다 부르기 때문이다.
 */

import {
  UPGRADE_VOICE_MASTER,
  playVoiceLayers,
  strikeAlertVoice,
  upgradeVoiceLayers,
  type AlertSoundFamily,
  type AlertSoundGrade,
  type UpgradeTier,
} from "@/lib/alertVoice";
import { preloadMilitaryAlarm } from "@/lib/militaryAlarmSound";
import { playCriticalMilitaryAlarm } from "@/lib/militaryAlarmCooldown";
import { readSoundEnabled } from "@/lib/soundPrefs";
import { isLandingSoundSuspended } from "@/lib/landingSoundGate";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { isEntrySoundGraceActive } from "@/lib/entrySoundGrace";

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

/** 이 이벤트들 중 하나가 오기 전까지 브라우저는 소리를 잠가 둔다 */
const WAKE_EVENTS = ["pointerdown", "keydown", "touchstart"] as const;

/**
 * 첫 사용자 동작에서 소리를 깨워 둔다. 이게 없으면 속보가 와도 AudioContext가 잠겨 있어
 * 화면만 번쩍이고 소리는 조용히 건너뛴다. 깨어난 것을 확인할 때까지 계속 시도하고,
 * 부른 쪽이 돌려받은 함수로 정리한다.
 */
export function armArrivalAudioWake(): () => void {
  if (typeof window === "undefined" || isMobileAudioBlocked()) return () => undefined;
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
/** 이미 소리를 낸 경보 id — 도착 감시와 화면 테두리가 같은 경보로 두 번 울리지 않게 */
const voicedAlertIds = new Set<string>();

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
  voicedAlertIds.clear();
  context = null;
}

/** 사용자 제스처 안에서 잠긴 AudioContext를 깨워 둔다 — 첫 도착음이 조용히 지나가지 않게 */
export function primeArrivalAudio(): void {
  // 모바일에서는 AudioContext를 아예 만들지 않는다(2026-12-21)
  if (isMobileAudioBlocked()) return;
  // 지정학 Flash 군용 비상경보 음원도 미리 받아 둔다 — 경보 순간 모스와 어긋나지 않게
  preloadMilitaryAlarm();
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

function canSound(nowMs: number = Date.now()): boolean {
  // 소리는 "모션 줄이기"의 대상이 아니다(2026-12-19) — 번짐·펄스 같은 움직임만 줄이고,
  // "알림이 왔다"는 소리는 음소거를 누르지 않은 한 낸다. 예전에는 OS의 모션 줄이기가 켜져
  // 있으면 도착 알림음이 통째로 꺼져 Flash 알림이 조용했다.
  // 모바일은 어떤 선호와도 상관없이 조용하다(2026-12-21).
  if (isMobileAudioBlocked()) return false;
  // 첫 진입 30초 유예(2026-12-29) — 자동으로 우는 도착음·경보음 전체를 잠시 막는다
  if (isEntrySoundGraceActive(nowMs)) return false;
  return !isLandingSoundSuspended() && readSoundEnabled();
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
  if (!canSound(nowMs)) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  if (!takeArrivalSoundSlot(nowMs)) return false;
  return strikeNotes(ctx, arrivalChimeNotes(), MASTER_GAIN);
}

/** 도착 경보음 직후에 같은 속보로 열리는 창이 타전음을 한 번 더 내지 않게 하는 간격 */
export const BREAKING_DISPATCH_QUIET_MS = 6_000;

/** 경보음이 방금(BREAKING_DISPATCH_QUIET_MS 안) 울렸으면 true */
export function arrivalBreakingRecentlyPlayed(nowMs: number = Date.now()): boolean {
  return lastBreakingAt != null && nowMs - lastBreakingAt < BREAKING_DISPATCH_QUIET_MS;
}

/** 이 경보 id로 이미 소리를 냈는가 */
export function alertVoiceAlreadyPlayed(alertId: string): boolean {
  return voicedAlertIds.has(alertId);
}

function rememberVoicedAlert(alertId: string): void {
  voicedAlertIds.add(alertId);
  if (voicedAlertIds.size > 60) {
    const first = voicedAlertIds.values().next().value;
    if (first != null) voicedAlertIds.delete(first);
  }
}

/**
 * Flash 경보음 하나를 낸다 — 데이터 알림의 쿨다운을 이긴다. 실제로 걸었거나 같은 경보로 이미 울렸으면 true.
 * 같은 8초 쿨다운 자체는 다시 채워, 이 소리 직후의 데이터 알림이 겹치지 않게 한다.
 */
export function playArrivalVoice(
  family: AlertSoundFamily,
  options: {
    grade?: AlertSoundGrade;
    nowMs?: number;
    alertId?: string | null;
    /** 초긴급 지정학 속보인가 — geo 모스와 함께 군용 비상경보를 울릴지 정한다 (기본 false: 모스만) */
    criticalMilitaryAlarm?: boolean;
  } = {},
): boolean {
  if (isMobileAudioBlocked()) return false;
  const nowMs = options.nowMs ?? Date.now();
  // 첫 진입 30초 유예(2026-12-29) — 막되, voiced 기록은 남기지 않고 그 순간 소비한다.
  // 부른 쪽(FlashAlertOverlay soundedRef · arrivalWatch)이 이번 건을 이미 처리했으므로
  // 유예가 끝나도 같은 경보가 뒤늦게 몰려 울리지 않는다.
  if (isEntrySoundGraceActive(nowMs)) return false;
  if (options.alertId && voicedAlertIds.has(options.alertId)) return true;
  if (!canSound(nowMs)) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  const grade = options.grade ?? "flash";
  if (!strikeAlertVoice(ctx, family, grade)) return false;
  // 초긴급 지정학 Flash — 4초 모스 «FLASH»와 군용 비상경보를 같은 순간에 겹쳐 울린다.
  // 일반 지정학 Flash는 모스만 울린다. 비상경보는 전역 30분 쿨다운을 `playCriticalMilitaryAlarm`이 지킨다.
  // 음원: "Military Alarm & Noise" by qubodup, CC0 / US Government Public Domain
  // https://freesound.org/people/qubodup/sounds/184357/ (공개 음원, 원본은 public/sounds/ATTRIBUTION.md)
  if (family === "geo" && grade === "flash" && options.criticalMilitaryAlarm === true) {
    playCriticalMilitaryAlarm(nowMs);
  }
  if (Number.isFinite(nowMs)) {
    lastPlayedAt = nowMs;
    lastBreakingAt = nowMs;
  }
  if (options.alertId) rememberVoicedAlert(options.alertId);
  return true;
}

/**
 * 경보급 속보가 지구본에 찍힐 때 나는 아주 짧은 위치 소리 — 사건의 경도에 따라 왼쪽·오른쪽으로 치우친다.
 * 음소거·모바일·잠긴 문맥·첫 진입 유예는 다른 경보음과 같은 문을 쓴다. 0.14초, 음량 0.05.
 */
export function playFxPanPing(pan: number, nowMs: number = Date.now()): boolean {
  if (isMobileAudioBlocked()) return false;
  if (isEntrySoundGraceActive(nowMs)) return false;
  if (!canSound(nowMs)) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  try {
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(880, t0 + 0.12);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.05, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
    osc.connect(gain);
    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }
    osc.start(t0);
    osc.stop(t0 + 0.16);
    lastPlayedAt = nowMs;
    return true;
  } catch {
    return false;
  }
}

/**
 * 판정 승급음 — 배지가 올라간 순간 도장 소리를 낸다. 음소거·모바일·잠긴 문맥은 `playArrivalVoice`와 같은 문을 쓴다.
 * 쿨다운은 두지 않는다. 같은 순간에 여러 건이 오르는 일은 화면 쪽 대기열이 한 건씩 세운다.
 */
export function playVerdictUpgradeVoice(tier: UpgradeTier): boolean {
  if (isMobileAudioBlocked()) return false;
  if (!canSound()) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  return playVoiceLayers(ctx, upgradeVoiceLayers(tier), UPGRADE_VOICE_MASTER[tier]);
}

/** 지정학 속보 모스 경보음 — `playArrivalVoice("geo")`와 같다. 군용 비상경보는 초긴급일 때만 따로 울린다 */
export function playArrivalBreaking(nowMs: number = Date.now()): boolean {
  return playArrivalVoice("geo", { nowMs });
}
