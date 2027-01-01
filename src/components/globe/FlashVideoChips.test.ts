import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FlashVideoChips } from "@/components/globe/FlashVideoChips";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

const v: VideoNewsItem = {
  id: "yt:abc",
  videoId: "abc12345678",
  title: "Odesa port hit by Russian drones",
  link: "https://www.youtube.com/watch?v=abc12345678",
  source: "BBC News",
  publishedAt: "2026-12-31T04:00:00Z",
  thumbnailUrl: "https://i.ytimg.com/vi/abc12345678/hqdefault.jpg",
  topic: "defense",
};

describe("FlashVideoChips", () => {
  it("썸네일 칩과 «현장 영상 아님» 문구만 그리고 iframe은 누르기 전에는 없다", () => {
    const html = renderToStaticMarkup(createElement(FlashVideoChips, { videos: [v], en: false }));
    expect(html).toContain("data-flash-video-chip=\"abc12345678\"");
    expect(html).toContain("현장 영상인지는 확인되지 않았습니다");
    expect(html).not.toContain("<iframe");
    expect(html).toContain("loading=\"lazy\"");
  });

  it("영상이 없으면 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(FlashVideoChips, { videos: [], en: false }))).toBe("");
  });

  it("재생은 youtube-nocookie 임베드뿐이고 속보 데스크에 연결돼 있다", () => {
    const src = readFileSync("src/components/globe/FlashVideoChips.tsx", "utf8");
    expect(src).toContain("youtube-nocookie.com/embed/");
    expect(src).not.toMatch(/www\.youtube\.com\/embed/);
    const desk = readFileSync("src/components/globe/LiveFlashDesk.tsx", "utf8");
    expect(desk).toContain("FlashVideoChips");
    expect(desk).toContain("useFlashVideoPool");
  });
});

describe("FlashVideoChips 양피지 톤", () => {
  it("사건 파일용 톤은 어두운 터미널 색을 쓰지 않는다", () => {
    const v = {
      id: "v1",
      videoId: "abcdefghijk",
      title: "Test video",
      source: "BBC News",
      publishedAt: "2026-12-31T00:00:00Z",
      thumbnailUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
      url: "https://www.youtube.com/watch?v=abcdefghijk",
    } as never;
    const html = renderToStaticMarkup(createElement(FlashVideoChips, { videos: [v], en: false, tone: "parchment" }));
    expect(html).toContain("data-flash-video-chip");
    expect(html).not.toContain("cv-termPanel");
    expect(html).toContain("확인되지 않았습니다");
  });
});
