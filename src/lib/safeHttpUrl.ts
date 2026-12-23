/**
 * 원문 링크는 빈 값이나 http(s)가 아닌 주소를 그리지 않는다.
 * A4 전보 창(`OfficialRecordA4Modal`)과 싱크탱크 리더가 같은 규칙을 쓴다.
 */
export function safeHttpUrl(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}

export function isHttpUrl(value: string | null | undefined): boolean {
  return safeHttpUrl(value) !== null;
}

/**
 * 페이지 안에서 이동해도 되는 주소 — http(s) 절대 주소이거나 같은 사이트 상대 경로만.
 * `javascript:` · `data:` · `vbscript:` 같은 스크립트 스킴과 프로토콜 상대(`//evil`)는 거부한다.
 * 내부 라우트(`/case/...`, `#sec`, `?tab=`)와 외부 원문 링크가 섞여 있는 React `href` 에 쓴다.
 */
export function safeNavigationHref(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  if (raw.startsWith("#") || raw.startsWith("?")) return raw;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  if (raw.startsWith("./") || raw.startsWith("../")) return raw;
  return safeHttpUrl(raw);
}
