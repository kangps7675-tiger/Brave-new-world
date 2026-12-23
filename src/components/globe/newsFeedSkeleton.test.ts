import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { NewsFeedSkeleton } from "@/components/globe/NewsFeedSkeleton";

/**
 * 첫 속보가 오기 전 자리 — 예전처럼 「소식 없음」 한 줄이 아니라 뼈대가 서야 한다.
 * (5~10초 빈 화면을 보고 뒤로 가던 문제, 2026-12-12)
 */
describe("속보 뼈대", () => {
  it("모으는 중이라는 문장과 카드 골격을 함께 그린다", () => {
    const html = renderToString(createElement(NewsFeedSkeleton, { en: false }));
    expect(html).toContain("속보를 모으는 중");
    expect(html).toContain("data-news-feed-skeleton");
    expect(html).toContain('role="status"');
    // 빈 목록 문구로 오해되지 않아야 한다
    expect(html).not.toContain("없습니다");
  });

  it("영문 화면은 영문으로 적는다", () => {
    const html = renderToString(createElement(NewsFeedSkeleton, { en: true }));
    expect(html).toContain("Collecting the latest flashes");
  });

  it("남색 인텔 시트에서도 같은 뼈대를 쓴다", () => {
    const html = renderToString(
      createElement(NewsFeedSkeleton, { en: false, tone: "navy", rows: 3 }),
    );
    expect(html.match(/<li /g)?.length).toBe(3);
  });

  it("카드 수만큼 골격을 세운다", () => {
    const html = renderToString(
      createElement(NewsFeedSkeleton, { en: false, rows: 5, showHint: false }),
    );
    expect(html.match(/<li /g)?.length).toBe(5);
    expect(html).not.toContain("고른 필터는 그대로 둡니다");
  });
});
