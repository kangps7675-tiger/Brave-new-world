/**
 * 랜딩 막(LandingCurtain)을 띄울지 정하는 정책 — 순수 함수로 분리해 테스트한다.
 *
 * ── 왜 바꾸나 ──────────────────────────────────────────────────────
 * 예전 규칙은 "처음이든 매번이든 무조건 띄운다"였다(2026-10-20 결정). 지구본만
 * 보면 반짝이는 게 무슨 뜻인지 모르니 한 번은 읽게 하자는 뜻이었는데, 그 "한 번"이
 * 매번이 되면서 두 사람에게 값을 치르게 했다:
 *
 *  1. **공유 링크로 온 사람** — 카카오톡으로 장면(?scene=1&lat=…)이나 사건 파일
 *     링크를 받아 눌렀는데, 보려던 장면 대신 소개 페이지가 먼저 덮인다. 보내 준
 *     사람이 이미 "이걸 봐"라고 말한 뒤라 설명이 한 번 더 필요 없다.
 *  2. **다시 온 사람** — 어제 지구본을 봤고 브라우저도 기억하는데, 새 탭마다
 *     같은 막을 다시 걷어야 한다.
 *
 * ── 규칙 ─────────────────────────────────────────────────────────
 *  - `?landing=0`            → 띄우지 않음 (개발·점검용 스위치, 그대로 유지)
 *  - `?landing=1`            → 반드시 띄움 (첫 방문 화면을 다시 보고 싶을 때의 문)
 *  - `/landing`              → 이 판단을 쓰지 않음 (독립 랜딩은 그 자체가 랜딩)
 *  - 공유·딥링크             → 띄우지 않음
 *  - 재방문(GLOBE_VISITED_KEY) → 띄우지 않음
 *  - 그 밖의 첫 방문 `/`      → 띄움
 *
 * 재방문 표시는 "지구본에 들어갔다"는 사실 하나로만 남긴다 — 막을 걷었거나,
 * 공유 링크로 막을 건너뛰고 바로 지구본을 봤거나. 그래서 다음에 평범한 `/`로
 * 오면 소개는 이미 본 것으로 친다.
 *
 * SSR 안전: 이 모듈은 window·localStorage에 닿지 않는다. 실제 값은
 * `landingCurtainDecision()`이 마운트 뒤에 읽고, 그 전에는 아무것도 그리지 않는다
 * (hydration 불일치 없음).
 */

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
  | "landing-page"
  | "landing-off"
  | "forced";

export type LandingCurtainDecision = {
  show: boolean;
  reason: LandingCurtainReason;
};

export type LandingCurtainInput = {
  pathname: string;
  search: string;
  hash: string;
  /** 이 브라우저가 지구본에 들어간 적 있는가 (GLOBE_VISITED_KEY) */
  returningVisitor: boolean;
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

  if (isSharedDeepLink(input)) return { show: false, reason: "shared-link" };
  if (input.returningVisitor) return { show: false, reason: "returning" };
  return { show: true, reason: "first-visit" };
}

/**
 * 현재 화면 기준 결정 — 마운트 뒤(effect 안)에서만 부른다.
 * SSR에서는 false(막 없음) — 그 프레임에는 아무것도 그리지 않으므로 화면 깜빡임이 없다.
 */
export function landingCurtainDecision(): LandingCurtainDecision {
  if (typeof window === "undefined") return { show: false, reason: "first-visit" };
  try {
    return decideLandingCurtain({
      pathname: window.location.pathname,
      search: window.location.search,
      hash: window.location.hash,
      returningVisitor: readGlobeVisited(),
    });
  } catch {
    return { show: true, reason: "first-visit" };
  }
}
