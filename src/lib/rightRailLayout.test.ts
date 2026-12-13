import { describe, expect, it } from "vitest";
import {
  DOCK_MIN_ROOM_REM,
  INBOX_STACK_MAX_VH,
  RIGHT_RAIL_GAP,
  RIGHT_RAIL_INSET,
  RIGHT_RAIL_WIDTH,
  inboxStackBox,
  inboxStackHeight,
  railStackGeometry,
  rightRailTop,
  rightRailTopWhenStacked,
} from "@/lib/rightRailLayout";

describe("수신함은 도크 위, 도크는 그 아래", () => {
  it("도크는 수신함 높이 + 사이 여백만큼 내려온다", () => {
    for (const compact of [false, true]) {
      expect(rightRailTopWhenStacked(compact)).toBe(
        `calc(${rightRailTop(compact)} + ${inboxStackHeight(compact)} + ${RIGHT_RAIL_GAP})`,
      );
    }
  });

  it("수신함과 도크의 오른쪽 끝은 같은 값 하나뿐이다 — 열고 닫아도 x가 변하지 않는 이유", () => {
    const box = inboxStackBox(false);
    expect(box.right).toBe(RIGHT_RAIL_INSET);
    expect(box.left).toBe("auto");
    // 도크도 같은 폭·같은 오른쪽 끝을 쓴다
    expect(box.width).toBe(RIGHT_RAIL_WIDTH);
    expect(box.width).toBe("min(26rem, 92vw)");
  });

  it("수신함은 도크가 시작하는 선과 같은 높이에서 시작한다", () => {
    const box = inboxStackBox(true);
    expect(box.top).toBe(rightRailTop(true));
    expect(box.bottom).toBe("auto");
    expect(box.height).toBe(inboxStackHeight(true));
  });

  it("수신함이 서지 않을 때는 예전 그대로 상단 바 아래에서 시작한다", () => {
    expect(rightRailTop(false)).not.toContain("vh");
    expect(rightRailTop(false)).toContain("3.25rem");
    // 좁은 화면은 우상단 미니 버튼 줄도 비켜 준다
    expect(rightRailTop(true)).toContain("13rem");
  });

  it("수신함 높이는 44vh를 넘지 않고 도크 몫을 같은 식에서 뺀다", () => {
    const height = inboxStackHeight(false);
    expect(height).toContain(`${INBOX_STACK_MAX_VH}vh`);
    expect(height).toContain(`${DOCK_MIN_ROOM_REM}rem`);
    // 상단 바 아래 시작선도 함께 뺀다 — 실행 중에 정해지는 값을 고정값으로 가정하지 않는다
    expect(height).toContain(rightRailTop(false));
  });
});

describe("railStackGeometry — 화면 높이별로 겹치지 않는가", () => {
  it("보통 화면에서는 언제나 붙어 있고, 도크는 남겨 둔 몫을 지킨다", () => {
    for (const viewportH of [720, 800, 900, 1_080, 1_200, 1_440, 1_600]) {
      const g = railStackGeometry({ viewportH, railTopPx: 60 });
      expect(g.overlaps).toBe(false);
      expect(g.dockTopPx).toBe(g.inboxBottomPx + 8);
      expect(g.dockHeightPx).toBeGreaterThanOrEqual(DOCK_MIN_ROOM_REM * 16);
    }
  });

  it("좁은 화면(상단 바가 13rem까지 내려오는 태블릿)에서도 도크 몫이 남는다", () => {
    const g = railStackGeometry({ viewportH: 768, railTopPx: 208 });
    expect(g.overlaps).toBe(false);
    expect(g.dockHeightPx).toBeGreaterThanOrEqual(DOCK_MIN_ROOM_REM * 16);
    expect(g.inboxHeightPx).toBeLessThan((768 * INBOX_STACK_MAX_VH) / 100);
  });

  it("아주 낮은 화면에서도 수신함이 도크 자리를 먹지 않는다", () => {
    const g = railStackGeometry({ viewportH: 420, railTopPx: 60 });
    expect(g.inboxHeightPx).toBeLessThanOrEqual(420 - 60 - DOCK_MIN_ROOM_REM * 16 - 8 - 12);
    expect(g.overlaps).toBe(false);
    expect(g.dockHeightPx).toBeGreaterThan(DOCK_MIN_ROOM_REM * 16 - 12);
  });
});
