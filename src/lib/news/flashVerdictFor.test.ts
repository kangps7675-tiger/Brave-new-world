import { describe, expect, it } from "vitest";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { NewsStreamItem } from "@/lib/news/types";
import { stackItemFromNewsItem } from "@/lib/incidentStack/build";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { flashMatchText } from "@/lib/news/matchText";
import { coreTerms } from "@/lib/officialDocs/strictMatch";

/**
 * 한국어 화면에서 사건 파일을 열어도 근거 매칭은 원문 영어로 해야 한다.
 * 번역 제목·본문만 넘기면 영어 핵심어가 사라져 같은 사안의 문서가 붙지 않고,
 * 반대로 영어 낱말 하나만 남으면 그 낱말로 모든 문서가 붙었다.
 */

const KOREAN_TITLE = "이란, 호르무즈 해협 인근에서 유조선 나포";

function news(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "feed-1",
    title: "Iran seizes tanker near the Strait of Hormuz",
    titleKo: KOREAN_TITLE,
    link: "https://example.com/news/1",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-09T08:00:00Z",
    theater: "middle-east",
    trustTier: 1,
    summary: "Iran's Revolutionary Guards seized a tanker in the Strait of Hormuz, shipping sources said.",
    bodyKo: "이란 혁명수비대가 호르무즈 해협에서 유조선을 나포했다고 해운 소식통이 전했다.",
    ...over,
  };
}

const HORMUZ_DOC: OfficialDocMeta = {
  id: "doc-hormuz",
  issuerIds: ["ir"],
  kind: "statement",
  weight: "unilateral",
  title: "Statement on the seizure of a tanker in the Strait of Hormuz",
  publishedAt: "2026-12-08",
  sourceUrl: "https://mfa.ir/hormuz",
  fetchedAt: "2026-12-09",
  sha256: "0".repeat(64),
  language: "en",
  relatedTags: ["hormuz"],
  terms: "public domain",
};

describe("한국어 화면의 속보 — 매칭 글에 원문 영어가 함께 들어간다", () => {
  it("사건 항목이 원문 제목·요약을 들고 있고, 매칭 글에도 들어간다", () => {
    const item = stackItemFromNewsItem(news(), true)!;
    expect(item.title).toContain("호르무즈");
    expect(item.titleEn).toBe("Iran seizes tanker near the Strait of Hormuz");
    expect(item.detailEn).toContain("Revolutionary Guards");

    const text = flashMatchText(item);
    expect(text).toContain(KOREAN_TITLE);
    expect(text).toContain("Iran seizes tanker near the Strait of Hormuz");
    expect(text).toContain("Revolutionary Guards");
  });

  it("같은 사안의 공식 문서가 번역문 때문에 빠지지 않는다", () => {
    const item = stackItemFromNewsItem(news(), true)!;
    const v = flashVerdictFor(item, [], [HORMUZ_DOC]);
    expect(v.text).toContain("Strait of Hormuz");
    expect(v.docs.map((d) => d.id)).toEqual(["doc-hormuz"]);
  });

  it("번역문만 넘기면 같은 사안의 문서도 붙지 않는다(원인 재현)", () => {
    const item = stackItemFromNewsItem(news(), true)!;
    const koreanOnly = { ...item, titleEn: undefined, detailEn: undefined };
    // 한국어 제목에는 영어 핵심어가 없어 문서와 맞물릴 낱말이 없다 — 빈 자리로 남는다
    expect([...coreTerms(koreanOnly.title)]).toEqual([]);
    expect(flashVerdictFor(koreanOnly, [], [HORMUZ_DOC]).docs).toEqual([]);
  });

  it("같은 사건을 다룬 기사의 영어 제목도 매칭 글에 들어간다", () => {
    const item = stackItemFromNewsItem(news(), true)!;
    const koreanOnly = { ...item, titleEn: undefined, detailEn: undefined };
    // 원 기사와 같은 사건을 다룬 다른 매체의 영어 제목 — 번역문만 있던 사건에 영어 핵심어를 채운다
    const other = news({ id: "feed-2", title: "Tanker seized in the Strait of Hormuz, Iran says", publisher: "AP", summary: "", link: "https://example.com/news/2" });
    const v = flashVerdictFor(koreanOnly, [other], [HORMUZ_DOC]);
    expect(v.articles.map((a) => a.title)).toEqual(["Tanker seized in the Strait of Hormuz, Iran says"]);
    expect(v.text).toContain("Tanker seized in the Strait of Hormuz, Iran says");
    expect(v.docs.map((d) => d.id)).toEqual(["doc-hormuz"]);
  });
});
