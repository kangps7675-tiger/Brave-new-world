/**
 * "방금 무엇이 도착했나" — 수신 표시 옆에 3초 섰다 사라지는 한 줄.
 *
 * 두 갈래만 센다.
 *  - 새 속보: 처음 목록을 받은 뒤 새로 생긴 사건 id. 제목과 좌표를 들고 온다(누르면 그 자리로).
 *  - 새 데이터: 항공기·선박·열점 수가 늘어난 만큼(`+14 항공기`). 지도가 움직이면 수가 출렁이므로
 *    숫자가 줄거나 그대로면 아무 일도 없다.
 *
 * 시끄러워지지 않게 지키는 것
 *  - 첫 화면은 기준선이다. 부팅하며 받은 목록으로는 소리도, 한 줄도 뜨지 않는다.
 *  - 데이터 갱신 알림은 9초에 한 번만. 폴링이 몇 초마다 도는 층이라 이 선이 없으면 계속 깜빡인다.
 *  - 그래도 소리는 arrivalSound가 한 번 더 조인다(8초). 화면과 소리가 따로 놀지 않게 둘 다 둔다.
 */

import { playArrivalBreaking, playArrivalTick } from "@/lib/arrivalSound";
import { pushFlashAlert, type FlashNewsCategory } from "@/lib/flashAlert";

export type ArrivalItem = {
  id: string;
  title: string;
  /** 좌표가 없으면 null — 누를 곳이 없다 */
  lat: number | null;
  lng: number | null;
  /** 발행처·채널 — 위쪽 배너에 «어디서»로 붙는다. 없으면 null */
  source?: string | null;
  /** 속보의 성격(타격·전선·폴리마켓 등) — 배너에 «왜 튀었나»로 붙는다. 모르면 null */
  category?: FlashNewsCategory | null;
};

export type ArrivalDbCounts = { adsb: number; ais: number; firms: number };

export type ArrivalSnapshot = {
  /** 최신순 속보 목록 — 앞에서부터 센다 */
  news: readonly ArrivalItem[];
  db: ArrivalDbCounts;
};

export type ArrivalNotice =
  | { kind: "news"; at: number; items: ArrivalItem[] }
  | { kind: "db"; at: number; counts: ArrivalDbCounts };

/** 한 줄이 서 있는 시간 */
export const ARRIVAL_VISIBLE_MS = 3_000;
/**
 * 첫 기준선을 세운 뒤 이만큼은 조용히 있는다.
 * 부팅하면 GDELT·소식 스트림·항적·열점이 차례로 도착해 목록이 몇 번이나 채워진다.
 * 그 첫 물결을 "새 소식"으로 읽으면 첫 화면부터 알림이 터진다.
 */
export const ARRIVAL_SETTLE_MS = 12_000;
/** 데이터 갱신 한 줄의 최소 간격 */
export const DB_NOTICE_COOLDOWN_MS = 9_000;
/** 한 줄에 담는 속보 수 — 넘치면 첫 건만 보이고 `외 N건`이 붙는다 */
export const NEWS_NOTICE_MAX = 3;
/** 제목을 이만큼에서 자른다 — 한 줄이라 넘치면 지도가 가려진다 */
export const NEWS_TITLE_MAX = 34;

/** 처음 받은 목록은 기준선이라 세지 않는다. 그 뒤 새로 생긴 것만 앞에서부터 */
export function newArrivalItems(
  prevIds: ReadonlySet<string> | null,
  items: readonly ArrivalItem[],
  max: number = NEWS_NOTICE_MAX,
): ArrivalItem[] {
  if (prevIds === null) return [];
  const out: ArrivalItem[] = [];
  for (const item of items) {
    if (prevIds.has(item.id)) continue;
    out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

/** 늘어난 수만 남긴다. 줄었거나 그대로면 null */
export function increasedCounts(
  prev: ArrivalDbCounts | null,
  next: ArrivalDbCounts,
): ArrivalDbCounts | null {
  if (prev === null) return null;
  const delta = {
    adsb: Math.max(0, Math.round(next.adsb) - Math.round(prev.adsb)),
    ais: Math.max(0, Math.round(next.ais) - Math.round(prev.ais)),
    firms: Math.max(0, Math.round(next.firms) - Math.round(prev.firms)),
  };
  if (delta.adsb === 0 && delta.ais === 0 && delta.firms === 0) return null;
  return delta;
}

export type ArrivalWatchState = { notice: ArrivalNotice | null };

let state: ArrivalWatchState = { notice: null };
let baselineIds: Set<string> | null = null;
let baselineCounts: ArrivalDbCounts | null = null;
let baselineAt: number | null = null;
let lastDbNoticeAt: number | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function show(notice: ArrivalNotice | null): void {
  state = { notice };
  if (expiryTimer != null) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
  if (notice !== null) {
    expiryTimer = setTimeout(() => {
      expiryTimer = null;
      if (state.notice === notice) {
        state = { notice: null };
        emit();
      }
    }, ARRIVAL_VISIBLE_MS);
  }
  emit();
}

/**
 * 화면 상태를 한 번 훑는다. 목록이 바뀔 때마다 부르면 되고, 처음 부른 한 번은 기준선만 세운다.
 * `now`는 테스트용 주입 자리.
 */
export function noteArrivalSnapshot(snapshot: ArrivalSnapshot, now: number = Date.now()): void {
  const ids = new Set(snapshot.news.map((item) => item.id));

  // 3초가 지난 한 줄은 다음 스냅샷이 왔을 때 먼저 치운다 — 타이머가 늦어도 오래 남지 않는다
  if (state.notice !== null && now - state.notice.at >= ARRIVAL_VISIBLE_MS) show(null);

  // 첫 스냅샷 — 기준선. 소리도 한 줄도 없다.
  if (baselineIds === null) {
    // 아직 아무것도 없는 화면은 기준선이 아니다. 첫 데이터가 와야 기준선을 세운다.
    const hasData =
      snapshot.news.length > 0 ||
      snapshot.db.adsb + snapshot.db.ais + snapshot.db.firms > 0;
    if (!hasData) return;
    baselineIds = ids;
    baselineCounts = { ...snapshot.db };
    baselineAt = now;
    return;
  }

  // 부팅 직후 첫 물결은 조용히 넘긴다(기준선만 갱신)
  if (baselineAt !== null && now - baselineAt < ARRIVAL_SETTLE_MS) {
    baselineIds = ids;
    baselineCounts = { ...snapshot.db };
    return;
  }

  const arrivals = newArrivalItems(baselineIds, snapshot.news);
  const dbDelta = increasedCounts(baselineCounts, snapshot.db);
  baselineIds = ids;
  baselineCounts = { ...snapshot.db };

  if (arrivals.length > 0) {
    show({ kind: "news", at: now, items: arrivals });
    playArrivalBreaking(now);
    // 화면 가장자리 번쩍 + 위쪽 배너 — 도착한 첫 건이 제목·발행처·좌표를 들고 간다
    const first = arrivals[0];
    if (first) {
      pushFlashAlert(
        {
          kind: "breaking",
          title: first.title,
          source: first.source ?? null,
          category: first.category ?? null,
          lat: first.lat,
          lng: first.lng,
        },
        now,
      );
    }
    return;
  }

  if (dbDelta && (lastDbNoticeAt == null || now - lastDbNoticeAt >= DB_NOTICE_COOLDOWN_MS)) {
    lastDbNoticeAt = now;
    show({ kind: "db", at: now, counts: dbDelta });
    playArrivalTick(now);
  }
}

export function getArrivalWatchState(): ArrivalWatchState {
  return state;
}

export function subscribeArrivalWatch(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetArrivalWatch(): void {
  if (expiryTimer != null) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
  state = { notice: null };
  baselineIds = null;
  baselineCounts = null;
  baselineAt = null;
  lastDbNoticeAt = null;
}

function trimTitle(title: string): string {
  const flat = title.replace(/\s+/g, " ").trim();
  if (flat.length <= NEWS_TITLE_MAX) return flat;
  return `${flat.slice(0, NEWS_TITLE_MAX - 1).trimEnd()}…`;
}

/** 한 줄 문구 — 화면과 화면 낭독기가 같은 글을 읽는다 */
export function arrivalNoticeText(notice: ArrivalNotice, lang: "ko" | "en"): string {
  const en = lang === "en";
  if (notice.kind === "news") {
    const first = notice.items[0];
    if (!first) return en ? "New flash" : "새 속보";
    const title = trimTitle(first.title);
    const rest = notice.items.length - 1;
    if (en) {
      return rest > 0 ? `New: ${title} +${rest}` : `New: ${title}`;
    }
    return rest > 0 ? `새 속보 · ${title} 외 ${rest}건` : `새 속보 · ${title}`;
  }

  const parts: string[] = [];
  if (notice.counts.adsb > 0) parts.push(en ? `+${notice.counts.adsb} aircraft` : `+${notice.counts.adsb} 항공기`);
  if (notice.counts.ais > 0) parts.push(en ? `+${notice.counts.ais} vessels` : `+${notice.counts.ais} 선박`);
  if (notice.counts.firms > 0) parts.push(en ? `+${notice.counts.firms} hotspots` : `+${notice.counts.firms} 열점`);
  return parts.join(" · ");
}
