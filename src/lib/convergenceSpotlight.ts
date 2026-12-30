/**
 * 3축 이상 수렴 경보 순간의 「집중 조명」(Focus Dim) — 순수 판정·저장소·소리 문.
 *
 * 독립 축이 3개 이상인 수렴 경보(`theaterConvergence.axisCount >= 3`)가 최근에 울렸을 때만
 * 켤 수 있다. 켜면 지구본 나머지 영역을 40% 어둡게 하고(`SPOTLIGHT_DIM_ALPHA`), 대상 좌표 주변에
 * 얇은 전술 그리드 링과 원형 포커스 창을 그린다. 그리는 쪽은 `ConvergenceSpotlightOverlay.tsx`다.
 *
 * 지키는 선
 *  - **모바일 무음 절대 원칙**(사용자 지시: 「기억해라 모바일에 웹에서의 소리는 들리면 안돼」):
 *    좁은 화면(<=768px)·거친 포인터·모바일 판별(`isMobileAudioBlocked`)이면 소리를 절대 걸지 않는다.
 *    데스크톱에서도 사용자가 **명시적으로 소리 ON을 고른 상태**(`hasSoundChoice()` && `readSoundEnabled()`)일
 *    때만 짧은 저음 레이더 핑을 **켜는 순간 1회** 울린다. AudioContext가 없거나 잠겨 있으면 조용히 포기한다.
 *  - 예측·전망·매매 의견 0건 — 활성 축 이름과 관측 시각만 들고 다닌다.
 *  - 새 유료 API·LLM 호출·음원 파일 0건(Web Audio 합성).
 *  - 저장소는 모듈 메모리(세션)라 새로고침하면 비운다 — 지어낸 과거 경보를 만들지 않는다.
 */

import { isLandingSoundSuspended } from "@/lib/landingSoundGate";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { isEntrySoundGraceActive } from "@/lib/entrySoundGrace";
import { hasSoundChoice, readSoundEnabled } from "@/lib/soundPrefs";

export const SPOTLIGHT_MIN_AXES = 3;
/** 지구본 나머지 영역을 어둡게 하는 정도 */
export const SPOTLIGHT_DIM_ALPHA = 0.4;
/** 데스크톱 포커스 창 반지름(px) */
export const SPOTLIGHT_RADIUS_PX = 190;
/** 좁은 화면 포커스 창 반지름(px) */
export const SPOTLIGHT_RADIUS_COMPACT_PX = 132;
/** 울린 수렴 경보를 「활성」으로 보는 시간 — 30분. 지나면 집중 조명 토글을 내린다 */
export const SPOTLIGHT_ACTIVE_WINDOW_MS = 30 * 60_000;
/** 켤 때 우는 저음 레이더 핑 길이 */
export const SPOTLIGHT_PING_DURATION_MS = 420;
/** 기억해 두는 수렴 경보 수 상한 */
export const SPOTLIGHT_MAX_REMEMBERED = 24;

export type ConvergenceSpotlightTarget = {
  /** 수렴 경보 id */
  id: string;
  /** 경보가 울린 시각(epoch ms) */
  at: number;
  lat: number;
  lng: number;
  flashpointId: string;
  nameKo: string;
  nameEn: string;
  tier: "elevated" | "critical";
  axisCount: number;
  axesKo: readonly string[];
  axesEn: readonly string[];
  titleKo: string;
  titleEn: string;
  factKo: string;
  factEn: string;
};

export type SpotlightAlertLike = {
  id: string;
  at: number;
  lat: number | null;
  lng: number | null;
  title?: string | null;
  theaterConvergence?: {
    flashpointId: string;
    flashpointNameKo: string;
    flashpointNameEn: string;
    tier: "elevated" | "critical";
    axisCount: number;
    axisLabelsKo: readonly string[];
    axisLabelsEn: readonly string[];
    titleKo: string;
    titleEn: string;
    factKo: string;
    factEn: string;
  } | null;
};

function finite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * FlashAlert → 집중 조명 대상. 독립 축이 3개 미만이거나 좌표가 없으면 null.
 * 수렴 경보가 아닌 일반 속보·시세·매크로 배너는 절대 대상이 되지 않는다.
 */
export function spotlightTargetFromAlert(
  alert: SpotlightAlertLike | null | undefined,
): ConvergenceSpotlightTarget | null {
  if (!alert || typeof alert.id !== "string") return null;
  const tc = alert.theaterConvergence;
  if (!tc) return null;
  const axisCount = Number.isFinite(tc.axisCount) ? Math.floor(tc.axisCount) : 0;
  if (axisCount < SPOTLIGHT_MIN_AXES) return null;
  const lat = finite(alert.lat);
  const lng = finite(alert.lng);
  if (lat === null || lng === null) return null;
  const at = finite(alert.at);
  if (at === null) return null;
  return {
    id: alert.id,
    at,
    lat,
    lng,
    flashpointId: tc.flashpointId,
    nameKo: tc.flashpointNameKo,
    nameEn: tc.flashpointNameEn,
    tier: tc.tier === "critical" ? "critical" : "elevated",
    axisCount,
    axesKo: [...tc.axisLabelsKo],
    axesEn: [...tc.axisLabelsEn],
    titleKo: tc.titleKo,
    titleEn: tc.titleEn,
    factKo: tc.factKo,
    factEn: tc.factEn,
  };
}

/** 집중 조명을 켤 수 있는 경보인가 — 독립 축 >= 3, 좌표·시각 있음 */
export function isSpotlightEligibleAlert(alert: SpotlightAlertLike | null | undefined): boolean {
  return spotlightTargetFromAlert(alert) !== null;
}

/* ── 세션 저장소 — 지구본이 받은 수렴 경보만 기억한다 ─────────────── */

let remembered: ConvergenceSpotlightTarget[] = [];
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      /* 한 구독자의 오류가 다른 구독자를 막지 않는다 */
    }
  }
}

/**
 * 수렴 경보를 기억한다 — 이미 같은 id가 있으면 아무것도 하지 않는다.
 * 수렴 경보가 아닌 배너는 여기 들어오지 않는다(null).
 */
export function rememberConvergenceSpotlightAlert(
  alert: SpotlightAlertLike | null | undefined,
): ConvergenceSpotlightTarget | null {
  const target = spotlightTargetFromAlert(alert);
  if (!target) return null;
  if (remembered.some((t) => t.id === target.id)) return target;
  remembered = [...remembered, target].slice(-SPOTLIGHT_MAX_REMEMBERED);
  notify();
  return target;
}

/** useSyncExternalStore용 스냅샷 — 바뀔 때만 새 배열이다 */
export function getRememberedSpotlightTargets(): readonly ConvergenceSpotlightTarget[] {
  return remembered;
}

export function subscribeSpotlightTargets(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetSpotlightStoreForTests(): void {
  remembered = [];
  listeners.clear();
}

/**
 * 지금 「집중 조명」을 켤 수 있는 대상 — 가장 최근에 울린 3축 이상 경보 하나.
 *  - 울린 지 `SPOTLIGHT_ACTIVE_WINDOW_MS`(30분)가 지났거나, 시계가 크게 뒤로 갔으면 뺀다.
 *  - 사용자가 닫은 경보(`dismissedId`)는 새 경보가 오기 전까지 다시 내밀지 않는다.
 */
export function pickActiveSpotlightTarget(
  targets: readonly ConvergenceSpotlightTarget[] | null | undefined,
  nowMs: number,
  dismissedId?: string | null,
): ConvergenceSpotlightTarget | null {
  if (!Number.isFinite(nowMs)) return null;
  let best: ConvergenceSpotlightTarget | null = null;
  for (const target of targets ?? []) {
    if (!target || typeof target.id !== "string") continue;
    if (dismissedId && target.id === dismissedId) continue;
    const age = nowMs - target.at;
    if (age < -60_000) continue; // 시계가 뒤로 간 경우 — 아직 울리지 않은 것으로 본다
    if (age > SPOTLIGHT_ACTIVE_WINDOW_MS) continue;
    if (!best || target.at > best.at || (target.at === best.at && target.id > best.id)) best = target;
  }
  return best;
}

/* ── 소리 — 데스크톱 + 명시적 소리 ON일 때만 1회 ─────────────────── */

export type SpotlightAudioEnv = {
  /** 모바일 판별(`isMobileAudioBlocked`) — 참이면 무조건 무음 */
  mobileBlocked: boolean;
  /** (pointer: coarse) — 터치 기기는 데스크톱 크기여도 무음 */
  coarsePointer: boolean;
  /** (max-width: 768px) — 좁은 화면은 무음 */
  narrowViewport: boolean;
  /** 앱 소리 선호가 켜져 있는가(`readSoundEnabled`) */
  soundEnabled: boolean;
  /** 사용자가 소리를 직접 고른 적이 있는가(`hasSoundChoice`) — 기본값만으로는 울리지 않는다 */
  soundChosen: boolean;
  /** 랜딩 막이 지구본 소리를 잠근 상태인가 */
  landingSuspended?: boolean;
  /** 첫 진입 30초 사운드 유예 안인가(2026-12-29) — 유예 중에는 핑을 울리지 않는다 */
  graceActive?: boolean;
};

/**
 * 레이더 핑을 걸어도 되는가 — 순수 판정.
 * 모바일·터치·좁은 화면은 언제나 false. 데스크톱도 「명시적 소리 ON」일 때만 true.
 */
export function shouldPlaySpotlightPing(env: SpotlightAudioEnv): boolean {
  if (!env) return false;
  if (env.mobileBlocked || env.coarsePointer || env.narrowViewport) return false;
  if (env.landingSuspended) return false;
  if (env.graceActive) return false;
  return Boolean(env.soundEnabled && env.soundChosen);
}

export type SpotlightPingNote = {
  freq: number;
  toFreq: number;
  atMs: number;
  durationMs: number;
  gain: number;
  type: "sine";
};

/** 짧은 저음 레이더 핑 1회 — A3에서 D3로 내려앉는 사인파 + 한 옥타브 아래 약한 바탕 */
export function spotlightPingNotes(): SpotlightPingNote[] {
  return [
    { freq: 220, toFreq: 146.83, atMs: 0, durationMs: SPOTLIGHT_PING_DURATION_MS, gain: 0.075, type: "sine" },
    {
      freq: 110,
      toFreq: 73.42,
      atMs: 70,
      durationMs: SPOTLIGHT_PING_DURATION_MS - 70,
      gain: 0.035,
      type: "sine",
    },
  ];
}

type WindowWithAudio = Window & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

let context: AudioContext | null = null;

function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithAudio;
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function readMedia(query: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

/* 판별은 모두 window를 가드하는 기존 모듈을 그대로 쓴다 — 기준을 새로 만들지 않는다 */
function readMobileBlockedFlag(): boolean {
  try {
    return isMobileAudioBlocked();
  } catch {
    return true;
  }
}

function readSoundPref(): boolean {
  try {
    return readSoundEnabled();
  } catch {
    return false;
  }
}

function readSoundChosen(): boolean {
  try {
    return hasSoundChoice();
  } catch {
    return false;
  }
}

function readLandingSuspended(): boolean {
  try {
    return isLandingSoundSuspended();
  } catch {
    return false;
  }
}

function readEntrySoundGrace(): boolean {
  try {
    return isEntrySoundGraceActive();
  } catch {
    return false;
  }
}

/** 지금 창의 소리 환경을 읽는다 — SSR에서는 모두 막힌 쪽으로 둔다 */
export function readSpotlightAudioEnv(): SpotlightAudioEnv {
  if (typeof window === "undefined") {
    return {
      mobileBlocked: true,
      coarsePointer: false,
      narrowViewport: false,
      soundEnabled: false,
      soundChosen: false,
      landingSuspended: false,
      graceActive: false,
    };
  }
  return {
    mobileBlocked: readMobileBlockedFlag(),
    coarsePointer: readMedia("(pointer: coarse)"),
    narrowViewport: readMedia("(max-width: 768px)"),
    soundEnabled: readSoundPref(),
    soundChosen: readSoundChosen(),
    landingSuspended: readLandingSuspended(),
    graceActive: readEntrySoundGrace(),
  };
}

function strikePing(ctx: AudioContext, notes: readonly SpotlightPingNote[]): boolean {
  try {
    const start = ctx.currentTime + 0.005;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = start + note.atMs / 1000;
      const end = at + note.durationMs / 1000;
      const peak = Math.max(0.0001, note.gain);
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, at);
      if (note.toFreq !== note.freq) osc.frequency.exponentialRampToValueAtTime(note.toFreq, end);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.012, note.durationMs / 1000 / 2));
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(end + 0.02);
    }
    return true;
  } catch {
    // 오디오 장치가 없거나 브라우저가 막은 경우 — 조용히 포기한다
    return false;
  }
}

/**
 * 집중 조명을 켜는 순간 1회 저음 레이더 핑. 실제로 소리를 걸었으면 true.
 * 게이트를 통과하지 못하거나 AudioContext가 없거나 잠겨 있으면 false(무음 폴백).
 */
export function playSpotlightPing(env: SpotlightAudioEnv = readSpotlightAudioEnv()): boolean {
  if (!shouldPlaySpotlightPing(env)) return false;
  const Ctor = audioContextCtor();
  if (!Ctor) return false;
  try {
    context = context ?? new Ctor();
    if (context.state !== "running") {
      void context.resume().catch(() => undefined);
      return false;
    }
    return strikePing(context, spotlightPingNotes());
  } catch {
    context = null;
    return false;
  }
}

/** 테스트 전용 — 만들어 둔 AudioContext를 비운다 */
export function resetSpotlightAudioForTests(): void {
  context = null;
}
