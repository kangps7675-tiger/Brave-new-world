/**
 * 「사건의 전야」 72시간 타임스크러버 재생/일시정지를 밖(전역 `Space` 단축키)에서 뒤집는 작은 연결고리.
 *
 * 재생 상태는 `PreEventTimeScrubber` 안에만 있다(스크러버가 유일한 소유자).
 * `Space` 키를 받는 곳은 `GlobeDashboard`라서, 직접 상태를 건드리지 않고 "뒤집어 달라"는 요청만 보낸다.
 * 스크러버가 구독해 자기 `handleTogglePlay`를 부른다(접혀 있으면 펼치고 재생).
 *
 * React·DOM 없음. 소리 없음(모바일 무음 원칙과 무관하게 이 기능은 늘 무음).
 */

type Listener = () => void;

const listeners = new Set<Listener>();

/** 재생/일시정지를 뒤집어 달라고 요청한다 — 구독한 스크러버가 한 번 받는다 */
export function requestReplayPlayToggle(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      /* 한 구독자가 실패해도 나머지와 화면은 그대로 둔다 */
    }
  }
}

/** 요청 구독 — 해제 함수를 돌려준다 */
export function subscribeReplayPlayToggle(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트용 */
export function __resetReplayPlaybackControlForTests(): void {
  listeners.clear();
}
