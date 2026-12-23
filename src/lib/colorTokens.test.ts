import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
const tw = readFileSync(join(root, "tailwind.config.ts"), "utf8");

const cssNames = [...css.matchAll(/--cv-([a-z0-9-]+):\s*\d+ \d+ \d+;/g)].map((m) => m[1]);

describe("색 토큰", () => {
  it("globals.css가 Figma 색 정리 시안의 어두운 크롬·신호색·종이색을 채널 값으로 가진다", () => {
    expect(cssNames).toEqual(
      expect.arrayContaining([
        "bg",
        "layer",
        "layer-2",
        "line",
        "text",
        "text-2",
        "text-3",
        "info",
        "warn",
        "danger",
        "ok",
        "term-bg",
        "term-panel",
        "term-raised",
        "term-line",
        "term-text",
        "term-text-2",
        "term-text-3",
        "term-muted",
        "paper",
        "ink",
        "neon",
        "void",
        "hairline",
      ]),
    );
    // 어두운 크롬 한 벌: bg #02040a · surface #0f172a · raised #1e293b · border #334155
    expect(css).toContain("--cv-bg: 2 4 10;");
    expect(css).toContain("--cv-layer: 15 23 42;");
    expect(css).toContain("--cv-layer-2: 30 41 59;");
    expect(css).toContain("--cv-line: 51 65 85;");
    expect(css).toContain("--cv-term-bg: 2 4 10;");
    expect(css).toContain("--cv-term-panel: 15 23 42;");
    expect(css).toContain("--cv-term-raised: 30 41 59;");
    expect(css).toContain("--cv-term-line: 51 65 85;");
    // 글자 #f1f5f9 / #cbd5e1 / #94a3b8 / #64748b
    expect(css).toContain("--cv-term-text: 241 245 249;");
    expect(css).toContain("--cv-term-text-2: 203 213 225;");
    expect(css).toContain("--cv-term-text-3: 148 163 184;");
    expect(css).toContain("--cv-term-muted: 100 116 139;");
    // 신호색: info #38bdf8 · warn #f59e0b · danger #ef4444 · ok #34d399
    expect(css).toContain("--cv-info: 56 189 248;");
    expect(css).toContain("--cv-warn: 245 158 11;");
    expect(css).toContain("--cv-danger: 239 68 68;");
    expect(css).toContain("--cv-ok: 52 211 153;");
    // 종이(사건 파일 전용): #f5efe4 · #fbf6ea · #ddd4c3 · #141310 · #5b4f3d · #6b4a22 · #8e2a20
    expect(css).toContain("--cv-paper: 245 239 228;");
    expect(css).toContain("--cv-paper-raised: 251 246 234;");
    expect(css).toContain("--cv-paper-line: 221 212 195;");
    expect(css).toContain("--cv-ink: 20 19 16;");
    expect(css).toContain("--cv-ink-2: 91 79 61;");
    expect(css).toContain("--cv-brown: 107 74 34;");
    expect(css).toContain("--cv-mark: 142 42 32;");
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
      "src/app/sources/page.tsx",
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
