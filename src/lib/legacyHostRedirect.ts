/**
 * 옛 주소로 들어온 페이지 요청을 새 주소(crosscheckglobe.com)로 넘긴다.
 *
 * - 페이지(GET·HEAD)만 308로 넘긴다. 경로와 쿼리는 그대로 붙인다.
 * - `/api`는 넘기지 않는다. 다른 출처로 리다이렉트되면 브라우저·fetch가 Authorization 헤더를 떨어뜨리고,
 *   옛 주소를 들고 있는 워커 설정이나 앱이 있을 수 있어서다. 그래서 API 출처 허용 목록에도 옛 주소를 남긴다.
 * - 옛 도메인 verdictglobe.com · www.verdictglobe.com은 2026-12-24 도메인 전환 전에 쓰던 주소다.
 *   DNS를 새 도메인으로 옮겼어도 옛 주소가 어딘가에 남아 있을 때를 위해 넘긴다.
 * - Vercel 미리보기 주소(다른 *.vercel.app)는 건드리지 않는다. 정확히 아래 호스트만 본다.
 * - 급할 때 `LEGACY_HOST_REDIRECT=off`로 끈다.
 */
import { SITE_URL } from "@/lib/siteUrl";

export const LEGACY_HOSTS: ReadonlySet<string> = new Set([
  "conflict-view.vercel.app",
  "verdictglobe.com",
  "www.verdictglobe.com",
]);

function redirectDisabled(): boolean {
  const flag = (process.env.LEGACY_HOST_REDIRECT ?? "").trim().toLowerCase();
  return flag === "off" || flag === "false" || flag === "0";
}

export function legacyRedirectTarget(input: {
  method: string;
  hostname: string;
  pathname: string;
  search: string;
}): string | null {
  if (redirectDisabled()) return null;
  if (input.method !== "GET" && input.method !== "HEAD") return null;
  if (!LEGACY_HOSTS.has(input.hostname.toLowerCase())) return null;
  if (input.pathname === "/api" || input.pathname.startsWith("/api/")) return null;
  // 사이트 주소가 옛 주소로 잡혀 있으면 자기 자신으로 도는 리다이렉트가 되니 넘기지 않는다
  let siteHost = "";
  try {
    siteHost = new URL(SITE_URL).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!siteHost || LEGACY_HOSTS.has(siteHost)) return null;
  return `${SITE_URL}${input.pathname}${input.search}`;
}
