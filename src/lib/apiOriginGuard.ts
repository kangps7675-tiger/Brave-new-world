/**
 * /api 쓰기 요청의 출처(Origin) 가드.
 *
 * 브라우저가 다른 사이트에서 우리 API 로 POST 를 보내면 `Origin` 헤더가 붙고
 * `Sec-Fetch-Site` 는 `cross-site` 가 된다. 응답은 CORS 로 읽지 못하지만 요청 자체는
 * 서버에 닿아 토큰·쿼터를 쓴다. 그런 요청을 403 으로 끊는다.
 *
 * - Origin 이 우리 호스트와 같으면 통과(미리보기 배포 포함)
 * - 운영 도메인 허용 목록에 있으면 통과
 * - Origin·Sec-Fetch-Site 가 둘 다 없으면 통과 — curl 같은 비브라우저 클라이언트는
 *   세션 쿠키·시크릿 게이트가 따로 막는다
 * - Sec-Fetch-Site 가 cross-site 이거나 Origin 이 허용 목록 밖이면 차단
 */

/**
 * 항상 허용하는 운영 출처.
 * 대표 주소는 www 이고 비-www 는 www 로 308 리다이렉트된다. 둘 다 허용하고,
 * 옛 도메인(verdictglobe.com · www.verdictglobe.com)과 옛 주소(conflict-view.vercel.app)는
 * 구주소 호환을 위해 남긴다(2026-12-24 crosscheckglobe.com으로 전환).
 */
const ALLOWED_API_ORIGINS = new Set<string>([
  "https://crosscheckglobe.com",
  "https://www.crosscheckglobe.com",
  "https://verdictglobe.com",
  "https://www.verdictglobe.com",
  "https://conflict-view.vercel.app",
]);

/**
 * 쉼표로 추가 출처를 넣을 수 있다(예: 다른 미리보기 도메인).
 * 환경변수 이름은 브랜드 전환 전에 등록된 이름 그대로 둔다(VERDICTGLOBE_ALLOWED_ORIGINS).
 */
function envExtraOrigins(): Set<string> {
  const out = new Set<string>();
  const raw = process.env.VERDICTGLOBE_ALLOWED_ORIGINS?.trim();
  if (raw) {
    for (const part of raw.split(",")) {
      const value = part.trim();
      if (!value) continue;
      try {
        out.add(new URL(value).origin);
      } catch {
        // 잘못된 값은 무시
      }
    }
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) out.add(`https://${vercelUrl.replace(/^https?:\/\//, "")}`);
  return out;
}

/** 요청이 향한 호스트(프록시 헤더 우선) */
export function requestHost(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const host = request.headers.get("host")?.trim();
  if (host) return host;
  try {
    return new URL(request.url).host;
  } catch {
    return "";
  }
}

function isLocalHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/** Origin 헤더 값이 이 요청에서 허용되는 출처인가. 헤더가 없으면 true(비브라우저). */
export function isAllowedApiOrigin(originHeader: string | null, request: Request): boolean {
  if (!originHeader) return true;
  let origin: URL;
  try {
    origin = new URL(originHeader);
  } catch {
    return false; // "null" 등 해석 불가 출처는 거부
  }
  if (origin.protocol !== "https:" && origin.protocol !== "http:") return false;

  const host = requestHost(request);
  if (host && origin.host === host) return true;
  if (ALLOWED_API_ORIGINS.has(origin.origin)) return true;
  if (envExtraOrigins().has(origin.origin)) return true;
  if (process.env.NODE_ENV !== "production" && isLocalHostname(origin.hostname)) return true;
  return false;
}

/**
 * 브라우저가 다른 사이트에서 보낸(또는 허용되지 않은 출처에서 보낸) 요청인가.
 * Origin 도 Sec-Fetch-Site 도 없는 요청은 비브라우저 클라이언트이므로 여기서는 통과시킨다.
 */
export function isCrossSiteApiRequest(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") return true;
  const origin = request.headers.get("origin");
  if (origin && !isAllowedApiOrigin(origin, request)) return true;
  return false;
}

/** 차단 대상이면 403 Response, 아니면 null */
export function rejectCrossSiteApiRequest(request: Request): Response | null {
  if (!isCrossSiteApiRequest(request)) return null;
  return Response.json(
    { error: "cross_site_blocked", message: "Cross-site API requests are not allowed." },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
