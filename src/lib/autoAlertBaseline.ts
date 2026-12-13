/**
 * 자동 경보 훅의 '첫 스냅샷' 기준선.
 *
 * 왜 필요한가 — 사용자 보고(2026-12-13): "체크박스를 키면 왜 레이어 창이랑 UX 알림창이
 * 튀어나오냐". 자동 경보 훅들이 **처음 본 데이터**를 **새 경보**로 읽고 있었다.
 * 레이어가 꺼져 있으면 피드를 아예 부르지 않는 소스가 많다(예: /api/cross-strait-signal,
 * UKMTO 폴링). 그래서 체크박스를 켠 직후 도착한 첫 스냅샷 전체가 '미확인 키'가 되고,
 * 전보 양피지·공습 양피지·해상 경보 창이 체크 한 번에 튀어나온다.
 *
 * 규칙
 *  - 진짜 첫 스냅샷(seen === null): 기준선만 채운다(경보 없음).
 *  - 비어 있던 피드가 처음 채워진 스냅샷(0건 → N건): 레이어를 막 켠 것이라 기준선만 채운다.
 *  - 사용자가 방금 레이어/버튼을 조작했다면(QUIET_MS): 새 키를 조용히 기준선에 넣는다.
 *    체크박스 조작은 '경보'가 아니라 '내가 방금 켠 것'이다.
 *
 * 순수 모듈 — 시계와 상태는 호출측이 넘긴다. 화면과 분리해 테스트한다.
 */

/** 체크박스·토글 조작 직후 이 시간 동안은 새 키를 경보로 읽지 않는다 */
export const AUTO_ALERT_TOGGLE_QUIET_MS = 4_000;

let lastUserToggleAt = 0;
let userToggleCount = 0;

/** 사용자가 레이어·버튼을 직접 조작했다 (togglePref·카테고리·패널 적용 등) */
export function markUserLayerToggle(now: number = Date.now()): void {
  lastUserToggleAt = now;
  userToggleCount += 1;
}

/** 마지막 조작 시각 (0이면 조작 없음) */
export function userLayerToggleAt(): number {
  return lastUserToggleAt;
}

/** 지금까지 사용자가 레이어를 조작한 횟수 — 세션 안에서 늘어났는지 비교할 때 쓴다 */
export function userLayerToggleCount(): number {
  return userToggleCount;
}

/** 테스트·재접속 초기화 */
export function resetUserLayerToggleClock(): void {
  lastUserToggleAt = 0;
  userToggleCount = 0;
}

/** 방금(기본 4초 안) 사용자가 레이어를 조작했는가 */
export function isUserLayerToggleQuiet(
  now: number = Date.now(),
  windowMs: number = AUTO_ALERT_TOGGLE_QUIET_MS,
): boolean {
  if (lastUserToggleAt === 0) return false;
  const dt = now - lastUserToggleAt;
  return dt >= 0 && dt < windowMs;
}

export type AutoAlertBaseline = {
  /** 지금까지 경보를 낸 키 — null 이면 아직 첫 스냅샷 전 */
  seen: Set<string> | null;
  /** 직전 스냅샷의 키 수 — 0 → N 전이를 '피드 재개'로 본다 */
  count: number;
};

export type AutoAlertResolved = {
  seen: Set<string>;
  count: number;
  /** 이번에 새로 들어온 키 (기준선이면 빈 배열) */
  fresh: string[];
  /** 이번 스냅샷을 경보 대신 기준선으로만 삼켰는가 */
  seeded: boolean;
};

export const EMPTY_AUTO_ALERT_BASELINE: AutoAlertBaseline = { seen: null, count: 0 };

export function resolveAutoAlertKeys(
  prev: AutoAlertBaseline,
  keys: readonly string[],
  opts: { now?: number; quiet?: boolean; quietMs?: number; commit?: boolean } = {},
): AutoAlertResolved {
  const now = opts.now ?? Date.now();
  const quiet =
    opts.quiet ?? isUserLayerToggleQuiet(now, opts.quietMs ?? AUTO_ALERT_TOGGLE_QUIET_MS);
  const commit = opts.commit ?? true;

  if (prev.seen === null) {
    return { seen: new Set(keys), count: keys.length, fresh: [], seeded: true };
  }

  const seen = new Set(prev.seen);

  // 0건 → N건: 레이어를 막 켜서 피드가 처음 채워진 스냅샷. 경보가 아니라 기준선이다.
  if (prev.count === 0 && keys.length > 0) {
    for (const key of keys) seen.add(key);
    return { seen, count: keys.length, fresh: [], seeded: true };
  }

  if (quiet) {
    for (const key of keys) seen.add(key);
    return { seen, count: keys.length, fresh: [], seeded: true };
  }

  const fresh = keys.filter((key) => !seen.has(key));
  // commit=false — 지금은 띄울 수 없는 상태(다른 양피지가 떠 있음 등).
  // 새 키를 '본 것'으로 확정하지 않고 다음 기회로 넘긴다(기존 동작 유지).
  if (commit) {
    for (const key of keys) seen.add(key);
  }
  return { seen, count: keys.length, fresh, seeded: false };
}
