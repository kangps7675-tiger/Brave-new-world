import { afterEach, describe, expect, it, vi } from "vitest";
import {
  UI_DISMISS_QUIET_MS,
  UI_DISMISS_SELECTOR,
  UI_OVERLAY_SELECTOR,
  isInsideDialogOverlay,
  isUiDismissControl,
  isUiDismissQuiet,
  markUiDismissed,
  resetUiDismissGuard,
} from "@/lib/mapClickSuppression";

afterEach(() => resetUiDismissGuard());

type FakeAttrs = { ariaLabel?: string; title?: string; role?: string };

function fakeElement(opts: {
  insideDismiss?: boolean;
  tag?: string;
  attrs?: FakeAttrs;
  text?: string;
}) {
  return {
    tagName: opts.tag ?? "BUTTON",
    textContent: opts.text ?? "",
    getAttribute(name: string) {
      if (name === "aria-label") return opts.attrs?.ariaLabel ?? null;
      if (name === "title") return opts.attrs?.title ?? null;
      if (name === "role") return opts.attrs?.role ?? null;
      return null;
    },
    closest(selector: string) {
      if (selector === UI_DISMISS_SELECTOR) return opts.insideDismiss ? { tagName: "DIV" } : null;
      return null;
    },
  };
}

describe("닫기 조작 판정", () => {
  it("data-ui-dismiss·팝업 닫기 버튼 안이면 닫기 조작이다", () => {
    expect(isUiDismissControl(fakeElement({ insideDismiss: true }))).toBe(true);
  });

  it("aria-label 「닫기」/「Close」 버튼은 닫기 조작이다", () => {
    expect(isUiDismissControl(fakeElement({ attrs: { ariaLabel: "닫기" } }))).toBe(true);
    expect(isUiDismissControl(fakeElement({ attrs: { ariaLabel: "Close panel" } }))).toBe(true);
    expect(isUiDismissControl(fakeElement({ attrs: { title: "Dismiss alert" } }))).toBe(true);
  });

  it("이름이 ✕ 하나뿐인 버튼도 닫기 조작이다", () => {
    expect(isUiDismissControl(fakeElement({ text: "✕" }))).toBe(true);
    expect(isUiDismissControl(fakeElement({ text: "×" }))).toBe(true);
  });

  it("보통 버튼·레이어 체크박스·지도 캔버스는 닫기 조작이 아니다", () => {
    expect(isUiDismissControl(fakeElement({ text: "선박 AIS" }))).toBe(false);
    expect(isUiDismissControl(fakeElement({ tag: "CANVAS", text: "" }))).toBe(false);
    expect(isUiDismissControl({ closest: () => null })).toBe(false);
  });

  it("target이 없거나 DOM이 아니면 닫기 조작이 아니다", () => {
    expect(isUiDismissControl(undefined)).toBe(false);
    expect(isUiDismissControl(null)).toBe(false);
    expect(isUiDismissControl("✕")).toBe(false);
    expect(isUiDismissControl({})).toBe(false);
  });

  it("closest가 던지는 대상도 안전하게 false", () => {
    expect(
      isUiDismissControl({
        tagName: "BUTTON",
        closest() {
          throw new Error("not an element");
        },
      }),
    ).toBe(false);
  });
});

describe("닫은 직후 지도 클릭 잠금", () => {
  it("닫기 직후 450ms 안의 지도 클릭은 무시 대상이다", () => {
    markUiDismissed(1_000);
    expect(isUiDismissQuiet(1_000)).toBe(true);
    expect(isUiDismissQuiet(1_000 + UI_DISMISS_QUIET_MS - 1)).toBe(true);
  });

  it("450ms가 지나면 지도 클릭은 정상 처리된다", () => {
    markUiDismissed(1_000);
    expect(isUiDismissQuiet(1_000 + UI_DISMISS_QUIET_MS)).toBe(false);
  });

  it("닫은 적이 없으면 잠금도 없다", () => {
    expect(isUiDismissQuiet(10)).toBe(false);
  });

  it("시계가 거꾸로 가도 잠그지 않는다", () => {
    markUiDismissed(5_000);
    expect(isUiDismissQuiet(1_000)).toBe(false);
  });

  it("초기화하면 잠금이 풀린다", () => {
    markUiDismissed(1_000);
    resetUiDismissGuard();
    expect(isUiDismissQuiet(1_000)).toBe(false);
  });
});

describe("다이얼로그·양피지 안 클릭 판정", () => {
  function fakeDialog(inside: boolean) {
    return {
      closest(selector: string) {
        return selector === UI_OVERLAY_SELECTOR && inside ? { tagName: "DIV" } : null;
      },
    };
  }

  it("모달·양피지 안을 누른 클릭은 오버레이 클릭이다", () => {
    expect(isInsideDialogOverlay(fakeDialog(true))).toBe(true);
  });

  it("지도·일반 화면 클릭은 오버레이 클릭이 아니다", () => {
    expect(isInsideDialogOverlay(fakeDialog(false))).toBe(false);
    expect(isInsideDialogOverlay(null)).toBe(false);
    expect(isInsideDialogOverlay("dialog")).toBe(false);
  });

  it("오버레이 선택자에 다이얼로그·양피지가 들어 있다", () => {
    expect(UI_OVERLAY_SELECTOR).toContain('[role="dialog"]');
    expect(UI_OVERLAY_SELECTOR).toContain(".welcome-letter-stage");
  });
});

describe("닫기 잠금은 window 이벤트와 무관하게 동작한다", () => {
  it("모듈 상태만으로 판정한다", () => {
    const spy = vi.fn();
    markUiDismissed(100);
    spy(isUiDismissQuiet(120));
    expect(spy).toHaveBeenCalledWith(true);
  });
});
