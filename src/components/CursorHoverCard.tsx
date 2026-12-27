"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { VIEWPORT_EDGE_PAD } from "@/lib/viewportClamp";
import { collectFloatingObstacles, placeCursorTooltip } from "@/lib/floatingPlacement";
import { TIP_BODY, TIP_META, TIP_SURFACE, TIP_TITLE } from "@/components/tooltipSurface";

const CURSOR_OFFSET = 14;

type CursorHoverCardProps = {
  visible: boolean;
  x: number;
  y: number;
  title?: string;
  detail?: string;
  badge?: string;
  meta?: string;
  body?: string;
  hint?: string;
  /** 고정폭 위도·경도 — 카드 맨 아래에 tabular-nums로 붙는다 (커서 좌표 HUD) */
  coord?: string;
  /** 지정 시 기본 타이틀/본문 대신 이 내용만 표시 (물류 스트레스 카드 등) */
  children?: ReactNode;
  className?: string;
};

export function CursorHoverCard({
  visible,
  x,
  y,
  title,
  detail,
  badge,
  meta,
  body,
  hint,
  coord,
  children,
  className,
}: CursorHoverCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x + CURSOR_OFFSET, top: y + CURSOR_OFFSET });

  useLayoutEffect(() => {
    if (!visible) return;
    const el = ref.current;
    if (!el) return;

    const parent = el.offsetParent as HTMLElement | null;
    const boundsW = parent?.clientWidth ?? window.innerWidth;
    const boundsH = parent?.clientHeight ?? window.innerHeight;
    const cardW = el.offsetWidth;
    const cardH = el.offsetHeight;

    // 우측 고정 패널(관측 범례·속보창·핀 카드 등) 위로 올라가면 왼쪽·위로 뒤집는다 (2026-12-27 「우측 UI 겹치지 않게!」)
    const parentRect = parent?.getBoundingClientRect();
    const offsetX = parentRect?.left ?? 0;
    const offsetY = parentRect?.top ?? 0;
    const obstacles = collectFloatingObstacles(el).map((box) => ({
      left: box.left - offsetX,
      top: box.top - offsetY,
      width: box.width,
      height: box.height,
    }));

    const next = placeCursorTooltip({
      x,
      y,
      width: cardW,
      height: cardH,
      viewport: { width: boundsW, height: boundsH },
      obstacles,
      offset: CURSOR_OFFSET,
      padding: VIEWPORT_EDGE_PAD,
    });

    setPosition((prev) => {
      if (prev.left === next.left && prev.top === next.top) return prev;
      return { left: next.left, top: next.top };
    });
  }, [visible, x, y, title, detail, badge, meta, body, hint, coord, children]);

  if (!visible) return null;

  return (
    <div
      ref={ref}
      className={
        className ??
        `pointer-events-none absolute z-[200] max-w-[min(88vw,340px)] ${TIP_SURFACE} px-3 py-2 text-xs`
      }
      style={{ left: position.left, top: position.top }}
    >
      {children ? (
        children
      ) : (
        <>
          {title ? <p className={`font-medium ${TIP_TITLE}`}>{title}</p> : null}
          {badge ? (
            <p className="mt-1">
              <span className="inline-flex rounded-full border border-orange-300/35 bg-orange-400/15 px-2 py-0.5 text-micro font-medium text-orange-100">
                {badge}
              </span>
            </p>
          ) : null}
          {detail ? (
            <p className={`${badge ? "mt-1.5" : "mt-1"} ${TIP_BODY}`}>{detail}</p>
          ) : null}
          {body ? (
            /* bg-cv-layer: 지형(light) 톤에서 전역 CSS가 sky-950/40 배경을 흰 바탕으로 뒤집어
               밝은 글자가 묻히던 문제를 막는다(2026-12-23). cv 토큰은 톤과 무관하게 짙은 터미널 표면이다. */
            <div className="mt-1.5 rounded-[2px] border border-white/10 bg-white/5 px-2 py-1.5">
              <p className={`text-micro font-medium uppercase tracking-wide ${TIP_META}`}>
                의미 · What this is
              </p>
              <p className={`mt-0.5 whitespace-pre-line text-meta leading-4 ${TIP_BODY}`}>{body}</p>
            </div>
          ) : null}
          {meta ? <p className={`mt-1 text-micro ${TIP_META}`}>{meta}</p> : null}
          {hint ? <p className={`mt-1 text-micro ${TIP_META}`}>{hint}</p> : null}
        </>
      )}
      {coord ? (
        <p data-cursor-coord className={`mt-1 font-mono text-micro tabular-nums ${TIP_META}`}>
          {coord}
        </p>
      ) : null}
    </div>
  );
}
