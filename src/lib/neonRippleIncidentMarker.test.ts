import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  NEON_RIPPLE_DOC_HIDDEN_ATTR,
  syncNeonRippleDocumentHidden,
} from "./neonRippleIncidentMarker";

const src = readFileSync(join(process.cwd(), "src/lib/neonRippleIncidentMarker.ts"), "utf8");

/** 스타일 문자열 안의 @keyframes 블록만 뽑는다 */
function keyframeBlocks(text: string): string[] {
  const out: string[] = [];
  const re = /@keyframes\s+([\w-]+)\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let depth = 0;
    let i = re.lastIndex - 1;
    for (; i < text.length; i += 1) {
      if (text[i] === "{") depth += 1;
      else if (text[i] === "}") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    out.push(text.slice(m.index, i + 1));
  }
  return out;
}

describe("네온 리플 마커 — 합성 전용 애니메이션", () => {
  it("코어 box-shadow 키프레임을 두지 않는다 — 키프레임은 opacity·transform 만 움직인다", () => {
    const blocks = keyframeBlocks(src);
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    for (const block of blocks) {
      expect(block).not.toContain("box-shadow");
    }
    // 예전 per-accent box-shadow 키프레임은 사라졌다
    expect(src).not.toContain("@keyframes neon-ripple-core-red");
    expect(src).not.toContain("@keyframes neon-ripple-core-cyan");
    // 통합 펄스 키프레임은 opacity·transform 만 바꾼다
    const pulse = blocks.find((b) => b.startsWith("@keyframes neon-ripple-core-pulse"));
    expect(pulse).toBeTruthy();
    expect(pulse).toContain("opacity");
    expect(pulse).toContain("transform");
    expect(pulse).not.toContain("box-shadow");
  });

  it("정지 글로우(box-shadow)와 ::after 방사형 그라데이션 펄스를 함께 둔다", () => {
    expect(src).toContain("coreShadow:");
    expect(src).toContain(".neon-ripple-core::after");
    expect(src).toContain("radial-gradient(circle, var(--neon-ripple-core-glow");
    expect(src).toContain("animation: neon-ripple-core-pulse 1.8s ease-in-out infinite;");
    // 스타일 버전을 올려 이전 주입 스타일을 교체한다
    expect(src).toContain('const STYLE_VERSION = "evidence-tier-v3-compositor";');
  });

  it("reduced-motion · 랜딩 덮임 · 탭 숨김에서 애니메이션을 멈춘다", () => {
    expect(src).toContain("@media (prefers-reduced-motion: reduce)");
    expect(src).toContain('[data-landing-covered="true"]');
    expect(src).toContain("animation-play-state: paused;");
    expect(src).toContain(`html[\${NEON_RIPPLE_DOC_HIDDEN_ATTR}="true"]`);
    expect(NEON_RIPPLE_DOC_HIDDEN_ATTR).toBe("data-marker-doc-hidden");
  });

  it("탭 가시성에 맞춰 html 속성을 켜고 끈다", () => {
    const attrs = new Map<string, string>();
    const root = {
      setAttribute: (name: string, value: string) => {
        attrs.set(name, value);
      },
      removeAttribute: (name: string) => {
        attrs.delete(name);
      },
    };
    syncNeonRippleDocumentHidden(true, root);
    expect(attrs.get(NEON_RIPPLE_DOC_HIDDEN_ATTR)).toBe("true");
    syncNeonRippleDocumentHidden(false, root);
    expect(attrs.has(NEON_RIPPLE_DOC_HIDDEN_ATTR)).toBe(false);
    // 루트가 없으면 조용히 지나간다
    expect(() => syncNeonRippleDocumentHidden(true, null)).not.toThrow();
  });
});
