import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StackItemParchment } from "@/components/globe/StackItemParchment";
import type { StackItem } from "@/lib/incidentStack/build";

const base: StackItem = {
  id: "ukmto:1",
  source: "ukmto",
  at: Date.parse("2026-12-15T08:34:00Z"),
  title: "UKMTO · Strait of Hormuz",
  place: "",
  lat: 26.2,
  lng: 56.3,
  sea: null,
  detail: "An LNG tanker was struck by an unknown projectile.",
  sourceLabel: "UKMTO",
};

function html(item: StackItem, lang: "ko" | "en" = "ko") {
  return renderToStaticMarkup(
    createElement(StackItemParchment, {
      lang,
      items: [item],
      index: 0,
      onIndexChange: () => {},
      onDismiss: () => {},
      onGoToLocation: () => {},
      onOpenPolymarket: () => {},
    }),
  );
}

describe("불꽃 카드의 판정 배지", () => {
  it("판정이 있으면 배지와 뜻을 싣는다", () => {
    const out = html({ ...base, flameVerdict: "likely", flameUkmtoBacked: true });
    expect(out).toContain('data-flame-verdict="likely"');
    expect(out).toContain("유력");
    expect(out).toContain("UKMTO 공격 경보");
  });
  it("자료 없음도 그대로 보인다", () => {
    const out = html({ ...base, source: "rss", flameVerdict: "nodata" });
    expect(out).toContain('data-flame-verdict="nodata"');
    expect(out).toContain("자료 없음");
    expect(out).not.toContain("UKMTO 공격 경보가 있어");
  });
  it("판정이 없는 항목에는 배지를 달지 않는다", () => {
    expect(html(base)).not.toContain("data-flame-verdict");
  });
});

describe("속보 양피지의 원문 링크", () => {
  const liveuaItem: StackItem = {
    ...base,
    id: "liveua:1",
    source: "liveua",
    title: "Strike near depot",
    detail: undefined,
    liveua: {
      id: "ev-1",
      regionId: "ukraine",
      resid: 1,
      theater: "russia-ukraine",
      lat: 50.1,
      lng: 30.2,
      title: "Strike near depot https://example.com/a",
      body: "General Staff reports clashes https://example.com/b",
      sourceUrl: "https://liveuamap.com/en/2026/x",
      publishedAt: "2026-12-15T08:34:00Z",
      tags: [],
    },
  };

  it("제목·본문에 붙은 생 URL을 글자로 띄우지 않고 「원문 열기」 버튼으로 연다", () => {
    const out = html(liveuaItem);
    expect(out).toContain("Strike near depot");
    expect(out).toContain("General Staff reports clashes");
    expect(out).not.toContain("example.com/a");
    expect(out).not.toContain("example.com/b");
    expect(out).toContain("원문 열기");
    expect(out).toContain('data-parchment-source-button="stack"');
    expect(out).toContain('href="https://liveuamap.com/en/2026/x"');
    expect(out).toContain('target="_blank"');
  });

  it("영어 양피지에서는 Open Source 버튼이다", () => {
    const out = html(liveuaItem, "en");
    expect(out).toContain("Open Source");
    expect(out).not.toContain("https://example.com/");
  });

  it("RSS 상세에 들어 있는 주소도 본문에 남기지 않는다", () => {
    const out = html({
      ...base,
      id: "rss:1",
      source: "rss",
      title: "Headline",
      detail: "Body text https://example.com/c",
      url: "https://reuters.example/story",
    });
    expect(out).toContain("Body text");
    expect(out).not.toContain("example.com/c");
    expect(out).toContain("원문 열기");
    expect(out).toContain('href="https://reuters.example/story"');
  });
});
