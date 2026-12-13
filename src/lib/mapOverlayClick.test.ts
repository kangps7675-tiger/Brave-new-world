import { describe, expect, it } from "vitest";
import {
  MAP_OVERLAY_CLICK_SELECTOR,
  isMapInterventionTarget,
  isMapOverlayClick,
  isMapOverlayClickTarget,
} from "@/lib/mapOverlayClick";

/** closest가 selector에 걸리는 요소만 흉내 낸다 */
function fakeElement(insideSelector: string | null) {
  return {
    closest(selector: string) {
      if (insideSelector == null) return null;
      return selector === MAP_OVERLAY_CLICK_SELECTOR ? { tagName: "DIV" } : null;
    },
  };
}

describe("지도 위 DOM 클릭 판정", () => {
  it("콜아웃 카드·마커 안을 누른 클릭은 지도 클릭이 아니다", () => {
    // 닫기 버튼 → .maplibregl-marker 안
    expect(isMapOverlayClickTarget(fakeElement("marker"))).toBe(true);
  });

  it("맵 컨트롤(확대·축소 버튼) 클릭도 지도 클릭이 아니다", () => {
    expect(isMapOverlayClickTarget(fakeElement("ctrl"))).toBe(true);
  });

  it("캔버스(빈 지도)를 누른 클릭은 지도 클릭이다", () => {
    expect(isMapOverlayClickTarget(fakeElement(null))).toBe(false);
  });

  it("target이 없거나 DOM이 아니면 지도 클릭으로 본다", () => {
    expect(isMapOverlayClickTarget(undefined)).toBe(false);
    expect(isMapOverlayClickTarget(null)).toBe(false);
    expect(isMapOverlayClickTarget("canvas")).toBe(false);
    expect(isMapOverlayClickTarget({})).toBe(false);
  });

  it("closest가 던지는 대상이면 지도 클릭으로 본다", () => {
    expect(
      isMapOverlayClickTarget({
        closest() {
          throw new Error("not an element");
        },
      }),
    ).toBe(false);
  });

  it("선택자에 마커·팝업·컨트롤이 모두 들어 있다", () => {
    expect(MAP_OVERLAY_CLICK_SELECTOR).toContain(".maplibregl-marker");
    expect(MAP_OVERLAY_CLICK_SELECTOR).toContain(".maplibregl-popup");
    expect(MAP_OVERLAY_CLICK_SELECTOR).toContain(".maplibregl-ctrl");
    expect(MAP_OVERLAY_CLICK_SELECTOR).toContain("[data-ui-dismiss]");
  });
});

describe("지도 클릭 이벤트 판정 — 콜아웃 닫기는 닫기만 한다", () => {
  it("콜아웃 닫기 버튼(마커 안) 클릭은 지도 클릭에서 빠진다", () => {
    expect(isMapOverlayClick({ originalEvent: { target: fakeElement("marker") } })).toBe(true);
  });

  it("빈 지도 클릭은 그대로 지도 클릭이다", () => {
    expect(isMapOverlayClick({ originalEvent: { target: fakeElement(null) } })).toBe(false);
  });

  it("originalEvent가 없는 이벤트도 지도 클릭으로 본다", () => {
    expect(isMapOverlayClick({})).toBe(false);
    expect(isMapOverlayClick(null)).toBe(false);
  });
});

/** closest가 지도면/오버레이 중 무엇에 걸리는지 흉내 내는 요소 */
function surfaceElement(kind: "map-surface" | "overlay" | "outside") {
  return {
    closest(selector: string) {
      const isOverlaySelector = selector === MAP_OVERLAY_CLICK_SELECTOR;
      const isSurfaceSelector = selector.includes("maplibregl-canvas");
      if (kind === "overlay") return isOverlaySelector ? { tagName: "DIV" } : null;
      if (kind === "map-surface") return isSurfaceSelector ? { tagName: "CANVAS" } : null;
      return null;
    },
  };
}

describe("카메라 fly 중단 판정 — 콜아웃 버튼은 지도 조작이 아니다", () => {
  it("지도 캔버스를 누르거나 휠을 굴리면 진행 중 fly를 끊는다", () => {
    expect(isMapInterventionTarget(surfaceElement("map-surface"))).toBe(true);
  });

  it("지도 위 마커·콜아웃을 누른 것은 fly를 끊지 않는다 — 닫기 버튼이 카메라를 튀게 하지 않는다", () => {
    expect(isMapInterventionTarget(surfaceElement("overlay"))).toBe(false);
  });

  it("지도 밖(사이드 패널 등)은 해당 없다", () => {
    expect(isMapInterventionTarget(surfaceElement("outside"))).toBe(false);
    expect(isMapInterventionTarget(null)).toBe(false);
  });
});
