import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * 겉으로 보이는 함수는 한 번 만들고 계속 같은 것을 돌려주되, 부를 때는 가장 최근 렌더의 함수를 부른다.
 * 클릭처럼 이벤트 때만 불리는 함수를 지도 속성으로 넘길 때 쓴다.
 * 지도가 그 함수의 결과로 화면을 다시 계산하는 자리(색·라벨 같은 접근자)에는 쓰지 않는다.
 * 함수 정체가 안 바뀌니 지도가 바뀐 줄 모르기 때문이다.
 */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useIsoLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current(...args), []);
}
