/**
 * 아침 메일의 「CrossCheckGlobe에서 A4로 열기」 링크가 싣는 값 — `/?enter=1&record=<id>`.
 * 순수 함수만 둔다(워커의 메일 렌더러·화면의 깊은 링크가 같은 규칙을 쓴다).
 *
 * 메일 쪽: `a4DeepLink(base, recordId)` → `https://…/?enter=1&record=<encodeURIComponent(id)>`
 * 화면 쪽: `recordIdFromSearch(location.search)` → 그 문서 id (없거나 이상하면 null)
 */

export function a4DeepLink(publicBase: string, recordId: string): string {
  const base = publicBase.replace(/\/+$/, "");
  return `${base}/?enter=1&record=${encodeURIComponent(recordId)}`;
}

export function recordIdFromSearch(search: string): string | null {
  try {
    const raw = new URLSearchParams(search).get("record");
    const id = raw?.trim() ?? "";
    return id ? id.slice(0, 200) : null;
  } catch {
    return null;
  }
}
