import { describe, expect, it } from "vitest";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { NewsStreamItem } from "@/lib/news/types";
import { stackItemFromNewsItem } from "@/lib/incidentStack/build";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { flashVerdictBasis } from "@/lib/news/flashVerdict";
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

  it("원문 영어가 없어도 한-영 브릿지로 같은 사안의 문서가 붙는다", () => {
    const item = stackItemFromNewsItem(news(), true)!;
    const koreanOnly = { ...item, titleEn: undefined, detailEn: undefined };
    // 원본 `coreTerms`는 여전히 영어 낱말만 센다 — 브릿지는 매칭 글 쪽에서 토큰을 보탠다
    expect([...coreTerms(koreanOnly.title)]).toEqual([]);
    const v = flashVerdictFor(koreanOnly, [], [HORMUZ_DOC]);
    expect(v.docs.map((d) => d.id)).toEqual(["doc-hormuz"]);
    // 보탠 토큰은 핵심 지명·해협·선박·나포 낱말이다
    expect(v.text).toContain("hormuz");
    expect(v.text).toContain("tanker");
    expect(v.text).toContain("strait");
  });

  it("한국어 단신이라도 지역·전선이 다른 문서는 붙지 않는다", () => {
    const item = stackItemFromNewsItem(news(), true)!;
    const koreanOnly = { ...item, titleEn: undefined, detailEn: undefined };
    const odesa: OfficialDocMeta = {
      ...HORMUZ_DOC,
      id: "doc-odesa",
      title: "Missile strike damaged tanker insurance market at Odesa port",
      sourceUrl: "https://mfa.ir/odesa",
    };
    // 한국어 글에 이란·호르무즈가 있어도 우크라이나 전선 문서는 막힌다(`regionMismatch`)
    expect(flashVerdictFor(koreanOnly, [], [odesa]).docs).toEqual([]);
  });

  it("한국어 단신에 맞는 핵심어가 없으면 빈 자리로 남는다", () => {
    const item = stackItemFromNewsItem(news(), true)!;
    const unrelated = {
      ...item,
      title: "제주 시내 버스 노선이 새로 바뀌었다",
      detail: "",
      titleEn: undefined,
      detailEn: undefined,
      liveua: undefined,
      url: undefined,
    };
    expect(flashVerdictFor(unrelated, [], [HORMUZ_DOC]).docs).toEqual([]);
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

describe("연성 기사의 자기 출처 — Iran International 오분류 회귀 (2026-12-22)", () => {
  /** 실제 기사: 희귀 지명도, 행동 낱말(공격·나포 등)도 없어 표식 매칭이 자기 자신조차 거른다 */
  const iranIntl = news({
    id: "news-krgnbi",
    title: "Iran detains family members of slain protesters to block anniversary memorials",
    titleKo: "이란, 추모식 방해 위해 살해된 시위대 가족 구금",
    link: "https://www.iranintl.com/en/202612224682",
    source: "Iran International",
    publisher: undefined,
    trustTier: 2,
    outletVetted: true,
    pubDate: "Tue, 22 Dec 2026 09:41:48 GMT",
    summary:
      "Iranian security forces have detained family members of some protesters killed in the January massacre and are holding them to stop their families from speaking out or holding memorials on the first anniversary, according to information obtained by Iran International.",
    bodyKo:
      "이란 보안군은 1월 학살에서 사망한 일부 시위대의 가족을 구금했으며, 그들의 가족이 1주년 기념일에 발언하거나 추도식을 갖는 것을 막기 위해 그들을 억류하고 있다고 밝혔습니다.",
  });

  it("표식 매칭이 실패해도 자기 기사를 근거로 세어 단독 보도가 된다 — 국영·당사자 발표뿐이 아니다", () => {
    const item = stackItemFromNewsItem(iranIntl, true)!;
    const v = flashVerdictFor(item, [iranIntl], undefined, null);
    expect(v.info.verdict).toBe("solo");
    expect(v.info.independentCount).toBe(1);
    expect(v.info.sources).toEqual(["Iran International"]);
    expect(v.info.partyOnly).toBe(false);
    expect(flashVerdictBasis(v.info, "ko")).not.toContain("국영·당사자");
    expect(flashVerdictBasis(v.info, "ko")).toContain("Iran International");
  });

  it("같은 기사의 trustTier 3 이면 그대로 자료 없음 · 국영·당사자 발표뿐이다", () => {
    const irna = news({
      id: "news-irna-1",
      title: "Iran detains family members of slain protesters",
      titleKo: "이란, 살해된 시위대 가족 구금",
      link: "https://en.irna.ir/news/20261222",
      source: "IRNA",
      publisher: undefined,
      trustTier: 3,
      outletVetted: true,
      pubDate: "Tue, 22 Dec 2026 09:45:00 GMT",
      summary: "Iranian security forces detained family members of slain protesters.",
      bodyKo: "이란 보안군이 살해된 시위대의 가족을 구금했습니다.",
    });
    const item = stackItemFromNewsItem(irna, true)!;
    const v = flashVerdictFor(item, [irna], undefined, null);
    expect(v.info.verdict).toBe("nodata");
    expect(v.info.partyOnly).toBe(true);
    expect(flashVerdictBasis(v.info, "ko")).toContain("국영·당사자 발표뿐입니다");
  });
});
