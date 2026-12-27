import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TrendSparkline } from "@/components/globe/charts/TrendSparkline";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

function render(over: Partial<Parameters<typeof TrendSparkline>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(TrendSparkline, {
      points: [
        { value: 10, date: "2026-12-20" },
        { value: 12, date: "2026-12-21" },
        { value: 11, date: "2026-12-22" },
        { value: 11, date: "2026-12-23" },
      ],
      width: 100,
      height: 40,
      formatValue: (value: number) => value.toFixed(2),
      ...over,
    }),
  );
}

describe("TrendSparkline — 구간별 초록/빨강 선 + 호버 툴팁", () => {
  it("인접 구간(i−1 → i)마다 색을 나눈다 — 오름 초록 · 내림 빨강 · 보합 중립", () => {
    const html = render();
    expect(html).toContain('viewBox="0 0 100 40"');
    expect((html.match(/data-trend-segment="up"/g) ?? []).length).toBe(1);
    expect((html.match(/data-trend-segment="down"/g) ?? []).length).toBe(1);
    expect((html.match(/data-trend-segment="flat"/g) ?? []).length).toBe(1);
    expect(html).toMatch(/stroke="#34d399"[^>]*data-trend-segment="up"[^>]*data-trend-from="10"[^>]*data-trend-to="12"/);
    expect(html).toMatch(/stroke="#ef4444"[^>]*data-trend-segment="down"[^>]*data-trend-from="12"[^>]*data-trend-to="11"/);
    expect(html).toMatch(/stroke="#64748b"[^>]*data-trend-segment="flat"[^>]*data-trend-from="11"[^>]*data-trend-to="11"/);
    // 단색 polyline·path 선은 없다
    expect(html).not.toContain("<polyline");
    expect(html).not.toMatch(/<path[^>]*stroke="/);
    // 선 굵기 1.3 이상 — 다크 배경에서 읽히게
    expect(html).toContain('stroke-width="1.3"');
  });

  it("호버 전(서버 렌더)에는 툴팁·십자선이 없고, aria-hidden 이며 data-* 속성을 그대로 단다", () => {
    const html = render({ dataAttrs: { "data-desk-spark": "rate-us" }, className: "shrink-0" });
    expect(html).toContain('data-desk-spark="rate-us"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain("data-trend-tooltip");
    expect(html).not.toContain("data-trend-crosshair");
    expect(html).not.toContain("data-trend-dot");
  });

  it("ariaLabel이 있으면 role=img + aria-label 로 읽어 준다", () => {
    const html = render({ ariaLabel: "연준 순유동성 추이" });
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="연준 순유동성 추이"');
    expect(html).not.toContain('aria-hidden="true"');
  });

  it("area 면·기준선·끝점을 옵션으로 그린다", () => {
    const html = render({ area: true, baseline: "zero", endDot: true, points: [{ value: -1 }, { value: 1 }] });
    expect(html).toContain("<linearGradient");
    expect(html).toContain('fill="url(#trend-area-');
    expect(html).toContain('stroke-dasharray="2 3"'); // 기준선
    expect(html).toContain("<circle");
    expect(html).not.toContain("NaN");
    const firstLine = render({ baseline: "first" });
    expect(firstLine).toContain('stroke-dasharray="2 3"');
  });

  it("점이 2개 미만이면 아무것도 그리지 않고 fallback 만 보여 준다", () => {
    expect(render({ points: [{ value: 1 }] })).toBe("");
    const withFallback = render({ points: [], fallback: createElement("span", null, "—") });
    expect(withFallback).toBe("<span>—</span>");
    expect(render({ points: [{ value: 1 }, { value: Number.NaN }] })).toBe("");
  });

  it("stretch(트레이더 월 180×44)·끝점 옵션 — viewBox 를 늘려 그리고 non-scaling-stroke 를 쓴다", () => {
    const html = render({ stretch: true, width: 180, height: 44, lineWidth: 1.5 });
    expect(html).toContain('preserveAspectRatio="none"');
    expect(html).toContain('viewBox="0 0 180 44"');
    expect(html).toContain("non-scaling-stroke");
    expect(html).not.toContain('width="180"');
    expect(html).toContain('class="block"');
  });

  it("값을 지어내지 않는다 — 랜덤·애니메이션 없음, prefers-reduced-motion 안전", () => {
    const src = read("./TrendSparkline.tsx") + read("./TrendTooltip.tsx") + read("./useTrendHover.ts");
    expect(src).not.toContain("Math.random");
    expect(src).not.toContain("animate-");
    expect(src).not.toContain("transition-");
    // 호버 상태는 마우스 이동·이탈로만 바뀐다
    expect(read("./TrendSparkline.tsx")).toContain("onMouseMove={interactive ? onMouseMove : undefined}");
    expect(read("./TrendSparkline.tsx")).toContain("onMouseLeave={interactive ? onMouseLeave : undefined}");
    // 포털 툴팁은 화면 fixed — 표 overflow 에 잘리지 않는다
    expect(read("./TrendTooltip.tsx")).toContain("createPortal");
    expect(read("./TrendTooltip.tsx")).toContain("pointer-events-none fixed");
  });
});
