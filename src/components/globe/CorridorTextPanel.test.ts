import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CorridorTextPanel } from "@/components/globe/CorridorTextPanel";

describe("CorridorTextPanel", () => {
  it("한국어 텍스트 목록에 회랑·축·BRI·DFC 구획을 그린다", () => {
    const html = renderToStaticMarkup(createElement(CorridorTextPanel, { lang: "ko" }));
    expect(html).toContain("data-corridor-text-panel");
    expect(html).toContain("지구본 위 점선 회랑은 걷어 냈습니다");
    expect(html).toContain("전략 회랑");
    expect(html).toContain("data-corridor-card=\"instc-trans-caspian\"");
    expect(html).toContain("국제 남북 운송회랑 (INSTC, 카스피해 경유)");
    expect(html).toContain("CRINK 축 관계망");
    expect(html).toContain("일대일로 무역 연결 (BRI)");
    expect(html).toContain("미국 DFC 개발금융망");
  });

  it("영어 화면에는 영어 안내와 회랑 이름을 쓴다", () => {
    const html = renderToStaticMarkup(createElement(CorridorTextPanel, { lang: "en" }));
    expect(html).toContain("Corridor lines were removed from the globe.");
    expect(html).toContain("Strategic corridors");
    expect(html).toContain("International North–South Transport Corridor");
  });
});
