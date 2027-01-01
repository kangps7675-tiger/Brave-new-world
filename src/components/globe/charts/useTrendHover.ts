"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { nearestTrendIndex } from "@/lib/trendChart";

/**
 * 선 그래프 호버·터치 — 마우스가 가리키는 viewBox x(또는 터치한 x)를 가장 가까운 점 인덱스로 바꾸고,
 * 그 점이 화면에서 어디에 찍혔는지(툴팁 앵커, 뷰포트 px)를 함께 돌려준다.
 *
 * viewBox 좌표 → 화면 좌표는 `getScreenCTM()`으로 계산한다(가로 100% 로 늘어나거나
 * preserveAspectRatio="none" 으로 찌그러진 SVG 에서도 정확하다). CTM 을 못 쓰는 환경에서는
 * bounding box 비율로 대신 계산한다.
 *
 * 터치(2026-12-27 모바일 완성도): 손가락으로 탭(pointerdown)하거나 누른 채 끌면(pointermove)
 * 같은 툴팁이 뜬다. 손을 떼도(pointerup) 툴팁은 남아 읽을 시간을 주고, 바깥을 누르거나
 * 다른 곳을 탭(문서 pointerdown)·Esc·pointercancel(스크롤에 양보) 때 닫힌다.
 * 마우스 동작은 예전처럼 onMouseMove/onMouseLeave 그대로다.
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
  /** 손가락으로 누르고 있는 동안의 pointerId — 손을 떼면 null */
  const activePointerRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const count = xs.length;

  const reset = useCallback(() => {
    lastIndexRef.current = null;
    setHover(null);
  }, []);

  const showAt = useCallback(
    (svg: SVGSVGElement, clientX: number) => {
      if (count < 1) return;
      const vx = viewBoxXFromClientX(svg, clientX);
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

  const onMouseMove = useCallback(
    (event: MouseEvent<SVGSVGElement>) => {
      // 터치로 누르고 있는 동안 브라우저가 보내는 합성 마우스 이벤트는 무시한다
      if (activePointerRef.current != null) return;
      svgRef.current = event.currentTarget;
      showAt(event.currentTarget, event.clientX);
    },
    [showAt],
  );

  const onMouseLeave = useCallback(() => {
    if (activePointerRef.current != null) return;
    reset();
  }, [reset]);

  /** 터치·펜 탭/드래그 시작 — input blur 같은 다른 동작보다 먼저 잡는다 */
  const onPointerDown = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const svg = event.currentTarget;
      svgRef.current = svg;
      activePointerRef.current = event.pointerId;
      try {
        svg.setPointerCapture?.(event.pointerId);
      } catch {
        /* 캡처를 지원하지 않는 환경 — 움직임이 svg 안일 때만 따라간다 */
      }
      showAt(svg, event.clientX);
    },
    [showAt],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      if (activePointerRef.current == null || event.pointerId !== activePointerRef.current) return;
      showAt(event.currentTarget, event.clientX);
    },
    [showAt],
  );

  /** 손을 떼어도 툴팁은 남긴다 — 바깥 탭·Esc로 닫힌다 */
  const onPointerUp = useCallback((event: ReactPointerEvent<SVGSVGElement>) => {
    if (activePointerRef.current !== event.pointerId) return;
    activePointerRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      /* noop */
    }
  }, []);

  /** 스크롤에 양보하거나 시스템이 터치를 취소하면 닫는다 */
  const onPointerCancel = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      if (activePointerRef.current !== event.pointerId) return;
      activePointerRef.current = null;
      reset();
    },
    [reset],
  );

  const onPointerLeave = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      if (event.pointerType !== "mouse") return;
      if (activePointerRef.current != null) return;
      reset();
    },
    [reset],
  );

  /* 툴팁이 떠 있는 동안만 바깥 탭·Esc를 지켜본다 */
  const visible = hover != null;
  useEffect(() => {
    if (!visible || typeof document === "undefined") return undefined;
    const onDocPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Node | null;
      if (svgRef.current && target && svgRef.current.contains(target)) return;
      lastIndexRef.current = null;
      setHover(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      lastIndexRef.current = null;
      setHover(null);
    };
    document.addEventListener("pointerdown", onDocPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [visible]);

  return {
    hover: hover && hover.index < count ? hover : null,
    onMouseMove,
    onMouseLeave,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
  };
}
