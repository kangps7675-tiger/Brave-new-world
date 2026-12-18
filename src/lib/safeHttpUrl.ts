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
