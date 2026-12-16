import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PICTOGRAPH = /[\u{1F300}-\u{1FAFF}\u2693\u23F3\u23FA\u2B50\u26A1\u2705\u274C]/u;
const ROOT = new URL("../", import.meta.url).pathname;

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? tsxFiles(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

/**
 * 화면 컴포넌트에는 이모지를 쓰지 않는다. 단추 그림은 `LineIcon`에서 이름으로 고른다.
 * ⚙·✦·☰·✓·▲ 같은 글자 기호는 이모지가 아니라서 허용한다.
 */
describe("컴포넌트에 이모지 없음", () => {
  it("src/components 아래 .tsx에 그림 이모지가 없다", () => {
    const bad: string[] = [];
    for (const f of tsxFiles(ROOT)) {
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (PICTOGRAPH.test(line)) bad.push(`${f.replace(ROOT, "")}:${i + 1}`);
        });
    }
    expect(bad).toEqual([]);
  });
});
