/**
 * 하단 「속보 피드」 — 폴링으로 새 소식이 들어올 때 「위에서 차곡차곡 쌓이는」 모션 상태.
 *
 * 목록 전체를 새로 그리듯 깜빡이지 않고, 처음 보는 id만 새 행으로 표시해
 * 새 행 하나에만 등장 모션과 짧은 하이라이트를 건다.
 *  - 첫 화면 목록(또는 첫 번째 비어 있지 않은 응답)은 기준선으로만 기억한다.
 *    첫 화면 전체가 "새 소식"처럼 튀지 않게 하기 위해서다.
 *  - 한 번 본 id는 줄지 않는 집합에 남는다. 목록에서 빠졌다 돌아오거나
 *    순서가 바뀌어도 다시 새 행이 되지 않는다.
 *  - 모션 시간은 CSS(@keyframes breaking-feed-row-*)와 맞춘다.
 */

/** 새 행 하이라이트가 사라질 때까지 — 클래스도 이 시간 뒤에 걷어 재재생을 막는다 */
export const BREAKING_FEED_ROW_HIGHLIGHT_MS = 2200;

export type BreakingFeedSeenState = {
  /** 첫 번째 비어 있지 않은 목록을 이미 기준선으로 삼았는가 */
  hydrated: boolean;
  /** 한 번이라도 목록에 있던 id — 줄지 않는다 */
  seen: ReadonlySet<string>;
};

export const EMPTY_BREAKING_FEED_SEEN: BreakingFeedSeenState = {
  hydrated: false,
  seen: new Set<string>(),
};

/**
 * 이전에 본 id 집합과 지금 목록 id를 비교해 새로 들어온 id만 돌려준다.
 * 첫 번째 비어 있지 않은 목록은 모두 seen으로만 표시하고 fresh는 비워 둔다.
 * 새 id가 없으면 state 참조를 그대로 유지한다(불필요한 재렌더 방지).
 */
export function advanceBreakingFeedSeen(
  prev: BreakingFeedSeenState,
  ids: readonly string[],
): { state: BreakingFeedSeenState; fresh: string[] } {
  const cleanIds = ids.filter((id) => typeof id === "string" && id.length > 0);
  if (!prev.hydrated) {
    // 첫 응답이 아직 비어 있으면 기준선을 잡지 않고 기다린다 —
    // 첫 실제 묶음이 도착했을 때 그 묶음 전체가 "새 소식"으로 애니메이션하지 않게.
    if (cleanIds.length === 0) return { state: prev, fresh: [] };
    return {
      state: { hydrated: true, seen: new Set(cleanIds) },
      fresh: [],
    };
  }
  // 변화가 없으면 집합을 복사하지 않는다 — 검색어 입력처럼 목록만 다시 그리는 순간에 비용을 줄인다
  const prevSeen = prev.seen;
  let seen: Set<string> | null = null;
  const fresh: string[] = [];
  for (const id of cleanIds) {
    if (prevSeen.has(id)) continue;
    if (!seen) seen = new Set(prevSeen);
    if (seen.has(id)) continue;
    seen.add(id);
    fresh.push(id);
  }
  if (!seen || fresh.length === 0) return { state: prev, fresh: [] };
  return { state: { hydrated: true, seen }, fresh };
}

/**
 * 새 행 등장 모션을 켤 수 있는가.
 * 모션 줄이기(prefers-reduced-motion)와 저사양 Ultra-Lite에서는 정적으로 바로 그린다.
 */
export function breakingFeedRowMotionEnabled(opts: {
  reducedMotion: boolean;
  ultraLite: boolean;
}): boolean {
  return !opts.reducedMotion && !opts.ultraLite;
}
