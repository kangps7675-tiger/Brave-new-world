"use client";

import { useSyncExternalStore } from "react";
import { usePageVisible } from "@/hooks/usePageVisible";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import {
  computeMotionGate,
  readUltraLitePref,
  subscribeUltraLitePref,
  type GpuMotionGate,
} from "@/lib/motion/gpuMotionPolicy";

/**
 * GPU 모션 게이트 훅 — `prefers-reduced-motion` · `ultraLite` ·
 * `document.hidden` 셋을 실시간으로 합쳐 「지금 모션을 돌려도 되는가」를 알려준다.
 *
 *  - reduced-motion: OS 설정 변경을 즉시 따라간다(useReducedMotion).
 *  - ultraLite: 저장된 성능 설정(straitdesk-perf) 변경을 같은 탭 이벤트로 듣는다.
 *  - hidden: 탭이 가려지면 즉시 정적(off) — 보이지 않는 탭에서 연출을 돌리지 않는다.
 *
 * 어느 하나라도 켜지면 tier="off" · durationScale=0 이므로, 호출 쪽은
 * 「애니메이션 0ms · 즉시 최종 상태」로 그리면 된다.
 */
export function useGpuMotionGate(): GpuMotionGate {
  const reducedMotion = useReducedMotion();
  const visible = usePageVisible();
  const ultraLite = useSyncExternalStore(subscribeUltraLitePref, readUltraLitePref, () => false);
  return computeMotionGate({ reducedMotion, ultraLite, hidden: !visible });
}
