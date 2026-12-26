/**
 * 비-긴급 안내 한 자리 — 코치마크·토스트·알림 옵트인 배너는 한 화면에 하나만.
 *
 * 2026-12-26 실서버 점검: 하단의 「뉴스 창 내리기」 코치마크와 우하단의
 * 「상황이 바뀌면 알려드릴까요?」 옵트인 배너가 한 화면에 같이 떠서 지구본과 피드를 가렸다.
 * 우선순위는 코치마크·토스트가 먼저이고, 옵트인 배너는 그 뒤다 —
 * 앞의 것이 차 있는 동안 옵트인 배너는 뜨지도, 머물지도 않는다.
 *
 * 상태는 React 바깥의 작은 저장소에 둔다. 코치마크(`BottomIntelStack` 안)와
 * 옵트인 배너(`layout.tsx` 아래)는 서로 다른 가지에 있어 state를 내려 줄 길이 없다.
 */

const active = new Map<string, number>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      /* 듣는 쪽 오류가 다른 쪽을 막지 않는다 */
    }
  }
}

/**
 * 「이 안내가 지금 화면에 떠 있다」고 알린다. 돌려받은 함수를 부르면(해제) 놓는다.
 * 같은 이름을 여러 곳에서 잡아도 되게 횟수로 센다 — 해제 함수는 한 번만 먹는다.
 */
export function claimNonUrgentNotice(owner: string): () => void {
  active.set(owner, (active.get(owner) ?? 0) + 1);
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = (active.get(owner) ?? 0) - 1;
    if (next <= 0) active.delete(owner);
    else active.set(owner, next);
    emit();
  };
}

/** 나(owner) 말고 다른 비-긴급 안내가 지금 떠 있나 */
export function isOtherNonUrgentNoticeActive(owner: string): boolean {
  for (const [key, count] of active) {
    if (key !== owner && count > 0) return true;
  }
  return false;
}

export function activeNonUrgentNoticeCount(): number {
  let total = 0;
  for (const count of active.values()) total += count;
  return total;
}

export function subscribeNonUrgentNotices(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트용 */
export function resetNonUrgentNoticesForTest(): void {
  active.clear();
  emit();
}
