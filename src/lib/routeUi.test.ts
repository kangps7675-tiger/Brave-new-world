import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RouteCheckBlock } from "@/components/globe/RouteCheckBlock";

/**
 * 서버 렌더 스모크 — 클라이언트 전용 모듈(서버 전용 패키지)이 딸려 들어오거나
 * 첫 렌더에서 터지는 실수를 잡는다. 실제 검색·조회는 브라우저에서만 일어난다.
 */
describe("RouteCheckBlock", () => {
  it("초기 상태(항구 미선택)를 서버에서도 그린다", () => {
    const html = renderToString(createElement(RouteCheckBlock, { lang: "ko" }));
    expect(html).toContain("항로 확인");
    expect(html).toContain("출발 항구 검색");
    expect(html).toContain("라스타누라 → 울산");
  });
});
