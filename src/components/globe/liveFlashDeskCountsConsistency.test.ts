import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 시그널 데스크 숫자 맞추기 (2026-12-26).
 * 실서버에서 머리말 57건 · 「전체」 탭 55 · 판정 막대 합 58이 서로 달랐다.
 * 이제 머리말 · 카테고리 탭 · 판정 막대가 모두 같은 목록(`sorted`)을 센다.
 */

const NOW = Date.parse("2026-12-26T05:00:00Z");

function item(id: string, title: string, over: Partial<StackItem> = {}): StackItem {
  return {
    id,
    source: "rss",
    at: NOW - 60_000,
    title,
    place: "호르무즈",
    lat: Number.NaN,
    lng: Number.NaN,
    sea: null,
    sourceLabel: "Reuters",
    url: `https://www.reuters.com/world/${id}`,
    feedTopic: "defense",
    ...over,
  };
}

const eligible: StackItem[] = [
  item("hormuz-attack", "Drone struck a tanker in the Strait of Hormuz, fire reported", { at: NOW - 30_000 }),
  item("nato-article", "NATO invokes Article 4 after drone incursion", { at: NOW - 120_000 }),
  item("export-controls", "US imposes export controls on advanced AI chips, effective Dec 31", { at: NOW - 180_000 }),
  item("rate-cut", "Bank of Korea cuts rates by 50 basis points in emergency move", { at: NOW - 240_000, feedTopic: "economy", marketMacroUrgent: true }),
];
// 속보수신함 필터에 걸러 목록에 실리지 않는 기사 — 예전 판정 막대가 이 기사까지 세고 있었다
const filteredOut: StackItem = item("ceasefire-talks", "Ukraine and Russia hold peace conference in Istanbul", {
  at: NOW - 200_000,
});

const marketLinks = new Map<string, NewsMarketLink>([
  [
    "hormuz-attack",
    {
      itemId: "hormuz-attack",
      marketId: "m-hormuz",
      question: "Iran closes the Strait of Hormuz by Dec 31?",
      url: "https://polymarket.com/event/m-hormuz",
      probability: 0.41,
      change24h: 0.062,
      topic: "maritime",
      matched: ["strait"],
      entity: "subject",
    },
  ],
]);

function desk(props: { list?: StackItem[]; links?: ReadonlyMap<string, NewsMarketLink> } = {}): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: "ko",
      items: props.list ?? [...eligible, filteredOut],
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
      marketLinks: props.links,
    }),
  );
}

function totalOf(html: string): number {
  const m = html.match(/data-desk-total="true">(\d+)/);
  if (!m) throw new Error("data-desk-total not found");
  return Number(m[1]);
}

function catCount(html: string, id: string): number {
  const m = html.match(new RegExp(`data-desk-cat-tab="${id}"[^>]*data-desk-cat-count="(\\d+)"`));
  if (!m) throw new Error(`category count not found: ${id}`);
  return Number(m[1]);
}

function verdictSum(html: string): number {
  const start = html.indexOf("data-flash-verdict-summary");
  const end = html.indexOf("data-desk-signal-tabs");
  const text = html.slice(start, end).replace(/<[^>]+>/g, " ");
  const sum = ["확인", "유력", "단독 보도", "자료 없음"].reduce((acc, label) => {
    const m = text.match(new RegExp(`${label}\\s+(\\d+)`));
    if (!m) throw new Error(`verdict count not found: ${label}`);
    return acc + Number(m[1]);
  }, 0);
  return sum;
}

describe("시그널 데스크 건수 — 머리말 · 카테고리 탭 · 판정 막대가 같은 수를 센다", () => {
  it("목록에 실린 것만 세고, 세 숫자가 같다", () => {
    const html = desk();
    // eligible 4건만 목록에 선다(필터에 걸린 기사 1건은 제외)
    expect(totalOf(html)).toBe(4);
    expect(catCount(html, "all")).toBe(4);
    expect(verdictSum(html)).toBe(4);
  });

  it("예측시장 연동 묶음이 맨 위에 올라가도 머리말 · 전체 · 판정 합이 같다", () => {
    const html = desk({ links: marketLinks });
    const total = totalOf(html);
    expect(total).toBe(4);
    expect(catCount(html, "all")).toBe(total);
    expect(verdictSum(html)).toBe(total);
    // 연동 묶음을 빼고 세던 예전 「전체」 탭은 3이었다
  });

  it("하위 카테고리 합이 전체와 같다(카테고리마다 한 곳에만 든다)", () => {
    const html = desk({ links: marketLinks });
    const subs = ["macro", "energy", "trade", "security"].reduce((acc, id) => acc + catCount(html, id), 0);
    expect(subs).toBe(catCount(html, "all"));
  });
});
