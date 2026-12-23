"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * 값이 바뀔 때만 한 자리씩 찍히는 숫자·글자 (타자기).
 *
 * 처음 그릴 때는 **전부 바로 보여 준다**. 창을 열자마자 결론이 한 글자씩
 * 찍히면 읽는 사람이 기다려야 하기 때문이다. 실시간으로 확률·문구가 바뀌는
 * 순간에만 짧게 타이핑한다(전체 길이에 비례하되 `maxMs`를 넘지 않는다).
 *
 * `prefers-reduced-motion: reduce`면 타이핑하지 않고 즉시 바꾼다 — CI의
 * `verify:reduced-motion`과 같은 기준을 코드에서도 지킨다.
 */
export function useTypedValue(
  value: string,
  options: { msPerChar?: number; maxMs?: number; enabled?: boolean } = {},
): { text: string; typing: boolean } {
  const { msPerChar = 34, maxMs = 520, enabled = true } = options;
  const reduced = useReducedMotion();
  const [text, setText] = useState(value);
  const [typing, setTyping] = useState(false);
  const rendered = useRef(value);

  useEffect(() => {
    if (value === rendered.current) return;
    rendered.current = value;
    if (!enabled || reduced) {
      setText(value);
      setTyping(false);
      return undefined;
    }
    const step = Math.min(msPerChar, Math.max(10, Math.floor(maxMs / Math.max(1, value.length))));
    let i = 0;
    setText("");
    setTyping(true);
    const timer = window.setInterval(() => {
      i += 1;
      setText(value.slice(0, i));
      if (i >= value.length) {
        window.clearInterval(timer);
        setTyping(false);
      }
    }, step);
    return () => {
      window.clearInterval(timer);
      setTyping(false);
    };
  }, [value, enabled, reduced, msPerChar, maxMs]);

  return { text, typing };
}
