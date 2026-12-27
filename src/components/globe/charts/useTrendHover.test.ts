import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { viewBoxXFromClientX } from "@/components/globe/charts/useTrendHover";
import { TREND_TOOLTIP_MAX_WIDTH, trendTooltipPlacement } from "@/components/globe/charts/TrendTooltip";
import { nearestTrendIndex } from "@/lib/trendChart";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

/** 최소 가짜 SVG — CTM 없이 bounding box 와 viewBox 만 있는 환경(jsdom·구형 WebKit) */
function fakeSvg(left: number, top: number, width: number, height: number, vbWidth = 100, vbHeight = 40) {
  return {
    getScreenCTM: () => null,
    getBoundingClientRect: () => ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }),
    viewBox: { baseVal: { width: vbWidth, height: vbHeight } },
    clientWidth: width,
    clientHeight: height,
  } as unknown as SVGSVGElement;
}

describe("useTrendHover — 모바일 터치 시나리오", () => {
  it("390px 폰에서 손가락으로 누른 x 가 가장 가까운 점 인덱스로 바뀐다", () => {
    // 390px 화면, 여백 12px, 차트 폭 366px, viewBox 0..100
    const svg = fakeSvg(12, 300, 366, 40);
    const xs = [0, 50, 100];
    const indexAt = (clientX: number) => {
      const vx = viewBoxXFromClientX(svg, clientX);
      expect(vx).not.toBeNull();
      return nearestTrendIndex(xs, vx!);
    };
    expect(indexAt(12)).toBe(0); // 왼쪽 끝
    expect(indexAt(12 + 183)).toBe(1); // 가운데
    expect(indexAt(12 + 366)).toBe(2); // 오른쪽 끝
    expect(indexAt(12 + 0.15 * 366)).toBe(0); // 15% 지점(vx≈15) → 가까운 점 0
    expect(indexAt(12 + 0.85 * 366)).toBe(2); // 85% 지점(vx≈85) → 가까운 점 2
  });

  it("훅은 pointerdown/pointermove 로 툴팁을 열고, pointerup 뒤에도 남기며, pointercancel·바깥 탭·Esc 로 닫는다", () => {
    const hook = read("src/components/globe/charts/useTrendHover.ts");
    // 손가락 탭·드래그
    expect(hook).toContain("const onPointerDown = useCallback");
    expect(hook).toContain("const onPointerMove = useCallback");
    expect(hook).toContain("svg.setPointerCapture?.(event.pointerId)");
    // 손을 떼도 툴팁 유지 — pointerup 은 activePointer 만 풀고 hover 는 지우지 않는다
    const up = hook.slice(hook.indexOf("const onPointerUp"), hook.indexOf("const onPointerCancel"));
    expect(up).toContain("activePointerRef.current = null;");
    expect(up).not.toContain("reset();");
    expect(up).not.toContain("setHover(null)");
    // 스크롤 양보·시스템 취소 → 닫힘
    const cancel = hook.slice(hook.indexOf("const onPointerCancel"), hook.indexOf("const onPointerLeave"));
    expect(cancel).toContain("reset();");
    // 바깥 탭 → 문서 capture pointerdown, svg 안 탭은 무시
    expect(hook).toContain('document.addEventListener("pointerdown", onDocPointerDown, true)');
    expect(hook).toContain("svgRef.current.contains(target)");
    expect(hook).toContain('event.key !== "Escape"');
    // 터치로 잡고 있는 동안 브라우저가 보내는 합성 마우스 이벤트는 무시한다
    expect(hook).toContain("if (activePointerRef.current != null) return;");
    // 기존 마우스 호버 동작은 그대로 남는다
    expect(hook).toContain("onMouseMove");
    expect(hook).toContain("onMouseLeave");
  });

  it("선 차트들이 모두 pointer 핸들러를 SVG 에 단다 — 스파크라인(interactive) 포함", () => {
    const spark = read("src/components/globe/charts/TrendSparkline.tsx");
    for (const handler of ["onPointerDown", "onPointerMove", "onPointerUp", "onPointerCancel", "onPointerLeave"]) {
      expect(spark).toContain(`${handler}={interactive ? ${handler} : undefined}`);
    }
    for (const file of [
      "src/components/globe/macro/MacroDeskTerminal.tsx",
      "src/components/globe/macro/MacroDeskStrip.tsx",
      "src/components/globe/macro/M2LiquidityChart.tsx",
    ]) {
      const src = read(file);
      expect(src).toContain("} = useTrendHover(");
      for (const handler of ["onPointerDown", "onPointerMove", "onPointerUp", "onPointerCancel", "onPointerLeave"]) {
        expect(src, `${file} ${handler}`).toContain(`${handler}={${handler}}`);
      }
    }
  });
});

describe("TrendTooltip — 390px 화면 밖 잘림 방지", () => {
  it("폭 390 에서 어느 x 에 띄워도 툴팁 좌우가 화면 안에 들어온다", () => {
    const vw = 390;
    for (let x = 0; x <= vw; x += 5) {
      const place = trendTooltipPlacement({ x, y: 300 }, vw);
      const left = place.transformX === "-50%" ? place.left - TREND_TOOLTIP_MAX_WIDTH / 2 : place.left;
      const right = left + TREND_TOOLTIP_MAX_WIDTH;
      expect(left, `x=${x} left=${left}`).toBeGreaterThanOrEqual(0);
      expect(right, `x=${x} right=${right}`).toBeLessThanOrEqual(vw);
    }
  });

  it("좁은 화면(390)은 화면 안으로 밀어 넣고, 데스크톱(1280)은 예전처럼 좌/중/우로 붙는다", () => {
    // 390: 끝에 있어도 가장자리 8px 안으로 들어오게 중심을 옮긴다
    expect(trendTooltipPlacement({ x: 20, y: 400 }, 390)).toMatchObject({
      transformX: "-50%",
      left: 8 + TREND_TOOLTIP_MAX_WIDTH / 2,
      top: 390,
      transformY: "-100%",
    });
    expect(trendTooltipPlacement({ x: 370, y: 400 }, 390)).toMatchObject({
      transformX: "-50%",
      left: 390 - 8 - TREND_TOOLTIP_MAX_WIDTH / 2,
    });
    // 가운데는 점 위치 그대로
    expect(trendTooltipPlacement({ x: 195, y: 400 }, 390)).toMatchObject({ left: 195, transformX: "-50%" });
    // 위 끝은 아래로 뒤집는다
    expect(trendTooltipPlacement({ x: 195, y: 40 }, 390)).toMatchObject({
      flipY: true,
      top: 54,
      transformY: "0%",
    });
    // 데스크톱 — 기존 규칙 유지
    expect(trendTooltipPlacement({ x: 640, y: 400 }, 1280)).toMatchObject({
      alignX: "center",
      left: 640,
      transformX: "-50%",
    });
    expect(trendTooltipPlacement({ x: 80, y: 400 }, 1280)).toMatchObject({
      alignX: "left",
      left: 80,
      transformX: "0%",
    });
    expect(trendTooltipPlacement({ x: 1220, y: 400 }, 1280)).toMatchObject({
      alignX: "right",
      left: 1220,
      transformX: "-100%",
    });
  });

  it("데스크톱(1280px)에서는 가운데 폭이 넓고, 툴팁은 최대 18rem·화면 폭 안으로 제한한다", () => {
    const tip = read("src/components/globe/charts/TrendTooltip.tsx");
    expect(tip).toContain("max-w-[min(18rem,calc(100vw-1rem))]");
    expect(tip).toContain("data-trend-tooltip-align={place.alignX}");
  });
});
