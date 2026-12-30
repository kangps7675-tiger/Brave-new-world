import { describe, expect, it } from "vitest";
import { FLASH_READ_MAX, addFlashRead, countUnread, parseFlashRead } from "./flashRead";

describe("flashRead", () => {
  it("읽은 id를 더하고 같은 id는 그대로 둔다", () => {
    const a = addFlashRead([], "n1");
    expect(a).toEqual(["n1"]);
    expect(addFlashRead(a, "n1")).toBe(a);
    expect(addFlashRead(a, "")).toBe(a);
  });

  it(`${FLASH_READ_MAX}개를 넘으면 오래된 것부터 버린다`, () => {
    let ids: readonly string[] = [];
    for (let i = 0; i < FLASH_READ_MAX + 5; i += 1) ids = addFlashRead(ids, `n${i}`);
    expect(ids).toHaveLength(FLASH_READ_MAX);
    expect(ids[0]).toBe("n5");
    expect(ids[ids.length - 1]).toBe(`n${FLASH_READ_MAX + 4}`);
  });

  it("안 읽은 수를 센다", () => {
    expect(countUnread(["a", "b", "c"], new Set(["b"]))).toBe(2);
    expect(countUnread([], new Set(["b"]))).toBe(0);
  });

  it("깨진 저장값은 빈 목록, 중복·잘못된 줄은 거른다", () => {
    expect(parseFlashRead("{")).toEqual([]);
    expect(parseFlashRead(JSON.stringify({ version: 2, ids: ["a"] }))).toEqual([]);
    expect(parseFlashRead(JSON.stringify({ version: 1, ids: ["a", "a", "", 3, "b"] }))).toEqual(["a", "b"]);
    expect(parseFlashRead(null)).toEqual([]);
  });
});
