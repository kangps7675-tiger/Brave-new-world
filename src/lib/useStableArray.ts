import { useRef } from "react";

/** 길이와 각 원소(참조)가 같으면 이전 배열을 그대로 돌려준다. 아니면 새 배열이다. */
export function reuseIfSame<T extends readonly unknown[]>(prev: T | undefined, next: T): T {
  if (!prev || prev.length !== next.length) return next;
  for (let i = 0; i < next.length; i += 1) {
    if (!Object.is(prev[i], next[i])) return next;
  }
  return prev;
}

/**
 * 화면에 들어온 것만 거르는 목록은 카메라가 움직일 때마다 새 배열이 된다. 걸러진 내용이 그대로여도
 * 이 목록을 입력으로 쓰는 `useMemo`와 지도 속성이 전부 다시 계산된다. 내용이 같으면 이전 배열을 쓴다.
 * 원소가 매번 새 객체로 만들어지는 목록에는 소용이 없다.
 */
export function useStableArray<T extends readonly unknown[]>(next: T): T {
  const ref = useRef<T | undefined>(undefined);
  const stable = reuseIfSame(ref.current, next);
  ref.current = stable;
  return stable;
}
