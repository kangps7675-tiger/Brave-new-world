import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";

/**
 * 우측 창은 「시그널 데스크」다 — 일반 속보 기사 목록은 하단 「속보 피드」로 내려갔고,
 * 우측 첫 탭에는 시그널 보드·트리거·CRINK·1차 원문만 선다.
 * (예측시장 탭의 연동 카드 목록만 예전처럼 프레임을 넘겨 이어 그린다.)
 */

const now = Date.now();
const base = { source: "rss" as const, place: "이란", lat: 35.4, lng: 51.2, sea: null };

function items(count: number): StackItem[] {
  return Array.from({ length: count }, (_, i) => ({
    ...base,
    id: `item-${i}`,
    at: now - i * 60_000,
    title: `Strait of Hormuz closed after tanker seizure ${i}`,
  }));
}

function render(count: number): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: "en",
      items: items(count),
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
    }),
  );
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe("시그널 데스크 · 첫 화면", () => {
  it("일반 속보 기사 카드 목록을 그리지 않는다 — 하단 「속보 피드」로 옮겼다", () => {
    const html = render(60);
    expect(count(html, "data-flash-card")).toBe(0);
    expect(html).not.toContain("data-desk-more");
    expect(html).not.toContain("more coming in");
    expect(html).not.toContain("Strait of Hormuz closed after tanker seizure");
  });

  it("첫 탭에는 시그널 보드와 1차 원문(PRIMARY RECORD)이 선다", () => {
    const html = render(60);
    expect(html).toContain("data-flash-signal-board");
    expect(html).toContain("PRIMARY RECORD");
    expect(html).toContain("data-desk-signal-tabs");
  });

  it("SIGNAL DESK 머리말에 건수를 적는다", () => {
    const html = render(3);
    expect(html).toContain("SIGNAL DESK");
    expect(html).toContain('data-desk-total="true">3');
  });
});
