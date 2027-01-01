/**
 * 등급별 전술 사운드 큐 3종 — 순수 Web Audio API로 그 자리에서 합성한다.
 *
 *  · 외부 mp3 · 라이브러리 0건 → 다운로드 0KB, 유료·CC-BY-NC 음원 라이선스 걱정 0건.
 *  · 소리는 셋뿐이고 모두 낮은 음량(피크 ≤ 0.08)으로 절제한다.
 *      ① `radar_ping`  — 미세한 레이더 핑 (신규 수렴 경보)
 *      ② `update_tick` — 짧은 절제 틱 (중요 업데이트)
 *      ③ `low_drop`    — 짧은 저음 드롭 (고등급 경보)
 *
 * 지키는 문 — 기존 알림음과 **완전히 같은 문**을 쓴다:
 *  · 모바일 무음(`isMobileAudioBlocked`)
 *  · 첫 진입 30초 유예(`isEntrySoundGraceActive`)
 *  · 랜딩 중 소리 보류(`isLandingSoundSuspended`)
 *  · 사용자의 알림음 ON/OFF(`readSoundEnabled` — `cv-sound-enabled`)
 *  · AudioContext 잠김·없음 → 조용히 false(에러·콘솔 없음)
 *  · 유저가 음소거하면 `silenceTacticalCues()`가 울리던 큐까지 즉시 끊는다.
 *  · 같은 큐가 연달아 오면 쿨다운, 서로 다른 큐라도 아주 짧은 간격이면 한 번만.
 */

import type { FlashAlert } from "@/lib/flashAlert";
import { isCriticalMilitaryAlarmAlert } from "@/lib/criticalMilitaryAlarm";
import { isEntrySoundGraceActive } from "@/lib/entrySoundGrace";
import { isLandingSoundSuspended } from "@/lib/landingSoundGate";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { readSoundEnabled } from "@/lib/soundPrefs";

export type TacticalCueKind = "radar_ping" | "update_tick" | "low_drop";

export type TacticalCueNote = {
  /** Hz */
  freq: number;
  /** 있으면 소리 동안 이 주파수로 미끄러진다 */
  toFreq?: number;
  /** 시작 지연(ms) */
  atMs: number;
  durationMs: number;
  /** 상대 크기(0~1) — 기본 음량 낮고 절제되게 */
  gain: number;
  type?: OscillatorType;
};

/** 큐 하나가 끝나는 대략적 시간(ms) — 테스트·문서가 같이 본다 */
export const TACTICAL_CUE_TOTAL_MS: Record<TacticalCueKind, number> = {
  radar_ping: 280,
  update_tick: 28,
  low_drop: 260,
};

/** 같은 큐 재생 최소 간격(ms) */
export const TACTICAL_CUE_COOLDOWN_MS: Record<TacticalCueKind, number> = {
  radar_ping: 18_000,
  update_tick: 6_000,
  low_drop: 25_000,
};

/** 서로 다른 큐가 겹쳐 울리지 않는 최소 간격(ms) */
export const TACTICAL_CUE_MIN_GAP_MS = 1_200;

/** 이 모듈이 내는 가장 큰 단일 음 gain 상한 — 「절제된」 소리의 기준선 */
export const TACTICAL_CUE_MAX_NOTE_GAIN = 0.08;

/** ① 미세한 레이더 핑 — 신규 수렴. 짧게 내려앉는 사인 핑 + 옅은 메아리 */
export function radarPingNotes(): TacticalCueNote[] {
  return [
    { freq: 1320, toFreq: 1170, atMs: 0, durationMs: 130, gain: 0.035, type: "sine" },
    { freq: 1170, toFreq: 1040, atMs: 150, durationMs: 110, gain: 0.018, type: "sine" },
  ];
}

/** ② 절제된 틱 — 중요 업데이트. 아주 짧은 트라이앵글 한 점 */
export function updateTickNotes(): TacticalCueNote[] {
  return [{ freq: 880, toFreq: 760, atMs: 0, durationMs: 24, gain: 0.04, type: "triangle" }];
}

/** ③ 짧은 저음 드롭 — 고등급 경보. 낮게 떨어지는 사인 한 음 */
export function lowDropNotes(): TacticalCueNote[] {
  return [{ freq: 150, toFreq: 62, atMs: 0, durationMs: 250, gain: 0.075, type: "sine" }];
}

export function tacticalCueNotes(kind: TacticalCueKind): TacticalCueNote[] {
  if (kind === "radar_ping") return radarPingNotes();
  if (kind === "update_tick") return updateTickNotes();
  return lowDropNotes();
}

/* ── 등급 → 큐 매핑 (순수) ───────────────────────────────────────── */

export type TacticalCueAlertLike = Pick<
  FlashAlert,
  | "kind"
  | "title"
  | "text"
  | "category"
  | "theaterConvergence"
  | "market"
  | "marketSurge"
  | "physicalAnomaly"
>;

/**
 * 이 FlashAlert가 무슨 큐를 울릴지 고른다. 지정학 속보(`breaking`)가 아니면 null.
 *  - 수렴 경보(독립 축 3개 이상 · category convergence) → radar_ping
 *  - 초긴급 고등급 경보(직접 타격·도시 함락·핵·수렴·시장 급변 동반) → low_drop
 *  - 그 밖의 지정학 속보 → update_tick
 */
export function cueForFlashAlert(alert: TacticalCueAlertLike | null | undefined): TacticalCueKind | null {
  if (!alert || alert.kind !== "breaking") return null;
  const tc = alert.theaterConvergence;
  if ((tc && Number.isFinite(tc.axisCount) && tc.axisCount >= 3) || alert.category === "convergence") {
    return "radar_ping";
  }
  if (isCriticalMilitaryAlarmAlert(alert)) return "low_drop";
  return "update_tick";
}

/* ── Web Audio 합성 · 재생 ───────────────────────────────────────── */

type ActiveStem = { osc: OscillatorNode; gain: GainNode };

let context: AudioContext | null = null;
const lastByKind = new Map<TacticalCueKind, number>();
let lastAnyAt: number | null = null;
const activeStems = new Set<ActiveStem>();

function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 잠긴 AudioContext를 사용자 제스처 안에서 깨워 둔다 */
export function primeTacticalCueAudio(): void {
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

/** 테스트·세션 초기화 — 컨텍스트·쿨다운·활성 노드까지 비운다 */
export function resetTacticalSoundCueForTests(): void {
  for (const stem of activeStems) {
    try {
      stem.osc.stop();
    } catch {
      /* ignore */
    }
  }
  activeStems.clear();
  context = null;
  lastByKind.clear();
  lastAnyAt = null;
}

/** 지금 울리는 큐를 즉시 끊는다 — 사용자가 음소거하면 소리까지 끝낸다 */
export function silenceTacticalCues(): void {
  for (const stem of activeStems) {
    try {
      stem.gain.gain.setValueAtTime(0.0001, context?.currentTime ?? 0);
    } catch {
      /* ignore */
    }
    try {
      stem.gain.disconnect?.();
    } catch {
      /* ignore */
    }
    try {
      stem.osc.stop();
    } catch {
      /* ignore */
    }
  }
  activeStems.clear();
}

/** 이 큐를 지금 울려도 되는가 — 쿨다운·최소 간격만 본다(문은 앞에서 통과) */
export function tacticalCueReady(kind: TacticalCueKind, nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  const lastKind = lastByKind.get(kind);
  if (lastKind != null && nowMs - lastKind < TACTICAL_CUE_COOLDOWN_MS[kind]) return false;
  if (lastAnyAt != null && nowMs - lastAnyAt < TACTICAL_CUE_MIN_GAP_MS) return false;
  return true;
}

function strikeCue(ctx: AudioContext, kind: TacticalCueKind): boolean {
  try {
    const notes = tacticalCueNotes(kind);
    const start = ctx.currentTime + 0.005;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = start + note.atMs / 1000;
      const end = at + note.durationMs / 1000;
      const peak = Math.max(0.0001, Math.min(TACTICAL_CUE_MAX_NOTE_GAIN, note.gain));

      osc.type = note.type ?? "sine";
      osc.frequency.setValueAtTime(note.freq, at);
      if (note.toFreq != null && note.toFreq !== note.freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, note.toFreq), end);
      }
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.004, note.durationMs / 1000 / 2));
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(end + 0.02);
      const stem = { osc, gain };
      activeStems.add(stem);
      try {
        osc.onended = () => activeStems.delete(stem);
      } catch {
        /* fake oscillator may not accept onended */
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 등급별 큐 하나를 울린다. 실제로 소리를 걸었으면 true.
 *  · 음소거·모바일·유예·랜딩 보류·AudioContext 잠김/없음 → false(쿨다운을 쓰지 않는다)
 *  · 같은 큐 쿨다운 / 다른 큐와의 최소 간격 안 → false
 */
export function playTacticalSoundCue(
  kind: TacticalCueKind,
  options: { nowMs?: number; force?: boolean } = {},
): boolean {
  if (isMobileAudioBlocked()) return false;
  const nowMs = options.nowMs ?? Date.now();
  if (isEntrySoundGraceActive(nowMs)) return false;
  if (isLandingSoundSuspended() || !readSoundEnabled()) return false;
  const ctx = liveContext();
  if (!ctx) return false;
  if (!options.force && !tacticalCueReady(kind, nowMs)) return false;
  if (!strikeCue(ctx, kind)) return false;
  lastByKind.set(kind, nowMs);
  lastAnyAt = nowMs;
  return true;
}
