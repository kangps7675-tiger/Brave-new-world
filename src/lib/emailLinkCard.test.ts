import { describe, expect, it } from "vitest";
import { evidenceBlock, linkCard, linkCardGrid } from "./emailLinkCard";

describe("메일 링크 미리보기 카드", () => {
  it("사진·도메인·제목·원문 보기가 들어가고 카드 전체가 링크다", () => {
    const c = linkCard({ href: "https://www.example.com/a?x=1&y=2", title: "제목 <b>", imageUrl: "https://img.test/a.jpg", badge: "보도" })!;
    expect(c.html).toContain('src="https://img.test/a.jpg"');
    expect(c.html).toContain("example.com");
    expect(c.html).toContain("제목 &lt;b&gt;");
    expect(c.html).toContain("x=1&amp;y=2");
    expect(c.html).toContain("원문 보기 ↗");
    expect(c.text).toContain("https://www.example.com/a?x=1&y=2");
  });
  it("https가 아닌 사진은 빼고, http(s)가 아닌 링크는 카드를 만들지 않는다", () => {
    expect(linkCard({ href: "https://a.test/", title: "t", imageUrl: "http://img/x.jpg" })!.html).not.toContain("<img");
    expect(linkCard({ href: "javascript:alert(1)", title: "t" })).toBeNull();
  });
  it("격자는 유효한 카드만 담고 없으면 null", () => {
    expect(linkCardGrid([{ href: "ftp://x", title: "t" }])).toBeNull();
    expect(linkCardGrid([{ href: "https://a.test/", title: "t" }])!.html).toContain("cv-cell");
    expect(evidenceBlock("근거 출처", linkCard({ href: "https://a.test/", title: "t" })!).html).toContain("근거 출처");
  });
});
