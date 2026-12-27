import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FlashStarButton } from "./FlashStarButton";

describe("FlashStarButton", () => {
  it("꺼진 상태로 렌더하고 설명을 단다", () => {
    const html = renderToStaticMarkup(createElement(FlashStarButton, { id: "n1", title: "t", en: false }));
    expect(html).toContain('data-flash-star="off"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("판정이 올라가면 알림");
  });
  it("속보 카드에 연결돼 있다", () => {
    const src = readFileSync("src/components/globe/LiveFlashDesk.tsx", "utf8");
    expect(src).toContain("<FlashStarButton");
  });
  it("번역·AI 호출을 하지 않는다", () => {
    const src = readFileSync("src/components/globe/FlashStarButton.tsx", "utf8");
    expect(src).not.toMatch(/translate|claude|anthropic/i);
  });
});
