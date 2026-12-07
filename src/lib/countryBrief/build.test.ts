import { describe, expect, it } from "vitest";
import type { NewsStreamItem, NewsTheater } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { buildCountryBrief, countryChoices } from "./build";

/**
 * 같은 속보 뭉치를 놓고 나라를 바꾸면, 걸리는 소식도 문서도 달라져야 한다.
 * 그리고 자국 발표가 없으면 없다고 적어야 한다. 지어내지 않는다.
 */

const NOW = Date.parse("2026-12-08T01:00:00Z");

function news(id: string, theater: NewsTheater, title: string, hoursAgo = 2, extra: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id,
    title,
    titleKo: extra.titleKo,
    link: `https://example.com/${id}`,
    source: "Example Wire",
    pubDate: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
    theater,
    trustTier: 1,
    ...extra,
  };
}

function doc(id: string, issuerId: string, title: string, over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id,
    issuerId,
    kind: "statement",
    weight: "normal",
    title,
    url: `https://gov.example/${id}`,
    publishedAt: new Date(NOW - 26 * 3_600_000).toISOString(),
    summary: "",
    tags: "",
    feed: "test",
    agency: issuerId.toUpperCase(),
    ...over,
  };
}

const NEWS: NewsStreamItem[] = [
  news("grain", "russia-ukraine", "Black Sea grain ships halted after port strike", 3),
  news("chip", "global", "US export control tightened on advanced semiconductor tools", 5),
  news("hormuz", "middle-east", "Tanker struck near Hormuz, oil freight rates jump", 1),
  news("adiz", "china-taiwan", "Taiwan reports PLA aircraft crossing ADIZ median line", 2),
  news("nk", "korea", "North Korea fires ballistic missile toward the sea", 4),
  news("old", "russia-ukraine", "Old Black Sea grain story", 200),
];

const DOCS: PolledDoc[] = [
  doc("us-sanctions", "us", "Treasury sanctions on shadow fleet tankers", { publishedAt: new Date(NOW - 5 * 86_400_000).toISOString() }),
  doc("jp-defense", "jp", "Defense of Japan: annual notice", { publishedAt: new Date(NOW - 4 * 86_400_000).toISOString(), summary: "North Korea missile" }),
  doc("ua-grain", "ua", "Black Sea grain corridor statement", { publishedAt: new Date(NOW - 2 * 86_400_000).toISOString(), summary: "grain exports black sea" }),
  doc("tw-mnd", "tw", "MND on PLA activity near Taiwan", { publishedAt: new Date(NOW - 20 * 86_400_000).toISOString(), summary: "ADIZ incursion taiwan" }),
];

const titles = (brief: ReturnType<typeof buildCountryBrief>, axisId: string): string[] => {
  const axis = brief.axes.find((a) => a.id === axisId);
  return axis ? axis.news.map((n) => n.id) : [];
};

describe("나라별 시사점 — 같은 재료, 다른 결과", () => {
  it("흑해 곡물 소식은 러시아·독일·영국에 닿고, 인도·대만에는 닿지 않는다", () => {
    for (const code of ["RU", "DE", "GB"] as const) {
      const brief = buildCountryBrief(code, { news: NEWS, docs: DOCS, now: NOW });
      const ids = brief.axes.flatMap((a) => a.news.map((n) => n.id));
      expect(ids.includes("grain")).toBe(true);
    }
    for (const code of ["IN", "TW"] as const) {
      const brief = buildCountryBrief(code, { news: NEWS, docs: DOCS, now: NOW });
      const ids = brief.axes.flatMap((a) => a.news.map((n) => n.id));
      expect(ids.includes("grain")).toBe(false);
    }
  });

  it("갈래마다 그 나라 사정에 맞는 소식이 들어간다", () => {
    expect(titles(buildCountryBrief("CN", { news: NEWS, docs: DOCS, now: NOW }), "tech-controls")).toContain("chip");
    expect(titles(buildCountryBrief("JP", { news: NEWS, docs: DOCS, now: NOW }), "energy-lanes")).toContain("hormuz");
    expect(titles(buildCountryBrief("TW", { news: NEWS, docs: DOCS, now: NOW }), "adiz")).toContain("adiz");
    expect(titles(buildCountryBrief("JP", { news: NEWS, docs: DOCS, now: NOW }), "northeast-asia")).toContain("nk");
    expect(titles(buildCountryBrief("US", { news: NEWS, docs: DOCS, now: NOW }), "middle-east")).toContain("hormuz");
  });

  it("한국은 이미 있는 엔진을 그대로 쓴다 — 갈래 네 개, 같은 규격", () => {
    const kr = buildCountryBrief("KR", { news: NEWS, docs: DOCS, now: NOW });
    expect(kr.engine).toBe("korea-brief");
    expect(kr.axes).toHaveLength(4);
    expect(kr.fullPage).toBe("/korea");
    expect(kr.countryName).toBe("한국");
  });

  it("모든 나라가 같은 칸을 돌려준다", () => {
    const keys = Object.keys(buildCountryBrief("US", { news: NEWS, docs: DOCS, now: NOW })).sort();
    for (const { code } of countryChoices()) {
      const brief = buildCountryBrief(code, { news: NEWS, docs: DOCS, now: NOW });
      expect(Object.keys(brief).sort()).toEqual(keys);
      expect(brief.axes.length).toBeGreaterThan(0);
    }
  });

  it("72시간이 지난 소식은 싣지 않고, 몇 건 뺐는지 센다", () => {
    const ru = buildCountryBrief("RU", { news: NEWS, docs: DOCS, now: NOW });
    const ids = ru.axes.flatMap((a) => a.news.map((n) => n.id));
    expect(ids.includes("old")).toBe(false);
    expect(ru.droppedStale).toBeGreaterThan(0);
  });

  it("자국 발표가 없으면 0건이라고 적는다 — 지어내지 않는다", () => {
    const jp = buildCountryBrief("JP", { news: NEWS, docs: DOCS, now: NOW });
    expect(jp.ownDocs.shown).toBeGreaterThan(0);
    expect(jp.ownDocs.note?.includes("자국 공식 발표 0건") ?? false).toBe(false);

    const noOwn = buildCountryBrief("JP", { news: NEWS, docs: DOCS.filter((d) => d.issuerId !== "jp"), now: NOW });
    expect(noOwn.ownDocs.shown).toBe(0);
    expect(noOwn.ownDocs.available).toBe(0);
    expect(noOwn.ownDocs.note).toContain("자국 공식 발표 0건");
  });

  it("자국 문서에는 자국 표시가 붙고, 다른 나라 문서와 섞이지 않는다", () => {
    const us = buildCountryBrief("US", { news: NEWS, docs: DOCS, now: NOW });
    const own = us.axes.flatMap((a) => a.docs).filter((d) => d.own);
    expect(own.length).toBeGreaterThan(0);
    expect(own.every((d) => d.issuerId === "us")).toBe(true);
  });

  it("같은 문서가 두 갈래에 두 번 실리지 않는다", () => {
    const ru = buildCountryBrief("RU", { news: NEWS, docs: DOCS, now: NOW });
    const ids = ru.axes.flatMap((a) => a.docs.map((d) => d.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("영어로 물으면 영어 제목과 영어 안내가 나온다", () => {
    const jp = buildCountryBrief("JP", { news: NEWS, docs: DOCS.filter((d) => d.issuerId !== "jp"), now: NOW, lang: "en" });
    expect(jp.countryName).toBe("Japan");
    expect(jp.ownDocs.note).toContain("No official statement");
    expect(jp.axes[0].title).toBe("North Korean missiles and the US alliance");
  });


  it("같은 문서의 사본은 한 번만 싣는다 — 주소 대소문자만 다른 경우", () => {
    const copies = [
      doc("copy-a", "tw", "PLA activities near Taiwan", { url: "https://www.mnd.gov.tw/En/News/PLAAct/88403" }),
      doc("copy-b", "tw", "PLA activities near Taiwan", { url: "https://www.mnd.gov.tw/en/News/PLAAct/88403" }),
    ];
    const tw = buildCountryBrief("TW", { news: [], docs: copies, now: NOW });
    expect(tw.axes[0].docs).toHaveLength(1);
  });

  it("한 나라 문서가 한 갈래를 다 차지하지 않는다", () => {
    const statements = [0, 1, 2].map((i) =>
      doc(`ir-${i}`, "ir", `Iran statement ${i}`, { summary: "iran hormuz oil tanker shipping" }),
    );
    const jp = buildCountryBrief("JP", { news: [], docs: statements, now: NOW });
    const energy = jp.axes.find((a) => a.id === "energy-lanes");
    expect(energy ? energy.docs.length : -1).toBe(2);
  });

  it("소식이 하나도 없으면 없다고 적는다", () => {
    const brief = buildCountryBrief("IN", { news: [], docs: [], now: NOW });
    expect(brief.headline).toContain("없습니다");
    expect(brief.newestAt).toBeNull();
    expect(brief.axes.every((a) => !a.active)).toBe(true);
  });
});
