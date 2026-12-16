import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 카드 제목은 번역하는데 요약은 원문 그대로 나가서, 한국어 화면에 한국어 제목과
 * 영어 요약이 섞여 보였다. 요약도 같은 번역 묶음으로 보낸다(소스 수준 확인).
 */
describe("LiveFlashDesk 카드 요약 번역", () => {
  const src = readFileSync(new URL("./LiveFlashDesk.tsx", import.meta.url), "utf8");

  it("bodyKo가 없는 요약을 제목과 같은 useTr 묶음에 넣는다", () => {
    expect(src).toContain("SUMMARY_TR_LIMIT");
    expect(src).toMatch(/\.filter\(\(i\) => !i\.liveua\?\.bodyKo\?\.trim\(\)\)\s*\.map\(\(i\) => summaryOf\(i, en\)\)/);
  });

  it("카드는 한국어일 때 요약을 tr()로 통과시킨다", () => {
    expect(src).toContain("const summary = en ? summaryOf(it, en) : tr(summaryOf(it, en));");
  });
});
