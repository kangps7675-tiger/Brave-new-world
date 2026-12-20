import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ParchmentDossier } from "@/components/globe/ParchmentDossier";
import type { StackItem } from "@/lib/incidentStack/build";

const liveuaItem: StackItem = {
  id: "liveua:1",
  source: "liveua",
  at: Date.parse("2026-12-20T08:00:00Z"),
  title: "Third round of talks opens in Kyiv",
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
    title: "Third round of talks opens in Kyiv https://example.com/a",
    body: "Delegations met for the third round https://example.com/b",
    sourceUrl: "https://liveuamap.com/en/2026/x",
    publishedAt: "2026-12-20T08:00:00Z",
    tags: [],
  },
};

function html(item: StackItem, en: boolean) {
  return renderToStaticMarkup(
    createElement(ParchmentDossier, { en, item, place: "flash", onClose: () => {} }),
  );
}

describe("양피지 속보 사건 파일 — 생 URL 제거", () => {
  it("단신 양피지 어디에도 URL 문자열을 글자로 띄우지 않고 「원문 열기」 버튼을 둔다", () => {
    const out = html(liveuaItem, false);
    expect(out).toContain("data-dossier-flash-brief");
    expect(out).not.toContain("example.com/a");
    expect(out).not.toContain("example.com/b");
    expect(out).toContain("Delegations met for the third round");
    expect(out).toContain("원문 열기");
    expect(out).toContain('data-parchment-source-button="flash"');
    expect(out).toContain('href="https://liveuamap.com/en/2026/x"');
  });

  it("영어 양피지는 Open Source 버튼을 쓴다", () => {
    const out = html(liveuaItem, true);
    expect(out).toContain("data-dossier-flash-brief");
    expect(out).not.toContain("example.com/a");
    expect(out).not.toContain("example.com/b");
    expect(out).toContain("Open Source");
    expect(out).toContain('data-parchment-source-button="flash"');
  });
});
