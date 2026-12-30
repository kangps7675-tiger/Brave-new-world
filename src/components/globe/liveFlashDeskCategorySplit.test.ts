import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 속보수신함 카테고리 탭 (2026-12-21 확정 지시).
 *  - 전체 · 거시·국채 · 에너지·해운 · 통상·제재 · 안보·전보 (한/영)
 *  - 기존 전술 전보 분리(#1034)는 「안보·전보」 안의 속보 뉴스 / 피격·전술 전보 묶음으로 녹인다.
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

const rssEnergy: StackItem = {
  id: "rss-energy",
  source: "rss",
  at: NOW - 30_000,
  title: "Iran closes Strait of Hormuz to tankers after vessel seizure",
  place: "호르무즈",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/world/hormuz",
  feedTopic: "defense",
};

const rssMacro: StackItem = {
  id: "rss-macro",
  source: "rss",
  at: NOW - 40_000,
  title: "Bank of Korea cuts rates by 50 basis points in emergency move",
  place: "서울",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/markets/bok",
  feedTopic: "economy",
  marketMacroUrgent: true,
};

const rssTrade: StackItem = {
  id: "rss-trade",
  source: "rss",
  at: NOW - 50_000,
  title: "US imposes export controls on advanced AI chips, effective Dec 31",
  place: "워싱턴",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/tech/export-controls",
  feedTopic: "defense",
};

const rssSecurity: StackItem = {
  id: "rss-security",
  source: "rss",
  at: NOW - 60_000,
  title: "NATO invokes Article 4 after drone incursion",
  place: "브뤼셀",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/world/nato-article-4",
  feedTopic: "defense",
};

const dullRss: StackItem = {
  id: "rss-dull",
  source: "rss",
  at: NOW - 20_000,
  title: "Ukraine and Russia hold peace talks in Istanbul",
  place: "이스탄불",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/world/talks",
  feedTopic: "defense",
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

const items: StackItem[] = [rssEnergy, rssMacro, rssTrade, rssSecurity, dullRss, strike, front, physical, ukmto];
const shipIds = new Set<string>(["ukmto:1"]);

function desk(props: {
  lang?: "ko" | "en";
  initialFlashCategory?: "all" | "news" | "field";
  initialSignalCategory?: "all" | "macro" | "energy" | "trade" | "security";
  initialFeedKind?: "flash" | "signal";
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
      initialSignalCategory: props.initialSignalCategory,
      initialFeedKind: props.initialFeedKind,
      marketLinks: props.marketLinks,
    }),
  );
}

function attr(html: string, id: string, name: string): string | null {
  const m = html.match(new RegExp(`data-desk-cat-tab="${id}"[^>]*${name}="(\\d+)"`));
  return m ? m[1] : null;
}

describe("속보수신함 · 카테고리 탭", () => {
  it("전체·거시·국채·에너지·해운·통상·제재·안보·전보 다섯 탭이 속보 건수와 함께 선다", () => {
    const html = desk();
    expect(html).toContain("data-desk-signal-tabs");
    for (const id of ["all", "macro", "energy", "trade", "security"]) {
      expect(html, id).toContain(`data-desk-cat-tab="${id}"`);
    }
    // 카테고리 칩은 속보 갈래만 센다 — 라이브유에이·UKMTO 시그널 3건은 시그널 탭으로 간다
    expect(attr(html, "all", "data-desk-cat-count")).toBe("5");
    expect(attr(html, "macro", "data-desk-cat-count")).toBe("1");
    expect(attr(html, "energy", "data-desk-cat-count")).toBe("1");
    expect(attr(html, "trade", "data-desk-cat-count")).toBe("1");
    expect(attr(html, "security", "data-desk-cat-count")).toBe("2");
    for (const label of ["전체", "거시·국채", "에너지·해운", "통상·제재", "안보·전보"]) {
      expect(html).toContain(label);
    }
    // 무딘 회담 기사는 속보수신함에서 빠진다
    expect(html).not.toContain("Ukraine and Russia hold peace talks in Istanbul");
  });

  it("속보 탭은 속보 카드만, 시그널(전선·타격·UKMTO)은 시그널 탭으로 나뉜다", () => {
    const html = desk();
    expect(html).toContain("data-flash-card");
    expect(html).toContain("Iran closes Strait of Hormuz to tankers after vessel seizure");
    expect(html).toContain("Bank of Korea cuts rates by 50 basis points in emergency move");
    expect(html).toContain("US imposes export controls on advanced AI chips, effective Dec 31");
    expect(html).not.toContain("Merchant vessel attacked off Aden");
    expect(html).not.toContain("Explosions reported in Kharkiv");
    expect(html).not.toContain("data-flash-signal-board");
    expect(html).not.toContain("data-ukmto-desk");
    // 무딘 회담 기사는 속보 목록에서 빠진다
    expect(html).not.toContain("Ukraine and Russia hold peace talks in Istanbul");
  });

  it("갈래 탭은 속보·시그널 건수를 따로 적는다", () => {
    const html = desk();
    expect(html).toMatch(/data-desk-kind-tab="flash"[^>]*data-desk-kind-count="5"/);
    expect(html).toMatch(/data-desk-kind-tab="signal"[^>]*data-desk-kind-count="3"/);
  });

  it("시그널 탭 — 시그널 카드만 서고 카테고리 칩은 숨고 지역명이 붙는다", () => {
    const html = desk({ initialFeedKind: "signal" });
    expect(html).toContain('data-desk-panel="signal"');
    expect(html).toContain("Merchant vessel attacked off Aden");
    expect(html).toContain("Explosions reported in Kharkiv");
    expect(html).not.toContain("Iran closes Strait of Hormuz to tankers after vessel seizure");
    // 칩 줄은 속보 갈래 전용이라 숨긴다
    expect(html).toMatch(/data-desk-signal-tabs="true"[^>]*hidden|hidden=""[^>]*data-desk-signal-tabs/);
    // 카드마다 전장 · 출처 지명이 붙는다
    expect(html).toContain("data-flash-region");
    expect(html).toContain("러·우 · 하르키우");
    expect(html).toContain("아덴만");
  });

  it("속보 카드에도 전장 이름이 붙는다", () => {
    const html = desk({ list: [{ ...rssEnergy, place: "middle-east" }] });
    expect(html).toContain("data-flash-region");
    expect(html).toContain(">중동<");
  });

  it("거시·국채·에너지·해운·통상·제재 탭은 각 속보 건수를 따로 세고 그 카테고리 카드만 선다", () => {
    const macro = desk({ initialSignalCategory: "macro" });
    expect(attr(macro, "macro", "data-desk-cat-count")).toBe("1");
    expect(macro).toContain('data-desk-cat-tab="macro"');
    expect(macro).toContain("data-flash-card");
    expect(macro).toContain("Bank of Korea cuts rates by 50 basis points in emergency move");
    expect(macro).not.toContain("Iran closes Strait of Hormuz to tankers after vessel seizure");

    const energy = desk({ initialSignalCategory: "energy" });
    expect(attr(energy, "energy", "data-desk-cat-count")).toBe("1");
    expect(energy).toContain("Iran closes Strait of Hormuz to tankers after vessel seizure");
    expect(energy).not.toContain("Bank of Korea cuts rates by 50 basis points in emergency move");

    const trade = desk({ initialSignalCategory: "trade" });
    expect(attr(trade, "trade", "data-desk-cat-count")).toBe("1");
    expect(trade).toContain("US imposes export controls on advanced AI chips, effective Dec 31");
    expect(trade).not.toContain("Bank of Korea cuts rates by 50 basis points in emergency move");
  });

  it("영어 화면에서는 카테고리 탭 이름이 영어로 나오고 한글이 섞이지 않는다", () => {
    const html = desk({ lang: "en" });
    for (const label of ["All", "Macro · Rates", "Energy · Shipping", "Trade · Sanctions", "Security · Dispatches", "Flash", "Signals"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toMatch(/[가-힣]/);
  });
});
