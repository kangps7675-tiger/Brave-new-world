import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { takeFreshCardIds } from "@/lib/liveDesk/cardBlink";

describe("takeFreshCardIds", () => {
  it("처음 보는 id만 새 카드로 돌려준다", () => {
    const seen = new Set<string>(["a", "b"]);
    expect(takeFreshCardIds(seen, ["c", "a", "b"])).toEqual(["c"]);
    // 한 번 새 카드로 센 id는 다음에 다시 오지 않는다
    expect(takeFreshCardIds(seen, ["c", "a", "b"])).toEqual([]);
  });

  it("목록에서 빠졌다가 돌아온 카드는 다시 새 카드가 아니다", () => {
    const seen = new Set<string>(["a"]);
    expect(takeFreshCardIds(seen, ["b", "a"])).toEqual(["b"]);
    // 폴링으로 b가 빠진 목록
    expect(takeFreshCardIds(seen, ["a"])).toEqual([]);
    // b가 다시 돌아와도 깜빡이지 않는다
    expect(takeFreshCardIds(seen, ["b", "a"])).toEqual([]);
  });

  it("정렬이 바뀌어도 새 카드는 한 번만 센다", () => {
    const seen = new Set<string>();
    expect(takeFreshCardIds(seen, ["a", "b"])).toEqual(["a", "b"]);
    expect(takeFreshCardIds(seen, ["b", "a", "c"])).toEqual(["c"]);
    expect(takeFreshCardIds(seen, ["c", "b", "a"])).toEqual([]);
  });
});

describe("수신함 카드 깜빡임 CSS", () => {
  const css = fs.readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");

  it("새 카드 애니메이션은 한 번만 돈다", () => {
    for (const name of ["flash-card-hot", "flash-card-pop", "flash-card-arrive"]) {
      const rule = new RegExp(`\\.${name}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? "";
      expect(rule).toContain("animation-iteration-count: 1");
      expect(rule).not.toContain("infinite");
    }
  });
});
