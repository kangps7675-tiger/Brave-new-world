import { afterEach, describe, expect, it } from "vitest";
import {
  menuPanelBox,
  requestTopMenuClose,
  requestTopMenuOpen,
  subscribeTopMenu,
  TOP_MENU_MIN_HEIGHT_PX,
  TOP_MENU_WIDTH_PX,
} from "@/lib/topMenu";

describe("menuPanelBox — 상단 좌측 메뉴 창의 자리", () => {
  it("버튼 바로 아래, 버튼 왼쪽에 맞춘다", () => {
    const box = menuPanelBox(
      { top: 30, bottom: 46, left: 20 },
      { width: 1440, height: 900 },
    );
    expect(box.top).toBe(46 + 6);
    expect(box.left).toBe(20);
    expect(box.width).toBe(TOP_MENU_WIDTH_PX);
    expect(box.maxHeight).toBe(900 - 52 - 8);
  });

  it("오른쪽 끝 버튼이면 화면 안으로 민다", () => {
    const box = menuPanelBox(
      { top: 30, bottom: 46, left: 900 },
      { width: 1000, height: 800 },
    );
    expect(box.left).toBe(1000 - TOP_MENU_WIDTH_PX - 8);
    expect(box.left + box.width).toBeLessThanOrEqual(1000 - 8);
  });

  it("좁은 화면에서는 폭을 줄이고 왼쪽 여백을 지킨다", () => {
    const box = menuPanelBox(
      { top: 30, bottom: 46, left: 120 },
      { width: 300, height: 640 },
    );
    expect(box.width).toBe(300 - 16);
    expect(box.left).toBe(8);
  });

  it("화면 아래가 짧아도 최소 높이는 남긴다 — 안쪽 스크롤", () => {
    const box = menuPanelBox(
      { top: 690, bottom: 706, left: 12 },
      { width: 800, height: 720 },
    );
    expect(box.maxHeight).toBe(TOP_MENU_MIN_HEIGHT_PX);
  });
});

describe("메뉴 펼치기 신호 (window 이벤트)", () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it("구독자가 신호를 받고, 해제하면 더 오지 않는다", () => {
    const win = new EventTarget();
    (globalThis as { window?: unknown }).window = win;

    let opened = 0;
    let closed = 0;
    const unsubscribe = subscribeTopMenu(
      () => {
        opened += 1;
      },
      () => {
        closed += 1;
      },
    );

    requestTopMenuOpen();
    requestTopMenuClose();
    expect(opened).toBe(1);
    expect(closed).toBe(1);

    unsubscribe();
    requestTopMenuOpen();
    requestTopMenuClose();
    expect(opened).toBe(1);
    expect(closed).toBe(1);
  });

  it("window가 없으면 조용히 아무것도 하지 않는다 (SSR)", () => {
    delete (globalThis as { window?: unknown }).window;
    expect(() => requestTopMenuOpen()).not.toThrow();
    expect(subscribeTopMenu(() => {})).toBeTypeOf("function");
  });
});
