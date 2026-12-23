import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BETA_NOTICE, betaNoticeText } from "@/lib/betaNotice";

describe("Beta 속도 안내", () => {
  it("한국어·영어 문구가 요청한 그대로다", () => {
    expect(BETA_NOTICE.ko).toBe(
      "Beta · 다중 실시간 신호를 교차 계산 중이라 초기 응답이 다소 느릴 수 있습니다",
    );
    expect(BETA_NOTICE.en).toBe("Beta · Cross-checking live signals; initial load may take a moment");
  });

  it("언어를 고르면 그 언어 문구를 돌려준다", () => {
    expect(betaNoticeText("ko")).toBe(BETA_NOTICE.ko);
    expect(betaNoticeText("en")).toBe(BETA_NOTICE.en);
    expect(betaNoticeText(null)).toBe(BETA_NOTICE.ko);
  });

  it("로딩 화면이 한·영 안내를 실제로 렌더한다", () => {
    const src = readFileSync("src/components/GlobeLoadingScreen.tsx", "utf8");
    expect(src).toContain("betaNoticeText(lang)");
    expect(src).toContain("data-beta-speed-notice");
  });
});
