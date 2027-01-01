import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("src/components/globe/ParchmentDossier.tsx", "utf8");

describe("사건 파일의 관련 영상 후보", () => {
  it("속보 카드와 같은 고르기 함수와 칩을 쓰고 양피지 톤으로 그린다", () => {
    expect(src).toContain('from "@/lib/news/flashVideoMatch"');
    expect(src).toContain("pickVideosForFlash");
    expect(src).toContain('tone="parchment"');
    expect(src).toContain("data-dossier-related-video");
  });
  it("후보가 없으면 칸을 그리지 않는다", () => {
    expect(src).toContain("relatedVideos.length > 0");
  });
  it("새 수집·번역·LLM 호출을 이 파일에 더하지 않는다", () => {
    expect(src).not.toMatch(/api\/claude|translate-text.*video/i);
  });
});
