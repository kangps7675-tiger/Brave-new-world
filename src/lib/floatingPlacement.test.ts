import { describe, expect, it } from "vitest";
import { placeCursorTooltip, type FloatingObstacle } from "@/lib/floatingPlacement";

const VIEW = { width: 1440, height: 900 };

function overlaps(a: { left: number; top: number; width: number; height: number }, b: FloatingObstacle, gap = 2): boolean {
  return !(
    a.left + a.width + gap <= b.left ||
    b.left + b.width + gap <= a.left ||
    a.top + a.height + gap <= b.top ||
    b.top + b.height + gap <= a.top
  );
}

describe("placeCursorTooltip — 커서 옆 카드 자리 (우측 UI 겹침 0)", () => {
  it("기본은 커서 오른쪽·아래(+14)", () => {
    const p = placeCursorTooltip({ x: 400, y: 300, width: 300, height: 120, viewport: VIEW });
    expect(p).toEqual({ left: 414, top: 314, flippedX: false, flippedY: false });
  });

  it("오른쪽 가장자리에 닿으면 커서 왼쪽으로 뒤집는다", () => {
    const p = placeCursorTooltip({ x: 1300, y: 300, width: 300, height: 120, viewport: VIEW });
    expect(p.flippedX).toBe(true);
    expect(p.left).toBe(1300 - 300 - 14);
    expect(p.left + 300).toBeLessThanOrEqual(VIEW.width - 10);
  });

  it("아래 가장자리에 닿으면 커서 위로 뒤집는다", () => {
    const p = placeCursorTooltip({ x: 400, y: 850, width: 300, height: 120, viewport: VIEW });
    expect(p.flippedY).toBe(true);
    expect(p.top + 120).toBeLessThanOrEqual(VIEW.height - 10);
  });

  it("우측 범례 장애물 위로 올라가면 왼쪽으로 뒤집는다", () => {
    const legend: FloatingObstacle = { left: 1440 - 12 - 312, top: 60, width: 312, height: 560 };
    const p = placeCursorTooltip({
      x: 1000,
      y: 240,
      width: 340,
      height: 140,
      viewport: VIEW,
      obstacles: [legend],
    });
    expect(p.flippedX).toBe(true);
    expect(overlaps({ left: p.left, top: p.top, width: 340, height: 140 }, legend)).toBe(false);
  });

  it("커서가 장애물 가로 범위 안이어도 장애물 왼쪽으로 밀어 겹치지 않는다", () => {
    const legend: FloatingObstacle = { left: 1116, top: 60, width: 312, height: 560 };
    const p = placeCursorTooltip({
      x: 1200,
      y: 200,
      width: 340,
      height: 140,
      viewport: VIEW,
      obstacles: [legend],
    });
    expect(overlaps({ left: p.left, top: p.top, width: 340, height: 140 }, legend)).toBe(false);
    expect(p.left + 340).toBeLessThanOrEqual(legend.left - 2);
  });

  it("하단 도크 장애물은 위로 피한다", () => {
    const dock: FloatingObstacle = { left: 520, top: 800, width: 400, height: 80 };
    const p = placeCursorTooltip({
      x: 700,
      y: 760,
      width: 300,
      height: 120,
      viewport: VIEW,
      obstacles: [dock],
    });
    expect(p.flippedY).toBe(true);
    expect(overlaps({ left: p.left, top: p.top, width: 300, height: 120 }, dock)).toBe(false);
  });

  it("장애물이 없으면 뷰포트 밖으로 잘리지 않는다", () => {
    const p = placeCursorTooltip({ x: 5, y: 5, width: 300, height: 120, viewport: VIEW });
    expect(p.left).toBeGreaterThanOrEqual(10);
    expect(p.top).toBeGreaterThanOrEqual(10);
  });
});
