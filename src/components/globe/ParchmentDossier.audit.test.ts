import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ParchmentDossier } from "@/components/globe/ParchmentDossier";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import type { OfficialDocMeta } from "@/data/officialDocs";

/**
 * 2026-12-22 실서버 스캔에서 잡힌 카니우식 사건 파일 버그 회귀 방지.
 *  - 무LLM: 화면이 /api/dossier-claims 를 부르지 않고 규칙 대조 각주를 단다
 *  - Iran International 오분류: 연성 기사도 자기 출처를 세어 「국영·당사자 발표뿐」이 아니다
 *  - 위치: 좌표가 있으면 우측 지도 캡션에 좌표를 보여 준다(「위치 없음」 아님)
 *  - 위성: GIBS Data-Present 를 먼저 보고, 아직 없으면 검은 타일 대신 미수신 안내
 */

const iranIntlNews: NewsStreamItem = {
  id: "news-krgnbi",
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
    "Iranian security forces have detained family members of some protesters killed in the January massacre and are holding them to stop their families from speaking out or holding memorials on the first anniversary, according to information obtained by Iran International.",
  bodyKo:
    "이란 보안군은 1월 학살에서 사망한 일부 시위대의 가족을 구금했으며, 그들의 가족이 1주년 기념일에 발언하거나 추도식을 갖는 것을 막기 위해 그들을 억류하고 있다고 밝혔습니다.",
};

const rssItem: StackItem = {
  id: iranIntlNews.id,
  source: "rss",
  at: Date.parse(iranIntlNews.pubDate),
  title: iranIntlNews.titleKo!,
  titleEn: iranIntlNews.title,
  // RSS 속보의 place는 전장 슬러그다 — 장소 이름이 아니다
  place: "middle-east",
  lat: 32.43,
  lng: 53.69,
  sea: null,
  detail: iranIntlNews.bodyKo,
  detailEn: iranIntlNews.summary,
  sourceLabel: "Iran International",
  url: iranIntlNews.link,
  trustTier: 2,
  outletVetted: true,
};

const iranOfficialDoc: OfficialDocMeta = {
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
  en = false,
  newsPool: readonly NewsStreamItem[] = [],
  docs?: readonly OfficialDocMeta[],
) {
  return renderToStaticMarkup(
    createElement(ParchmentDossier, { en, item, place: "front", newsPool, docs, onClose: () => {} }),
  );
}

function mapCaption(out: string): string {
  const at = out.indexOf("data-dossier-map");
  expect(at).toBeGreaterThan(-1);
  const end = out.indexOf("</figcaption>", at);
  return out.slice(at, end);
}

describe("무LLM 사건 파일 — /api/dossier-claims 자동 호출 제거", () => {
  it("쟁점 표 컴포넌트는 dossier-claims 를 부르지 않는다", () => {
    const src = readFileSync(new URL("./DossierClaimMatrix.tsx", import.meta.url), "utf8");
    expect(src).not.toContain("/api/dossier-claims");
    expect(src).not.toContain("buildClaimFacts");
    expect(src).toContain("LLM을 부르지 않는다");
  });

  it("표 아래 각주는 추가 AI 호출 없음 · 규칙 대조라고 밝힌다(한/영)", () => {
    // 공식 문서가 붙어 풀 카니우 보고서로 승격된 상태에서 각주를 확인한다
    const ko = html(rssItem, false, [iranIntlNews], [iranOfficialDoc]);
    expect(ko).toContain('data-claim-matrix-footnote');
    expect(ko).toContain("추가 AI 호출 없음 · 수신된 공식 문서·센서·보도 기준 규칙 대조");
    expect(ko).not.toContain("기본 틀");

    const en = html(rssItem, true, [iranIntlNews], [iranOfficialDoc]);
    expect(en).toContain("No added AI call · rule-based cross-check of the official documents, sensors and reports received");
  });
});

describe("우측 사건 발생 위치 — 좌표가 있는데 「위치 없음」이던 불일치", () => {
  it("place가 전장 슬러그여도 좌표가 있으면 지도 캡션에 좌표를 적는다", () => {
    const out = html(rssItem);
    const caption = mapCaption(out);
    expect(caption).toContain("data-dossier-location");
    expect(caption).toContain("32.43°N 53.69°E");
    expect(caption).not.toContain("위치 없음");
  });

  it("좌표도 없고 장소 이름도 없을 때만 「위치 없음」이다", () => {
    const noPoint = { ...rssItem, lat: Number.NaN, lng: Number.NaN };
    const caption = mapCaption(html(noPoint));
    expect(caption).toContain("위치 없음");
  });
});

describe("Iran International 오분류 — 헤더 판정 문장", () => {
  it("같은 기사 한 건뿐이어도 「국영·당사자 발표뿐」이 아니라 단독 보도다", () => {
    const out = html(rssItem, false, [iranIntlNews]);
    const header = out.slice(0, out.indexOf("</header>"));
    expect(header).not.toContain("국영·당사자 발표뿐입니다");
    expect(header).toContain("단독 보도입니다: Iran International");
  });
});

describe("위성 관측 — 당일 검은 타일 대신 미수신 안내", () => {
  it("사건 파일은 GIBS Data-Present를 HEAD로 먼저 확인한다", () => {
    const src = readFileSync(new URL("./ParchmentDossier.tsx", import.meta.url), "utf8");
    expect(src).toContain("probeGibsDataPresent(");
    expect(src).toContain("data-dossier-satellite-pending");
    expect(src).toContain("위성 사진 아직 미수신");
  });
});
