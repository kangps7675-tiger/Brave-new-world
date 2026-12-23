import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ParchmentDossier } from "@/components/globe/ParchmentDossier";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import type { OfficialDocMeta } from "@/data/officialDocs";

/**
 * 단독 보도 1건짜리 속보 → 슬림 「단신 뷰」 자동 축소 (2026-12-23).
 *  - 교차 보도·공식 문서가 1건 이하면 빈 카니우 틀(02행·03행·다음 확인 지점)을 그리지 않는다
 *  - 다른 매체 보도나 공식 문서가 붙는 순간 풀 카니우 보고서로 승격한다
 *  - 원문 링크가 없으면 가짜 링크를 그리지 않는다
 */

const ownNews: NewsStreamItem = {
  id: "news-iran-detain-1",
  title: "Iran detains family members of slain protesters to block anniversary memorials",
  titleKo: "이란, 추모식 방해 위해 살해된 시위대 가족 구금",
  link: "https://www.iranintl.com/en/202612224682",
  source: "Iran International",
  pubDate: "Tue, 22 Dec 2026 09:41:48 GMT",
  theater: "middle-east",
  trustTier: 2,
  outletVetted: true,
  feedTopic: "defense",
  summary:
    "Iranian security forces have detained family members of some protesters killed in the January massacre, according to information obtained by Iran International.",
  bodyKo:
    "이란 보안군은 1월 학살에서 사망한 일부 시위대의 가족을 구금했으며, 그들의 가족이 1주년 기념일에 발언하거나 추도식을 갖는 것을 막기 위해 그들을 억류하고 있다고 밝혔습니다.",
};

/** 교차 보도가 실제로 매칭되는 회담 사건(우크라이나×회담) — 2곳 보도 승격 테스트용 */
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

const rssItem: StackItem = {
  id: ownNews.id,
  source: "rss",
  at: Date.parse(ownNews.pubDate),
  title: ownNews.titleKo!,
  titleEn: ownNews.title,
  place: "middle-east",
  lat: 32.43,
  lng: 53.69,
  sea: null,
  detail: ownNews.bodyKo,
  detailEn: ownNews.summary,
  sourceLabel: "Iran International",
  url: ownNews.link,
  trustTier: 2,
  outletVetted: true,
};

const officialDoc: OfficialDocMeta = {
  id: "doc-un-iran-detain",
  issuerIds: ["un"],
  kind: "statement",
  weight: "unilateral",
  title: "Statement on the detention of protesters' family members in Iran",
  summary: "A statement on detentions of family members of slain protesters in Iran.",
  publishedAt: "2026-12-22",
  sourceUrl: "https://www.un.org/press/2026/iran-detain",
  fetchedAt: "2026-12-22",
  sha256: "a".repeat(64),
  language: "en",
  relatedTags: [],
  keywords: ["detains family members"],
  terms: "",
};

function html(
  item: StackItem,
  opts: {
    en?: boolean;
    newsPool?: readonly NewsStreamItem[];
    docs?: readonly OfficialDocMeta[];
    onBack?: () => void;
  } = {},
) {
  return renderToStaticMarkup(
    createElement(ParchmentDossier, {
      en: opts.en ?? false,
      item,
      place: "flash",
      newsPool: opts.newsPool ?? [],
      docs: opts.docs,
      onBack: opts.onBack,
      onClose: () => {},
    }),
  );
}

describe("단독 1건 속보 — 슬림 「단신 뷰」", () => {
  it("RSS 기사 1건뿐이면 배지·리드·원문 버튼만 두고 빈 카니우 틀을 숨긴다", () => {
    const out = html(rssItem, { newsPool: [ownNews] });
    expect(out).toContain("data-dossier-single-source");
    expect(out).toContain("data-single-source-badge");
    expect(out).toContain("단독 보도(1건) — 추가 교차 근거·공식 발표 대기 중");
    expect(out).toContain("Iran International");
    expect(out).toContain("2026-12-22 09:41 UTC");
    // RSS가 원래 준 본문만 리드로 쓴다
    expect(out).toContain("data-single-source-lead");
    expect(out).toContain("이란 보안군은 1월 학살에서 사망한 일부 시위대의 가족을 구금");
    // 원문 링크 버튼
    expect(out).toContain("data-single-source-link");
    expect(out).toContain('href="https://www.iranintl.com/en/202612224682"');
    expect(out).toContain("원문 전체 읽기");
    // 빈 카니우 보고서 틀은 전부 숨긴다
    expect(out).not.toContain("data-claim-matrix");
    expect(out).not.toContain('data-claim-row="01"');
    expect(out).not.toContain('data-claim-row="02"');
    expect(out).not.toContain('data-claim-row="03"');
    expect(out).not.toContain("data-claim-next");
    expect(out).not.toContain("다음 확인");
    expect(out).not.toContain("data-ach-matrix");
    expect(out).not.toContain("data-dossier-flash-brief");
    expect(out).not.toContain("data-dossier-evidence");
    expect(out).not.toContain("data-dossier-satellite");
  });

  it("영어 화면은 영어 배지와 Read the full original 버튼을 쓴다", () => {
    const out = html(rssItem, { en: true, newsPool: [ownNews] });
    expect(out).toContain("Single report (1) — awaiting corroboration or official notice");
    expect(out).toContain("Read the full original");
    expect(out).toContain('href="https://www.iranintl.com/en/202612224682"');
  });

  it("7일 전 리플레이와 목록으로 가기는 그대로 남는다", () => {
    const out = html(rssItem, { newsPool: [ownNews], onBack: () => {} });
    expect(out).toContain("data-dossier-replay");
    expect(out).toContain('data-dossier-replay-day="D-day"');
    expect(out).toContain("data-dossier-single-source");
    expect(out).toContain("목록");
  });

  it("원문 주소가 없으면 원문 버튼을 그리지 않는다 — 가짜 링크 금지", () => {
    const noUrl: StackItem = { ...rssItem, url: undefined, liveua: undefined };
    const out = html(noUrl, { newsPool: [ownNews] });
    expect(out).toContain("data-dossier-single-source");
    expect(out).not.toContain("data-single-source-link");
    expect(out).not.toContain("원문 전체 읽기");
  });

  it("리드·발췌가 없으면 지어내지 않고 리드 칸을 비운다", () => {
    const noLead: StackItem = { ...rssItem, detail: undefined, detailEn: undefined };
    const out = html(noLead, { newsPool: [ownNews] });
    expect(out).toContain("data-dossier-single-source");
    expect(out).not.toContain("data-single-source-lead");
  });

  it("생 URL 문자열을 본문 글자로 띄우지 않는다", () => {
    const withUrlInBody: StackItem = {
      ...rssItem,
      detail: "이란 보안군이 가족을 구금했습니다 https://example.com/raw-link",
    };
    const out = html(withUrlInBody, { newsPool: [ownNews] });
    expect(out).toContain("이란 보안군이 가족을 구금했습니다");
    expect(out).not.toContain("example.com/raw-link");
  });
});

describe("근거가 붙으면 풀 카니우 보고서로 자동 승격", () => {
  it("다른 매체 보도가 하나 더 붙으면 02행·03행·다음 확인 지점이 있는 풀 보고서를 연다", () => {
    const out = html(rssTalksItem, { newsPool: [talksNews1, talksNews2] });
    expect(out).not.toContain("data-dossier-single-source");
    expect(out).not.toContain("data-single-source-badge");
    expect(out).toContain("data-dossier-claim-matrix");
    expect(out).toContain('data-claim-row="02"');
    expect(out).toContain('data-claim-row="03"');
    expect(out).toContain("data-claim-next");
  });

  it("공식 문서가 1건 붙으면 단독 1건이 아니라 풀 보고서를 연다", () => {
    const out = html(rssItem, { newsPool: [ownNews], docs: [officialDoc] });
    expect(out).not.toContain("data-dossier-single-source");
    expect(out).toContain("data-dossier-claim-matrix");
    expect(out).toContain('data-claim-row="02"');
  });
});
