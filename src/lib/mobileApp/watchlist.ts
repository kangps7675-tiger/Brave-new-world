/**
 * 「지켜보기」 — 사건 카드에 별표를 달아 두고, 그 사건의 확인 상태가 바뀌거나
 * 새 공식 문서가 붙으면 앱 위에 표시를 띄운다.
 *
 * 저장은 기기 안(localStorage)에만 한다. 서버에 계정을 만들지 않으므로
 * 별표는 이 폰에서만 보인다. 별표를 달 때의 확인 상태와 문서 수를 같이 적어 두고,
 * 나중에 읽은 값과 견주어 무엇이 달라졌는지 가린다.
 */

import type { FlashVerdict } from "@/lib/news/flashVerdict";

export const MOBILE_WATCH_KEY = "straitdesk-mobile-watch-v1";

/** 별표를 달 때 적어 두는 상태 */
export type WatchSnapshot = {
  verdict: FlashVerdict;
  docCount: number;
};

export type WatchEntry = WatchSnapshot & {
  id: string;
  addedAt: number;
};

export type WatchMap = Record<string, WatchEntry>;

/** 달라진 것 한 건 */
export type WatchChange = {
  id: string;
  /** 사건 제목 — 알림 줄에 그대로 쓴다 */
  title?: string;
  kind: "verdict" | "docs";
  /** 달라지기 전 */
  from: FlashVerdict;
  /** 지금 */
  to: FlashVerdict;
  /** 새로 붙은 공식 문서 수 */
  newDocs: number;
  /** 지금 상태 — 확인했다고 표시할 때 그대로 적는다 */
  now: WatchSnapshot;
};

const VERDICTS: readonly FlashVerdict[] = ["confirmed", "likely", "solo", "nodata"];

function isVerdict(value: unknown): value is FlashVerdict {
  return typeof value === "string" && (VERDICTS as readonly string[]).includes(value);
}

/** 저장된 별표 읽기. 깨진 값은 버리고 빈 목록으로 돌려준다 */
export function readWatchlist(): WatchMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MOBILE_WATCH_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: WatchMap = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (!id || typeof value !== "object" || value === null) continue;
      const entry = value as Partial<WatchEntry>;
      if (!isVerdict(entry.verdict)) continue;
      const docCount = Number(entry.docCount);
      out[id] = {
        id,
        verdict: entry.verdict,
        docCount: Number.isFinite(docCount) ? Math.max(0, docCount) : 0,
        addedAt: Number.isFinite(Number(entry.addedAt)) ? Number(entry.addedAt) : 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function writeWatchlist(map: WatchMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MOBILE_WATCH_KEY, JSON.stringify(map));
  } catch {
    // 저장 공간이 꽉 차도 화면은 계속 쓴다
  }
}

export function isWatched(map: WatchMap, id: string): boolean {
  return Boolean(map[id]);
}

/** 별표를 달거나 뗀다. 새로 단 별표는 지금 상태를 적어 둔다 */
export function toggleWatch(
  map: WatchMap,
  id: string,
  snapshot: WatchSnapshot,
  now = Date.now(),
): WatchMap {
  const next: WatchMap = { ...map };
  if (next[id]) {
    delete next[id];
    return next;
  }
  next[id] = {
    id,
    verdict: snapshot.verdict,
    docCount: Math.max(0, Math.floor(snapshot.docCount)),
    addedAt: now,
  };
  return next;
}

/** 달라진 것을 확인했다고 표시 — 지금 상태를 다시 적어 둔다 */
export function acknowledgeWatch(
  map: WatchMap,
  id: string,
  snapshot: WatchSnapshot,
): WatchMap {
  const entry = map[id];
  if (!entry) return map;
  return {
    ...map,
    [id]: {
      ...entry,
      verdict: snapshot.verdict,
      docCount: Math.max(0, Math.floor(snapshot.docCount)),
    },
  };
}

/**
 * 확인 상태가 달라졌는가.
 * 확인으로 올라가는 쪽(유력 → 확인)은 그 자체로 알릴 만한 일이라 먼저 본다.
 * 자료 없음 → 유력도 새 보도가 붙었다는 뜻이므로 알린다.
 */
export function watchChangeKind(
  before: WatchSnapshot | undefined,
  now: WatchSnapshot,
): "none" | "verdict" | "docs" {
  if (!before) return "none";
  if (before.verdict !== now.verdict) return "verdict";
  if (now.docCount > before.docCount) return "docs";
  return "none";
}

/** 지금 사건 목록과 견줘 달라진 별표만 추린다 */
export function watchChanges(
  map: WatchMap,
  rows: readonly ({ id: string; title?: string } & WatchSnapshot)[],
): WatchChange[] {
  const out: WatchChange[] = [];
  for (const row of rows) {
    const entry = map[row.id];
    if (!entry) continue;
    const kind = watchChangeKind(entry, row);
    if (kind === "none") continue;
    out.push({
      id: row.id,
      title: row.title,
      kind,
      from: entry.verdict,
      to: row.verdict,
      newDocs: Math.max(0, row.docCount - entry.docCount),
      now: { verdict: row.verdict, docCount: row.docCount },
    });
  }
  return out;
}

/** 별표 목록 순서 — 최근에 단 것부터 */
export function sortedWatchEntries(map: WatchMap): WatchEntry[] {
  return Object.values(map).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
}
