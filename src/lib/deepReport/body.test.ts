import { describe, expect, it } from "vitest";
import { extractBody, hasUsableBody } from "./body";
import { extractQuotes } from "./quotes";

const para = (n: number) => Array.from({ length: n }, (_, i) => `Word${i}`).join(" ") + ".";

describe("extractBody", () => {
  it("article 안의 문단만 읽고 메뉴·푸터·구독 문구는 뺀다", () => {
    const html = `<nav><p>${para(12)}</p></nav>
      <article><p>${para(30)}</p><p>Subscribe to our newsletter for more updates every single week.</p>
      <p>short one</p><p>${para(40)}</p></article><footer><p>${para(30)}</p></footer>`;
    const b = extractBody(html);
    expect(b.paragraphs).toHaveLength(2);
    expect(b.words).toBe(70);
    expect(hasUsableBody(b)).toBe(false);
  });

  it("충분히 읽히면 쓸 수 있고, 거기서 인용 문장을 뽑을 수 있다", () => {
    const sentence = "Germany's far right is gaining ground in the eastern states and says it does not want American help.";
    const html = `<article>${Array.from({ length: 12 }, () => `<p>${sentence} ${para(20)}</p>`).join("")}</article>`;
    const b = extractBody(html);
    expect(hasUsableBody(b)).toBe(true);
    expect(extractQuotes({ excerpt: b.paragraphs.join(" ") })[0]).toBe(sentence);
  });

  it("스크립트로만 그려지는 페이지는 문단이 없다", () => {
    expect(extractBody("<div id='app'></div><script>render()</script>").words).toBe(0);
  });
});
