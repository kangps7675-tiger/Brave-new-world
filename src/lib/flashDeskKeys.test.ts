import { describe, expect, it } from "vitest";
import { flashDeskKeyAction, nextCardIndex } from "./flashDeskKeys";

describe("flashDeskKeyAction", () => {
  it("j·k·s만 받고 대소문자는 가리지 않는다", () => {
    expect(flashDeskKeyAction({ key: "j" })).toBe("next");
    expect(flashDeskKeyAction({ key: "K" })).toBe("prev");
    expect(flashDeskKeyAction({ key: "s" })).toBe("star");
    expect(flashDeskKeyAction({ key: "x" })).toBeNull();
  });
  it("조합키·키 반복·한글 조합 중에는 받지 않는다", () => {
    expect(flashDeskKeyAction({ key: "j", ctrlKey: true })).toBeNull();
    expect(flashDeskKeyAction({ key: "j", metaKey: true })).toBeNull();
    expect(flashDeskKeyAction({ key: "j", altKey: true })).toBeNull();
    expect(flashDeskKeyAction({ key: "j", repeat: true })).toBeNull();
    expect(flashDeskKeyAction({ key: "j", isComposing: true })).toBeNull();
  });
});

describe("nextCardIndex", () => {
  it("처음에는 맨 위 카드로, 끝에서는 멈춘다", () => {
    expect(nextCardIndex("next", -1, 5)).toBe(0);
    expect(nextCardIndex("prev", -1, 5)).toBe(0);
    expect(nextCardIndex("next", 4, 5)).toBe(4);
    expect(nextCardIndex("prev", 0, 5)).toBe(0);
    expect(nextCardIndex("next", 1, 5)).toBe(2);
    expect(nextCardIndex("prev", 3, 5)).toBe(2);
  });
  it("카드가 없으면 -1", () => {
    expect(nextCardIndex("next", -1, 0)).toBe(-1);
  });
});
