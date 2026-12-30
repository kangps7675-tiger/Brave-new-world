"use client";

import { useEffect, useRef, useState } from "react";
import { createTraderCardArrival, type TraderCardArrival } from "@/lib/traderCardArrival";

/**
 * 3키 트레이딩 월 좌측 속보 카드의 「새 카드 흰 깜빡임 → 적재 모션」 훅.
 *
 * 기준선(처음 본 id 집합)과 타이머는 컨트롤러가 컴포넌트의 `useRef` 자리에 들고 있다.
 * 첫 렌더(또는 첫 effect)에서 기준선만 잡으므로 초기 로드에는 깜빡이지 않고,
 * 그 뒤 뉴스 스트림이 갱신돼 새 id가 들어오면 `clearMs`(820ms) 동안만 active에 담긴다.
 * 언마운트하면 남은 setTimeout을 모두 정리한다.
 */
export function useTraderCardArrival(ids: readonly string[]): ReadonlySet<string> {
  const [arriving, setArriving] = useState<ReadonlySet<string>>(() => new Set());
  const controllerRef = useRef<TraderCardArrival | null>(null);
  const setRef = useRef(setArriving);
  setRef.current = setArriving;

  if (controllerRef.current === null) {
    controllerRef.current = createTraderCardArrival((active) => setRef.current(active));
  }

  useEffect(() => {
    controllerRef.current?.update(ids);
  }, [ids]);

  useEffect(
    () => () => {
      controllerRef.current?.destroy();
    },
    [],
  );

  return arriving;
}
