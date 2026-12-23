import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ParchmentDossier } from "@/components/globe/ParchmentDossier";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";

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

/** 다른 매체 보도가 하나 더 붙어 풀 카니우 보고서로 승격되는 경우 */
const talksNews1: NewsStreamItem = {
  id: "news-kyiv-talks-1",
  title: "Third round of talks opens in Kyiv",
  titleKo: "키이우에서 3차 회담 개막",
  link: "https://example.com/own",
  source: "Kyiv Independent",
  pubDate: "Sun, 20 Dec 2026 08:00:00 GMT",
  theater: "russia-ukraine",
  trustTier: 2,
  outletVetted: true,
  summary: "Delegations met for the third round of talks in Kyiv on Sunday.",
  bodyKo: "대표단이 일요일 키이우에서 3차 회담을 위해 만났습니다.",
};
const talksNews2: NewsStreamItem = {
  ...talksNews1,
  id: "news-kyiv-talks-2",
  link: "https://example.com/other",
  source: "The Guardian",
  pubDate: "Sun, 20 Dec 2026 09:00:00 GMT",
};
const rssTalksItem: StackItem = {
  id: talksNews1.id,
  source: "rss",
  at: Date.parse(talksNews1.pubDate),
  title: talksNews1.titleKo!,
  titleEn: talksNews1.title,
  place: "Kyiv",
  lat: 50.1,
  lng: 30.2,
  sea: null,
  detail: talksNews1.bodyKo,
  detailEn: talksNews1.summary,
  sourceLabel: "Kyiv Independent",
  url: talksNews1.link,
  trustTier: 2,
  outletVetted: true,
};

function html(item: StackItem, en: boolean, newsPool: readonly NewsStreamItem[] = []) {
  return renderToStaticMarkup(
    createElement(ParchmentDossier, { en, item, place: "flash", newsPool, onClose: () => {} }),
  );
}

describe("양피지 속보 사건 파일 — 생 URL 제거", () => {
  it("단독 1건 단신 양피지 어디에도 URL 문자열을 글자로 띄우지 않고 「원문 전체 읽기」 버튼을 둔다", () => {
    const out = html(liveuaItem, false);
    expect(out).toContain("data-dossier-single-source");
    expect(out).not.toContain("example.com/a");
    expect(out).not.toContain("example.com/b");
    expect(out).toContain("Delegations met for the third round");
    expect(out).toContain("원문 전체 읽기");
    expect(out).toContain('data-single-source-link="true"');
    expect(out).toContain('href="https://liveuamap.com/en/2026/x"');
  });

  it("영어 양피지는 Read the full original 버튼을 쓴다", () => {
    const out = html(liveuaItem, true);
    expect(out).toContain("data-dossier-single-source");
    expect(out).not.toContain("example.com/a");
    expect(out).not.toContain("example.com/b");
    expect(out).toContain("Read the full original");
    expect(out).toContain('data-single-source-link="true"');
  });
});

describe("교차 보도가 붙은 풀 보고서 — ACH 3가설 대조 표", () => {
  it("상단 요약 블록에 CIA ACH 3가설 대조 표를 본문보다 먼저 놓는다", () => {
    const out = html(rssTalksItem, false, [talksNews1, talksNews2]);
    expect(out).not.toContain("data-dossier-single-source");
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
    expect(out.indexOf("data-ach-matrix")).toBeLessThan(out.indexOf("data-dossier-claim-matrix"));
    expect(out).toContain("대표단이 일요일 키이우에서");
  });

  it("영어 양피지의 ACH 표는 영어로 그린다", () => {
    const out = html(rssTalksItem, true, [talksNews1, talksNews2]);
    expect(out).toContain("CIA ACH · three competing hypotheses");
    expect(out).toContain("Not a probability forecast");
    expect(out).toContain("Observed");
  });
});
