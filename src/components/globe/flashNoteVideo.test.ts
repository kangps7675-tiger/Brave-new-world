import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("src/components/globe/FlashNoteReportModal.tsx", "utf8");

describe("속보 노트 보고서 창에도 관련 영상 후보가 붙는다", () => {
  it("사건 파일·속보 카드와 같은 고르기 규칙과 영상 칩을 쓴다", () => {
    expect(src).toContain("useFlashVideoPool(true)");
    expect(src).toContain("pickSupportingVideos({ title: item.titleEn?.trim() || item.title, at: item.at }, videoPool)");
    expect(src).toContain("<FlashVideoChips");
    expect(src).toContain("videos={relatedVideos}");
  });

  it("후보가 있을 때만 그리고 본문 맨 위, 섹션보다 앞에 둔다", () => {
    const video = src.indexOf("data-flash-note-video");
    const sections = src.indexOf("sections.map((section)");
    expect(video).toBeGreaterThan(0);
    expect(video).toBeLessThan(sections);
    expect(src).toContain("relatedVideos.length > 0");
  });
});
