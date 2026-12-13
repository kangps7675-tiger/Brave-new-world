import { describe, expect, it } from "vitest";
import {
  DOCK_TAB_IDS,
  defaultViewFor,
  dockLayerFlags,
  isFrontViewId,
  isMaritimeViewId,
} from "@/lib/rightDockLayout";

describe("DOCK_TAB_IDS", () => {
  it("도크 탭은 세 개다", () => {
    expect(DOCK_TAB_IDS).toEqual(["front", "maritime", "trend"]);
    // Polymarket은 상단 nav 칩으로 옮겼다 — 도크 탭이 아니다
    expect(DOCK_TAB_IDS).not.toContain("predict");
  });
});

describe("view guards", () => {
  it("전선·육상 화면 이름만 받는다", () => {
    expect(isFrontViewId("ground")).toBe(true);
    expect(isFrontViewId("front")).toBe(true);
    expect(isFrontViewId("oceans")).toBe(false);
    expect(isFrontViewId(null)).toBe(false);
  });

  it("해양 화면 이름만 받는다", () => {
    expect(isMaritimeViewId("oceans")).toBe(true);
    expect(isMaritimeViewId("insurance")).toBe(true);
    expect(isMaritimeViewId("ground")).toBe(false);
  });
});

describe("defaultViewFor", () => {
  it("탭을 열면 첫 화면을 보여 준다", () => {
    expect(defaultViewFor("front")).toBe("front");
    expect(defaultViewFor("maritime")).toBe("ships");
    expect(defaultViewFor("trend")).toBeNull();
    expect(defaultViewFor("trend")).toBeNull();
  });
});

describe("dockLayerFlags", () => {
  it("육상 알약을 골라야 육상 레이어가 켜진다", () => {
    expect(dockLayerFlags("front", "ground", "ships")).toEqual({ navalPanelOpen: false, landPanelOpen: true });
    expect(dockLayerFlags("front", "front", "ships")).toEqual({ navalPanelOpen: false, landPanelOpen: false });
  });

  it("5대양 알약을 골라야 해양 레이어가 켜진다", () => {
    expect(dockLayerFlags("maritime", "front", "oceans")).toEqual({ navalPanelOpen: true, landPanelOpen: false });
    expect(dockLayerFlags("maritime", "front", "ships")).toEqual({ navalPanelOpen: false, landPanelOpen: false });
    expect(dockLayerFlags("maritime", "front", "sea")).toEqual({ navalPanelOpen: false, landPanelOpen: false });
  });

  it("다른 탭이나 닫힌 도크에서는 둘 다 꺼진다", () => {
    expect(dockLayerFlags("trend", "ground", "oceans")).toEqual({ navalPanelOpen: false, landPanelOpen: false });
    expect(dockLayerFlags("trend", "ground", "oceans")).toEqual({ navalPanelOpen: false, landPanelOpen: false });
    expect(dockLayerFlags(null, "ground", "oceans")).toEqual({ navalPanelOpen: false, landPanelOpen: false });
  });
});
