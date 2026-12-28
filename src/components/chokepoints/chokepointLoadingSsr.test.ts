import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getChokepoint } from "@/data/chokepoints";
import ChokepointLive from "@/components/chokepoints/ChokepointLive";
import SeaConditions from "@/components/chokepoints/SeaConditions";
import WarRiskQuotes from "@/components/chokepoints/WarRiskQuotes";

/**
 * /chokepoints/[slug] 는 정적 HTML 로 서빙된다.
 * CSR 로딩 중 문구(「불러오는 중」·「Loading…」·「확인하는 중」)가 SSR HTML에 남으면
 * 검색엔진이 미완성 페이지로 읽으므로, 초기 상태는 글자 없는 골격 + aria-busy 여야 한다.
 */

const CP = getChokepoint("strait-of-malacca")!;
const cpProp = { slug: CP.slug, name: CP.name, aliases: CP.aliases };

const LOADING_PHRASES = ["불러오는 중", "Loading…", "Loading...", "확인하는 중", "Checking AIS"];

function expectNoLoadingCopy(html: string) {
  for (const phrase of LOADING_PHRASES) {
    expect(html).not.toContain(phrase);
  }
  expect(html).toContain("data-chokepoint-loading-skeleton");
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain("data-nosnippet");
}

describe("초크포인트 상세 SSR 초기 상태", () => {
  it("ChokepointLive — 속보·예측 시장·AIS 카드가 문구 대신 골격을 그린다", () => {
    const html = renderToStaticMarkup(createElement(ChokepointLive, { cp: cpProp }));
    expectNoLoadingCopy(html);
    // 정적 설명 문장은 그대로 남는다
    expect(html).toContain("제목이나 질문에 이 길목 이름이 들어간 것만 모읍니다.");
  });

  it("SeaConditions — 해상 상태가 문구 대신 골격을 그린다", () => {
    const html = renderToStaticMarkup(createElement(SeaConditions, { slug: "strait-of-malacca" }));
    expectNoLoadingCopy(html);
    expect(html).toContain("해상 상태 · 지금부터 72시간");
  });

  it("WarRiskQuotes — 전쟁위험 보험료가 문구 대신 골격을 그린다", () => {
    const html = renderToStaticMarkup(createElement(WarRiskQuotes, { slug: "strait-of-malacca" }));
    expectNoLoadingCopy(html);
    expect(html).toContain("War-risk insurance, as reported");
  });
});
