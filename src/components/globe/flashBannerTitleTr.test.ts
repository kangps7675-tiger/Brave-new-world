import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** 위쪽 가운데 속보 배너와 작은 화면 토스트가 영어 제목을 그대로 내보내 한국어 화면에 영어가 섞였다. */
describe("속보 배너·토스트 제목 번역", () => {
  it("배너 제목이 useTr을 거친다", () => {
    const src = readFileSync(new URL("./FlashAlertOverlay.tsx", import.meta.url), "utf8");
    expect(src).toContain("useTr([alert.title], lang)");
    expect(src).toContain("{tr(alert.title)}");
  });

  it("토스트 제목이 useTr을 거친다", () => {
    const src = readFileSync(new URL("./LiveuaFlashToast.tsx", import.meta.url), "utf8");
    expect(src).toContain("useTr([event?.title], lang)");
    expect(src).toContain("{tr(event.title)}");
  });
});
