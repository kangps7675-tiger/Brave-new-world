import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ParchmentSourceButton } from "@/components/ParchmentSourceButton";

describe("ParchmentSourceButton — 원문 열기 버튼", () => {
  it("한국어는 「원문 열기」, 새 탭 + noopener로 원문을 연다", () => {
    const html = renderToStaticMarkup(
      createElement(ParchmentSourceButton, { href: "https://example.com/a", en: false, source: "flash" }),
    );
    expect(html).toContain("원문 열기");
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('data-parchment-source-button="flash"');
  });

  it("영어는 「Open Source」", () => {
    const html = renderToStaticMarkup(
      createElement(ParchmentSourceButton, { href: "https://example.com/a", en: true }),
    );
    expect(html).toContain("Open Source");
    expect(html).not.toContain("원문 열기");
  });

  it("http(s)가 아닌 주소나 빈 주소는 그리지 않는다", () => {
    expect(
      renderToStaticMarkup(
        createElement(ParchmentSourceButton, { href: "javascript:alert(1)", en: false }),
      ),
    ).toBe("");
    expect(
      renderToStaticMarkup(createElement(ParchmentSourceButton, { href: null, en: false })),
    ).toBe("");
  });
});
