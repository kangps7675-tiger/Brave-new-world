/**
 * 심층 보고서 읽음 기록 — 기기 안에만 남긴다.
 *
 * 왜 localStorage인가
 *  - 로그인 없이 쓰는 앱이다. 읽음 기록 하나 때문에 계정을 만들게 하지 않는다.
 *  - 서버로 보내지 않으므로 "무엇을 읽었는지"가 우리 쪽에 쌓이지 않는다. 기기를 바꾸면 사라진다.
 *
 * 값은 `열쇠 → 마지막으로 읽은 시각(ms)` 하나뿐이다. 열쇠는 `doc:<문서 id>`,
 * `research:<글 주소>` 꼴이라 같은 문서를 다른 보고서에서 다시 봐도 한 번만 센다.
 */

export const DEEP_REPORT_READ_STORAGE_KEY = "cv.deepReport.read.v1";

/** 너무 오래 쌓이지 않게 — 넘치면 가장 오래된 기록부터 버린다 */
const MAX_MARKS = 400;

export type ReadProgress = { read: Record<string, number> };

export function emptyProgress(): ReadProgress {
  return { read: {} };
}

/** 저장된 글을 읽는다. 깨졌거나 형식이 다르면 빈 기록으로 시작한다(화면을 막지 않는다). */
export function parseProgress(raw: string | null): ReadProgress {
  if (!raw) return emptyProgress();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return emptyProgress();
    const read = (parsed as { read?: unknown }).read;
    if (!read || typeof read !== "object") return emptyProgress();
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(read as Record<string, unknown>)) {
      if (typeof value === "number" && Number.isFinite(value) && key) out[key] = value;
    }
    return { read: out };
  } catch {
    return emptyProgress();
  }
}

export function serializeProgress(progress: ReadProgress): string {
  return JSON.stringify(progress);
}

/** 한 건 읽음. 시각을 새로 찍고, 상한을 넘으면 가장 오래된 기록을 버린다. */
export function markRead(progress: ReadProgress, key: string, now = Date.now()): ReadProgress {
  if (!key) return progress;
  const read = { ...progress.read, [key]: now };
  const keys = Object.keys(read);
  if (keys.length > MAX_MARKS) {
    keys
      .sort((a, b) => read[a] - read[b])
      .slice(0, keys.length - MAX_MARKS)
      .forEach((old) => delete read[old]);
  }
  return { read };
}

export function markUnread(progress: ReadProgress, key: string): ReadProgress {
  if (!(key in progress.read)) return progress;
  const read = { ...progress.read };
  delete read[key];
  return { read };
}

export function isRead(progress: ReadProgress, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(progress.read, key);
}

/** 오늘(기기 시간 기준) 0시 */
export function startOfDay(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** 읽은 근거 수 — keys를 주면 그중에서만 센다 */
export function countRead(progress: ReadProgress, keys?: readonly string[]): number {
  if (!keys) return Object.keys(progress.read).length;
  let n = 0;
  for (const key of keys) if (isRead(progress, key)) n += 1;
  return n;
}

/** 오늘 확인한 근거 수 */
export function countReadToday(progress: ReadProgress, now = Date.now()): number {
  const from = startOfDay(now);
  let n = 0;
  for (const at of Object.values(progress.read)) if (at >= from) n += 1;
  return n;
}

/** 저장소가 없으면(서버 렌더·사생활 보호 모드) 빈 기록으로 조용히 넘어간다 */
export function loadProgress(storage?: Storage): ReadProgress {
  try {
    const box = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!box) return emptyProgress();
    return parseProgress(box.getItem(DEEP_REPORT_READ_STORAGE_KEY));
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress: ReadProgress, storage?: Storage): void {
  try {
    const box = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!box) return;
    box.setItem(DEEP_REPORT_READ_STORAGE_KEY, serializeProgress(progress));
  } catch {
    // 저장이 막혀도(용량 초과·사생활 모드) 읽기는 계속된다. 화면을 막지 않는다.
  }
}
