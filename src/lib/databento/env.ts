/** 서버 전용 — 브라우저에 노출 금지 */

/**
 * Databento는 유료라 기본으로 끈다(2026-12-23, 필성 지시). 키가 환경 변수에 남아 있어도
 * `DATABENTO_ENABLED=1`을 따로 주지 않으면 키가 없는 것으로 보고 Yahoo·FRED로만 간다.
 */
export function isDatabentoEnabled(): boolean {
  return process.env.DATABENTO_ENABLED?.trim() === "1";
}

export function getDatabentoApiKey(): string | null {
  if (!isDatabentoEnabled()) return null;
  const key = process.env.DATABENTO_API_KEY?.trim();
  return key || null;
}

export function hasDatabentoApiKey(): boolean {
  return Boolean(getDatabentoApiKey());
}
