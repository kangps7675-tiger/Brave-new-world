import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  EMBLEM_TITLE,
  VerdictGlobeEmblem,
  VerdictGlobeEmblemSymbol,
} from "@/components/VerdictGlobeEmblem";

function renderSymbol(variant: "compact" | "detail", title?: string): string {
  return renderToStaticMarkup(
    createElement(VerdictGlobeEmblemSymbol, { variant, title }),
  );
}

function renderCrest(variant: "compact" | "detail" = "detail", title?: string): string {
  return renderToStaticMarkup(createElement(VerdictGlobeEmblem, { variant, title }));
}

describe("VerdictGlobeEmblem — CrossCheckGlobe 원형 엠블럼 (2026-12-24 확정안)", () => {
  it("compact는 가운데 지구본·위성 궤도만 남긴 표식(emblem-mark.png)을 쓴다", () => {
    const html = renderSymbol("compact");
    expect(html).toContain('data-vg-emblem-symbol="compact"');
    expect(html).toContain('src="/brand/emblem-mark.png"');
    expect(html).toContain('width="512"');
    expect(html).toContain('height="512"');
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("emblem-full.png");
  });

  it("detail은 CROSSCHECKGLOBE / OPEN-SOURCE TERMINAL 각인이 든 원형 엠블럼 전체(emblem-full.png)를 쓴다", () => {
    const html = renderSymbol("detail");
    expect(html).toContain('data-vg-emblem-symbol="detail"');
    expect(html).toContain('src="/brand/emblem-full.png"');
    expect(html).toContain('width="1024"');
    expect(html).toContain('height="1024"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("emblem-mark.png");
  });

  it("그래픽은 저장소 안 정적 PNG만 참조한다 — 외부 링크·data URL·인라인 SVG 없음", () => {
    for (const html of [
      renderSymbol("compact"),
      renderSymbol("detail"),
      renderCrest("compact"),
      renderCrest("detail"),
    ]) {
      expect(html).toContain("<img");
      expect(html).not.toContain("<svg");
      expect(html).not.toContain("data:image");
      expect(html).not.toContain("http://");
      expect(html).not.toContain("https://");
      expect(html).toMatch(/src="\/brand\/emblem-(mark|full)\.png"/);
    }
  });

  it("title이 없으면 장식(aria-hidden)으로, 있으면 접근성 이름이 붙는 그림으로 둔다", () => {
    expect(renderSymbol("compact")).toContain('aria-hidden="true"');
    expect(renderSymbol("compact")).not.toContain('role="img"');
    const named = renderSymbol("compact", "CrossCheckGlobe 엠블럼");
    expect(named).toContain('role="img"');
    expect(named).toContain('aria-label="CrossCheckGlobe 엠블럼"');
    expect(named).toContain('alt="CrossCheckGlobe 엠블럼"');
    expect(named).not.toContain('aria-hidden="true"');
  });

  it("전체 크레스트는 원형 엠블럼을 기본 이름(CROSSCHECKGLOBE — OPEN-SOURCE TERMINAL)과 함께 놓는다", () => {
    const html = renderCrest("detail");
    expect(html).toContain('data-vg-emblem-crest="detail"');
    expect(html).toContain('src="/brand/emblem-full.png"');
    expect(html).toContain('role="img"');
    expect(html).toContain(`aria-label="${EMBLEM_TITLE}"`);
    expect(EMBLEM_TITLE).toBe("CrossCheckGlobe — OPEN-SOURCE TERMINAL");
    expect(renderCrest("compact")).toContain('src="/brand/emblem-mark.png"');
  });
});
