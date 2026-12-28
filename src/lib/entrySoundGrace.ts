/**
 * 첫 진입 30초 사운드 유예 — 2026-12-29 강필성 님 지시.
 *
 * 「일단 유저가 처음 딱 들어왔을때 벨이 울려대는데 UX 치명타일 수 있음」
 * 「30초 유예로. 기본 on인데 끄고 키는 버튼 UX 확실하게. 유저가 바로 알 수 있게」
 *
 * 랜딩·부팅·입장 게이트를 통과해 실제 대시보드가 활성화된 순간(`!hidden && !suspended`)부터
 * `ENTRY_SOUND_GRACE_MS`(30초) 동안 자동으로 우는 알림음(Flash 경보음 · 장 시작·마감 벨 ·
 * 도착음 · 폴리마켓 급변/틱 · 전술 비프 · 집중 조명 핑 등)을 모두 막는다.
 *
 *  - 시각 효과(Flash 테두리·배너, 장 벨 토스트)는 그대로 뜬다. 소리만 빠진다.
 *  - 유예 동안 도착한 Flash·벨은 그 순간 "소비"된다(FlashAlertOverlay `soundedRef`,
 *    useMarketBell `rememberMarketBell`). 유예가 끝나는 t=30s에 몰아서 울리지 않는다.
 *  - 유저가 알림음 버튼을 직접 눌러 켜면(`endEntrySoundGrace`) 유예는 그 자리에서 끝난다 —
 *    "켰는데 30초 동안 또 조용한" 혼동을 만들지 않는다.
 *  - 모바일은 이 모듈과 상관없이 `isMobileAudioBlocked()`가 언제나 소리를 막는다.
 *  - 앱 첫 진입 한 번만 센다. 모드 창을 열었다 닫아도 다시 세지 않는다.
 *
 * 이 모듈은 React·DOM을 모른다. 시작 신호는 `GlobeDashboard`가 보내고,
 * 화면 상태(남은 초)는 `hooks/useEntrySoundGrace.ts`가 구독한다.
 */

/** 유예 길이 — 첫 진입 30초 */
export const ENTRY_SOUND_GRACE_MS = 30_000;

const listeners = new Set<() => void>();

let graceStartedAt: number | null = null;
let graceEverStarted = false;

function notify(): void {
  listeners.forEach((listener) => listener());
}

/** 화면(알림음 버튼)이 유예 시작·종료를 구독한다 */
export function subscribeEntrySoundGrace(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 유예가 시작된 시각(epoch ms) — 아직 시작 전이거나 끝났으면 null. useSyncExternalStore 스냅샷으로 쓴다 */
export function getEntrySoundGraceStartedAt(): number | null {
  return graceStartedAt;
}

/**
 * 첫 진입 유예를 시작한다 — 이미 시작된 적이 있으면 아무것도 하지 않는다(앱 첫 진입 한 번).
 * 돌려주는 값: 이번 호출로 새로 시작했는가.
 */
export function startEntrySoundGraceOnce(nowMs: number = Date.now()): boolean {
  if (graceEverStarted) return false;
  if (!Number.isFinite(nowMs)) return false;
  graceEverStarted = true;
  graceStartedAt = nowMs;
  notify();
  return true;
}

/** 유저가 알림음 버튼을 직접 눌러 켰을 때 — 유예를 그 자리에서 끝낸다(다시 시작하지 않는다) */
export function endEntrySoundGrace(): void {
  if (graceStartedAt == null) return;
  graceStartedAt = null;
  notify();
}

/** 지금이 첫 진입 유예 안인가 — 시계가 뒤로 가도 남은 유예가 있는 것으로 본다 */
export function isEntrySoundGraceActive(nowMs: number = Date.now()): boolean {
  if (graceStartedAt == null) return false;
  if (!Number.isFinite(nowMs)) return false;
  return nowMs - graceStartedAt < ENTRY_SOUND_GRACE_MS;
}

/** 남은 유예 시간(ms) — 유예 밖이면 0 */
export function entrySoundGraceRemainingMs(nowMs: number = Date.now()): number {
  if (graceStartedAt == null || !Number.isFinite(nowMs)) return 0;
  return Math.min(ENTRY_SOUND_GRACE_MS, Math.max(0, ENTRY_SOUND_GRACE_MS - (nowMs - graceStartedAt)));
}

/** 테스트 전용 — 상태와 구독자를 비운다 */
export function resetEntrySoundGraceForTests(): void {
  graceStartedAt = null;
  graceEverStarted = false;
  notify();
}
