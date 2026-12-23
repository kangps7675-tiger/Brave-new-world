/**
 * 사안마다 마지막으로 본 시각 — 「지난번 이후 바뀐 점」의 기준. 이 브라우저에만 남는다(서버로 보내지 않는다).
 */
const KEY = "straitdesk-issue-seen-v1";

function readAll(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function lastSeenOf(issueId: string): string | null {
  const v = readAll()[issueId];
  return typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : null;
}

export function markSeen(issueId: string, iso: string): void {
  if (typeof window === "undefined") return;
  try {
    const all = readAll();
    all[issueId] = iso;
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* 저장 못 해도 보고서는 읽힌다 */
  }
}
