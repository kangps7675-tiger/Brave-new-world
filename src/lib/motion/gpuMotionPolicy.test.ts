import { describe, expect, it } from "vitest";
import {
  GPU_MOTION_PROPERTIES,
  MOTION_TOKENS,
  auditMotionDeclaration,
  classifyMotionProperty,
  computeMotionGate,
  findLayoutThrashingProperties,
  findNonGpuMotionProperties,
  gateDelay,
  gateDuration,
  gpuMotionStyle,
  isGpuSafeMotionProperty,
  transitionPropertiesFromShorthand,
} from "@/lib/motion/gpuMotionPolicy";

describe("GPU 전용 모션 정책 — transform·opacity만 허용", () => {
  it("허용 목록은 transform과 opacity 둘뿐이다", () => {
    expect([...GPU_MOTION_PROPERTIES]).toEqual(["transform", "opacity"]);
    expect(isGpuSafeMotionProperty("transform")).toBe(true);
    expect(isGpuSafeMotionProperty("opacity")).toBe(true);
    expect(isGpuSafeMotionProperty(" translateX ")).toBe(false);
  });

  it("레이아웃 스래싱 위험 속성을 잡아낸다", () => {
    const props = ["transform", "top", "left", "width", "height", "margin-top", "opacity"];
    expect(findLayoutThrashingProperties(props)).toEqual([
      "top",
      "left",
      "width",
      "height",
      "margin-top",
    ]);
    expect(classifyMotionProperty("top")).toBe("layout");
    expect(classifyMotionProperty("box-shadow")).toBe("paint");
    expect(classifyMotionProperty("transform")).toBe("gpu-safe");
    expect(findNonGpuMotionProperties(props)).toEqual([
      "top",
      "left",
      "width",
      "height",
      "margin-top",
    ]);
  });

  it("transition 단축 선언에서 움직이는 속성만 뽑는다", () => {
    expect(transitionPropertiesFromShorthand("top 200ms ease, opacity 120ms")).toEqual([
      "top",
      "opacity",
    ]);
    expect(transitionPropertiesFromShorthand("transform 240ms cubic-bezier(0.22, 0.8, 0.3, 1)")).toEqual([
      "transform",
    ]);
    expect(transitionPropertiesFromShorthand("200ms ease-out opacity")).toEqual(["opacity"]);
  });

  it("transition·will-change 선언 감사 — 레이아웃 속성이 섞이면 위반으로 표시", () => {
    expect(auditMotionDeclaration("transition", "transform 200ms, opacity 120ms")).toEqual([]);
    const bad = auditMotionDeclaration("transition", "top 200ms ease, opacity 120ms");
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatchObject({ declaration: "transition", property: "top", risk: "layout" });
    const will = auditMotionDeclaration("will-change", "transform, left");
    expect(will).toHaveLength(1);
    expect(will[0]).toMatchObject({ declaration: "will-change", property: "left", risk: "layout" });
    expect(auditMotionDeclaration("transition-property", "width, height")).toHaveLength(2);
    // all 은 속성을 특정할 수 없어 별도로 잡지 않는다(테스트는 호출 쪽에서 all 금지를 확인)
    expect(auditMotionDeclaration("transition", "all 200ms")).toEqual([]);
  });

  it("모션 토큰 — 시차 눈금 0/120/240/360을 담는다", () => {
    expect(MOTION_TOKENS.fast).toBe(120);
    expect(MOTION_TOKENS.normal).toBe(240);
    expect(MOTION_TOKENS.slow).toBe(360);
    expect(MOTION_TOKENS.instant).toBe(0);
  });
});

describe("모션 게이트 — ultraLite · reduced-motion · 숨은 탭이면 정적(0ms)", () => {
  it("셋 다 아니면 full", () => {
    const gate = computeMotionGate({ reducedMotion: false, ultraLite: false, hidden: false });
    expect(gate.tier).toBe("full");
    expect(gate.animationsEnabled).toBe(true);
    expect(gate.durationScale).toBe(1);
    expect(gate.reason).toBeNull();
    expect(gateDuration(360, gate)).toBe(360);
    expect(gateDelay(120, gate)).toBe(120);
  });

  it.each([
    [{ reducedMotion: true, ultraLite: false, hidden: false }, "reduced-motion"],
    [{ reducedMotion: false, ultraLite: true, hidden: false }, "ultra-lite"],
    [{ reducedMotion: false, ultraLite: false, hidden: true }, "hidden-tab"],
  ] as const)("꺼진 이유를 남기고 지연·지속시간을 0으로 줄인다", (input, reason) => {
    const gate = computeMotionGate({ ...input });
    expect(gate.tier).toBe("off");
    expect(gate.animationsEnabled).toBe(false);
    expect(gate.durationScale).toBe(0);
    expect(gate.reason).toBe(reason);
    expect(gateDuration(520, gate)).toBe(0);
    expect(gateDelay(360, gate)).toBe(0);
  });

  it("reducedMotion이 최우선 사유다", () => {
    const gate = computeMotionGate({ reducedMotion: true, ultraLite: true, hidden: true });
    expect(gate.reason).toBe("reduced-motion");
  });

  it("gpuMotionStyle은 transform·opacity만 만든다", () => {
    const s = gpuMotionStyle({ x: 4, y: -2, scale: 1.05, opacity: 0.5 });
    expect(Object.keys(s).sort()).toEqual(["opacity", "transform"]);
    expect(s.transform).toBe("translate3d(4px, -2px, 0) scale(1.05)");
    expect(gpuMotionStyle({ opacity: 0 })).toEqual({ opacity: 0 });
  });
});
