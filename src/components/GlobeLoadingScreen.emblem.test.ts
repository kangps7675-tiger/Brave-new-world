import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

const src = readFileSync("src/components/GlobeLoadingScreen.tsx", "utf8");

describe("로딩 화면 엠블럼", () => {
  it("셰이더 지구 대신 엠블럼 심볼을 쓴다", () => {
    expect(src).toContain("VerdictGlobeEmblemSymbol");
    expect(src).not.toMatch(/getContext\("webgl"/);
    expect(src).not.toContain("gl_FragColor");
    expect(src).not.toContain("releaseWebglContext");
  });

  it("퍼센트는 엠블럼 안이 아니라 왼쪽 아래 모서리와 아래 끝 선에 둔다", () => {
    expect(src).toContain("data-loading-percent");
    expect(src).toMatch(/bottom: "clamp\(1\.25rem, 4vh, 2\.5rem\)"/);
    expect(src).toContain("scaleX(${clamped / 100})");
  });

  it("앰버 한 색만 쓰고 민트·핑크 번짐은 없다", () => {
    expect(src).not.toContain("0, 255, 204");
    expect(src).not.toContain("255, 0, 127");
    expect(src).toContain("#d97706");
  });

  it("정적 렌더에 엠블럼 심볼과 퍼센트가 모두 나온다", async () => {
    vi.resetModules();
    vi.doMock("@/lib/landingLanguage", () => ({ useLandingLanguage: () => "ko" }));
    vi.doMock("@/hooks/useReducedMotion", () => ({ prefersReducedMotion: () => false }));
    const { GlobeLoadingScreen } = await import("./GlobeLoadingScreen");
    const html = renderToStaticMarkup(createElement(GlobeLoadingScreen, { progress: 42 }));
    expect(html).toContain("data-vg-emblem-symbol");
    expect(html).toContain("data-loading-percent");
    expect(html).toContain("42");
    expect(html).not.toContain("<canvas");
  });
});
