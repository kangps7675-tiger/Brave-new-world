import { describe, expect, it } from "vitest";
import {
  COMMAND_OP_PULSE_INNER_COLOR,
  COMMAND_OP_PULSE_OUTER_COLOR,
  commandOpPulseFrames,
} from "@/lib/commandOpPulse";
import { SHOCKWAVE_LIFE_MS, SHOCKWAVE_TAIL_DELAY_MS, shockwaveFrames } from "@/lib/shockwave";

describe("군 작전·교전지역 적색 파동", () => {
  it("기존 폭발 파동과 같은 수명·박자로 두 겹이 퍼진다", () => {
    const start = commandOpPulseFrames(0);
    expect(start).toHaveLength(1);
    expect(start[0]!.color).toBe("#ef4444");
    const late = commandOpPulseFrames(SHOCKWAVE_TAIL_DELAY_MS + 10);
    expect(late).toHaveLength(2);
    expect(late.map((r) => r.color)).toEqual(["#ef4444", "#dc2626"]);
    expect(late[1]!.r).toBeLessThan(late[0]!.r);
    expect(commandOpPulseFrames(SHOCKWAVE_LIFE_MS)).toEqual([]);
    expect(commandOpPulseFrames(SHOCKWAVE_LIFE_MS + 1)).toEqual([]);
    expect(commandOpPulseFrames(Number.NaN)).toEqual([]);
  });

  it("색만 빨갛고 크기·불투명도 계산은 속보 파동과 같다", () => {
    expect(COMMAND_OP_PULSE_INNER_COLOR).toBe("#ef4444");
    expect(COMMAND_OP_PULSE_OUTER_COLOR).toBe("#dc2626");
    const a = commandOpPulseFrames(800);
    const b = shockwaveFrames(800);
    expect(a.map((r) => [r.r, r.o, r.w])).toEqual(b.map((r) => [r.r, r.o, r.w]));
  });
});
