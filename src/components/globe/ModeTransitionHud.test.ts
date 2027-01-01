import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GLOBE_MODE_IDS } from "@/lib/globeModes";
import { MODE_HUD_TIMING, ModeHudToast, ModeTransitionHud } from "@/components/globe/ModeTransitionHud";

const src = readFileSync(new URL("./ModeTransitionHud.tsx", import.meta.url), "utf8");

function renderToast(over: Partial<Parameters<typeof ModeHudToast>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(ModeHudToast, { mode: "tactical", lang: "ko", phase: "hold", ...over }),
  );
}

/**
 * 2027-01-01 필성 지시 — 모드 전환 1.3초 HUD 토스트.
 * `MODE 03 · 전황` + 짧은 보조 설명 + 모드 점 색 언더라인, pointer-events: none,
 * opacity·transform 만 쓰는 애니메이션, 연속 전환은 즉시 교체, 첫 로드에는 뜨지 않는다.
 */
describe("모드 전환 HUD 토스트 — ModeHudToast", () => {
  it("3 전황은 MODE 03 · 전황 + 교전·사건 교차검증 + 앰버 바를 보여 준다", () => {
    const html = renderToast();
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('data-mode-hud="tactical"');
    expect(html).toContain("MODE 03");
    expect(html).toContain("전황");
    expect(html).toContain("교전·사건 교차검증");
    expect(html).toContain("bg-cv-amber");
    expect(html).toContain("data-mode-hud-bar");
  });

  it("네 모드가 각각 MODE 01~04 와 이름을 단다", () => {
    for (const id of GLOBE_MODE_IDS) {
      const html = renderToast({ mode: id });
      expect(html).toContain(`data-mode-hud="${id}"`);
      expect(html).toContain("MODE 0");
    }
    expect(renderToast({ mode: "trader" })).toContain("MODE 01");
    expect(renderToast({ mode: "trader" })).toContain("시장");
    expect(renderToast({ mode: "prediction" })).toContain("MODE 02");
    expect(renderToast({ mode: "prediction" })).toContain("폴리마켓 확률·국가별 리스크");
    expect(renderToast({ mode: "observe" })).toContain("MODE 04");
    expect(renderToast({ mode: "observe" })).toContain("해저케이블·항로·에너지 OSINT");
    expect(renderToast({ mode: "observe" })).toContain("bg-cv-termText3");
  });

  it("영어 화면은 MODE 03 · Conflict + 영문 한 줄", () => {
    const html = renderToast({ lang: "en" });
    expect(html).toContain("MODE 03");
    expect(html).toContain("Conflict");
    expect(html).toContain("Combat events, cross-checked");
    expect(html).not.toContain("전황");
  });

  it("pointer-events: none — 지도·버튼 클릭을 막지 않는다", () => {
    const html = renderToast();
    expect(html).toContain("pointer-events-none");
    expect(html).toContain("fixed");
    expect(html).toContain("left-1/2");
    expect(html).toContain("-translate-x-1/2");
  });

  it("진입(0.15s) → 유지(0.8s) → 소멸(0.35s) = 1.3s, opacity·transform 만 움직인다", () => {
    expect(MODE_HUD_TIMING).toEqual({ fadeInMs: 150, holdMs: 800, fadeOutMs: 350, totalMs: 1300 });
    expect(MODE_HUD_TIMING.fadeInMs + MODE_HUD_TIMING.holdMs + MODE_HUD_TIMING.fadeOutMs).toBe(MODE_HUD_TIMING.totalMs);
    const fadedIn = renderToast({ phase: "in" });
    expect(fadedIn).toContain("data-mode-hud-phase=\"in\"");
    expect(fadedIn).toContain("opacity:0");
    expect(fadedIn).toContain("translateY(-6px)");
    expect(fadedIn).toContain("transition-duration:150ms");
    expect(fadedIn).toContain("transition-property:opacity, transform");
    const held = renderToast({ phase: "hold" });
    expect(held).toContain("opacity:1");
    expect(held).toContain("translateY(0)");
    const out = renderToast({ phase: "out" });
    expect(out).toContain("data-mode-hud-phase=\"out\"");
    expect(out).toContain("transition-duration:350ms");
    // 무거운 블러·레이아웃 애니메이션 금지 — 토스트는 정적 ccg-glass-flat(blur 없음)
    expect(src).not.toMatch(/transitionProperty:\s*"(?!opacity, transform)/);
    expect(src).not.toContain("backdrop-blur");
    expect(src).not.toContain("ccg-glass\"");
    expect(src).not.toMatch(/@keyframes/);
  });

  it("prefers-reduced-motion 이면 움직임 없이 같은 시간만 보여 준다", () => {
    const html = renderToast({ reducedMotion: true });
    expect(html).not.toContain("transition-duration");
    expect(html).not.toContain("translateY(-6px)");
    expect(html).toContain("MODE 03");
    expect(src).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
  });
});

describe("모드 전환 HUD — ModeTransitionHud", () => {
  it("첫 로드(마운트 때의 mode)에는 뜨지 않는다", () => {
    const first = renderToStaticMarkup(createElement(ModeTransitionHud, { mode: "tactical", lang: "ko" }));
    expect(first).toBe("");
  });

  it("연속 전환은 쌓이지 않고 교체된다 — nonce key 로 다시 마운트하고 이전 타이머를 버린다", () => {
    expect(src).toContain("nonceRef.current += 1");
    expect(src).toContain("key={entry.nonce}");
    expect(src).toContain("window.clearTimeout(timer)");
    expect(src).toContain("if (prevModeRef.current === mode) return;");
    // 연속 전환 시 이전 페이드아웃 토스트가 남지 않도록 교체한다
    expect(src).toContain("phase: reduce ? \"hold\" : \"in\"");
    expect(src).toContain("MODE_HUD_TIMING.fadeInMs + MODE_HUD_TIMING.holdMs");
    expect(src).toContain("MODE_HUD_TIMING.totalMs");
  });
});
