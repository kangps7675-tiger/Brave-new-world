import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        /**
         * 랜딩(2026-12-15 개편)의 관제판 색 — 검정 바탕에 형광 초록 한 점.
         * 값은 Base44 시안(`bg-void`·`text-signal`·`border-line`·`bg-radar`·`text-warn`)에서
         * 그대로 가져왔다. 랜딩 밖 화면은 아직 이 이름을 쓰지 않는다.
         */
        void: "#070809",
        signal: "#f2f4f7",
        line: "#2a2d32",
        radar: "#00ff41",
        warn: "#ffb800",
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
          paper: "rgb(var(--cv-paper) / <alpha-value>)",
          paperRaised: "rgb(var(--cv-paper-raised) / <alpha-value>)",
          paperLine: "rgb(var(--cv-paper-line) / <alpha-value>)",
          ink: "rgb(var(--cv-ink) / <alpha-value>)",
          ink2: "rgb(var(--cv-ink-2) / <alpha-value>)",
          brown: "rgb(var(--cv-brown) / <alpha-value>)",
          mark: "rgb(var(--cv-mark) / <alpha-value>)",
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
