import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketPressNews, pressAgoLabel, pressNewsState } from "@/components/globe/polymarket/PolymarketPressNews";
import type { PressAxis } from "@/lib/polymarket/types";

/**
 * 보고서 창 안의 「연관 속보」 — 건수가 아니라 기사를 읽는다.
 * 붙은 기사가 없으면 «연관 속보 없음»이라고 적고, 영문 화면에는 한글이 없어야 한다.
 */

const NOW = Date.parse("2026-12-15T03:00:00Z");
const HANGUL = /[가-힣]/;

const press: PressAxis = {
  status: "ok",
  match: "strict",
  windowHours: 48,
  total: 3,
  diplomacy: 1,
  escalation: 2,
  lead: "escalation",
  samples: [
    { title: "Iran orders strikes on US ships", titleKo: "이란, 미 함정 타격 명령", source: "Reuters", url: "https://example.com/a", at: "2026-12-15T01:30:00Z" },
  ],
  items: [
    { title: "Iran orders strikes on US ships", titleKo: "이란, 미 함정 타격 명령", source: "Reuters", url: "https://example.com/a", at: "2026-12-15T01:30:00Z" },
    { title: "Airspace shut over western Iran", titleKo: "이란 서부 공역 폐쇄", source: "AP", url: "https://example.com/b", at: "2026-12-14T20:00:00Z" },
    { title: "Tankers rerouted near Hormuz", titleKo: null, source: "Lloyd's List", url: "https://example.com/c", at: "2026-12-14T10:00:00Z" },
  ],
};

function render(node: Parameters<typeof renderToStaticMarkup>[0]): string {
  return renderToStaticMarkup(node);
}

describe("pressAgoLabel", () => {
  it("분·시간으로 적는다", () => {
    expect(pressAgoLabel("2026-12-15T02:30:00Z", NOW, false)).toBe("30분 전");
    expect(pressAgoLabel("2026-12-15T00:00:00Z", NOW, true)).toBe("3h ago");
  });

  it("읽지 못한 시각은 빈 글자다", () => {
    expect(pressAgoLabel("nope", NOW, false)).toBe("");
  });
});

describe("pressNewsState", () => {
  it("받는 중·못 받음·없음·있음을 가른다", () => {
    expect(pressNewsState(null, true)).toBe("loading");
    expect(pressNewsState(null, false)).toBe("unavailable");
    expect(pressNewsState({ ...press, items: [], samples: [], total: 0 }, false)).toBe("empty");
    expect(pressNewsState(press, false)).toBe("listed");
  });

  it("items가 없는 예전 응답은 samples로 센다", () => {
    const legacy: PressAxis = { ...press, items: undefined };
    expect(pressNewsState(legacy, false)).toBe("listed");
  });
});

describe("PolymarketPressNews", () => {
  it("걸린 기사를 제목·출처·시각·원문 링크로 붙인다", () => {
    const html = render(createElement(PolymarketPressNews, { lang: "ko", press, now: NOW }));
    expect(html).toContain("연관 속보");
    expect(html).toContain("이란, 미 함정 타격 명령");
    expect(html).toContain("https://example.com/a");
    expect(html).toContain("Reuters");
    expect(html).toContain("2시간 전");
    // 번역 제목이 없으면 원문 제목을 그대로 보여 준다
    expect(html).toContain("Tankers rerouted near Hormuz");
    expect(html).toContain("최근 48시간 · 3건");
  });

  it("영문 화면에는 한글이 섞이지 않는다", () => {
    const html = render(createElement(PolymarketPressNews, { lang: "en", press, now: NOW }));
    expect(HANGUL.test(html)).toBe(false);
    expect(html).toContain("Linked breaking news");
    expect(html).toContain("Iran orders strikes on US ships");
  });

  it("붙은 기사가 없으면 「연관 속보 없음」이라고 적는다", () => {
    const empty: PressAxis = { ...press, status: "none", total: 0, diplomacy: 0, escalation: 0, lead: "none", samples: [], items: [] };
    expect(render(createElement(PolymarketPressNews, { lang: "ko", press: empty, now: NOW }))).toContain("연관 속보 없음");
    expect(render(createElement(PolymarketPressNews, { lang: "en", press: empty, now: NOW }))).toContain(
      "No linked breaking news",
    );
  });

  it("아직 받는 중이면 확인 중이라고 적는다", () => {
    expect(render(createElement(PolymarketPressNews, { lang: "ko", press: null, loading: true }))).toContain("속보를 확인하는 중");
  });

  it("못 받았으면 못 받았다고 적는다", () => {
    expect(render(createElement(PolymarketPressNews, { lang: "ko", press: null, loading: false }))).toContain(
      "속보를 읽지 못해",
    );
  });

  it("넓혀 센 기사는 그렇다고 밝힌다", () => {
    const loose: PressAxis = { ...press, match: "fallback" };
    expect(render(createElement(PolymarketPressNews, { lang: "ko", press: loose, now: NOW }))).toContain(
      "같은 무대·주체를 다룬 기사",
    );
    expect(render(createElement(PolymarketPressNews, { lang: "en", press: loose, now: NOW }))).toContain(
      "same theater and subject",
    );
  });
});
