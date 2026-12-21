import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 지도 마커 장식 글로우는 합성 전용(opacity·transform) 키프레임만 돌린다.
 * box-shadow·filter 같은 페인트 속성을 키프레임에서 움직이면 매 프레임 메인스레드 페인트가 든다.
 */

const files = [
  "src/lib/neonRippleIncidentMarker.ts",
  "src/lib/milAircraftMarkers.ts",
  "src/lib/iranNewsNeonMarker.ts",
  "src/lib/strikeImpactMarker.ts",
  "src/lib/infraStaticMarkers.ts",
];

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

describe("마커 글로우 — 합성 전용 키프레임·정지 조건", () => {
  for (const rel of files) {
    const src = readFileSync(join(process.cwd(), rel), "utf8");

    it(`${rel}: 키프레임에 box-shadow 를 쓰지 않는다`, () => {
      const blocks = keyframeBlocks(src);
      expect(blocks.length).toBeGreaterThan(0);
      for (const block of blocks) {
        expect(block).not.toContain("box-shadow");
      }
    });

    it(`${rel}: reduced-motion · 랜딩 덮임 · 탭 숨김에서 애니메이션을 멈춘다`, () => {
      expect(src).toContain("prefers-reduced-motion: reduce");
      expect(src).toContain('[data-landing-covered="true"]');
      expect(src).toContain("animation-play-state: paused");
      expect(src).toContain("MARKER_DOC_HIDDEN_ATTR");
      expect(src).toContain("bindMarkerDocumentHidden");
    });
  }
});
