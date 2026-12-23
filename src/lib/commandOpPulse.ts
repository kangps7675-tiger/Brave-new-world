import { shockwaveFramesColored, type ShockwaveRing } from "@/lib/shockwave";

/**
 * 군 발표문이 가리킨 작전·교전지역에 울리는 적색 파동.
 *
 * 새 속보의 호박빛 이중 고리(`lib/shockwave`)와 같은 계산을 쓰되 색만 시뻘겋게 바꾼다.
 * 저사양(ultraLite)이나 모션 줄이기(prefers-reduced-motion)에서는 이 파동을 그리지 않고
 * 지구본의 정적 마커만 남긴다(그리는 쪽은 MapGlobeView).
 */

/** 안쪽 고리 — 밝은 적색 */
export const COMMAND_OP_PULSE_INNER_COLOR = "#ef4444";

/** 바깥 고리 — 진한 적색 */
export const COMMAND_OP_PULSE_OUTER_COLOR = "#dc2626";

/** 한 프레임의 적색 고리들. `age`는 울린 뒤 지난 ms. */
export function commandOpPulseFrames(age: number): ShockwaveRing[] {
  return shockwaveFramesColored(age, COMMAND_OP_PULSE_INNER_COLOR, COMMAND_OP_PULSE_OUTER_COLOR);
}
