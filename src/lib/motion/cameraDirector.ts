/**
 * 카메라 자동 디렉팅 — 사건 등급별로 `flyTo`의 줌·피치·베어링·시간·이징을 자동 조율한다.
 *
 * ── 원칙 ─────────────────────────────────────────────────────────────
 *  · 카메라는 사용자의 것이다. 자동 이동은 **사용자가 한동안 가만히 있었을 때만** 하고
 *    (등급별 최소 유휴 시간), 진행 중 드래그·휠·터치 입력이 오면 즉시 멈춘다(`map.stop()`).
 *  · 모션 줄이기 · 초경량 · 숨은 탭 · 모달/사건창 열림 · 직전 자동 이동 직후에는 움직이지 않는다.
 *  · 같은 시간에 여러 경보가 와도 연달아 카메라를 낚아채지 않는다(쿨다운, 더 높은 등급만 예외).
 *  · 좌표와 등급은 실제 수신한 FlashAlert 필드에서만 나온다 — 지어낸 위치·등급 없음.
 *
 * 이 파일은 React·지도를 모른다(순수 판정·계획). 적용은 `CameraDirectorLayer`가 맡는다.
 */

import type { FlashAlert } from "@/lib/flashAlert";
import { isKineticEventText } from "@/lib/bannerSeverity";
import { isCityFallText } from "@/lib/cityFallFlash";

export type CameraEventGrade = "routine" | "engagement" | "convergence_flash";

/** 카메라 디렉팅에 필요한 FlashAlert의 실제 필드만 */
export type CameraDirectorAlertLike = Pick<
  FlashAlert,
  | "kind"
  | "title"
  | "text"
  | "category"
  | "lat"
  | "lng"
  | "theaterConvergence"
  | "market"
  | "marketSurge"
  | "physicalAnomaly"
>;

export type EasingFn = (t: number) => number;

function clamp01(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(1, t));
}

/** 빠르게 붙고 부드럽게 멈춤 — 일반 속보용 */
export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

/** 천천히 출발해 천천히 멈춤 — 교전 속보용 */
export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** 더 길게 감았다 푸는 시네마틱 이징 — 수렴 FLASH용 */
export function easeInOutQuint(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

export type CameraDirectorPreset = {
  grade: CameraEventGrade;
  /** 등급 서열 — 높은 등급은 쿨다운을 넘어설 수 있다 */
  rank: 1 | 2 | 3;
  zoom: number;
  /** MapLibre pitch(도) — 0=직하 */
  pitch: number;
  bearing: number;
  durationMs: number;
  /** 이 등급이 카메라를 움직이려면 사용자가 최소 이만큼 가만히 있어야 한다(ms) */
  minIdleMs: number;
  easing: EasingFn;
};

export const CAMERA_DIRECTOR_PRESETS: Record<CameraEventGrade, CameraDirectorPreset> = {
  routine: {
    grade: "routine",
    rank: 1,
    zoom: 3.0,
    pitch: 36,
    bearing: -22,
    durationMs: 1_500,
    minIdleMs: 8_000,
    easing: easeOutCubic,
  },
  engagement: {
    grade: "engagement",
    rank: 2,
    zoom: 3.9,
    pitch: 46,
    bearing: -30,
    durationMs: 2_100,
    minIdleMs: 4_000,
    easing: easeInOutCubic,
  },
  convergence_flash: {
    grade: "convergence_flash",
    rank: 3,
    zoom: 4.8,
    pitch: 55,
    bearing: -36,
    durationMs: 2_600,
    minIdleMs: 2_500,
    easing: easeInOutQuint,
  },
};

/** 평소 자동 디렉팅 간격 — 이 안의 새 경보는 카메라를 다시 잡지 않는다 */
export const CAMERA_DIRECTOR_COOLDOWN_MS = 18_000;
/** 직전보다 높은 등급의 경보는 이만큼만 지나면 쿨다운을 넘어설 수 있다 */
export const CAMERA_DIRECTOR_ESCALATION_COOLDOWN_MS = 5_000;
/** 사용자가 진행 중인 자동 이동을 끊었을 때 — 이만큼은 다시 자동으로 움직이지 않는다 */
export const CAMERA_DIRECTOR_CANCEL_QUIET_MS = 25_000;
/** 자동 디렉팅이 허용하는 줌 하한(지구본이 유지되는 범위) */
export const CAMERA_DIRECTOR_MIN_ZOOM = 0.85;

const ENGAGEMENT_CATEGORIES = new Set(["strike", "front", "ballistic_icbm", "closure"]);

function validPoint(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * FlashAlert → 카메라 등급. 좌표가 없거나 지정학 속보(`breaking`)가 아니면 null(카메라 안 움직임).
 *
 *  · convergence_flash — 전선 수렴 경보(독립 축 3개 이상 또는 category "convergence")
 *  · engagement — 실제 교전·타격·도시 함락·탄도미사일 등 동역학 낱말이 제목/본문에 있는 속보
 *  · routine — 그 밖의 좌표 있는 지정학 속보
 */
export function gradeFlashAlert(alert: CameraDirectorAlertLike | null | undefined): CameraEventGrade | null {
  if (!alert || alert.kind !== "breaking") return null;
  if (!validPoint(alert.lat, alert.lng)) return null;
  const tc = alert.theaterConvergence;
  if (tc && Number.isFinite(tc.axisCount) && tc.axisCount >= 3) return "convergence_flash";
  if (alert.category === "convergence") return "convergence_flash";
  if (alert.category && ENGAGEMENT_CATEGORIES.has(alert.category)) return "engagement";
  const title = alert.title ?? "";
  const blob = alert.text ? `${title} ${alert.text}` : title;
  if (isCityFallText(title, blob) || isKineticEventText(title)) return "engagement";
  return "routine";
}

export type CameraDirectorGateInput = {
  grade: CameraEventGrade;
  reducedMotion: boolean;
  ultraLite: boolean;
  hidden: boolean;
  /** 모달·사건창·랜딩 막 등이 화면을 덮고 있는가 */
  blocked: boolean;
  /** 지금 자동 이동이 진행 중인가 */
  busy: boolean;
  /** 마지막 사용자 입력(드래그·휠·터치·키) 이후 흐른 시간(ms) */
  idleMs: number;
  /** 마지막 자동 디렉팅 이후 흐른 시간(ms) — 없으면 Infinity */
  sinceLastDirectedMs: number;
  /** 마지막으로 사용자가 자동 이동을 끊은 뒤 흐른 시간(ms) — 없으면 Infinity */
  sinceLastCanceledMs?: number;
  /** 직전 자동 디렉팅의 등급 */
  lastDirectedGrade?: CameraEventGrade | null;
};

/** 지금 이 등급의 경보가 카메라를 자동으로 움직여도 되는가 */
export function shouldDirectCamera(input: CameraDirectorGateInput): boolean {
  if (input.reducedMotion || input.ultraLite || input.hidden) return false;
  if (input.blocked || input.busy) return false;
  const preset = CAMERA_DIRECTOR_PRESETS[input.grade];
  if (!preset) return false;
  if (!Number.isFinite(input.idleMs) || input.idleMs < preset.minIdleMs) return false;
  if (
    input.sinceLastCanceledMs != null &&
    Number.isFinite(input.sinceLastCanceledMs) &&
    input.sinceLastCanceledMs < CAMERA_DIRECTOR_CANCEL_QUIET_MS
  ) {
    return false;
  }
  if (Number.isFinite(input.sinceLastDirectedMs) && input.sinceLastDirectedMs < CAMERA_DIRECTOR_COOLDOWN_MS) {
    const lastPreset = input.lastDirectedGrade ? CAMERA_DIRECTOR_PRESETS[input.lastDirectedGrade] : null;
    const escalated = lastPreset != null && preset.rank > lastPreset.rank;
    const enoughGap = input.sinceLastDirectedMs >= CAMERA_DIRECTOR_ESCALATION_COOLDOWN_MS;
    if (!(escalated && enoughGap)) return false;
  }
  return true;
}

export type CameraDirectorCommand = {
  grade: CameraEventGrade;
  /** [lng, lat] — MapLibre center 규약 */
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  durationMs: number;
  easing: EasingFn;
};

/**
 * 게이트를 통과하면 실제 `map.flyTo` 인자를 만든다. 통과하지 못하면 null.
 * 이미 사용자가 그보다 가까이 보고 있으면 줌아웃하지 않는다(`Math.max(현재 줌, 등급 줌)`).
 */
export function buildCameraDirectorCommand(args: {
  grade: CameraEventGrade;
  lat: number;
  lng: number;
  currentZoom: number;
  gate: Omit<CameraDirectorGateInput, "grade">;
}): CameraDirectorCommand | null {
  const { grade, lat, lng, currentZoom, gate } = args;
  if (!validPoint(lat, lng)) return null;
  if (!shouldDirectCamera({ ...gate, grade })) return null;
  const preset = CAMERA_DIRECTOR_PRESETS[grade];
  if (!preset) return null;
  const current = Number.isFinite(currentZoom) ? currentZoom : preset.zoom;
  const zoom = Math.max(CAMERA_DIRECTOR_MIN_ZOOM, Math.max(current, preset.zoom));
  return {
    grade,
    center: [lng, lat],
    zoom,
    pitch: preset.pitch,
    bearing: preset.bearing,
    durationMs: preset.durationMs,
    easing: preset.easing,
  };
}
