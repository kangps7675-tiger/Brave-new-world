import { describe, expect, it } from "vitest";
import { fetchOgImages, parseOgImage } from "./ogImage";

describe("og:image", () => {
  it("og:image를 절대 https 주소로 읽고 http·없음은 null", () => {
    expect(parseOgImage('<meta property="og:image" content="/a.jpg?x=1&amp;y=2">', "https://s.test/p")).toBe("https://s.test/a.jpg?x=1&y=2");
    expect(parseOgImage("<meta name='twitter:image' content='https://c.test/t.png'>", "https://s.test/")).toBe("https://c.test/t.png");
    expect(parseOgImage('<meta property="og:image" content="http://c.test/t.png">', "https://s.test/")).toBeNull();
    expect(parseOgImage("<html></html>", "https://s.test/")).toBeNull();
  });
  it("중복은 한 번만 받고 실패한 주소는 건너뛴다", async () => {
    const calls: string[] = [];
    const out = await fetchOgImages(["https://a.test/1", "https://a.test/1", "https://b.test/2", "http://no.test/3"], async (u) => {
      calls.push(u);
      if (u.includes("b.test")) throw new Error("x");
      return '<meta property="og:image" content="https://img.test/a.jpg">';
    });
    expect(out).toEqual({ "https://a.test/1": "https://img.test/a.jpg" });
    expect(calls.sort()).toEqual(["https://a.test/1", "https://b.test/2"]);
  });

  it("로고·기본 배너·작은 썸네일이 og:image이면 대표 사진으로 쓰지 않는다", () => {
    const wrap = (img: string) => `<meta property="og:image" content="${img}">`;
    expect(parseOgImage(wrap("https://ex.com/static/logo.png"), "https://ex.com/a")).toBeNull();
    expect(parseOgImage(wrap("https://ex.com/img/og-default.jpg"), "https://ex.com/a")).toBeNull();
    expect(parseOgImage(wrap("https://ex.com/up/a-150x150.jpg"), "https://ex.com/a")).toBeNull();
    expect(parseOgImage(wrap("https://ex.com/up/odesa-fire.jpg"), "https://ex.com/a")).toBe("https://ex.com/up/odesa-fire.jpg");
  });
});
