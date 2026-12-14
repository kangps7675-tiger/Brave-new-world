"use client";

import { useEffect, useRef } from "react";
import {
  playPolymarketTickSound,
  resetTickWatch,
  stepTickWatch,
  type TickWatchState,
} from "@/lib/polymarket/spikeSound";

/**
 * 그래프 창을 열어 둔 동안 확률이 한 칸씩 움직이면 틱을 울린다.
 *
 * 창이 뜬 뒤 처음 받은 값은 기준선으로만 저장한다. 지금 값이 얼마인지 소리로 알릴
 * 이유는 없고, 창을 열자마자 울리면 놀라기만 한다. 그 뒤 0.1%p 넘게 움직였을 때만
 * 방향에 맞는 소리를 낸다.
 *
 * 음소거·쿨다운·급변 알림음과의 겹침은 재생기가 맡는다. 여기서는 "울릴 때인가"만
 * 판단하고, 값이 오지 않는 동안에는 아무것도 하지 않는다.
 */
export function usePolymarketTickSound({
  open,
  marketId,
  probability,
  enabled = true,
}: {
  /** 창이 실제로 떠 있는가 — 닫히면 기준선을 버린다 */
  open: boolean;
  /** 어느 마켓을 보고 있는가 — 바뀌면 기준선을 새로 잡는다 */
  marketId: string | null;
  /** 화면에 보이는 확률(0~1) */
  probability: number | null;
  /** 창의 스피커 단추 — 끄면 바로 조용해진다 */
  enabled?: boolean;
}): void {
  const watchRef = useRef<TickWatchState>({ marketId: null, pct: null });

  useEffect(() => {
    if (!open || !enabled) {
      watchRef.current = resetTickWatch();
      return;
    }
    // 다른 탭을 보고 있으면 소리만 들린다 — 화면을 보는 사람에게만 알린다
    if (typeof document !== "undefined" && document.hidden) return;

    const step = stepTickWatch(watchRef.current, {
      marketId,
      pct: probability == null ? null : probability * 100,
    });
    watchRef.current = step.state;
    if (step.direction) playPolymarketTickSound(step.direction);
  }, [open, enabled, marketId, probability]);
}
