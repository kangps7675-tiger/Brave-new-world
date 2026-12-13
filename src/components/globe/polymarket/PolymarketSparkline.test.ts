import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketSparkline } from "@/components/globe/polymarket/PolymarketSparkline";

/**
 * 목록 한 줄의 미니 그래프가 서버 렌더로도 그려지는지.
 * 점 하나짜리 선은 값이 움직인 것처럼 보여서 그리지 않는다.
 */
describe("PolymarketSparkline", () => {
  const render = (points: number[]) => renderToStaticMarkup(createElement(PolymarketSparkline, { points }));

  it("값이 여럿이면 선과 오른쪽 끝 점을 그린다", () => {
    const html = render([0.4, 0.45, 0.42, 0.5]);
    expect(html).toContain("<svg");
    expect(html).toContain("<path");
    expect(html).toContain("<circle");
    expect(html).not.toContain("NaN");
    // 끝점은 마지막 값 자리(오른쪽 끝)에 찍힌다
    expect(html).toContain('cx="46"');
  });

  it("점이 하나면 아무것도 그리지 않는다", () => {
    expect(render([0.42])).toBe("");
    expect(render([])).toBe("");
  });

  it("방향은 색으로만 말하고 스크린리더에는 숨긴다", () => {
    expect(render([0.4, 0.5])).toContain('data-pm-spark="up"');
    expect(render([0.5, 0.4])).toContain('data-pm-spark="down"');
    expect(render([0.5, 0.5000001])).toContain('data-pm-spark="flat"');
    expect(render([0.4, 0.5])).toContain('aria-hidden="true"');
  });
});
