import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
const tw = readFileSync(join(root, "tailwind.config.ts"), "utf8");

const cssNames = [...css.matchAll(/--cv-([a-z0-9-]+):\s*\d+ \d+ \d+;/g)].map((m) => m[1]);

describe("색 토큰", () => {
  it("globals.css에 Carbon g100 기준 토큰이 채널 값으로 있다", () => {
    expect(cssNames).toEqual(
      expect.arrayContaining(["bg", "layer", "layer-2", "line", "text", "text-2", "text-3", "paper", "ink", "neon", "void", "hairline"]),
    );
    expect(css).toContain("--cv-bg: 22 22 22;");
    expect(css).toContain("--cv-layer: 38 38 38;");
  });

  it("tailwind cv 색이 css 토큰을 전부 가리킨다", () => {
    const used = [...tw.matchAll(/var\(--cv-([a-z0-9-]+)\)/g)].map((m) => m[1]);
    expect(new Set(used)).toEqual(new Set(cssNames));
  });

  it("상단 크롬은 예전 남색 hex를 직접 쓰지 않는다", () => {
    for (const f of [
      "src/components/HoverNav.tsx",
      "src/components/globe/LeftIconDock.tsx",
      "src/components/globe/ExternalLayerChips.tsx",
      "src/components/globe/LiveTelemetryStrip.tsx",
    ]) {
      const src = readFileSync(join(root, f), "utf8");
      expect(src, f).not.toMatch(/#08131f|#162a48/);
    }
  });
});

describe("랜딩 색", () => {
  it("랜딩과 두 기록 화면은 옛 void·signal·radar 이름이나 형광 초록 hex를 쓰지 않는다", () => {
    const files = [
      "src/components/landing/LandingContent.tsx",
      "src/components/landing/LandingSignup.tsx",
      "src/components/landing/LandingCasePreview.tsx",
      "src/components/landing/LandingCurtain.tsx",
      "src/app/corrections/page.tsx",
      "src/app/lead-record/LeadRecordView.tsx",
    ];
    for (const f of files) {
      const src = readFileSync(join(root, f), "utf8");
      expect(src, f).not.toMatch(/\b(bg|text|border|divide|ring)-(void|signal|radar)\b/);
      expect(src, f).not.toMatch(/#00ff41|#ffb800|#070809|0,\s?255,\s?65/i);
    }
  });

  it("판정 표시(landingCopy의 확인·부분 확인)는 cv-neon이 아니라 cv-ok를 쓴다", () => {
    const src = readFileSync(join(root, "src/components/landing/landingCopy.ts"), "utf8");
    expect(src).not.toContain("cv-neon");
    expect(src).toContain("cv-ok");
  });
});
