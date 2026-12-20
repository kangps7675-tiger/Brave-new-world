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

  it("상단 요약 블록에 CIA ACH 3가설 대조 표를 단신 본문보다 먼저 놓는다", () => {
    const out = html(liveuaItem, false);
    expect(out).toContain("data-ach-matrix");
    expect(out).toContain('data-ach-basis="rule"');
    expect(out).toContain("CIA ACH · 경쟁가설 3안 대조");
    expect(out).toContain("확률 예측 아님 · 관측 팩트 기준 가설 대조");
    expect(out).toContain('data-ach-hypothesis="A"');
    expect(out).toContain('data-ach-hypothesis="B"');
    expect(out).toContain('data-ach-hypothesis="C"');
    expect(out).toContain("가설 A · 실제 군사 확전");
    expect(out).toContain("현재 관측");
    expect(out).toContain("미관측 · 반박");
    expect(out.indexOf("data-ach-matrix")).toBeGreaterThan(-1);
    expect(out.indexOf("data-ach-matrix")).toBeLessThan(out.indexOf("data-dossier-flash-brief"));
    expect(out).toContain("Delegations met for the third round");
  });

  it("영어 양피지의 ACH 표는 영어로 그린다", () => {
    const out = html(liveuaItem, true);
    expect(out).toContain("CIA ACH · three competing hypotheses");
    expect(out).toContain("Not a probability forecast");
    expect(out).toContain("Observed");
  });
});
