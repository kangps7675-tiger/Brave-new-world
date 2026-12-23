import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VerdictGlobeEmblem, VerdictGlobeEmblemSymbol } from "@/components/VerdictGlobeEmblem";

function renderSymbol(variant: "compact" | "detail", title?: string): string {
  return renderToStaticMarkup(
    createElement(VerdictGlobeEmblemSymbol, { variant, title }),
  );
}

function renderCrest(variant: "compact" | "detail" = "detail"): string {
  return renderToStaticMarkup(createElement(VerdictGlobeEmblem, { variant }));
}

describe("VerdictGlobeEmblem — C안 위성 궤도 크레스트 (순수 벡터 SVG · 다크 톤)", () => {
  it("심볼은 지구본 경위선 · 교차하는 위성 궤도 2개 · 네 모서리 타겟팅 브래킷을 그린다", () => {
    const html = renderSymbol("detail");
    expect(html).toContain('viewBox="0 0 240 240"');
    expect(html).toContain('data-vg-emblem-symbol="detail"');
    // 지구본 외곽 원 + 경위선 타원/축
    expect(html).toContain('r="74"');
    expect(html).toMatch(/<ellipse[^>]*rx="28"[^>]*ry="74"/);
    expect(html).toMatch(/<ellipse[^>]*rx="52"[^>]*ry="74"/);
    // 교차하는 위성 궤도 2개(±34°)와 궤도 끝 위성 점
    expect(html).toContain('transform="rotate(34 120 120)"');
    expect(html).toContain('transform="rotate(-34 120 120)"');
    expect(html).toContain('rx="94"');
    // 네 모서리 타겟팅 브래킷(4방위 거울 변환)과 앰버 안쪽 L
    expect((html.match(/scale\(-1/g) ?? []).length).toBeGreaterThanOrEqual(6);
    expect(html).toContain('transform="translate(240,0) scale(-1,1)"');
    expect(html).toContain('transform="translate(0,240) scale(1,-1)"');
    expect(html).toContain('transform="translate(240,240) scale(-1,-1)"');
    expect(html).toContain('d="M 47 17 L 14 17 L 14 50"');
    expect(html).toContain('d="M 47 22.5 L 21.5 22.5 L 21.5 54"');
  });

  it("다크 터미널 톤 — 스틸 슬레이트(#cbd5e1)와 딥 앰버(#d97706)·브론즈(#b45309)만 쓴다", () => {
    const html = renderSymbol("detail");
    expect(html).toContain("#cbd5e1");
    expect(html).toContain("#d97706");
    expect(html).toContain("#b45309");
    // 예전 밝은 화이트·선명한 앰버는 쓰지 않는다
    expect(html).not.toContain("#e2e8f0");
    expect(html).not.toContain("#f59e0b");
    // 두 번째 포인트 컬러(시안·에메랄드·보라 등) 금지 — 회색 점선 궤도(#94a3b8)만 예외
    const colors = new Set((html.match(/#[0-9a-fA-F]{6}/g) ?? []).map((c) => c.toLowerCase()));
    expect([...colors].sort()).toEqual(["#0a1220", "#94a3b8", "#b45309", "#cbd5e1", "#d97706"]);
  });

  it("compact 판은 작은 크기용으로 선을 굵게 하고 궤도·원호·브래킷은 그대로 남긴다", () => {
    const compact = renderSymbol("compact");
    const detail = renderSymbol("detail");
    expect(compact).toContain('data-vg-emblem-symbol="compact"');
    expect(compact).toContain('r="72"');
    expect(compact).toContain('stroke-width="4.6"');
    expect(compact).toContain('stroke-width="9.5"');
    // 가는 판에는 있는 잔가지(점선 궤도·대각 눈금)는 덜어 낸다
    expect(compact).not.toContain("stroke-dasharray");
    expect(detail).toContain("stroke-dasharray");
    expect(detail).toContain('stroke-width="1.5"');
    expect(compact).not.toBe(detail);
  });

  it("전체 크레스트는 CROSSCHECKGLOBE · 괘선 앰버 눈금 · FACT TERMINAL 각인을 벡터로 얹는다", () => {
    const html = renderCrest("detail");
    expect(html).toContain('viewBox="0 0 280 344"');
    expect(html).toContain('data-vg-emblem-crest="detail"');
    expect(html).toContain('role="img"');
    expect(html).toContain(">CROSSCHECKGLOBE</text>");
    expect(html).toContain(">FACT TERMINAL</text>");
    expect(html).toMatch(/<line[^>]*stroke="#d97706"/);
    expect(html).toContain("<title>CrossCheckGlobe — FACT TERMINAL</title>");
  });

  it("순수 벡터만 쓴다 — 래스터 <img>·data URL·외부 링크 없음", () => {
    for (const html of [renderSymbol("compact"), renderSymbol("detail"), renderCrest("compact"), renderCrest("detail")]) {
      expect(html).not.toContain("<img");
      expect(html).not.toContain("<image");
      expect(html).not.toContain("data:image");
      expect(html).not.toContain("href=");
    }
  });

  it("한 화면에 두 번 놓여도 clipPath id가 겹치지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement("div", null, [
        createElement(VerdictGlobeEmblemSymbol, { key: "a", variant: "compact" }),
        createElement(VerdictGlobeEmblemSymbol, { key: "b", variant: "detail" }),
      ]),
    );
    const ids = [...html.matchAll(/<clipPath id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
    expect(ids[0]).toMatch(/^[a-zA-Z0-9_-]+$/);
  });

  it("title이 없으면 장식(aria-hidden)으로, 있으면 접근성 이름이 붙는 그림으로 둔다", () => {
    expect(renderSymbol("compact")).toContain('aria-hidden="true"');
    expect(renderSymbol("compact")).not.toContain('role="img"');
    const named = renderSymbol("compact", "CrossCheckGlobe 엠블럼");
    expect(named).toContain('role="img"');
    expect(named).toContain('aria-label="CrossCheckGlobe 엠블럼"');
    expect(named).not.toContain('aria-hidden="true"');
  });
});
