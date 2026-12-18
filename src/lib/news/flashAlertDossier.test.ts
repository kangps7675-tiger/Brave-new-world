import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  dossierTitleKey,
  findNewsStreamItemForAlert,
  newsStreamItemForAlert,
  newsStreamItemFromAlert,
} from "./flashAlertDossier";

function news(overrides: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "news-1",
    title: "Strait of Hormuz transit halted",
    link: "https://example.com/story-1",
    source: "Reuters",
    pubDate: "2026-12-18T20:00:00.000Z",
    theater: "middle-east",
    trustTier: 1,
    ...overrides,
  };
}

describe("배너 속보 → 뉴스 목록 찾기", () => {
  it("원본 속보 id가 같으면 제목이 달라도 그 기사를 찾는다", () => {
    const pool = [news({ id: "news-1" }), news({ id: "news-2", title: "Other story" })];
    const hit = findNewsStreamItemForAlert(
      { newsId: "news-2", url: null, title: "번역된 제목" },
      pool,
    );
    expect(hit?.id).toBe("news-2");
  });

  it("id로 못 찾으면 원문 주소로 찾는다 — 앞뒤 공백은 무시한다", () => {
    const pool = [news({ id: "news-1", link: "https://example.com/story-1" })];
    const hit = findNewsStreamItemForAlert(
      { newsId: "missing", url: " https://example.com/story-1 ", title: "다른 제목" },
      pool,
    );
    expect(hit?.id).toBe("news-1");
  });

  it("주소도 없으면 제목으로 찾는다 — 대소문자·공백·문장부호 차이는 무시한다", () => {
    const pool = [news({ id: "news-1", title: "Strait of Hormuz transit halted!" })];
    const hit = findNewsStreamItemForAlert(
      { newsId: null, url: null, title: "  strait of  Hormuz transit HALTED " },
      pool,
    );
    expect(hit?.id).toBe("news-1");
  });

  it("한국어 번역 제목과도 맞춘다", () => {
    const pool = [
      news({ id: "news-1", title: "Strait of Hormuz transit halted", titleKo: "호르무즈 해협 통항 중단" }),
    ];
    const hit = findNewsStreamItemForAlert(
      { newsId: null, url: null, title: "호르무즈 해협 통항 중단." },
      pool,
    );
    expect(hit?.id).toBe("news-1");
  });

  it("어느 것으로도 못 찾으면 null — 엉뚱한 기사를 집지 않는다", () => {
    const pool = [news({ id: "news-1" })];
    expect(
      findNewsStreamItemForAlert({ newsId: "nope", url: "https://nope.example", title: "다른 소식" }, pool),
    ).toBeNull();
    expect(findNewsStreamItemForAlert({ newsId: null, url: null, title: "   " }, pool)).toBeNull();
  });
});

describe("배너로 즉석 사건 만들기", () => {
  it("배너가 들고 있는 제목·본문·발행처·시각·주소를 그대로 옮긴다", () => {
    const item = newsStreamItemFromAlert({
      id: "breaking:1000",
      kind: "breaking",
      title: "호르무즈 해협 통항 중단",
      text: "선박 통항이 멈췄다",
      source: "Reuters",
      category: "strike",
      market: null,
      macro: null,
      marketSurge: null,
      lat: 26.5,
      lng: 56.2,
      at: 1_000,
      newsId: "news-42",
      url: "https://example.com/story-42",
      publishedAt: "2026-12-18T20:00:00.000Z",
    });
    expect(item).toMatchObject({
      id: "news-42",
      title: "호르무즈 해협 통항 중단",
      summary: "선박 통항이 멈췄다",
      source: "Reuters",
      link: "https://example.com/story-42",
      pubDate: "2026-12-18T20:00:00.000Z",
      theater: "global",
    });
  });

  it("id·원문 주소·발행 시각이 없으면 배너 시각과 배너 id로 채운다 — 지어내지 않는다", () => {
    const item = newsStreamItemFromAlert({
      id: "breaking:5000",
      kind: "breaking",
      title: "제목만 있는 속보",
      source: null,
      category: null,
      market: null,
      macro: null,
      marketSurge: null,
      lat: null,
      lng: null,
      at: 5_000,
    });
    expect(item.id).toBe("breaking:5000");
    expect(item.link).toBe("");
    expect(item.source).toBe("");
    expect(item.summary).toBeUndefined();
    expect(item.pubDate).toBe(new Date(5_000).toISOString());
  });

  it("목록에서 찾으면 배너로 만들지 않고 그 기사를 그대로 쓴다", () => {
    const pool = [news({ id: "news-1", title: "원문 제목", summary: "원문 요약" })];
    const item = newsStreamItemForAlert(
      {
        id: "breaking:1000",
        kind: "breaking",
        title: "배너 제목",
        source: "Reuters",
        category: null,
        market: null,
        macro: null,
        marketSurge: null,
        lat: null,
        lng: null,
        at: 1_000,
        newsId: "news-1",
      },
      pool,
    );
    expect(item).toBe(pool[0]);
  });
});

describe("제목 키", () => {
  it("문장부호·공백·대소문자를 없애 같은 제목으로 만든다", () => {
    expect(dossierTitleKey("Strait of Hormuz,  halted!")).toBe("strait of hormuz halted");
    expect(dossierTitleKey("호르무즈 ‘해협’ 통항 중단…")).toBe("호르무즈 해협 통항 중단");
  });
});
