/**
 * 속보 화면이 「모으는 중」(pending) 응답을 받은 뒤 어떻게 다시 물을지.
 *
 * 몇 초 간격으로 다시 묻다가, 연달아 두 번 「모으는 중」이면 `live=1`로 바꿔 빌드가
 * 끝날 때까지 기다려 받는다. 서버 쪽 빌드가 멈춰 있어도 화면이 뼈대만 세운 채로
 * 남지 않게 하려는 장치다(2026-12-12 무한 대기).
 */

/** 「모으는 중」이 이만큼 이어지면 다음 요청은 live로 보낸다. */
export const NEWS_PENDING_LIVE_AFTER = 2;

/**
 * @param pendingCount 지금까지 연달아 받은 「모으는 중」 응답 수
 */
export function shouldFetchNewsLive(pendingCount: number): boolean {
  return pendingCount >= NEWS_PENDING_LIVE_AFTER;
}
