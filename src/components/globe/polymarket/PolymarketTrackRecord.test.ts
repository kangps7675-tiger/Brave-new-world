import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketTrackRecord } from "@/components/globe/polymarket/PolymarketTrackRecord";

/**
 * 적중 기록표 화면 — 처음 열었을 때의 모습만 본다(값은 서버에서 온다).
 *
 * 영어 화면에 한글이 새면 그 사용자는 읽을 수 없는 글자를 보게 된다.
 * 이 파일은 그 누수와 «무엇을 보고 있는지»를 함께 고정한다.
 */

describe("PolymarketTrackRecord", () => {
  it("한국어 화면은 24시간·7일과 읽는 중을 적는다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketTrackRecord, { lang: "ko" }));
    expect(html).toContain("판정 적중 기록");
    expect(html).toContain("24시간");
    expect(html).toContain("7일");
    expect(html).toContain("지난 판정을 읽는 중");
  });

  it("영어 화면에는 한글이 없다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketTrackRecord, { lang: "en" }));
    expect(html).toContain("Verdict track record");
    expect(html).toContain("24h");
    expect(html).toContain("7d");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("읽기 전용이라는 것과 적중을 세지 않는다는 것을 적어 둔다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketTrackRecord, { lang: "ko" }));
    expect(html).toContain("대기 중·미확인은 적중으로 세지 않습니다");
    expect(html).toContain("읽기 전용");
  });
});
