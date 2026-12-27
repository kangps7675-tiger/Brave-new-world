import { loadPerfPrefs } from "@/lib/ultraLiteMode";

/**
 * 랜딩 히어로 360° 지구본 영상의 화질 자동 감지 — 4단(720p · 1080p · 1440p · 2160p).
 *
 * ── 원본과 파생 트랙 (사실 기록) ─────────────────────────────────────
 * 마스터는 `public/media/landing-globe-360.mp4` — 1280×720(HD), 24fps, 15.000초,
 * H.264 1.2Mbps + AAC(첩보 스릴러·냉전 해군 작전실 톤 BGM)이다. 1080p·1440p·2160p 트랙은 이 720p
 * 마스터를 ffmpeg lanczos 업스케일 + 약한 unsharp(샤프닝) + 고비트레이트로
 * 인코딩한 파생본이며, 파일의 실제 해상도는 각각 1920×1080 · 2560×1440 ·
 * 3840×2160이다. 원본에 없는 디테일을 만들어 내는 것은 아니므로 720p 마스터
 * 이상의 세부 정보가 새로 생기지는 않지만, 큰 화면에서 업스케일 뭉개짐을 줄이고
 * 선명한 상태로 재생되도록 한다. 오디오 트랙은 마스터의 15.000초 BGM을 그대로
 * 복사했다(모든 트랙의 표시 길이 15.000초). 모든 파일은 Cloudflare Workers 정적
 * 자산 25MiB 상한 안에 있다.
 *
 * ── 자동 감지 기준 ────────────────────────────────────────────────
 * - 모바일 · 데이터 절약(saveData) · 느린 회선(2g/3g/slow-2g) → 720p
 * - 데스크톱은 1080p가 바닥이다. 저사양(코어 < 4 또는 RAM < 4GB) · liteMode(Ultra-Lite) ·
 *   FHD 미만 화면도 1080p다(2026-12-24, 필성 지시. 예전에는 이 셋이 720p였다).
 * - 일반 데스크톱 + 화면 유효 해상도 `screen.width × devicePixelRatio` ≥ 1920 → 1080p
 * - QHD급(≥ 2560) + 중상급(코어 ≥ 8, RAM ≥ 8GB, 고속 회선) → 1440p
 * - 4K급(≥ 3400) + 고사양(코어 ≥ 8, RAM ≥ 8GB, 고속 회선) → 2160p
 *
 * ── 첫 렌더 기본값 (2026-12-27, 필성 지시) ─────────────────────────
 * 감지 전 기본값(`LANDING_VIDEO_FALLBACK_TIER`)이 720p라 데스크톱도 처음엔 720p를 받고
 * 마운트 뒤에 1080p로 바뀌었다. 이제 첫 렌더의 초기값으로 `initialLandingVideoTier()`를
 * 쓴다 — 브라우저에서는 렌더 시점에 바로 감지해 데스크톱 일반 진입은 1080p(고사양은
 * 1440p·2160p), 모바일·데이터 절약·저속 회선은 720p로 시작한다. 서버 렌더(SSR)처럼
 * 기기를 알 수 없을 때만 데스크톱 기본값 1080p(`LANDING_VIDEO_DEFAULT_TIER`)를 쓴다.
 *
 * `deviceMemory`·`connection`은 Chromium 계열만 제공한다. 값이 없는 브라우저에서는
 * "모르면 막지 않는다"는 원칙으로 코어·화면 해상도·saveData만으로 판정한다.
 * 재생 중 오류가 나면 한 단계 아래 트랙으로 내려가고, 마지막에는 720p까지 폴백한다.
 */

export const LANDING_VIDEO_TIER_ORDER = ["720p", "1080p", "1440p", "2160p"] as const;

export type LandingVideoTier = (typeof LANDING_VIDEO_TIER_ORDER)[number];

/** 모바일·데이터 절약·저속 회선의 경량 트랙이자 재생 오류 폴백의 마지막 자리 — 기존 720p 경량 영상 그대로 */
export const LANDING_VIDEO_FALLBACK_TIER: LandingVideoTier = "720p";

/** 첫 렌더·SSR처럼 기기를 알 수 없을 때의 기본 트랙 — 데스크톱 일반 진입 기본 화질 1080p (2026-12-27, 필성 지시) */
export const LANDING_VIDEO_DEFAULT_TIER: LandingVideoTier = "1080p";

/** 기존 720p 랜딩 영상 경로 — 하위 호환을 위해 이름 유지 */
export const LANDING_GLOBE_VIDEO_SRC = "/media/landing-globe-360.mp4";

export type LandingVideoTrack = {
  tier: LandingVideoTier;
  src: string;
  width: number;
  height: number;
  /** 화면 표시용 이름 */
  label: string;
};

export const LANDING_VIDEO_TRACKS: Readonly<Record<LandingVideoTier, LandingVideoTrack>> = {
  "720p": {
    tier: "720p",
    src: LANDING_GLOBE_VIDEO_SRC,
    width: 1280,
    height: 720,
    label: "HD 720p",
  },
  "1080p": {
    tier: "1080p",
    src: "/media/landing-globe-360-1080p.mp4",
    width: 1920,
    height: 1080,
    label: "FHD 1080p",
  },
  "1440p": {
    tier: "1440p",
    src: "/media/landing-globe-360-1440p.mp4",
    width: 2560,
    height: 1440,
    label: "QHD 1440p",
  },
  "2160p": {
    tier: "2160p",
    src: "/media/landing-globe-360-2160p.mp4",
    width: 3840,
    height: 2160,
    label: "4K UHD 2160p",
  },
};

/** 감지 임계값 — 테스트와 UI 설명이 같은 값을 보도록 상수로 내보낸다 */
export const LANDING_VIDEO_MIN_CORES_HD = 4;
export const LANDING_VIDEO_MIN_MEMORY_GB_HD = 4;
export const LANDING_VIDEO_MIN_CORES_UHD = 8;
export const LANDING_VIDEO_MIN_MEMORY_GB_UHD = 8;
export const LANDING_VIDEO_FHD_EFFECTIVE_PX = 1920;
export const LANDING_VIDEO_QHD_EFFECTIVE_PX = 2560;
export const LANDING_VIDEO_4K_EFFECTIVE_PX = 3400;

export type LandingVideoQualitySignals = {
  /** navigator.hardwareConcurrency — 논리 코어 수(모르면 null) */
  hardwareConcurrency: number | null;
  /** navigator.deviceMemory — GB(Chromium은 8로 상한, 모르면 null) */
  deviceMemory: number | null;
  /** navigator.connection.effectiveType — "4g" | "3g" | "2g" | "slow-2g" | null */
  effectiveType: string | null;
  /** navigator.connection.saveData — 데이터 절약 모드 */
  saveData: boolean;
  /** window.screen.width — CSS px */
  screenWidth: number | null;
  /** window.devicePixelRatio */
  devicePixelRatio: number | null;
  /** 앱의 Ultra-Lite(저사양) 모드 */
  liteMode: boolean;
  /** 모바일 기기(UA 힌트 · data-device=phone · 좁은 뷰포트) */
  isMobile: boolean;
};

function positiveFinite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function isSlowConnection(effectiveType: string | null): boolean {
  if (!effectiveType) return false;
  const normalized = effectiveType.trim().toLowerCase();
  return normalized === "slow-2g" || normalized === "2g" || normalized === "3g";
}

/** 순수 판정 함수 — 브라우저 전역을 읽지 않아 단위 테스트가 쉽다 */
export function selectLandingVideoTier(signals: LandingVideoQualitySignals): LandingVideoTier {
  // 모바일·데이터 절약·느린 회선은 항상 경량 720p. 데이터 요금이나 회선 때문이지 기기 성능 때문이 아니다.
  if (signals.isMobile || signals.saveData) return "720p";
  if (isSlowConnection(signals.effectiveType)) return "720p";

  const cores = positiveFinite(signals.hardwareConcurrency);
  const memory = positiveFinite(signals.deviceMemory);
  const dpr = positiveFinite(signals.devicePixelRatio) ?? 1;
  const width = positiveFinite(signals.screenWidth);
  const effectivePx = width ? width * dpr : 0;

  // 데스크톱은 저사양·Ultra-Lite·작은 화면이어도 1080p가 바닥이다(필성 지시, 2026-12-24).
  // 15초 H.264 한 개를 푸는 일이라 저사양 PC도 버틴다고 본 것이고, 실제 저사양 기기로 재생해 보지는 못했다.
  if (signals.liteMode) return "1080p";
  if (cores !== null && cores < LANDING_VIDEO_MIN_CORES_HD) return "1080p";
  if (memory !== null && memory < LANDING_VIDEO_MIN_MEMORY_GB_HD) return "1080p";
  if (effectivePx < LANDING_VIDEO_FHD_EFFECTIVE_PX) return "1080p";

  // QHD·4K는 중상급 이상(코어 8+, RAM 8GB+)에서만 — 모르는 값은 막지 않는다
  const uhdCapable =
    (cores === null || cores >= LANDING_VIDEO_MIN_CORES_UHD) &&
    (memory === null || memory >= LANDING_VIDEO_MIN_MEMORY_GB_UHD);

  if (uhdCapable && effectivePx >= LANDING_VIDEO_4K_EFFECTIVE_PX) return "2160p";
  if (uhdCapable && effectivePx >= LANDING_VIDEO_QHD_EFFECTIVE_PX) return "1440p";
  return "1080p";
}

type NavigatorWithQualityHints = Navigator & {
  deviceMemory?: number;
  connection?: {
    effectiveType?: string;
    saveData?: boolean;
  };
  userAgentData?: {
    mobile?: boolean;
  };
};

function readLiteMode(): boolean {
  try {
    // 저장소 접근 실패(사생활 보호 모드 등)는 아래 catch가 흡수한다
    return Boolean(loadPerfPrefs().ultraLite);
  } catch {
    return false;
  }
}

/** 브라우저 환경에서 감지 신호를 읽는다 — 서버(SSR)에서는 모두 기본값 */
export function readLandingVideoQualitySignals(): LandingVideoQualitySignals {
  const nav = typeof navigator !== "undefined" ? (navigator as NavigatorWithQualityHints) : null;
  const win = typeof window !== "undefined" ? window : null;
  const doc = typeof document !== "undefined" ? document : null;
  const connection = nav?.connection;
  const ua = nav?.userAgent ?? "";
  const isMobile =
    Boolean(nav?.userAgentData?.mobile) ||
    (doc?.documentElement?.getAttribute("data-device") === "phone") ||
    (win ? win.innerWidth > 0 && win.innerWidth < 768 : false) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  return {
    hardwareConcurrency: positiveFinite(nav?.hardwareConcurrency),
    deviceMemory: positiveFinite(nav?.deviceMemory),
    effectiveType: typeof connection?.effectiveType === "string" ? connection.effectiveType : null,
    saveData: Boolean(connection?.saveData),
    screenWidth: positiveFinite(win?.screen?.width),
    devicePixelRatio: positiveFinite(win?.devicePixelRatio),
    liteMode: readLiteMode(),
    isMobile,
  };
}

/** 현재 브라우저·기기에서 재생할 최적 트랙을 고른다 */
export function detectLandingVideoTier(): LandingVideoTier {
  return selectLandingVideoTier(readLandingVideoQualitySignals());
}

/**
 * 첫 렌더(useState 초기값)에 쓸 트랙 — 데스크톱 기본 1080p.
 * - 브라우저(클라이언트)에서는 렌더 시점에 바로 기기·회선을 감지한다. 데스크톱 일반 진입은
 *   1080p(고사양은 1440p·2160p)로 시작하므로 감지 전에 720p를 먼저 받지 않고,
 *   모바일·데이터 절약·저속 회선은 처음부터 720p다.
 * - 서버 렌더(SSR)에서는 기기를 알 수 없으므로 데스크톱 기본값 1080p를 쓴다
 *   (마운트 직후 LanguageGateOverlay가 감지 결과로 다시 맞춘다).
 */
export function initialLandingVideoTier(): LandingVideoTier {
  if (typeof window === "undefined") return LANDING_VIDEO_DEFAULT_TIER;
  return detectLandingVideoTier();
}

export function landingVideoSrcForTier(tier: LandingVideoTier): string {
  return LANDING_VIDEO_TRACKS[tier].src;
}

/** 오류 폴백 — 한 단계 아래 트랙. 720p가 실패하면 더 내려갈 곳이 없다(null) */
export function previousLandingVideoTier(tier: LandingVideoTier): LandingVideoTier | null {
  const index = LANDING_VIDEO_TIER_ORDER.indexOf(tier);
  return index > 0 ? LANDING_VIDEO_TIER_ORDER[index - 1]! : null;
}
