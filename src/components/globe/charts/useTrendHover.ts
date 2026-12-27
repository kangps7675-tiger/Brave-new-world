"use client";

import { useCallback, useRef, useState, type MouseEvent } from "react";
import { nearestTrendIndex } from "@/lib/trendChart";

/**
 * 선 그래프 호버 — 마우스가 가리키는 viewBox x 를 가장 가까운 점 인덱스로 바꾸고,
 * 그 점이 화면에서 어디에 찍혔는지(툴팁 앵커, 뷰포트 px)를 함께 돌려준다.
 *
 * viewBox 좌표 → 화면 좌표는 `getScreenCTM()`으로 계산한다(가로 100% 로 늘어나거나
 * preserveAspectRatio="none" 으로 찌그러진 SVG 에서도 정확하다). CTM 을 못 쓰는 환경에서는
 * bounding box 비율로 대신 계산한다.
 */

export type TrendHoverState = {
  index: number;
  /** 툴팁을 띄울 화면 좌표(뷰포트 px) */
  anchorX: number;
  anchorY: number;
};

export function viewBoxXFromClientX(svg: SVGSVGElement, clientX: number): number | null {
  try {
    const ctm = typeof svg.getScreenCTM === "function" ? svg.getScreenCTM() : null;
    if (ctm && typeof svg.createSVGPoint === "function") {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = 0;
      const out = pt.matrixTransform(ctm.inverse());
      if (Number.isFinite(out.x)) return out.x;
    }
  } catch {
    /* 아래 bounding box 계산으로 넘어간다 */
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox && "baseVal" in svg.viewBox ? svg.viewBox.baseVal : null;
  const vbWidth = vb && vb.width > 0 ? vb.width : svg.clientWidth || rect.width;
  if (!(rect.width > 0) || !(vbWidth > 0)) return null;
  return ((clientX - rect.left) / rect.width) * vbWidth;
}

export function screenPointFromViewBox(
  svg: SVGSVGElement,
  vx: number,
  vy: number,
): { x: number; y: number } | null {
  try {
    const ctm = typeof svg.getScreenCTM === "function" ? svg.getScreenCTM() : null;
    if (ctm && typeof svg.createSVGPoint === "function") {
      const pt = svg.createSVGPoint();
      pt.x = vx;
      pt.y = vy;
      const out = pt.matrixTransform(ctm);
      if (Number.isFinite(out.x) && Number.isFinite(out.y)) return { x: out.x, y: out.y };
    }
  } catch {
    /* 아래 bounding box 계산으로 넘어간다 */
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox && "baseVal" in svg.viewBox ? svg.viewBox.baseVal : null;
  const vbWidth = vb && vb.width > 0 ? vb.width : svg.clientWidth || rect.width;
  const vbHeight = vb && vb.height > 0 ? vb.height : svg.clientHeight || rect.height;
  if (!(rect.width > 0) || !(rect.height > 0) || !(vbWidth > 0) || !(vbHeight > 0)) return null;
  return {
    x: rect.left + (vx / vbWidth) * rect.width,
    y: rect.top + (vy / vbHeight) * rect.height,
  };
}

export function useTrendHover(xs: readonly number[], ys: readonly number[]) {
  const [hover, setHover] = useState<TrendHoverState | null>(null);
  const lastIndexRef = useRef<number | null>(null);
  const count = xs.length;

  const onMouseMove = useCallback(
    (event: MouseEvent<SVGSVGElement>) => {
      if (count < 1) return;
      const svg = event.currentTarget;
      const vx = viewBoxXFromClientX(svg, event.clientX);
      if (vx == null) return;
      const index = nearestTrendIndex(xs, vx);
      if (index == null || lastIndexRef.current === index) return;
      const sp = screenPointFromViewBox(svg, xs[index]!, ys[index]!);
      if (!sp) return;
      lastIndexRef.current = index;
      setHover({ index, anchorX: sp.x, anchorY: sp.y });
    },
    [xs, ys, count],
  );

  const onMouseLeave = useCallback(() => {
    lastIndexRef.current = null;
    setHover(null);
  }, []);

  return {
    hover: hover && hover.index < count ? hover : null,
    onMouseMove,
    onMouseLeave,
  };
}
