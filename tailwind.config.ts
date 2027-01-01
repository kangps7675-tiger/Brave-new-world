import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // 클래스 문자열을 상수로 들고 있는 곳. 빠지면 그 클래스가 CSS에 안 생겨 바탕이 통째로 빠진다
    // (econInsightBriefs 패널 바탕, lampThumbnail 그라데이션, 2026-12-25).
    "./src/lib/**/*.{ts,tsx}",
    "./src/data/**/*.{ts,tsx}",
    "./src/hooks/**/*.{ts,tsx}",
    "./src/contexts/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        cv: {
          bg: "rgb(var(--cv-bg) / <alpha-value>)",
          layer: "rgb(var(--cv-layer) / <alpha-value>)",
          layer2: "rgb(var(--cv-layer-2) / <alpha-value>)",
          line: "rgb(var(--cv-line) / <alpha-value>)",
          lineStrong: "rgb(var(--cv-line-strong) / <alpha-value>)",
          text: "rgb(var(--cv-text) / <alpha-value>)",
          text2: "rgb(var(--cv-text-2) / <alpha-value>)",
          text3: "rgb(var(--cv-text-3) / <alpha-value>)",
          focus: "rgb(var(--cv-focus) / <alpha-value>)",
          info: "rgb(var(--cv-info) / <alpha-value>)",
          warn: "rgb(var(--cv-warn) / <alpha-value>)",
          danger: "rgb(var(--cv-danger) / <alpha-value>)",
          ok: "rgb(var(--cv-ok) / <alpha-value>)",
          infra: "rgb(var(--cv-infra) / <alpha-value>)",
          neon: "rgb(var(--cv-neon) / <alpha-value>)",
          void: "rgb(var(--cv-void) / <alpha-value>)",
          hairline: "rgb(var(--cv-hairline) / <alpha-value>)",
          paper: "rgb(var(--cv-paper) / <alpha-value>)",
          paperRaised: "rgb(var(--cv-paper-raised) / <alpha-value>)",
          paperLine: "rgb(var(--cv-paper-line) / <alpha-value>)",
          ink: "rgb(var(--cv-ink) / <alpha-value>)",
          ink2: "rgb(var(--cv-ink-2) / <alpha-value>)",
          brown: "rgb(var(--cv-brown) / <alpha-value>)",
          mark: "rgb(var(--cv-mark) / <alpha-value>)",
          termBg: "rgb(var(--cv-term-bg) / <alpha-value>)",
          termPanel: "rgb(var(--cv-term-panel) / <alpha-value>)",
          termRaised: "rgb(var(--cv-term-raised) / <alpha-value>)",
          termLine: "rgb(var(--cv-term-line) / <alpha-value>)",
          termText: "rgb(var(--cv-term-text) / <alpha-value>)",
          termText2: "rgb(var(--cv-term-text-2) / <alpha-value>)",
          termText3: "rgb(var(--cv-term-text-3) / <alpha-value>)",
          termMuted: "rgb(var(--cv-term-muted) / <alpha-value>)",
          amber: "rgb(var(--cv-amber) / <alpha-value>)",
          amberText: "rgb(var(--cv-amber-text) / <alpha-value>)",
          up: "rgb(var(--cv-up) / <alpha-value>)",
          down: "rgb(var(--cv-down) / <alpha-value>)",
        },
      },
      /**
       * 의미 단위 타이포 스케일 (P1-1).
       * 실제 px는 globals.css의 --fs-* 네 줄에서만 조정한다.
       * 새 코드에서 `text-[10px]` 같은 임의 px를 쓰지 말 것
       * (scripts/check-typography.mjs가 CI에서 잡는다).
       */
      fontSize: {
        micro: ["var(--fs-micro)", { lineHeight: "var(--lh-micro)" }],
        meta: ["var(--fs-meta)", { lineHeight: "var(--lh-meta)" }],
        caption: ["var(--fs-caption)", { lineHeight: "var(--lh-caption)" }],
        body: ["var(--fs-body)", { lineHeight: "var(--lh-body)" }],
      },
      fontFamily: {
        sans: [
          "var(--font-wanted)",
          "Wanted Sans Variable",
          "Wanted Sans",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "var(--font-jetbrains-mono)",
          "var(--font-geist-mono)",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "monospace",
        ],
        en: ["var(--font-inter)", "var(--font-wanted)", "ui-sans-serif", "system-ui", "sans-serif"],
        parchment: [
          "var(--font-merriweather)",
          "var(--font-wanted)",
          "Georgia",
          "serif",
        ],
      },
    },
  },
  plugins: [],
};
export default config;
