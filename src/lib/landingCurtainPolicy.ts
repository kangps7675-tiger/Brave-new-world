/**
 * 랜딩 막(LandingCurtain)을 띄울지 정하는 정책 — 순수 함수로 분리해 테스트한다.
 *
 * ── 지금 규칙 (2026-12-07) ─────────────────────────────────────────
 * 첫 화면 랜딩은 **매번** 띄운다. 재접속해도 같은 소개를 다시 보여 준다(필성 님 요청).
 * #504에서 넣었던 "재방문자는 막을 건너뛴다"를 걷었다 — 브라우저가 기억하는지와
 * 무관하게, 평범한 `/`로 오면 소개가 먼저다.
 *
 * 다만 **공유·딥링크로 온 사람**에게는 막을 세우지 않는다. 받은 링크가 가리키는
 * 장면·사건이 소개 페이지보다 먼저다.
 *
 *  - `?landing=0`            → 띄우지 않음 (개발·점검용 스위치, 그대로 유지)
 *  - `?landing=1`            → 반드시 띄움 (첫 방문 화면을 다시 보고 싶을 때의 문)
 *  - `cv-auto-reload-enter`  → 띄우지 않음 (세션 중 자동 리로드가 세우는 단회성 복귀 표식, 2026-12-20)
 *  - `?enter=1`              → 띄우지 않음 (보조 페이지의 `지구본` 버튼이 다는 표식)
 *  - `/landing`              → 이 판단을 쓰지 않음 (독립 랜딩은 그 자체가 랜딩)
 *  - 공유·딥링크             → 띄우지 않음
 *  - 모바일(폰·폭 768px 미만) → 띄우지 않음 (2026-12-10) — 모바일 첫 화면은 앱 본 화면이다
 *  - 그 밖의 `/` 방문        → 띄움 (첫 방문이든 재방문이든)
 *
 * ── 모바일을 건너뛰는 이유 (2026-12-10 사용자 지시) ────────────────
 * 데스크톱에서 소개는 지구본 앞에 한 번 서는 관문이지만, 모바일에서는 폰 앱 화면
 * (`MobileHomeView`)이 곧 첫 화면이다. 소개 막을 세우면 앱이 한 겹 뒤에 숨어
 * "지구본 보기"를 눌러야 들어가고, 그 뒤로는 랜딩으로 나가는 길마저 없어졌다.
 * 그래서 폰이거나 폭이 768px 미만이면 막 없이 앱 화면으로 바로 들어간다.
 * 명시적으로 소개를 다시 열 때의 문(`?landing=1`)은 모바일에서도 그대로 이긴다.
 *
 * 재방문 표시(`GLOBE_VISITED_KEY`)는 지구본에 들어갔다는 기록으로만 남긴다 —
 * 지금은 막 표시를 가르지 않는다(정책 판정에서 빼 둔다).
 *
 * SSR 안전: 이 모듈은 window·localStorage에 닿지 않는다. 실제 값은
 * `landingCurtainDecision()`이 마운트 뒤에 읽고, 그 전에는 아무것도 그리지 않는다
 * (hydration 불일치 없음).
 */

import { isPhoneDevice } from "@/hooks/usePhoneUi";
import { MOBILE_FEED_QUERY } from "@/hooks/useMobileFeedViewport";

/** 재방문 표시 — 지구본에 한 번 들어간 브라우저. */
export const GLOBE_VISITED_KEY = "straitdesk-globe-visited-v1";

/**
 * 공유·딥링크로 보는 쿼리 파라미터.
 * 장면 링크(scene/mode/lat/lng/alt/layers/asOf), 사건·속보·타격 링크(event/case/strike).
 */
export const SHARED_LINK_PARAMS = [
  "scene",
  "mode",
  "event",
  "case",
  "strike",
  "lat",
  "lng",
  "alt",
  "layers",
  "asOf",
] as const;

/** 경로 자체가 딥링크인 경우 — 짧은 공유 경로 `/e/…` 와 사건 파일. */
const DEEP_LINK_PATH_PREFIXES = ["/e/", "/case/"];

export type LandingCurtainReason =
  | "first-visit"
  | "returning"
  | "shared-link"
  | "direct-entry"
  | "auto-reload-return"
  | "landing-page"
  | "landing-off"
  | "mobile"
  | "forced";

export type LandingCurtainDecision = {
  show: boolean;
  reason: LandingCurtainReason;
};

export type LandingCurtainInput = {
  pathname: string;
  search: string;
  hash: string;
  /** 이 브라우저가 지구본에 들어간 적 있는가 (GLOBE_VISITED_KEY) — 지금은 막 표시를 가르지 않는다 */
  returningVisitor?: boolean;
  /**
   * 모바일 화면인가 (폰 기기이거나 폭 768px 미만) — 모바일 첫 화면은 앱 본 화면이라 막을 세우지 않는다.
   * 판정은 `detectMobileScreen()`이 하고, 화면은 마운트 뒤에 그 값을 넘긴다.
   */
  isMobile?: boolean;
  /**
   * 세션 중 자동 리로드(서비스워커 갱신·WebGL 컨텍스트 복구·청크 재시도)로 돌아온 페이지인가.
   * 이미 랜딩을 지나 지구본을 쓰던 사람이므로 막을 다시 세우지 않는다(2026-12-20).
   */
  autoReloadReturn?: boolean;
};

/** getItem/setItem만 있으면 된다 — 테스트에서 Map을 감싼 가짜 저장소를 넣는다. */
export type WebStorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): WebStorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    // 사파리 프라이빗 모드·서드파티 차단 — 저장소가 없으면 첫 방문으로 본다.
    return null;
  }
}

/** 재방문 여부. 저장소가 없거나 막혀 있으면 false(첫 방문). */
export function readGlobeVisited(storage: WebStorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(GLOBE_VISITED_KEY) === "1";
  } catch {
    return false;
  }
}

/** 지구본에 들어갔다고 표시. 실패해도 화면 동작에는 영향이 없다. */
export function markGlobeVisited(storage: WebStorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(GLOBE_VISITED_KEY, "1");
  } catch {
    // ignore
  }
}

/* ── 자동 리로드 복귀 표식 ─────────────────────────────────────── */

/**
 * 세션 도중 자동 리로드(서비스워커 갱신·WebGL 컨텍스트 복구·청크 재시도) 직전에
 * `armAutoReloadEnter()`가 세우는 단회성 표식. 다음 페이지 로드에서 랜딩을 건너뛰고
 * 지구본으로 바로 돌아가게 한다. 사용자가 랜딩에 머물러 있거나 직접 새로고침한 경우에는
 * 세우지 않으므로 기존 정책(랜딩 표시)이 그대로 유지된다.
 */
export const AUTO_RELOAD_ENTER_KEY = "cv-auto-reload-enter";

/** getItem/setItem/removeItem만 있으면 된다 — 테스트에서 Map을 감싼 가짜 저장소를 넣는다. */
export type SessionStorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultSessionStorage(): SessionStorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** 자동 리로드 직전에 «랜딩 건너뛰기» 표식을 세운다. 저장소가 막혀 있으면 아무 일도 없다. */
export function armAutoReloadEnter(storage: SessionStorageLike | null = defaultSessionStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(AUTO_RELOAD_ENTER_KEY, "1");
  } catch {
    // 저장소가 막혀 있으면 표식을 못 세운다 — 리로드는 부르는 쪽이 그대로 한다.
  }
}

/** 표식이 아직 있는가(소비하지 않는다). */
export function hasAutoReloadEnter(storage: SessionStorageLike | null = defaultSessionStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(AUTO_RELOAD_ENTER_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * 표식을 읽고 지운다(단회성).
 * 같은 페이지 로드에서 두 번 불려도(개발 모드 StrictMode의 효과 두 번 실행) 짧은 창 안에서는
 * 계속 true로 답해, 두 번째 판정이 랜딩을 다시 세우지 않게 한다.
 */
let autoReloadEnterConsumedAt: number | null = null;
const AUTO_RELOAD_ENTER_GRACE_MS = 2_000;

export function consumeAutoReloadEnter(
  storage: SessionStorageLike | null = defaultSessionStorage(),
  now: number = Date.now(),
): boolean {
  if (autoReloadEnterConsumedAt != null && now - autoReloadEnterConsumedAt <= AUTO_RELOAD_ENTER_GRACE_MS) {
    return true;
  }
  if (!hasAutoReloadEnter(storage)) return false;
  try {
    storage?.removeItem(AUTO_RELOAD_ENTER_KEY);
  } catch {
    // ignore
  }
  autoReloadEnterConsumedAt = now;
  return true;
}

/** 테스트 전용 — 모듈 수준 소비 시각을 초기화한다. */
export function resetAutoReloadEnterForTest(): void {
  autoReloadEnterConsumedAt = null;
}

function safeParams(search: string): URLSearchParams | null {
  try {
    return new URLSearchParams(search);
  } catch {
    return null;
  }
}

/** 공유 장면·사건·타격 쿼리 파라미터가 하나라도 있는가. */
export function hasSharedLinkParams(search: string): boolean {
  const params = safeParams(search);
  if (!params) return false;
  for (const key of SHARED_LINK_PARAMS) {
    if (params.has(key)) return true;
  }
  return false;
}

/** `#target` 형태의 해시 이동 — 빈 해시(`#`)와 최상단(`#top`)은 딥링크가 아니다. */
export function hasDeepLinkHash(hash: string): boolean {
  const target = hash.replace(/^#+/, "").trim().toLowerCase();
  return target.length > 0 && target !== "top";
}

/** `/e/…` 같은 짧은 공유 경로. */
export function isDeepLinkPath(pathname: string): boolean {
  return DEEP_LINK_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** 공유·딥링크로 들어왔는가 (경로·쿼리·해시). */
export function isSharedDeepLink(input: Pick<LandingCurtainInput, "pathname" | "search" | "hash">): boolean {
  return (
    isDeepLinkPath(input.pathname) ||
    hasSharedLinkParams(input.search) ||
    hasDeepLinkHash(input.hash)
  );
}

/**
 * 랜딩 막 표시 결정 — 순수 함수. window에 닿지 않으므로 SSR·테스트에서 그대로 쓴다.
 */
export function decideLandingCurtain(input: LandingCurtainInput): LandingCurtainDecision {
  // 독립 랜딩(/landing)은 그 자체가 랜딩이다 — 막을 겹치지 않는다.
  if (input.pathname === "/landing") return { show: false, reason: "landing-page" };

  const params = safeParams(input.search);
  const flag = params?.get("landing") ?? null;
  // 개발·점검용 스위치 — 예전처럼 끈다.
  if (flag === "0") return { show: false, reason: "landing-off" };
  // 다시 보고 싶을 때의 문 — 재방문·딥링크보다 우선한다.
  if (flag === "1") return { show: true, reason: "forced" };

  // 세션 중 자동 리로드로 돌아온 사람 — 쓰던 지구본 화면으로 바로 돌려보낸다(2026-12-20).
  if (input.autoReloadReturn) return { show: false, reason: "auto-reload-return" };

  // 보조 페이지에서 `지구본`을 눌러 온 사람 — 소개가 아니라 지도가 목적지다.
  if (params?.get("enter") === "1") return { show: false, reason: "direct-entry" };

  if (isSharedDeepLink(input)) return { show: false, reason: "shared-link" };
  // 모바일(폰·폭 768px 미만)은 소개 막 없이 앱 화면으로 바로 들어간다 (2026-12-10).
  if (input.isMobile) return { show: false, reason: "mobile" };
  // 재방문자에게도 막을 띄운다 (2026-12-07) — 이유만 따로 남기고 표시는 같다.
  if (input.returningVisitor) return { show: true, reason: "returning" };
  return { show: true, reason: "first-visit" };
}

/**
 * 모바일 화면인가 — 폰 기기(`isPhoneDevice`)이거나 폭이 768px 미만(`MOBILE_FEED_QUERY`)이면 참.
 *
 * 두 신호를 함께 보는 이유: 폰은 가로로 들면 폭이 768px을 넘고(높이로 잡힌다),
 * 반대로 넓은 폰은 좁은 쪽 폭이 640px을 넘는다. 어느 한 신호만 보면 그 사이가 비어,
 * 모바일 화면에만 소개 막이 다시 서게 된다. 둘 다 "모바일 UI가 첫 화면인 조건"이다.
 * SSR에서는 false — 그 프레임에는 막을 그리지 않는다.
 */
export function detectMobileScreen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (isPhoneDevice()) return true;
    return window.matchMedia(MOBILE_FEED_QUERY).matches;
  } catch {
    return false;
  }
}

/**
 * 현재 화면 기준 결정 — 마운트 뒤(effect 안)에서만 부른다.
 * SSR에서는 false(막 없음) — 그 프레임에는 아무것도 그리지 않으므로 화면 깜빡임이 없다.
 *
 * `isMobile`을 넘기면 그 값을 쓴다(화면이 마운트 뒤에 이미 판정해 둔 값).
 * 넘기지 않으면 여기서 `detectMobileScreen()`으로 읽는다.
 */
export function landingCurtainDecision(
  options: { isMobile?: boolean } = {},
): LandingCurtainDecision {
  if (typeof window === "undefined") return { show: false, reason: "first-visit" };
  try {
    return decideLandingCurtain({
      pathname: window.location.pathname,
      search: window.location.search,
      hash: window.location.hash,
      returningVisitor: readGlobeVisited(),
      isMobile: options.isMobile ?? detectMobileScreen(),
      autoReloadReturn: consumeAutoReloadEnter(),
    });
  } catch {
    return { show: true, reason: "first-visit" };
  }
}
