/**
 * 내부 워커(Cloudflare Cron) → 사이트 읽기 API 호출의 인증 헤더.
 *
 * 운영 `/api/*` 읽기 가드(`src/lib/apiAccessGuard.ts`)는 브라우저 세션 쿠키·같은 출처 Referer·
 * 내부 서비스 UA·서버 시크릿 헤더 중 하나가 없는 요청을 403(`api_access_denied`)으로 막는다.
 * Cloudflare Workers 의 `fetch` 는 기본 User-Agent 조차 보내지 않으므로, 크론이 아침 브리핑·
 * 트레이더 노트·심층 보고서 재료를 받아 오려면 사이트와 이미 공유하는 `INGEST_CRON_SECRET` 을
 * `Authorization: Bearer <secret>` 로 붙여야 한다.
 *
 * 사이트 쪽(`hasValidServerSecretHeader`)은 상수 시간 비교로 검증하며, 시크릿이 없거나 틀리면
 * 예전처럼 403 이다(외부 스크래퍼 차단은 그대로). 시크릿 값은 로그·에러 메시지에 남기지 않는다.
 */

/** 내부 호출 인증 헤더 — 시크릿이 비면 빈 객체(헤더 없음, fail-closed 유지) */
export function internalApiAuthHeaders(secret?: string | null): Record<string, string> {
  const token = typeof secret === "string" ? secret.trim() : "";
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}
