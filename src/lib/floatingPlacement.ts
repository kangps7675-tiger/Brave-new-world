/**
 * 커서 옆 카드(CursorHoverCard) · 좌표 HUD · 고정 핀(Pin) 카드의 자리 계산 — 순수 함수.
 *
 * 2026-12-27 필성 지시(「우측 UI 겹치지 않게!」): 오른쪽에 서는 고정 패널(관측창 11개 토글 범례 ·
 * 121개 전체 범례 · 확대/축소 · 전술창 속보창 · 우측 도크 · 하단 기둥 · 72시간 타임스크러버 ·
 * 핀 카드)은 `data-floating-obstacle`을 단다. 뜨는 카드는 그 상자들과 겹치지 않는 자리를 먼저
 * 고르고, 다 겹치면 장애물의 왼쪽·위로 밀어 본 뒤 뷰포트 안으로 clamp한다.
 *
 * React·DOM에 의존하지 않는 계산만 둔다 — DOM 상자를 읽어 넘기는 일만 호출부가 한다.
 */

import { clampBoxToViewport, VIEWPORT_EDGE_PAD, type ViewportBox } from "@/lib/viewportClamp";

export type FloatingObstacle = ViewportBox;

/** `data-floating-obstacle`이 달린 고정 크롬 상자 — 뷰포트 좌표 */
export function collectFloatingObstacles(exclude?: Element | null): FloatingObstacle[] {
  if (typeof document === "undefined") return [];
  const nodes = document.querySelectorAll("[data-floating-obstacle]");
  const out: FloatingObstacle[] = [];
  nodes.forEach((node) => {
    if (exclude && (node === exclude || node.contains(exclude) || exclude.contains(node))) return;
    const r = (node as HTMLElement).getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= window.innerHeight || r.left >= window.innerWidth) return;
    out.push({ left: r.left, top: r.top, width: r.width, height: r.height });
  });
  return out;
}

function overlapArea(a: ViewportBox, b: ViewportBox, gap: number): number {
  const w = Math.min(a.left + a.width + gap, b.left + b.width) - Math.max(a.left - gap, b.left);
  const h = Math.min(a.top + a.height + gap, b.top + b.height) - Math.max(a.top - gap, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

function totalOverlap(box: ViewportBox, obstacles: readonly ViewportBox[], gap: number): number {
  let sum = 0;
  for (const o of obstacles) sum += overlapArea(box, o, gap);
  return sum;
}

export type CursorPlacement = {
  left: number;
  top: number;
  /** 커서의 왼쪽으로 뒤집혔는가 */
  flippedX: boolean;
  /** 커서의 위로 뒤집혔는가 */
  flippedY: boolean;
};

/**
 * 커서(또는 핀) 옆에 뜨는 카드의 자리를 고른다.
 *
 * 1순위는 포인터 오른쪽·아래(+offset). 뷰포트 밖으로 나가거나 장애물(오른쪽 패널 등)과 겹치면
 * 오른쪽·위 → 왼쪽·아래 → 왼쪽·위 순으로 뒤집어 보고, 그래도 다 겹치면 장애물의 왼쪽·위로 민다.
 * 좌표는 넘긴 viewport 기준(absolute 위치면 부모 상자 기준)이다.
 */
export function placeCursorTooltip(input: {
  x: number;
  y: number;
  width: number;
  height: number;
  viewport: { width: number; height: number };
  obstacles?: readonly ViewportBox[];
  offset?: number;
  padding?: number;
  gap?: number;
}): CursorPlacement {
  const offset = input.offset ?? 14;
  const padding = input.padding ?? VIEWPORT_EDGE_PAD;
  const gap = input.gap ?? 2;
  const obstacles = input.obstacles ?? [];
  const { x, y, width, height, viewport } = input;

  const candidates: Array<{ left: number; top: number; flippedX: boolean; flippedY: boolean }> = [
    { left: x + offset, top: y + offset, flippedX: false, flippedY: false },
    { left: x + offset, top: y - height - offset, flippedX: false, flippedY: true },
    { left: x - width - offset, top: y + offset, flippedX: true, flippedY: false },
    { left: x - width - offset, top: y - height - offset, flippedX: true, flippedY: true },
  ];

  const insideViewport = (left: number, top: number) =>
    left >= padding &&
    top >= padding &&
    left + width <= viewport.width - padding &&
    top + height <= viewport.height - padding;

  // 1) 뷰포트 안에 온전히 들어가고 장애물과도 안 겹치는 첫 자리 — 오른쪽·아래부터 순서대로 뒤집어 본다
  for (const c of candidates) {
    if (!insideViewport(c.left, c.top)) continue;
    const box = { left: c.left, top: c.top, width, height };
    if (totalOverlap(box, obstacles, gap) === 0) {
      return { left: c.left, top: c.top, flippedX: c.flippedX, flippedY: c.flippedY };
    }
  }

  // 2) 안 되면 뷰포트 안으로 clamp한 자리 중 가장 덜 겹치는 곳을 고른다
  let best: { placement: CursorPlacement; overlap: number } | null = null;
  for (const c of candidates) {
    const clamped = clampBoxToViewport(c.left, c.top, width, height, padding, viewport);
    const box = { left: clamped.left, top: clamped.top, width, height };
    const overlap = totalOverlap(box, obstacles, gap);
    const placement: CursorPlacement = {
      left: clamped.left,
      top: clamped.top,
      flippedX: c.flippedX,
      flippedY: c.flippedY,
    };
    if (!best || overlap < best.overlap) best = { placement, overlap };
  }

  // 3) 그래도 겹치면 장애물의 왼쪽·위로 밀어 본다
  const base = best!.placement;
  if (best!.overlap > 0) {
    for (const o of obstacles) {
      const presses = [
        { left: o.left - width - gap, top: base.top, flippedX: true, flippedY: base.flippedY },
        { left: base.left, top: o.top - height - gap, flippedX: base.flippedX, flippedY: true },
        {
          left: o.left - width - gap,
          top: o.top - height - gap,
          flippedX: true,
          flippedY: true,
        },
      ];
      for (const p of presses) {
        const clamped = clampBoxToViewport(p.left, p.top, width, height, padding, viewport);
        const box = { left: clamped.left, top: clamped.top, width, height };
        if (totalOverlap(box, obstacles, gap) === 0) {
          return { left: clamped.left, top: clamped.top, flippedX: p.flippedX, flippedY: p.flippedY };
        }
      }
    }
  }
  return base;
}
