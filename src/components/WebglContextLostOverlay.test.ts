import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { WebglContextLostOverlay } from "@/components/WebglContextLostOverlay";

describe("WebglContextLostOverlay", () => {
  it("보통은 기다려 달라고만 하고 버튼은 늦게 준다", () => {
    const html = renderToStaticMarkup(createElement(WebglContextLostOverlay, { onRetry: () => {} }));
    expect(html).toContain("지도를 다시 불러오는 중");
    expect(html).not.toContain("<button");
  });

  it("그래픽이 막혔으면 이유와 버튼을 바로 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(WebglContextLostOverlay, { onRetry: () => {}, gpuBlocked: true }),
    );
    expect(html).toContain("그래픽이 멈췄습니다");
    expect(html).toContain("브라우저 창을 모두 닫고 다시 열어");
    expect(html).toContain("<button");
  });
});
