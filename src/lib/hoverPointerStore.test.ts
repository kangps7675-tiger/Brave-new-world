import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  __resetHoverPointerStoreForTests,
  setHoverGlobeCoords,
  setHoverPointer,
  subscribeHoverStore,
} from "@/lib/hoverPointerStore";

describe("hoverPointerStore", () => {
  afterEach(() => __resetHoverPointerStoreForTests());

  it("같은 칸 안의 움직임은 알리지 않고, 칸이 바뀌면 알린다", () => {
    const fn = vi.fn();
    subscribeHoverStore(fn);
    setHoverPointer({ x: 10.2, y: 20.4 });
    setHoverPointer({ x: 10.4, y: 20.1 });
    expect(fn).toHaveBeenCalledTimes(1);
    setHoverPointer({ x: 11, y: 20 });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("이미 비어 있는데 또 비우면 알리지 않는다", () => {
    const fn = vi.fn();
    subscribeHoverStore(fn);
    setHoverPointer(null);
    setHoverGlobeCoords(null);
    expect(fn).not.toHaveBeenCalled();
    setHoverPointer({ x: 1, y: 1 });
    setHoverPointer(null);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("좌표는 0.01도 안쪽 움직임이면 알리지 않는다", () => {
    const fn = vi.fn();
    subscribeHoverStore(fn);
    setHoverGlobeCoords({ lat: 10, lng: 20 });
    setHoverGlobeCoords({ lat: 10.004, lng: 20.004 });
    expect(fn).toHaveBeenCalledTimes(1);
    setHoverGlobeCoords({ lat: 10.5, lng: 20 });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("구독을 끊으면 더 알리지 않는다", () => {
    const fn = vi.fn();
    const stop = subscribeHoverStore(fn);
    stop();
    setHoverPointer({ x: 5, y: 5 });
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("마우스 위치가 대시보드 상태로 돌아오지 않게 지킨다", () => {
  it("GlobeDashboard에는 hoverPointer·hoverGlobeCoords 상태가 없다", () => {
    const src = (readFileSync("src/components/GlobeDashboard.tsx", "utf8") + readFileSync("src/components/globe/DashboardMapOverlays.tsx", "utf8"));
    expect(src).not.toMatch(/const \[hoverPointer,/);
    expect(src).not.toMatch(/const \[hoverGlobeCoords,/);
    expect(src).toContain("<HoverCardLayer");
  });
});
