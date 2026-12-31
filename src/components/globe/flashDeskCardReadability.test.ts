import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import { flashCardDetailClass } from "@/lib/liveDesk/cardDetail";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 2026-12-30 가독성 정리 — 우측 속보 카드 기본(접힘) 상태는 제목·판정 배지·시각·매체명만 읽히게 두고,
 * 축 상세·좌표·판정 변경·참고 티커 칩·예측시장 링크 같은 부가 메타는 「요약 보기 ▾」로 펼치는 보조 영역에 둔다.
 * 기능·데이터·data-* 속성은 그대로 보존한다.
 */

const richFlash: StackItem = {
  id: "hormuz-tanker",
  source: "rss",
  at: Date.parse("2026-12-30T11:56:00Z"),
  title: "Iran closes Strait of Hormuz to tankers after vessel seizure",
  titleEn: "Iran closes Strait of Hormuz to tankers after vessel seizure",
  place: "이란",
  lat: 26.57,
  lng: 56.25,
  sea: null,
  sourceLabel: "Anadolu Ajansı",
  url: "https://www.aa.com.tr/en/hormuz-tankers",
  detail: "Shipping halted after tanker seized.",
  feedTopic: "defense",
};

const marketLink: NewsMarketLink = {
  itemId: richFlash.id,
  marketId: "hormuz-closed",
  question: "Iran closes Strait of Hormuz by Dec 31?",
  url: "https://polymarket.com/event/hormuz-closed",
  probability: 0.25,
  change24h: 0.05,
  topic: "maritime",
  matched: ["hormuz"],
  entity: "subject",
};

function renderDesk(): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: "ko",
      items: [richFlash],
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
      marketLinks: new Map([[richFlash.id, marketLink]]),
      onOpenMarket: () => undefined,
    }),
  );
}

function indexOfOrFail(html: string, needle: string): number {
  const at = html.indexOf(needle);
  expect(at, `${needle} in html`).toBeGreaterThan(-1);
  return at;
}

describe("속보 카드 접힘/펼침 클래스", () => {
  it("접힘이 기본(hidden)이고 펼치면 block", () => {
    expect(flashCardDetailClass(false)).toBe("hidden");
    expect(flashCardDetailClass(true)).toBe("block");
  });
});

describe("속보 카드 — 기본은 제목이 먼저, 부가 메타는 접힘", () => {
  it("제목 → 판정 배지 → 시각 → 매체명 순서로 읽힌다", () => {
    const html = renderDesk();
    const titleAt = indexOfOrFail(html, "Iran closes Strait of Hormuz to tankers after vessel seizure");
    const verdictAt = indexOfOrFail(html, "data-flash-verdict=\"");
    const timeAt = indexOfOrFail(html, "12-30 11:56");
    const outletAt = indexOfOrFail(html, "Anadolu Ajansı");
    expect(titleAt).toBeLessThan(verdictAt);
    expect(verdictAt).toBeLessThan(timeAt);
    expect(timeAt).toBeLessThan(outletAt);
    // 제목은 14px 본문이 아니라 15px 굵은 글씨로 카드의 주인공이 된다
    expect(html).toContain(
      'class="block font-sans text-[15px] font-bold leading-[1.4] tracking-[-0.01em] text-cv-termText"',
    );
  });

  it("부가 메타 영역(축·좌표·티커 칩·예측시장 링크)은 기본 hidden으로 접힌다", () => {
    const html = renderDesk();
    expect(html).toMatch(/class="[^"]*\bhidden\b[^"]*" data-flash-card-detail="true"/);
    expect(html).toMatch(/class="[^"]*\bhidden\b[^"]*" data-flash-card-detail-extra="true"/);
    // 접힌 상태에서도 요소와 data-* 속성은 DOM에 그대로 있다 — 펼치면 같은 자리에서 보인다
    expect(html).toContain("data-flash-signal-header");
    expect(html).toContain("data-flash-intel-row");
    expect(html).toContain("data-flash-coords");
    expect(html).toContain("data-flash-market-link");
    expect(html).toContain("data-polymarket-news-badge");
  });

  it("「요약 보기 ▾」는 aria-expanded=false로 서고, 펼침 대상 두 영역이 모두 그 뒤에 있다", () => {
    const html = renderDesk();
    const expandAt = indexOfOrFail(html, "data-flash-card-expand");
    expect(html).toContain("aria-expanded=\"false\"");
    expect(html).toContain("요약 보기 ▾");
    expect(indexOfOrFail(html, "data-flash-card-detail=\"true\"")).toBeLessThan(expandAt);
    expect(indexOfOrFail(html, "data-flash-card-detail-extra=\"true\"")).toBeLessThan(expandAt);
  });

  it("원문 링크·별표는 접힘과 상관없이 그대로 남는다", () => {
    const html = renderDesk();
    expect(html).toContain('href="https://www.aa.com.tr/en/hormuz-tankers"');
    expect(html).toContain("원문");
    expect(html).toContain("data-flash-star");
  });
});

describe("속보 카드 한국어 줄바꿈 — 어절 안에서 끊기지 않게 keep-all", () => {
  it("제목은 렌더된 카드에 break-keep가 붙고, 펼친 요약에도 같은 규칙이 있다", () => {
    const html = renderDesk();
    expect(html).toContain('<span class="line-clamp-2 break-keep">');
    const src = readFileSync(new URL("./LiveFlashDesk.tsx", import.meta.url), "utf8");
    expect(src).toContain('<span className="line-clamp-2 break-keep">');
    expect(src).toContain('<span className="line-clamp-3 break-keep">');
  });
});
