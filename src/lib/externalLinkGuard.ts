/**
 * 외부 피드 URL 방어 — 브라우저에서 `javascript:`·`data:` 같은 스크립트 스킴 이동을 막는다.
 *
 * 외부 OSINT·뉴스·텔레그램 피드는 원문 주소를 그대로 싣는다. 서버 응답을 일일이
 * 거르지 못한 화면이 있어도, 링크 클릭과 `window.open` 이 한 곳에서 http(s) 밖의
 * 스킴을 차단하면 XSS로 이어지지 않는다. 개별 컴포넌트는 `safeHttpUrl` ·
 * `safeNavigationHref` 로 한 번 더 거른다(방어 심층화).
 */

import { safeHttpUrl } from "./safeHttpUrl";

export const ALLOWED_SCHEMES = new Set(["http", "https", "mailto", "tel", "sms"]);

/** 안전한 http(s) 주소만 새 탭으로 연다. 스킴이 이상하면 아무 것도 하지 않고 false. */
export function openExternalUrl(raw: string | null | undefined): boolean {
  const safe = safeHttpUrl(raw);
  if (!safe) return false;
  if (typeof window !== "undefined") {
    window.open(safe, "_blank", "noopener,noreferrer");
  }
  return true;
}

/**
 * 링크 `href` 가 스크립트 실행·위험 스킴인지.
 * 탭·개행·공백을 섞은 `java\nscript:` 우회도 브라우저가 실행하므로 먼저 걷어내고 본다.
 */
export function isUnsafeAnchorHref(raw: string | null | undefined): boolean {
  if (typeof raw !== "string" || !raw) return false;
  const normalized = raw.replace(/[\u0000-\u0020\u007f]+/g, "").toLowerCase();
  if (!normalized) return false;
  if (normalized.startsWith("#") || normalized.startsWith("?")) return false;
  if (normalized.startsWith("//")) return true;
  if (normalized.startsWith("/")) return false;
  if (normalized.startsWith("./") || normalized.startsWith("../")) return false;
  const match = /^([a-z][a-z0-9+.-]*):/.exec(normalized);
  if (!match) return false; // 스킴 없는 상대 경로
  return !ALLOWED_SCHEMES.has(match[1]!);
}

function findAnchor(target: EventTarget | null): Element | null {
  if (!target || typeof (target as Element).closest !== "function") return null;
  return (target as Element).closest("a[href]");
}

/** 문서의 모든 `<a href>` 클릭·보조 클릭을 캡처 단계에서 검사한다. 정리 함수를 돌려준다. */
export function installExternalLinkGuard(doc: Document = document): () => void {
  const onClick = (event: Event) => {
    const anchor = findAnchor(event.target);
    if (!anchor) return;
    // 다운로드 링크(blob: 객체 URL)는 파일 저장용이다 — 페이지 이동 스킴 검사 대상이 아니다.
    if (typeof (anchor as Element).hasAttribute === "function" && anchor.hasAttribute("download")) return;
    if (isUnsafeAnchorHref(anchor.getAttribute("href"))) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("auxclick", onClick, true);
  return () => {
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("auxclick", onClick, true);
  };
}

/**
 * `window.open` 도 같은 규칙으로 감싼다 — 외부 URL 을 여는 기존 코드 경로가
 * 여럿이라 한 곳에서 해석 후 http(s) 가 아닌 주소는 열지 않는다. 정리 함수를 돌려준다.
 */
export function installWindowOpenGuard(win: Window = window): () => void {
  const original = win.open;
  const guarded = function (
    this: Window,
    url?: string | URL,
    target?: string,
    features?: string,
  ): Window | null {
    if (url != null) {
      const raw = String(url);
      let parsed: URL;
      try {
        parsed = new URL(raw, win.location.href);
      } catch {
        return null;
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    }
    return original.call(win, url as string | URL | undefined, target, features);
  };
  win.open = guarded as typeof win.open;
  return () => {
    if (win.open === (guarded as typeof win.open)) win.open = original;
  };
}
