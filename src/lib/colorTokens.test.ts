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
      expect.arrayContaining(["bg", "layer", "layer-2", "line", "text", "text-2", "text-3", "paper", "ink"]),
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
