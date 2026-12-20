import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DossierFlashBrief } from "@/components/globe/DossierFlashBrief";
import type { StackItem } from "@/lib/incidentStack/build";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";

const verdict: Pick<FlashVerdictInfo, "verdict" | "independentCount" | "sources" | "partyOnly"> = {
  verdict: "likely",
  independentCount: 1,
  sources: ["Liveuamap"],
  partyOnly: false,
};

const liveuaItem: StackItem = {
  id: "liveua:1",
  source: "liveua",
  at: Date.parse("2026-12-20T08:00:00Z"),
  title: "Strike near depot",
  place: "Kyiv",
  lat: 50.1,
  lng: 30.2,
  sea: null,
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
    publishedAt: "2026-12-20T08:00:00Z",
    tags: [],
  },
};

function html(item: StackItem, en: boolean) {
  return renderToStaticMarkup(
    createElement(DossierFlashBrief, {
      en,
      item,
      verdict,
      why: { ko: "단신이라 표를 열지 않았습니다.", en: "Left as a one-line dispatch." },
    }),
  );
}

describe("속보 양피지 단신 — 생 URL 제거와 원문 열기 버튼", () => {
  it("핵심 한 줄·본문의 URL을 글자로 띄우지 않고 매체명·「원문 열기」 버튼을 둔다", () => {
    const out = html(liveuaItem, false);
    expect(out).not.toContain("example.com/a");
    expect(out).not.toContain("example.com/b");
    expect(out).toContain("General Staff reports clashes");
    expect(out).toContain("Liveuamap");
    expect(out).toContain("원문 열기");
    expect(out).toContain('data-parchment-source-button="flash"');
    expect(out).toContain('href="https://liveuamap.com/en/2026/x"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("RSS 상세의 URL도 글자로 남기지 않고, 영어는 Open Source 버튼이다", () => {
    const out = html(
      {
        id: "rss:1",
        source: "rss",
        at: Date.parse("2026-12-20T08:00:00Z"),
        title: "Headline",
        place: "",
        lat: Number.NaN,
        lng: Number.NaN,
        sea: null,
        detail: "Body text https://example.com/c",
        sourceLabel: "Reuters",
        url: "https://reuters.example/story",
      },
      true,
    );
    expect(out).not.toContain("example.com/c");
    expect(out).toContain("Body text");
    expect(out).toContain("Reuters");
    expect(out).toContain("Open Source");
    expect(out).toContain('href="https://reuters.example/story"');
  });
});
