import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 속보수신함의 갈래 분리 — 속보 뉴스와 피격·전술 전보.
 *
 * 전보가 훨씬 많이 들어와 한 목록이 전보로 덮이던 문제(2026-12-20).
 * 탭마다 건수를 달고, 「전체」에서도 속보 뉴스 묶음이 피격·전술 전보 묶음보다 먼저 선다.
 */

const NOW = Date.parse("2026-12-20T09:00:00Z");

function ev(id: string, over: Partial<LiveuamapEvent> = {}): LiveuamapEvent {
  return {
    id,
    regionId: "ukraine",
    resid: 1,
    theater: "russia-ukraine",
    lat: 48.5,
    lng: 35.0,
    title: "",
    body: "",
    titleKo: "",
    bodyKo: "",
    sourceUrl: `https://t.me/example/${id}`,
    publishedAt: new Date(NOW - 60_000).toISOString(),
    tags: [],
    ...over,
  };
}

const rssNews: StackItem = {
  id: "rss-news",
  source: "rss",
  at: NOW - 30_000,
  title: "Russia and Ukraine agree to new ceasefire talks",
  place: "이스탄불",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
};

const strike: StackItem = {
  id: "strike",
  source: "liveua",
  at: NOW - 120_000,
  title: "Drone struck the airport, fire reported",
  place: "하르키우",
  lat: 48.5,
  lng: 35.0,
  sea: null,
  liveua: ev("strike", { title: "Drone struck the airport, fire reported" }),
};

const front: StackItem = {
  id: "front",
  source: "liveua",
  at: NOW - 180_000,
  title: "Explosions reported in Kharkiv",
  place: "하르키우",
  lat: 48.5,
  lng: 35.0,
  sea: null,
  liveua: ev("front", { title: "Explosions reported in Kharkiv" }),
};

const diplomacy: StackItem = {
  id: "diplomacy",
  source: "liveua",
  at: NOW - 240_000,
  title: "Ukraine and Russia hold peace talks in Istanbul",
  place: "이스탄불",
  lat: 41.0,
  lng: 29.0,
  sea: null,
  liveua: ev("diplomacy", { title: "Ukraine and Russia hold peace talks in Istanbul" }),
};

const physical: StackItem = {
  id: "sensor:firms-thermal:abc",
  source: "newfeeds",
  at: NOW - 300_000,
  title: "Thermal anomaly at a refinery",
  place: "48.50, 35.00",
  lat: 48.5,
  lng: 35.0,
  sea: null,
  sourceLabel: "PHYSICAL · FIRMS",
};

const ukmto: StackItem = {
  id: "ukmto:1",
  source: "ukmto",
  at: NOW - 360_000,
  title: "Merchant vessel attacked off Aden",
  place: "아덴만",
  lat: 12.5,
  lng: 45.0,
  sea: "gulf_of_aden",
  detail: "UKMTO advisory",
};

const items: StackItem[] = [rssNews, strike, front, diplomacy, physical, ukmto];
const shipIds = new Set<string>(["ukmto:1"]);

function desk(props: {
  lang?: "ko" | "en";
  initialFlashCategory?: "all" | "news" | "field";
  marketLinks?: ReadonlyMap<string, NewsMarketLink>;
  list?: StackItem[];
} = {}): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: props.lang ?? "ko",
      items: props.list ?? items,
      shipIds,
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
      initialFlashCategory: props.initialFlashCategory,
      marketLinks: props.marketLinks,
    }),
  );
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function attr(html: string, id: string, name: string): string | null {
  const m = html.match(new RegExp(`data-flash-cat-tab="${id}"[^>]*${name}="(\\d+)"`));
  return m ? m[1] : null;
}

describe("속보수신함 · 갈래 탭", () => {
  it("속보 탭에 전체·속보 뉴스·피격·전술 전보 세 탭이 건수와 함께 선다", () => {
    const html = desk();
    expect(html).toContain("data-flash-cat-tabs");
    for (const id of ["all", "news", "field"]) {
      expect(html, id).toContain(`data-flash-cat-tab="${id}"`);
    }
    // 전체 6 = 속보 뉴스 2(rss·외교) + 피격·전술 전보 4(타격·전선·물리 센서·UKMTO)
    expect(attr(html, "all", "data-flash-cat-count")).toBe("6");
    expect(attr(html, "news", "data-flash-cat-count")).toBe("2");
    expect(attr(html, "field", "data-flash-cat-count")).toBe("4");
    expect(html).toContain("속보 뉴스");
    expect(html).toContain("피격·전술 전보");
  });

  it("전체에서는 속보 뉴스 묶음이 피격·전술 전보 묶음보다 먼저 선다", () => {
    const html = desk();
    const newsAt = html.indexOf("data-flash-bucket=\"news\"");
    const fieldAt = html.indexOf("data-flash-bucket=\"field\"");
    expect(newsAt).toBeGreaterThan(0);
    expect(fieldAt).toBeGreaterThan(newsAt);
    expect(html).toContain("Russia and Ukraine agree to new ceasefire talks");
    expect(html).toContain("Drone struck the airport, fire reported");
    expect(html).toContain("Explosions reported in Kharkiv");
    expect(html).toContain("Merchant vessel attacked off Aden");
  });

  it("속보 뉴스 갈래는 뉴스(언론·외교)만 보여 준다", () => {
    const html = desk({ initialFlashCategory: "news" });
    expect(html).toContain("data-flash-bucket=\"news\"");
    expect(html).not.toContain("data-flash-bucket=\"field\"");
    expect(html).toContain("Russia and Ukraine agree to new ceasefire talks");
    expect(html).toContain("Ukraine and Russia hold peace talks in Istanbul");
    expect(html).not.toContain("Drone struck the airport, fire reported");
    expect(html).not.toContain("Explosions reported in Kharkiv");
    expect(html).not.toContain("Merchant vessel attacked off Aden");
    expect(html).toContain("data-flash-featured");
  });

  it("피격·전술 전보 갈래는 타격·전선·해상 피격·물리 신호만 보여 준다", () => {
    const html = desk({ initialFlashCategory: "field" });
    expect(html).toContain("data-flash-bucket=\"field\"");
    expect(html).not.toContain("data-flash-bucket=\"news\"");
    expect(html).toContain("Drone struck the airport, fire reported");
    expect(html).toContain("Explosions reported in Kharkiv");
    expect(html).toContain("Merchant vessel attacked off Aden");
    expect(html).toContain("Thermal anomaly at a refinery");
    expect(html).not.toContain("Russia and Ukraine agree to new ceasefire talks");
    expect(html).not.toContain("Ukraine and Russia hold peace talks in Istanbul");
  });

  it("영어 화면에서는 갈래 탭과 묶음 이름이 영어로 나오고 한글이 섞이지 않는다", () => {
    const html = desk({ lang: "en" });
    expect(html).toContain("News");
    expect(html).toContain("Strike &amp; tactical");
    expect(html).toContain("News flashes");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("예측시장과 붙어 예측시장 탭으로 간 속보는 갈래 건수에서 빠진다", () => {
    const link: NewsMarketLink = {
      itemId: "rss-news",
      marketId: "ceasefire",
      question: "Russia-Ukraine ceasefire by December 31?",
      url: "https://polymarket.com/event/ceasefire",
      probability: 0.2,
      change24h: 0.01,
      topic: "conflict",
      matched: ["ceasefire"],
      entity: "subject",
    };
    const html = desk({ marketLinks: new Map([["rss-news", link]]) });
    expect(attr(html, "all", "data-flash-cat-count")).toBe("5");
    expect(attr(html, "news", "data-flash-cat-count")).toBe("1");
    expect(attr(html, "field", "data-flash-cat-count")).toBe("4");
    expect(count(html, "Russia and Ukraine agree to new ceasefire talks")).toBe(0);
    // 남은 뉴스는 외교 전보 한 건 — 묶음 머리글 숫자도 1이다
    expect(html).toMatch(/data-flash-bucket="news"[^>]*>.*?<span class="tabular-nums">1<\/span>/);
  });
});
