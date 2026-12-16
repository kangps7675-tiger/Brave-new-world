import { describe, expect, it } from "vitest";
import { Z } from "@/lib/uiStack";
import {
  RIGHT_RAIL_BOTTOM,
  RIGHT_RAIL_INSET,
  RIGHT_RAIL_WIDTH,
  inboxStackBox,
  rightRailTop,
} from "@/lib/rightRailLayout";

describe("수신함은 도크 위에 겹쳐 서고, 도크는 제자리다", () => {
  it("수신함 상자는 도크 기둥과 같은 자리다 — 위·아래·오른쪽 끝·폭", () => {
    for (const compact of [false, true]) {
      const box = inboxStackBox(compact);
      expect(box.top).toBe(rightRailTop(compact));
      expect(box.bottom).toBe(RIGHT_RAIL_BOTTOM);
      expect(box.right).toBe(RIGHT_RAIL_INSET);
      expect(box.left).toBe("auto");
      expect(box.height).toBe("auto");
      expect(box.width).toBe(RIGHT_RAIL_WIDTH);
      expect(box.width).toBe("min(26rem, 92vw)");
    }
  });

  it("도크가 시작하는 선은 상단 바 아래 하나뿐이다", () => {
    expect(rightRailTop(false)).not.toContain("vh");
    expect(rightRailTop(false)).toContain("3.25rem");
    // 좁은 화면은 우상단 미니 버튼 줄도 비켜 준다
    expect(rightRailTop(true)).toContain("13rem");
  });

  it("수신함 층(alert)이 도크 층(mapControl)보다 위다 — 그래서 수신함이 도크를 덮는다", () => {
    expect(Z.alert).toBeGreaterThan(Z.mapControl);
  });
});

describe("아래 가운데 크롬과 수신함", () => {
  it("수신함이 열리면 html에 표시를 달고 CSS가 기둥을 옮긴다", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const dash = readFileSync(new URL("../components/GlobeDashboard.tsx", import.meta.url), "utf8");
    expect(dash).toContain('root.dataset.deskInbox = "open"');
    expect(css).toContain('html[data-desk-inbox="open"][data-device="desktop"] .cv-bottom-chrome-above-stack');
  });
});
