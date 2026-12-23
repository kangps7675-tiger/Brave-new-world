import { describe, expect, it } from "vitest";
import { parseOgImageFromHtml } from "@/lib/news/enrichArticleImage";

const html = (meta: string) => `<!doctype html><html><head>${meta}</head><body></body></html>`;

describe("og:image 보강 — 로고·워터마크는 사진으로 쓰지 않는다", () => {
  it("기사 og:image 사진은 그대로 쓴다", () => {
    expect(
      parseOgImageFromHtml(html('<meta property="og:image" content="https://cdn.ex.com/odesa-fire.jpg" />'), "https://ex.com/a"),
    ).toBe("https://cdn.ex.com/odesa-fire.jpg");
  });

  it("상대 주소도 절대 주소로 바꿔 사진이면 쓴다", () => {
    expect(parseOgImageFromHtml(html('<meta property="og:image" content="/img/odesa.jpg" />'), "https://ex.com/a")).toBe(
      "https://ex.com/img/odesa.jpg",
    );
  });

  it("로고·기본 공유 이미지·벡터 og:image는 빈 값으로 둔다", () => {
    for (const image of [
      "https://ex.com/static/logo.png",
      "https://ex.com/assets/og-default.jpg",
      "https://ex.com/brand/wordmark.svg",
      "https://ex.com/favicon.ico",
      "https://media.gettyimages.com/id/1/photo/odesa.jpg",
      "https://ex.com/odesa.jpg?watermark=1",
    ]) {
      expect(parseOgImageFromHtml(html(`<meta property="og:image" content="${image}" />`), "https://ex.com/a"), image).toBe("");
    }
  });

  it("og:image가 없으면 twitter:image, 그것도 없으면 빈 값", () => {
    expect(parseOgImageFromHtml(html('<meta name="twitter:image" content="https://cdn.ex.com/t.jpg" />'), "https://ex.com/a")).toBe(
      "https://cdn.ex.com/t.jpg",
    );
    expect(parseOgImageFromHtml(html("<title>x</title>"), "https://ex.com/a")).toBe("");
  });
});
