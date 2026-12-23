import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KalshiSparkline } from "@/components/globe/kalshi/KalshiSparkline";

/**
 * Kalshi 미니 그래프 — 실제 체결 종가 점이 2개 이상일 때만 선을 그린다.
 * 점 하나짜리 선이나 빈 차트는 그리지 않는다(가짜 그래프 금지).
 */
describe("KalshiSparkline", () => {
  const render = (points: number[]) => renderToStaticMarkup(createElement(KalshiSparkline, { points }));

  it("실제 점이 여럿이면 선과 끝점을 그린다", () => {
    const html = render([0.31, 0.34, 0.33, 0.41]);
    expect(html).toContain("<svg");
    expect(html).toContain("<path");
    expect(html).toContain("<circle");
    expect(html).not.toContain("NaN");
    expect(html).toContain('data-kalshi-spark="up"');
    expect(html).toContain('data-kalshi-spark-points="4"');
    expect(html).toContain('cx="46"');
  });

  it("점이 2개 미만이면 아무것도 그리지 않는다", () => {
    expect(render([0.42])).toBe("");
    expect(render([])).toBe("");
  });

  it("방향은 색으로만 말하고 스크린리더에는 숨긴다", () => {
    expect(render([0.5, 0.4])).toContain('data-kalshi-spark="down"');
    expect(render([0.5, 0.5])).toContain('data-kalshi-spark="flat"');
    expect(render([0.4, 0.5])).toContain('aria-hidden="true"');
  });
});
