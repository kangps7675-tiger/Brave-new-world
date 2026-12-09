import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TrendChart } from "@/components/globe/trend/TrendChart";
import { TrendBars } from "@/components/globe/trend/TrendBars";

/**
 * 그래프는 순수 SVG로 그리므로 서버 렌더로도 모양이 만들어지는지 확인할 수 있다.
 * (값이 없는 날을 0으로 이어 붙이지 않는지, 막대 길이가 값에 비례하는지)
 */
describe("TrendChart", () => {
  const labels = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];

  it("값이 있는 구간만 선으로 잇는다 (0으로 이어 붙이지 않는다)", () => {
    const html = renderToStaticMarkup(
      createElement(TrendChart, {
        labels,
        series: [{ key: "s", label: "비중", values: [1.2, null, 2.4, 3.1], fill: true }],
        unit: "%",
        ariaLabel: "테스트",
        emptyText: "없음",
      }),
    );
    // 1.2 → (끊깁) → 2.4 → 3.1 : 두 번째 구간 한 줄만 그린다
    const paths = html.match(/<path[^>]*stroke-width="1.4"/g) ?? [];
    expect(paths.length).toBe(1);
    expect(html).not.toContain("NaN");
    // 1.2는 최대값의 약 39% 높이에 찍힌다 (0으로 떨어지지 않는다)
    const y = Number(/M0\.00 ([\d.]+)/.exec(html)?.[1]);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(88);
  });

  it("값이 전부 없으면 빈 안내를 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(TrendChart, {
        labels,
        series: [{ key: "s", label: "비중", values: [null, null, null, null] }],
        unit: "%",
        ariaLabel: "테스트",
        emptyText: "자료 없음",
      }),
    );
    expect(html).toContain("자료 없음");
    expect(html).not.toContain("<svg");
  });
});

describe("TrendBars", () => {
  it("가장 큰 값이 막대 100%가 된다", () => {
    const html = renderToStaticMarkup(
      createElement(TrendBars, {
        items: [
          { id: "a", label: "우크라이나", value: 1.09, note: "6,469건" },
          { id: "b", label: "중동", value: 0.545, note: "3,234건" },
        ],
        unit: "%",
        digits: 2,
        emptyText: "없음",
      }),
    );
    const widths = [...html.matchAll(/width:([\d.]+)%/g)].map((m) => Number(m[1]));
    expect(widths[0]).toBeCloseTo(100, 0);
    expect(widths[1]).toBeCloseTo(50, 0);
    expect(html).toContain("1.09");
  });

  it("값이 없는 행은 숫자 대신 안내를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(TrendBars, {
        items: [
          { id: "a", label: "우크라이나", value: 1.2 },
          { id: "b", label: "콩고", value: null, failed: true },
        ],
        unit: "%",
        emptyText: "없음",
        missingText: "집계 없음",
      }),
    );
    expect(html).toContain("집계 없음");
    expect(html).not.toContain("NaN");
  });
});
