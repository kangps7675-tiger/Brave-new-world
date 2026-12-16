import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PICTOGRAPH = /[\u{1F300}-\u{1FAFF}⚓⏳]/u;

/** 이모지를 선 아이콘으로 바꾼 파일에 다시 이모지가 들어오는 것을 막는다. 파일을 옮길 때마다 목록에 더한다. */
const CLEAN = ["../UtilityChromeMenu.tsx", "../BottomIntelStack.tsx", "../globe/DashboardTopChrome.tsx", "../globe/PolymarketNavChip.tsx"];

describe("이모지 없는 파일", () => {
  for (const f of CLEAN) {
    it(f, () => {
      expect(readFileSync(new URL(f, import.meta.url), "utf8")).not.toMatch(PICTOGRAPH);
    });
  }
});
