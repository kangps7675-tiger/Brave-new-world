"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { isLandingCurtainActive } from "@/lib/landingCurtainState";
import { flyPaper, type PaperFlyOptions } from "@/lib/paperFly";

/**
 * 카드가 화면에서 내려갈 때(시간이 다 됐든 닫았든) 종이처럼 제 자리로 날려 보낸다.
 *
 * 내려가는 순간에는 요소가 이미 떼어지는 중이라, 마지막 자리와 복제본을 미리 쥐고 있다가 쓴다.
 * 날아갈 곳이 안 보이거나 랜딩 막이 떠 있거나 모션 줄이기면 아무 일도 하지 않는다.
 *
 * @param skipRef true면 날리지 않는다 — 카드를 눌러 창을 연 경우처럼 가는 곳이 따로 있을 때
 */
export function usePaperFlyOnUnmount(
  ref: RefObject<HTMLElement | null>,
  options: PaperFlyOptions,
  skipRef?: RefObject<boolean>,
): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const lastRect = useRef<DOMRect | null>(null);
  const lastNode = useRef<HTMLElement | null>(null);

  // 튀어나오는 애니메이션이 끝난 뒤의 자리를 기억해 둔다
  useEffect(() => {
    const remember = () => {
      const el = ref.current;
      if (!el) return;
      lastNode.current = el;
      lastRect.current = el.getBoundingClientRect();
    };
    const timer = window.setTimeout(remember, 700);
    window.addEventListener("resize", remember);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", remember);
    };
  }, [ref]);

  useLayoutEffect(() => {
    // 내려가는 순간의 ref를 읽어야 하므로 값을 미리 복사하지 않는다(경고가 말하는 위험이 여기서는 목적이다)
    /* eslint-disable react-hooks/exhaustive-deps */
    return () => {
      if (skipRef?.current) return;
      if (isLandingCurtainActive()) return;
      const el = ref.current ?? lastNode.current;
      if (!el) return;
      const rect = ref.current ? ref.current.getBoundingClientRect() : lastRect.current;
      if (!rect) return;
      flyPaper(el, rect, optionsRef.current);
    };
    /* eslint-enable react-hooks/exhaustive-deps */
  }, [ref, skipRef]);
}
