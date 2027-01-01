import { describe, expect, it } from "vitest";
import { CLOUD_SHELL_GLSL_FRAGMENT } from "./cloudShell";

describe("지평선 위 하늘 구름 띠(CloudShell)", () => {
  const src = CLOUD_SHELL_GLSL_FRAGMENT;

  it("구·구름 껍데기를 빗나간 하늘 시선에만 원근 구름 띠를 그린다", () => {
    expect(src).toContain("skyRay");
    expect(src).toContain("float skyFbm(vec2 p)");
    expect(src).toContain("smoothstep(0.46, 0.78");
    // 하늘 띠 상수와 프레임루프용 시간 uniform을 새로 만들지 않는다(정적)
    expect(src).not.toMatch(/uniform\s+float\s+u_time/);
  });

  it("기존 구름층·그림자 합성 규칙을 깨지 않는다", () => {
    expect(src).toContain("float cloudAlpha = aCloud + shadowA * (1.0 - aCloud);");
    expect(src).toContain("outColor = vec4(premul, alpha);");
    expect(src).toContain("if (alpha <= 0.002) discard;");
    // 하늘 띠도 전체 불투명도(u_opacity)를 곱해 구름 토글·저줌에서 함께 꺼진다
    expect(src).toContain("skyAlpha = clamp(band * elFade * u_opacity * 0.42");
  });

  it("태양·밤 톤(아이보리·박명·밤 어둡기)에 맞춰진다", () => {
    expect(src).toContain("CLOUD_TINT_DAY, CLOUD_TINT_TWILIGHT");
    expect(src).toContain("u_night_dim");
    expect(src).toContain("u_twilight");
  });
});
