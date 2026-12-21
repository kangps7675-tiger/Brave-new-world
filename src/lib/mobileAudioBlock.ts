/**
 * 모바일 웹 소리 100% 차단 — 2026-12-21 사용자 재차 지시.
 *
 * 「모바일에 웹에서의 소리가 들리면 안 돼」.
 * 모바일(Compact/모바일 뷰포트 <=768px · 터치 모바일 · 모바일 UA · 네이티브 앱)에서는
 * Flash 경보음, 폴리마켓 틱, 랜딩·상황실 오디오, 군용 경보, 도착음, 브리핑 읽어 주기까지
 * 어떤 소리도 나지 않는다. 화면이 아니라 여기 한 자리에서 판단하고,
 * `soundPrefs` · 각 `play*` 함수 · AudioContext/HTMLAudioElement 생성 지점이 모두 이 문을 지난다.
 *
 * 판별은 두 갈래다.
 *  ① 부팅 스크립트(`MOBILE_AUDIO_BLOCK_BOOT_SCRIPT`, beforeInteractive)가 하이드레이션 전에
 *     `html[data-mobile-audio-blocked="1"]`을 박는다 — 첫 프레임 전에 이미 막혀 있다.
 *  ② 스크립트가 안 돌았거나 창 크기가 바뀐 경우를 위해 `isMobileAudioBlocked()`가
 *     같은 미디어쿼리·UA를 직접 본다.
 */

/** 차단 판별에 쓰는 미디어쿼리 — Compact(max-width 768) · 터치 모바일 · 터치 태블릿 */
export const MOBILE_AUDIO_QUERY =
  "(max-width: 768px), ((pointer: coarse) and (hover: none)), ((pointer: coarse) and (max-width: 1024px))";

/** 모바일 UA — 미디어쿼리가 빗나가는 인앱 브라우저·데스크톱 요청 모드까지 잡는다 */
export const MOBILE_AUDIO_UA_RE =
  /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry|BB10|Opera Mini|IEMobile|HarmonyOS/i;

/** html[data-mobile-audio-blocked] 속성 이름 — 부팅 스크립트·테스트·디버그가 같이 본다 */
export const MOBILE_AUDIO_BLOCKED_ATTR = "data-mobile-audio-blocked";

/** 하이드레이션 전에 박는 부팅 스크립트 (layout.tsx beforeInteractive) */
export const MOBILE_AUDIO_BLOCK_BOOT_SCRIPT = `(function(){try{var q=${JSON.stringify(
  MOBILE_AUDIO_QUERY,
)};var ua=navigator.userAgent||"";var re=${MOBILE_AUDIO_UA_RE.toString()};var b=false;try{b=window.matchMedia(q).matches||re.test(ua);}catch(e){}if(!b&&window.Capacitor&&typeof window.Capacitor.isNativePlatform==="function"){try{b=!!window.Capacitor.isNativePlatform();}catch(e){}}if(b){document.documentElement.setAttribute(${JSON.stringify(
  MOBILE_AUDIO_BLOCKED_ATTR,
)}, "1");}}catch(e){}})();`;

export type MobileAudioEnv = {
  /** (pointer: coarse) */
  coarsePointer?: boolean;
  /** (hover: none) */
  noHover?: boolean;
  /** (max-width: 768px) */
  narrowViewport?: boolean;
  /** (pointer: coarse) and (max-width: 1024px) */
  coarseTablet?: boolean;
  /** 모바일 UA */
  mobileUserAgent?: boolean;
  /** Capacitor 네이티브 앱 */
  nativePlatform?: boolean;
};

/** 순수 판별 — 테스트가 환경을 직접 넣는다 */
export function shouldBlockAudioForMobile(env: MobileAudioEnv): boolean {
  return Boolean(
    env.narrowViewport ||
      (env.coarsePointer && env.noHover) ||
      env.coarseTablet ||
      env.mobileUserAgent ||
      env.nativePlatform,
  );
}

type WindowWithExtras = Window & {
  Capacitor?: { isNativePlatform?: () => boolean };
  __vgMobileAudioBlocked?: boolean;
};

/** 지금 창의 환경을 읽는다 (SSR이면 전부 false) */
export function detectMobileAudioEnv(): MobileAudioEnv {
  if (typeof window === "undefined") return {};
  const w = window as WindowWithExtras;
  const mq = (query: string): boolean => {
    try {
      return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
    } catch {
      return false;
    }
  };
  let nativePlatform = false;
  try {
    nativePlatform = Boolean(w.Capacitor?.isNativePlatform?.());
  } catch {
    nativePlatform = false;
  }
  const ua = typeof navigator !== "undefined" ? navigator.userAgent ?? "" : "";
  return {
    coarsePointer: mq("(pointer: coarse)"),
    noHover: mq("(hover: none)"),
    narrowViewport: mq("(max-width: 768px)"),
    coarseTablet: mq("(pointer: coarse) and (max-width: 1024px)"),
    mobileUserAgent: MOBILE_AUDIO_UA_RE.test(ua),
    nativePlatform,
  };
}

/**
 * 지금 이 기기·창에서 웹 소리를 막아야 하는가.
 * SSR에서는 false — 부팅 스크립트가 하이드레이션 전에 html 속성을 박아 둔다.
 */
export function isMobileAudioBlocked(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as WindowWithExtras;
  if (w.__vgMobileAudioBlocked === true) return true;
  try {
    if (document.documentElement?.getAttribute(MOBILE_AUDIO_BLOCKED_ATTR) === "1") return true;
  } catch {
    /* ignore */
  }
  try {
    if (window.localStorage?.getItem("cv-mobile-audio-blocked") === "1") return true;
  } catch {
    /* ignore */
  }
  return shouldBlockAudioForMobile(detectMobileAudioEnv());
}

/**
 * 앱이 뜰 때 한 번 — 막아야 하면 html 속성을 박고, 이미 떠 있는 소리 요소를 모두 멈춘다.
 * 화면 크기가 바뀌어 모바일 폭이 되면 그때도 같은 일을 한다(호출부가 리스너를 건다).
 */
export function installMobileAudioBlock(): boolean {
  if (typeof window === "undefined") return false;
  const blocked = isMobileAudioBlocked();
  try {
    if (blocked) document.documentElement.setAttribute(MOBILE_AUDIO_BLOCKED_ATTR, "1");
  } catch {
    /* ignore */
  }
  if (blocked) silenceDomAudio();
  return blocked;
}

/** DOM에 붙은 audio/video를 모두 멈춘다 — HTMLAudioElement 경로의 마지막 그물 */
export function silenceDomAudio(root: ParentNode | null = typeof document !== "undefined" ? document : null): number {
  if (!root) return 0;
  let stopped = 0;
  try {
    const media = root.querySelectorAll ? root.querySelectorAll("audio,video") : [];
    media.forEach((node) => {
      const el = node as HTMLMediaElement;
      try {
        el.muted = true;
        el.setAttribute("muted", "");
        if (typeof el.pause === "function") el.pause();
        stopped += 1;
      } catch {
        /* ignore */
      }
    });
  } catch {
    /* ignore */
  }
  return stopped;
}

/** 테스트 전용 — 강제 차단 스위치 */
export function __setMobileAudioBlockedForTests(blocked: boolean | null): void {
  if (typeof window === "undefined") return;
  const w = window as WindowWithExtras;
  if (blocked === null) delete w.__vgMobileAudioBlocked;
  else w.__vgMobileAudioBlocked = blocked;
}
