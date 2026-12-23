/**
 * 수신함에서 예측 시장과 붙은 속보를 맨 위로 올린다.
 *
 * 위로 올리는 것은 «보여 주는 자리»만 바꾸는 일이라, 카드가 두 번 그려지면 안 된다.
 * 그래서 올린 것을 아래 묶음에서 빼고, 올리는 건수에 상한을 둔다 — 상한을 넘는 나머지는
 * 제 분류(속보·타격·선박…) 자리에 그대로 둔다.
 *
 * 입력은 이미 최신순으로 정렬된 목록이라고 본다(수신함이 그렇게 만든다).
 * 순수 함수만 둔다(React·네트워크 없음).
 */

export type PinResult<T> = {
  /** 맨 위 한 묶음에 들어갈 항목 — 최신순 */
  pinned: T[];
  /** 나머지 — 원래 순서 그대로 */
  rest: T[];
};

export function pinMarketLinked<T extends { id: string }>(
  items: readonly T[],
  isLinked: (id: string) => boolean,
  limit: number,
): PinResult<T> {
  if (limit <= 0) return { pinned: [], rest: [...items] };
  const pinned: T[] = [];
  const rest: T[] = [];
  const pinnedIds = new Set<string>();
  for (const item of items) {
    if (pinned.length < limit && !pinnedIds.has(item.id) && isLinked(item.id)) {
      pinned.push(item);
      pinnedIds.add(item.id);
      continue;
    }
    rest.push(item);
  }
  return { pinned, rest };
}
