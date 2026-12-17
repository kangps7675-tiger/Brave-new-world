/**
 * 속보 수신함의 새 카드 깜빡임 — 카드 id마다 딱 한 번만.
 *
 * 목록은 폴링마다 다시 정렬되고, 좁은 상한(100건)을 넘으면 오래된 카드가 빠지며,
 * 예측시장 연동 묶음이 바뀌면 카드가 다른 묶음으로 옮겨 간다.
 * "직전 목록에 없던 id"를 새 카드로 치면 그렇게 한 번 빠졌다 돌아온 카드가 다시 깜빡인다.
 * 그래서 한 번 본 id는 기억해 두고(줄지 않는 집합) 다시는 새 카드로 세지 않는다.
 */
export function takeFreshCardIds(seen: Set<string>, ids: readonly string[]): string[] {
  const fresh: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    fresh.push(id);
  }
  return fresh;
}
