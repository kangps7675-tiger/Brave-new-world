/**
 * 문서(`<html lang>`) 언어 판정 — 미들웨어와 루트 레이아웃이 같은 규칙을 본다.
 *
 * 배경(2026-12-28): 영문권 SEO를 열면서 글로벌 루트 `/`는 영어가 기본이 됐다.
 * 그 전에는 모든 페이지가 `<html lang="ko">`로 내려가 `/chokepoints/*` 같은
 * 영문 문서까지 한국어 문서로 신고됐다. 반대로 한국어 전용 라우트(`/ko`,
 * `/korea` 등)는 여전히 SSR HTML에 `lang="ko"`가 박혀야 한다.
 *
 * ── 왜 미들웨어 헤더인가 ──────────────────────────────────────────
 * Next.js App Router에서 `<html>`은 루트 레이아웃 하나만 그릴 수 있다.
 * 루트 레이아웃은 URL을 직접 모르므로, 미들웨어가 요청 헤더
 * `x-cv-html-lang`에 경로별 언어를 실어 보내고 레이아웃이 그걸 읽는다.
 * `dynamic = "force-static"`인 초크포인트 문서는 헤더를 빈 값으로 받아
 * 기본값 "en"으로 정적 생성된다 — 초크포인트 문서는 영어가 맞다.
 *
 * ⚠️ Accept-Language로 리디렉트하지 않는다. 크롤러가 `/`를 못 읽거나
 * 언어별 URL이 서로를 리디렉트로 삼키는 함정을 만들지 않기 위해서다.
 * 언어는 어디까지나 "이 URL이 어떤 언어 문서인가"의 신호일 뿐이다.
 */

/** 미들웨어 → 루트 레이아웃으로 넘기는 요청 헤더 이름 */
export const HTML_LANG_HEADER = "x-cv-html-lang";

export type HtmlLang = "en" | "ko";

/**
 * 한국어가 기본인 단일 경로(대응하는 영문 URL이 따로 없는 문서들).
 * `/ko`·`/korea`는 한국어 전용, `/leadership`·`/missile-tracker`는 제목·본문이
 * 한국어로만 쓰인 화면이다.
 */
const KOREAN_PRIMARY_PATHS = ["/korea", "/leadership", "/missile-tracker"] as const;

/**
 * 쿼리 `?lang=en`으로 영문판을 여는 이중 언어 문서 — 쿼리가 없으면 한국어 기본.
 * (`/sources`, `/corrections`, `/lead-record` 화면의 기본값과 같다)
 */
const KOREAN_DEFAULT_BILINGUAL_PATHS = ["/sources", "/corrections", "/lead-record"] as const;

function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const withLeading = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (withLeading.length <= 1) return "/";
  const trimmed = withLeading.replace(/\/+$/, "");
  return trimmed || "/";
}

function matchesPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * 경로 자체가 언어를 정하는 진입점 — `/en`, `/ko` (하위 경로 포함).
 * 클라이언트 첫 방문 기본 언어(`layerPrefs`)도 이 함수를 쓴다.
 */
export function pathLanguagePreset(pathname: string | null | undefined): HtmlLang | null {
  if (!pathname) return null;
  const p = normalizePathname(pathname);
  if (matchesPath(p, "/en")) return "en";
  if (matchesPath(p, "/ko")) return "ko";
  return null;
}

function readQueryLang(search: URLSearchParams | string | null | undefined): HtmlLang | null {
  if (!search) return null;
  let value: string | null = null;
  if (typeof search === "string") {
    const raw = search.startsWith("?") ? search.slice(1) : search;
    value = new URLSearchParams(raw).get("lang");
  } else {
    value = search.get("lang");
  }
  const v = (value ?? "").trim().toLowerCase();
  return v === "en" || v === "ko" ? v : null;
}

/**
 * 요청 경로(+쿼리)에 맞는 문서 언어.
 *
 * 1. `/en`·`/ko` 경로 → 그 경로의 언어
 * 2. `?lang=en|ko` → 명시한 언어
 * 3. 한국어 전용·한국어 기본 경로 → ko
 * 4. 그 외 전부 → en (글로벌 기본값)
 */
export function htmlLangForRequest(
  pathname: string,
  search?: URLSearchParams | string | null,
): HtmlLang {
  // 편의: 경로 문자열에 쿼리가 붙어 들어와도("/sources?lang=en") 나눠서 본다.
  let path = pathname;
  let query = search;
  const qIndex = pathname.indexOf("?");
  if (qIndex >= 0) {
    path = pathname.slice(0, qIndex) || "/";
    if (query == null || query === "") query = pathname.slice(qIndex + 1);
  }

  const preset = pathLanguagePreset(path);
  if (preset) return preset;

  const queryLang = readQueryLang(query);
  if (queryLang) return queryLang;

  const p = normalizePathname(path);
  if (KOREAN_PRIMARY_PATHS.some((prefix) => matchesPath(p, prefix))) return "ko";
  if (KOREAN_DEFAULT_BILINGUAL_PATHS.some((prefix) => matchesPath(p, prefix))) return "ko";
  return "en";
}

/** 미들웨어가 실어 보낸 헤더 값 해석 — 없거나 이상하면 "en" */
export function parseHtmlLangHeader(value: string | null | undefined): HtmlLang {
  return (value ?? "").trim().toLowerCase() === "ko" ? "ko" : "en";
}
