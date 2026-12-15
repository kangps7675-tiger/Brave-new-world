/**
 * 급등·급락 알림음 — Web Audio로 그 자리에서 만든다.
 *
 * 음원 파일을 받아 오지 않으므로 첫 알림이 늦지 않고, 라이선스도 붙지 않는다.
 * 급등은 밝게 올라가는 세 음, 급락은 낮게 내려가는 두 음. 두 소리는 첫 음부터 다르고
 * 방향도 반대라, 화면을 보지 않아도 어느 쪽인지 알 수 있다. 음량과 어택은 "배경음"이 아니라
 * "경보" 쪽으로 옮겼다 — 화면이 번쩍이는 순간 소리도 같이 때려야 하나의 사건으로 읽힌다.
 *
 * 브라우저는 사용자가 화면을 만지기 전까지 AudioContext를 잠가 둔다. 잠겨 있으면
 * 소리만 조용히 건너뛰고 콘솔에는 아무것도 남기지 않는다. 알림이 안 났다고 앱이
 * 깨지면 안 되고, 유저에게 "소리를 켜세요"라고 물을 일도 아니다.
 */

import { readSpikeSoundEnabled } from "@/lib/polymarket/spikePrefs";
import { readSoundEnabled } from "@/lib/soundPrefs";

export type SpikeChimeKind = "spike" | "drop";

export type TickDirection = "up" | "down";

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

/** 큰 급변의 알림음 길이 — 같은 소리를 한 번 더, 반음 넘게 치우쳐서 */
export const SPIKE_URGENT_MS = 1_250;

/** 여러 마켓이 한꺼번에 움직여도 소리가 겹치지 않게 두는 간격 */
export const SPIKE_SOUND_COOLDOWN_MS = 2_500;

/**
 * 미세 호가 틱 — 창을 열어 둔 동안 확률이 한 칸씩 움직일 때 나는 소리.
 *
 * 급변 알림음과 같은 스위치를 따르지만 성격은 다르다. 알림음은 "지금 봐야 한다"이고,
 * 틱은 애초에 보고 있는 사람에게 "값이 움직였다"만 알려 주는 배경음이라 짧고 낮다.
 * 30ms, 급변 알림음의 4할 아래 음량, 1.5초에 한 번. 이 세 가지가 없으면 지직거리는
 * 잡음이 되어 창을 닫게 만든다.
 */

/** 틱 한 번의 길이 — 25~35ms 안. 이보다 길면 박자가 늘어지고 짧으면 클릭음이 된다 */
export const TICK_CHIME_MS = 30;

/** 틱 사이 최소 간격 — 연속 체결이 몰려도 1.5초에 한 번만 */
export const TICK_SOUND_COOLDOWN_MS = 1_500;

/** 이만큼(%p) 넘게 움직여야 틱을 울린다 — 화면에 0.1%p로 찍히는 한 칸 */
export const TICK_MIN_DELTA_PP = 0.1;

/** 급변 알림음이 끝나고 이만큼은 틱을 참는다 — 두 소리가 겹치면 알림음이 뭉개진다 */
export const TICK_AFTER_SPIKE_HOLD_MS = SPIKE_CHIME_MS + 500;

/** 틱 음량 — 급변 알림음의 최대치(0.24 × 0.66 ≒ 0.16)보다 훨씬 아래 */
const TICK_GAIN = 0.045;

/** 상승은 살짝 맑게, 하락은 살짝 가라앉게 */
const TICK_FREQ: Record<TickDirection, number> = { up: 1_050, down: 620 };

/**
 * 기본 음량 — 이제 "놀라게 하지 않을 만큼"이 아니라 "확실히 고개를 돌리게"다.
 * 0.18 → 0.24. 0.3을 넘기면 헤드폰에서 찌르고, 0.2 아래면 지구본 환경음에 묻힌다.
 */
const MASTER_GAIN = 0.24;

/** 큰 급변 음량 — 0.3 아래. 넘으면 헤드폰에서 찌른다 */
const URGENT_GAIN = 0.27;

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

/**
 * 큰 급변의 긴박한 소리 — 평소 소리를 한 번 더 두드린다. 두 번째는 급등이면 한 음 높이,
 * 급락이면 한 음 낮게 어긋나서 "더 간다"는 쪽이 귀에 남는다. 한 번 울리고 끝나는 소리와
 * 달리 반복이 있어 놓치기 어렵다.
 */
export function spikeUrgentNotes(kind: SpikeChimeKind): ChimeNote[] {
  const base = spikeChimeNotes(kind);
  const shift = kind === "spike" ? 1.122 : 0.891;
  const echoAt = 620;
  return [
    ...base,
    ...base.map((note) => ({ ...note, freq: note.freq * shift, atMs: note.atMs + echoAt, gain: Math.min(1, note.gain * 1.15) })),
  ];
}

/**
 * 공습 사이렌 — 급변 알림음 밑에 깔리는 낮은 울음. 700Hz 둘레에서 올랐다 내려오는 한 번의 파도다.
 * 방향은 위의 알림음이 말하고, 사이렌은 "큰 일"이라는 긴박감만 보탠다. 그래서 알림음보다 훨씬 작게
 * (알림음 최대치의 3할 아래) 깔고, 시작과 끝은 천천히 줄여 소리가 뚝 끊기지 않게 한다.
 */
export const SIREN_GAIN = 0.07;
export function sirenSweep(urgent: boolean): { lowHz: number; highHz: number; durationMs: number } {
  return { lowHz: 520, highHz: 880, durationMs: urgent ? SPIKE_URGENT_MS : 900 };
}

/** 틱 한 음 — 방향에 따라 높낮이만 바뀌고 길이·음량은 같다 */
export function tickChimeNote(direction: TickDirection): { freq: number; durationMs: number; gain: number } {
  return { freq: TICK_FREQ[direction], durationMs: TICK_CHIME_MS, gain: TICK_GAIN };
}

/**
 * 두 확률(%) 사이의 움직임이 틱을 울릴 만한가.
 *
 * 값은 0~100 스케일의 퍼센트다. 화면에 0.1%p로 찍히는 한 칸을 기준으로 두어,
 * 사용자가 숫자에서 본 변화와 소리가 어긋나지 않게 맞췄다.
 */
export function tickDirectionBetween(prevPct: number | null, nextPct: number | null): TickDirection | null {
  if (prevPct == null || nextPct == null) return null;
  if (!Number.isFinite(prevPct) || !Number.isFinite(nextPct)) return null;
  // 0.1%p 차이는 2진수로 딱 떨어지지 않는다(0.501 × 100 - 50 = 0.09999…). 네 자리에서
  // 반올림해 화면에 적히는 %p와 같은 기준으로 본다 — 0.1%p가 0.0999…로 빠지지 않게
  const delta = Math.round((nextPct - prevPct) * 10_000) / 10_000;
  if (Math.abs(delta) < TICK_MIN_DELTA_PP) return null;
  return delta > 0 ? "up" : "down";
}

/** 틱 기준선 — 어느 마켓을 어느 확률에서 보고 있는가 */
export type TickWatchState = { marketId: string | null; pct: number | null };

/** 기준선을 버린다 — 창을 닫거나 소리를 끄면 다음 첫 값부터 다시 잡는다 */
export function resetTickWatch(): TickWatchState {
  return { marketId: null, pct: null };
}

/**
 * 기준선 한 칸 전진.
 *
 * 창에 들어온 첫 값은 기준선으로만 남기고 소리를 내지 않는다. 방향이 정해진 움직임이
 * 생길 때만 기준선을 옮기므로, 0.05%p씩 흘러가다 0.1%p를 넘긴 순간에도 소리가 난다.
 * 마켓이 바뀌면 기준선을 새로 잡는다(다른 사안의 값 차이를 틱으로 울리면 엉뚱한 신호다).
 */
export function stepTickWatch(
  state: TickWatchState,
  input: { marketId: string | null; pct: number | null },
): { state: TickWatchState; direction: TickDirection | null } {
  const { marketId, pct } = input;
  if (pct == null || !Number.isFinite(pct)) return { state, direction: null };
  if (state.marketId !== marketId || state.pct == null) {
    return { state: { marketId, pct }, direction: null };
  }
  const direction = tickDirectionBetween(state.pct, pct);
  if (direction == null) return { state, direction: null };
  return { state: { marketId, pct }, direction };
}

let context: AudioContext | null = null;
let lastPlayedAt: number | null = null;
let lastSpikeSoundedAt: number | null = null;
let lastTickAt: number | null = null;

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

/** 급변 알림음이 실제로 울린 직후인가 — 틱이 그 위에 겹치지 않게 확인하는 자리 */
export function spikeChimeJustPlayed(nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  return lastSpikeSoundedAt != null && nowMs - lastSpikeSoundedAt < TICK_AFTER_SPIKE_HOLD_MS;
}

/** 틱 자리 — 통과하면 true. 알림음이 방금 울렸거나 쿨다운 안이면 false */
export function takeTickSoundSlot(nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  if (spikeChimeJustPlayed(nowMs)) return false;
  if (lastTickAt != null && nowMs - lastTickAt < TICK_SOUND_COOLDOWN_MS) return false;
  lastTickAt = nowMs;
  return true;
}

/** 테스트·세션 초기화용 — 쿨다운 두 벌과 만들어 둔 AudioContext까지 함께 비운다 */
export function resetPolymarketSound(): void {
  lastPlayedAt = null;
  lastSpikeSoundedAt = null;
  lastTickAt = null;
  context = null;
}

/**
 * 알림음 하나를 재생한다. 실제로 소리를 걸었으면 true.
 *
 * - 앱 전체 음소거(cv-sound-enabled) 또는 급변 알림음 끄기면 조용히 false
 * - AudioContext가 잠겨 있으면 깨워만 보고 false (에러를 던지지 않는다)
 * - `force`가 아니면 쿨다운 안의 두 번째 알림은 건너뛴다
 */
export function playSpikeChime(kind: SpikeChimeKind, options: { force?: boolean; urgent?: boolean } = {}): boolean {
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
    for (const note of options.urgent ? spikeUrgentNotes(kind) : spikeChimeNotes(kind)) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = start + note.atMs / 1000;
      const peak = Math.max(0.0001, (options.urgent ? URGENT_GAIN : MASTER_GAIN) * note.gain);
      const end = at + note.durationMs / 1000;

      osc.type = kind === "spike" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(note.freq, at);
      gain.gain.setValueAtTime(0.0001, at);
      // 어택 5ms — 짧을수록 "탁" 하고 때리는 소리가 된다
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(end + 0.02);
    }
    {
      const { lowHz, highHz, durationMs } = sirenSweep(Boolean(options.urgent));
      const sirenEnd = start + durationMs / 1000;
      const siren = ctx.createOscillator();
      const sirenGain = ctx.createGain();
      siren.type = "sine";
      siren.frequency.setValueAtTime(lowHz, start);
      // 큰 급변은 파도가 두 번 — 올랐다 내려오기를 한 번 더 한다
      const waves = options.urgent ? 2 : 1;
      for (let i = 0; i < waves; i += 1) {
        const t1 = start + ((sirenEnd - start) * (i + 0.5)) / waves;
        const t2 = start + ((sirenEnd - start) * (i + 1)) / waves;
        siren.frequency.linearRampToValueAtTime(highHz, t1);
        siren.frequency.linearRampToValueAtTime(lowHz, t2);
      }
      sirenGain.gain.setValueAtTime(0.0001, start);
      sirenGain.gain.exponentialRampToValueAtTime(SIREN_GAIN, start + 0.12);
      sirenGain.gain.setValueAtTime(SIREN_GAIN, Math.max(start + 0.12, sirenEnd - 0.2));
      sirenGain.gain.exponentialRampToValueAtTime(0.0001, sirenEnd);
      siren.connect(sirenGain);
      sirenGain.connect(ctx.destination);
      siren.start(start);
      siren.stop(sirenEnd + 0.02);
    }
    lastSpikeSoundedAt = Date.now() + (options.urgent ? SPIKE_URGENT_MS - SPIKE_CHIME_MS : 0);
    return true;
  } catch {
    // 오디오 장치가 없거나 브라우저가 막은 경우 — 알림 카드는 그대로 뜬다
    return false;
  }
}

/**
 * 미세 호가 틱 하나를 재생한다. 실제로 소리를 걸었으면 true.
 *
 * - 앱 전체 음소거(cv-sound-enabled)와 폴리마켓 알림음 스위치를 모두 본다
 * - 1.5초 쿨다운, 그리고 급변 알림음이 울린 직후 1.1초는 참는다
 * - AudioContext가 잠겨 있으면 깨워만 보고 조용히 false — 에러도 콘솔도 남기지 않는다
 * - 잠겨 있어 소리를 못 걸었을 때는 쿨다운을 쓰지 않는다. 다음 값에서 바로 다시 시도한다
 */
export function playPolymarketTickSound(direction: TickDirection): boolean {
  if (!readSoundEnabled() || !readSpikeSoundEnabled()) return false;

  const Ctor = audioContextCtor();
  if (!Ctor) return false;

  let ctx: AudioContext;
  try {
    context = context ?? new Ctor();
    ctx = context;
    if (ctx.state !== "running") {
      // 자동재생 잠금 — 다음 제스처나 다음 값에서 다시 시도한다
      void ctx.resume().catch(() => undefined);
      return false;
    }
  } catch {
    return false;
  }

  if (!takeTickSoundSlot(Date.now())) return false;

  try {
    const note = tickChimeNote(direction);
    const at = ctx.currentTime + 0.005;
    const end = at + note.durationMs / 1000;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(note.freq, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(note.gain, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(at);
    osc.stop(end + 0.01);
    return true;
  } catch {
    return false;
  }
}
