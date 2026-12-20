import { describe, expect, it } from "vitest";
import { isBlockedInspectShortcut, isEditableContextTarget } from "./clientInspectGuard";

describe("clientInspectGuard — 단축키 판정", () => {
  it("F12 를 막는다", () => {
    expect(isBlockedInspectShortcut({ key: "F12", code: "F12" })).toBe(true);
  });

  it("Windows·Linux 개발자도구 단축키(Ctrl+Shift+I/J/C)를 막는다", () => {
    for (const code of ["KeyI", "KeyJ", "KeyC"]) {
      expect(isBlockedInspectShortcut({ key: code.slice(3).toLowerCase(), code, ctrlKey: true, shiftKey: true })).toBe(true);
    }
  });

  it("macOS 개발자도구 단축키(Cmd+Option+I/J/C)를 막는다", () => {
    for (const code of ["KeyI", "KeyJ", "KeyC"]) {
      // macOS 에서 Option 조합은 event.key 가 특수문자로 바뀐다 — code 로 판정해야 한다
      expect(isBlockedInspectShortcut({ key: "∆", code, metaKey: true, altKey: true })).toBe(true);
    }
  });

  it("소스보기 단축키(Ctrl+U, Cmd+Option+U)를 막는다", () => {
    expect(isBlockedInspectShortcut({ key: "u", code: "KeyU", ctrlKey: true })).toBe(true);
    expect(isBlockedInspectShortcut({ key: "¨", code: "KeyU", metaKey: true, altKey: true })).toBe(true);
  });

  it("일반 입력과 다른 조합은 막지 않는다", () => {
    expect(isBlockedInspectShortcut({ key: "c", code: "KeyC", ctrlKey: true })).toBe(false);
    expect(isBlockedInspectShortcut({ key: "i", code: "KeyI" })).toBe(false);
    expect(isBlockedInspectShortcut({ key: "u", code: "KeyU", ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isBlockedInspectShortcut({ key: "r", code: "KeyR", ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isBlockedInspectShortcut({ key: "i", code: "KeyI", metaKey: true })).toBe(false);
    expect(isBlockedInspectShortcut({ key: "i", code: "KeyI", metaKey: true, shiftKey: true })).toBe(false);
    expect(isBlockedInspectShortcut({ key: "c", code: "KeyC", altKey: true })).toBe(false);
  });
});

describe("clientInspectGuard — 우클릭 허용 대상", () => {
  function fakeElement(options: { matches?: boolean; isContentEditable?: boolean }) {
    return {
      isContentEditable: options.isContentEditable ?? false,
      closest: () => (options.matches ? {} : null),
    };
  }

  it("입력창·textarea·contenteditable 안이면 우클릭을 허용한다", () => {
    expect(isEditableContextTarget(fakeElement({ matches: true }))).toBe(true);
    expect(isEditableContextTarget(fakeElement({ isContentEditable: true }))).toBe(true);
  });

  it("일반 요소·null 이면 우클릭을 막는다", () => {
    expect(isEditableContextTarget(fakeElement({ matches: false }))).toBe(false);
    expect(isEditableContextTarget(null)).toBe(false);
  });
});
