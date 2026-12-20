import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import { DESK_INITIAL_ROWS } from "@/lib/liveDesk/progressiveRows";
import type { StackItem } from "@/lib/incidentStack/build";

/**
 * 부팅 로딩이 걷히는 프레임에 카드가 한꺼번에 서면 지구본이 몇 초 멈춘다.
 * 첫 커밋은 앞쪽 몇 장만 그리고 나머지는 프레임을 넘겨 이어 그린다 —
 * 여기서는 첫 렌더가 정말 그만큼만 그리는지, 남은 장수를 알리는지 본다.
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

describe("LiveFlashDesk · 첫 화면 이어 그리기", () => {
  it("목록이 길어도 첫 렌더는 앞쪽 몇 장만 그린다", () => {
    const html = render(60);
    expect(count(html, "data-flash-card")).toBe(DESK_INITIAL_ROWS);
    expect(html).toContain("data-desk-more");
    expect(html).toContain(`${60 - DESK_INITIAL_ROWS} more coming in`);
  });

  it("묶음 머리글 숫자는 화면에 선 장수가 아니라 전체 장수를 적는다", () => {
    const html = render(60);
    expect(count(html, ">60<")).toBeGreaterThan(0);
  });

  it("목록이 짧으면 남은 장수 줄을 그리지 않는다", () => {
    const html = render(3);
    expect(count(html, "data-flash-card")).toBe(3);
    expect(html).not.toContain("data-desk-more");
  });
});
